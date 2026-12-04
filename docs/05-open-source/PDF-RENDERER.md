# PDF Report Renderer — Architecture Reference

This document describes how ScoreKit generates PDF reports. It is intended for contributors, template authors, and AI agents working on this codebase.

---

## Overview

PDF generation is handled entirely server-side using [pdfkit](https://pdfkit.org/) (Node.js). There is no browser-based rendering — no Puppeteer, no headless Chrome, no HTML-to-PDF conversion. The layout is drawn programmatically using pdfkit's drawing API (rectangles, text, lines, images).

The core export function is:

```typescript
// apps/web/src/app/api/report/pdf/route.ts
export async function renderPdf(report: ReportRecord): Promise<Buffer>
```

It takes a `ReportRecord` (the stored report — scores, answers, lead info) and returns a binary PDF buffer.

---

## Two entry points, one renderer

`renderPdf()` is called from two places:

| Route | When | Returns |
|-------|------|---------|
| `POST /api/report/pdf` | User clicks "Download PDF" on the report page | Binary PDF (`application/pdf`) streamed as a file download |
| `POST /api/report/email` | Automatically after the user submits the email gate form | PDF buffer is base64-encoded and attached to the Brevo email |

Both call the same `renderPdf()` function. The PDF a user downloads is identical to the one emailed to them.

---

## PDF structure

### Page 1 — Executive Snapshot

`renderPage1ExecutiveSnapshot(doc, report, theme, reportUrl)`

**Layout (top to bottom):**
1. **Header bar** — logo (top-left), template name, lead name + company, "Executive snapshot" label
2. **Hero card** — overall score (large %, left column), band label pill, band headline + intro text (right column)
3. **Two-column grid:**
   - Left: "Next steps" — strength/opportunity summary, then all next steps with numbered badge, title, description
   - Right: "Readiness by pillar" — colour-coded bar chart for each pillar (label, score, filled bar)
4. **CTA block** — branded panel, headline, body text, pill-shaped button with hyperlink

**Data sources:**
- `report.result.percentage` — overall score
- `report.result.band` — band label (e.g. "Progressing")
- `report.result.pillarScores` — per-pillar scores
- `aiReadinessContent.bandIntros[band]` — headline + intro text for the band ⚠️ see note below
- `aiReadinessContent.nextSteps` — all next steps (HTML parity) ⚠️
- `aiReadinessContent.pillarLabels` — human-readable pillar names ⚠️
- `aiReadinessContent.cta` — CTA headline, body, button text ⚠️

### Page 2+ — Insights & Recommendations

`renderPage2InsightsAndRecommendations(doc, report, theme, reportUrl)`

**Layout:**
1. **Header bar** — "Insights & Recommendations" title + subtitle
2. **Strength card** — highest-scoring pillar, name + score/level chip ("4.0/5 · Strong") + insight text
3. **Focus area cards** (×3) — the three lowest-scoring pillars, each with:
   - Pillar name + score/level chip ("2.1/5 · Needs focus"), chip aligned with label row
   - Colour-coded accent stripe (red/primary/emerald matching HTML report)
   - Insight title (brief framing sentence)
   - Insight body (2–3 sentence explanation)
   - Recommendation box (headline + action)
4. **CTA repeat** — same branded CTA from page 1

Pagination: focus cards use relative-offset-then-absolute-position pattern to avoid the y-position invalidation bug when a page break resets `cursorY`.

**Level mapping:** `score ≤ 2.2 → "low"`, `≤ 3.6 → "medium"`, `> 3.6 → "high"`

**Data sources:**
- `aiReadinessContent.pillarInsights[pillarId][level]` — `{ title, insight }` ⚠️
- `aiReadinessContent.recommendations[pillarId]` — `{ headline, action }` ⚠️
- `aiReadinessContent.pillarLabels` ⚠️
- `aiReadinessContent.cta` ⚠️

### Answer Appendix (multi-page)

`renderPage3AnswerAppendix(doc, theme, mappedAnswersByPillar, pillarScores)`

**Layout:**
- Header bar — "Answer Appendix" title + subtitle
- Compact table-row layout: one card per pillar with colour-coded accent stripe, containing all Q&A rows with thin dividers
- Scored pillars shown first ("How we calculated your scores"), then context/profile questions ("Your Profile")
- Automatically adds new pages when content overflows (`ensureSpace()` + `doc.addPage()`)
- Returns final `cursorY` position so the caller can append the final CTA

### Final CTA

`renderFinalCta(doc, theme, cursorY)`

Appended after the last answer appendix content — a branded "book a call" panel with headline, body text, and centred pill-shaped button. Ensures the PDF ends with a clear call to action rather than trailing off after raw answers.

### Global Footers

`drawGlobalFooters(doc, theme, report, reportUrl)`

Drawn on **every page** after all content is rendered (uses pdfkit's `bufferPages` + `switchToPage` API). Each footer includes:
- Thin divider line
- Left: "Prepared for [name], [company] · View full report online >" — the link portion is rendered in the brand's primary colour and is a clickable hyperlink to the online report
- Right: page number ("1 / 6")

**pdfkit footer gotchas** (documented here because they are non-obvious and easy to reintroduce):
- `doc.page.margins.bottom` must be temporarily zeroed before drawing in the margin area — pdfkit auto-flows text to a new page when `y >= pageH - bottomMargin`, even with `lineBreak: false`
- Never use `continued: true` after `switchToPage()` — it spawns overflow pages
- Never call `widthOfString()` after `switchToPage()` — it returns NaN
- All text calls must use `lineBreak: false`

**Data sources:**
- `mapAnswersToPillars()` from `@scorekit/core` — maps raw answers to pillar groups with display labels
- `aiReadinessContent.pillarLabels` ⚠️
- `report.answers` — the raw answer values stored at form submission

---

## The theme system

`buildPdfTheme()` in `theme.ts` reads from the template's `brand` object and returns a `PdfTheme`:

```typescript
{
  colors: {
    pageBg, headerBg, headerText,
    primary, secondary, accent,
    text, mutedText, border,
    badgeBg, badgeText, surface
  },
  logo: { src }   // file path, .svg replaced with .png
}
```

All three page renderers accept this theme object and use it for every colour value. No inline colour literals appear in the rendering functions — all colours come from the theme.

**Logo handling:**
- The dark PDF header prefers `brand.logo.dark` and falls back to `brand.logo.light` in `content.ts`
- SVG paths are automatically replaced with `.png` — pdfkit cannot render SVG
- The renderer searches multiple candidate paths (`public/`, `apps/web/public/`, etc.) to handle both local dev and Vercel deployment layouts
- If a PNG logo is not found, the logo is silently omitted (a warning is logged, rendering continues)
- **Required action for new templates:** provide a PNG suitable for the dark header at the configured logo path under `apps/web/public/`

---

## ✅ Resolved: PDF renders the active template's content

**Current state (resolved in #14):** `route.ts` and `theme.ts` resolve copy and
theme from the active template via `getActiveTemplateContent()`:

```typescript
import { getActiveTemplateContent } from "@/lib/active-template";
const content = getActiveTemplateContent(); // reads SCOREKIT_TEMPLATE_ID
```

All copy inside the PDF — band intros, pillar labels, pillar insights,
recommendations, next steps, CTA — and the theme colours now follow whichever
template is active. This is safe because both files are server-side only
(`export const runtime = "nodejs"`), and `getActiveTemplateContent()` reads the
server-only `SCOREKIT_TEMPLATE_ID` env var. Default resolves to ai-readiness, so
existing AI Readiness PDFs are unchanged.

> **Deployment note:** a non-readiness template needs **both** `SCOREKIT_TEMPLATE_ID`
> (server: report content + PDF) **and** `NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID`
> (client: which question set the quiz renders) set to the same value.

`buildPseudoTemplate()` (below) still derives pillar structure from the active
question set rather than from `content.pillars`; that broader "pillars in
content" refactor remains future work, but it no longer blocks per-template PDF
copy.

---

## `buildPseudoTemplate()` — the answer mapping shim

The answer appendix uses `mapAnswersToPillars()` from `@scorekit/core`, which needs a `Template`-shaped object to map question IDs to pillar groups and resolve display labels. Since the full Template type is richer than what's in `content.ts` today, `buildPseudoTemplate()` constructs a minimal conforming object from:

- `aiReadinessContent.meta` — template id, name, version ⚠️ hardcoded
- `sections` and `getQuestionsForSection()` from `apps/web/src/lib/questions.ts` — pillar + question definitions ⚠️ hardcoded to questions.ts

Once Part 2 is complete (questions moved into template package), `buildPseudoTemplate()` can be replaced with a direct call to the template content.

---

## Adding a new template — what you must provide

For the PDF to render correctly with your template, your `content.ts` must include:

| Field | Used by | Notes |
|-------|---------|-------|
| `brand.colors` | Theme (all pages) | See `PdfTheme` type — needs primary, secondary, accent, text, mutedText, background, surface |
| `brand.logo.dark` (or `.light` fallback) | Theme (header logo) | Must resolve to a `.png` file under `apps/web/public/` |
| `meta.templateName` | Page 1 header | Displayed as the report title |
| `pillarLabels` | All pages | `{ [pillarId]: "Human Name" }` |
| `bandIntros` | Page 1 hero | `{ [bandLabel]: { headline, intro } }` — one entry per band |
| `nextSteps` | Page 1 | Array of `{ title, description }` — first 3 are used |
| `pillarInsights` | Page 2 | `{ [pillarId]: { low: { title, insight }, medium: {...}, high: {...} } }` |
| `recommendations` | Page 2 | `{ [pillarId]: { headline, action } }` |
| `cta` | Pages 1, 2, and final page | `{ headline, body, buttonText, url }` |

These are read from the **active** template's content (resolved via `getActiveTemplateContent()`), so a registered template's copy appears in its PDF as long as `SCOREKIT_TEMPLATE_ID` (and its `NEXT_PUBLIC_` twin) are set.

---

## Styling and layout — what's customisable vs fixed

| Customisable (via `content.ts`) | Fixed in code |
|---------------------------------|---------------|
| All colours | Page dimensions (A4) |
| Logo | Margin sizes (48pt) |
| All copy (headlines, insights, next steps, CTA) | Font family (Helvetica/Helvetica-Bold — pdfkit built-in) |
| Pillar order (driven by `pillarLabels` key order) | Multi-page structure (exec → insights → appendix → CTA) |
| Band names and thresholds | Layout grid (two-column on page 1) |
| | Global footer on every page (report URL + page numbers) |

Font family is constrained to pdfkit's built-in fonts (`Helvetica`, `Helvetica-Bold`, `Times-Roman`, `Courier`) unless custom `.ttf` fonts are registered. The web app uses Aptos (via Google Fonts) — this does not carry through to the PDF.

---

## Testing

A dev test script generates a PDF from a saved fixture without needing to complete the quiz:

```bash
node apps/web/scripts/test-pdf.mjs          # requires dev server running (pnpm dev)
PORT=3001 node apps/web/scripts/test-pdf.mjs # if dev server is on a different port
```

Output: `apps/web/test-output.pdf` (git-ignored). On macOS, it opens in Preview automatically.

The test fixture is at `apps/web/test-fixtures/report.json` — a complete `ReportRecord` with all pillar scores, answers, and lead info. Edit it to test different score bands or edge cases.

**Always regenerate and review the PDF after any change to:**
- `route.ts` or `theme.ts` (layout/rendering code)
- `content.ts` fields that the PDF reads (see table above)
- Logo files (must resolve to `.png` at the configured path)

---

## File locations

```
apps/web/src/app/api/report/pdf/
  route.ts     — renderPdf(), page renderers, POST handler
  theme.ts     — buildPdfTheme() — reads brand from template

apps/web/scripts/test-pdf.mjs       — PDF dev test script
apps/web/test-fixtures/report.json  — test fixture (ReportRecord)
```
