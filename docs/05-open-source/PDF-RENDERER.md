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

Both routes call `renderPdf()`. For the same report and template, they use the same content and layout.

---

## PDF structure

### Page 1 — Executive Snapshot

`renderPage1ExecutiveSnapshot(doc, model, theme)`

**Layout (top to bottom):**
1. **Header bar** — logo (top-left), template name, lead name + company, "Executive snapshot" label
2. **Hero card** — overall score (large %, left column), band label pill, band headline + intro text (right column)
3. **Two-column grid:**
   - Left: "Where to focus" — highest and lowest scores when distinct, plus one practical first step
   - The right column uses the template’s area heading and displays a colour-coded bar chart.
4. **CTA block** — branded panel, headline, body text, and a compact rounded button with hyperlink

The renderer draws the stored percentage and band from `model.result`,
the explanation from `model.band` and the area chart from `model.scores`.
If there is a single lowest score, `model.priority.recommendation` supplies
the first action. The card links to `model.cta.url` if it is configured. For the first card, an optional `cta.summaryHeadline` overrides the usual headline.

### Page 2+ — Insights & Recommendations

`renderPage2InsightsAndRecommendations(doc, model, theme)`

**Layout:**
1. **Header bar** — "Insights and recommendations" title, subtitle and wordmark
2. **Strength card** — highest-scoring pillar, name + score/level chip ("4.0/5 · Strong") + insight text
3. **Focus area cards** (×3) — the three lowest-scoring pillars, each with:
   - Pillar name + score/level chip ("2.1/5 · Needs focus"), chip aligned with label row
   - Score chip dot mapped to the AX score palette
   - Insight title (brief framing sentence)
   - Insight body (2–3 sentence explanation)
   - Recommendation box (headline + action)
4. **CTA repeat** — same branded CTA from page 1

Pagination: focus cards use relative-offset-then-absolute-position pattern to avoid the y-position invalidation bug when a page break resets `cursorY`.

**Level mapping:** `score ≤ 2.2 → "low"`, `≤ 3.6 → "medium"`, `> 3.6 → "high"`

The strength card uses `model.strength` only for a distinct highest score above low. Each of the three entries in
`model.focus` carries its label, score, level, insight and recommendation.
Smaller templates can have fewer than three entries.

### Answer Appendix (multi-page)

`renderPage3AnswerAppendix(doc, theme, model)`

**Layout:**
- Header bar — "Answer appendix" title, subtitle and wordmark
- Compact table-row layout: a header with a score dot for each scored pillar, and Q&A rows with thin dividers
- Scored pillars shown first ("How we calculated your scores"), then context/profile questions ("Your profile")
- Automatically adds new pages when content overflows (`ensureSpace()` + `doc.addPage()`)
- Returns final `cursorY` position so the caller can append the final CTA

### Final CTA

`renderFinalCta(doc, theme, cta, cursorY)`

Appended after the last answer appendix content: a branded booking panel with headline, body text and centred button. The closing bar keeps the online report link separate from the booking CTA.

### Global Footers

`drawGlobalFooters(doc, theme, reportUrl)`

Drawn on **every page** after all content is rendered (uses pdfkit's `bufferPages` + `switchToPage` API). Each footer includes:
- Slim dark bar with the wordmark and underlined "View full report online" link on the left for persistent reports
- Right: page number ("1 / 6")

**pdfkit footer gotchas** (documented here because they are non-obvious and easy to reintroduce):
- `doc.page.margins.bottom` must be temporarily zeroed before drawing in the margin area — pdfkit auto-flows text to a new page when `y >= pageH - bottomMargin`, even with `lineBreak: false`
- Never use `continued: true` after `switchToPage()` — it spawns overflow pages
- Never call `widthOfString()` after `switchToPage()` — it returns NaN
- All text calls must use `lineBreak: false`

---

## The theme system

`buildPdfTheme()` in `theme.ts` reads from the template's `brand` object and returns a `PdfTheme`:

```typescript
{
  colors: {
    pageBg, headerBg, headerText,
    footerBg, footerLink, accent, accentText, accentTextOnDark,
    action, actionText, text, mutedText, border, surface,
    scoreLow, scoreMedium, scoreHigh
  },
  logo: { src }   // file path, .svg replaced with .png
}
```

All page renderers use this theme for every colour. The AX templates share PDF-specific overrides via `brand.pdfColors`, without changing the web palette in `brand.colors`.

**Logo handling:**
- The dark PDF header prefers `brand.logo.dark` and falls back to `brand.logo.light` in `content.ts`
- SVG paths are automatically replaced with `.png` — pdfkit cannot render SVG
- The renderer searches multiple candidate paths (`public/`, `apps/web/public/`, etc.) to handle both local dev and Vercel deployment layouts
- If a PNG logo is not found, the logo is silently omitted (a warning is logged, rendering continues)
- **Required action for new templates:** provide a PNG suitable for the dark header at the configured logo path under `apps/web/public/`

---

## Instrument compatibility

Set `SCOREKIT_TEMPLATE_ID` and `NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID` to the same
template. The first selects content on the server and the second selects the
quiz questions. Both default to `ai-readiness`.

The create route stamps the server's `meta.version` as `templateVersion` when
scoring a new report. The page, download and email check the template ID,
edition and availability of the stored band and pillar copy through
`apps/web/src/lib/report-version.ts`. Incompatible records stay on the
server. The download and email endpoints return HTTP 409 in this case. The
email route checks compatibility before claiming a send. A missing record
still returns 404 from email, and a storage outage returns 503.

| Stored report | Supported copy |
| --- | --- |
| Explicit version | Only the same template ID and version |
| Unversioned readiness meeting the conditions below | Readiness 1.0.0 |
| Ambiguous unversioned readiness on the readiness site | Valid saved numbers only |
| Unversioned capability with a numeric `safe-3` answer and maximum of 65 | Capability 1.1.0 |
| Other unversioned report | Unavailable |

Readiness reused the same 24 scored question IDs during the April 2026
rewrites. For example, `process-2` switched from tools in use to governance.
The answers and 120-point maximum alone cannot identify the wording.

For unversioned readiness, full reports require a maximum of 120 and a
server-generated UTC `createdAt` timestamp in `toISOString()` format on
or after 3 December 2026 at 10:55:19 UTC. That is when commit `3d221f3`
revised the band explanations. This cutoff is an assumption based on
repository history. The actual deployment date may vary by site. A retired
role (`individual`) or employee range (`500+`, `501-1500`, `1500+`) also
prevents using the new labels, regardless of date.

When the edition is ambiguous, the original readiness site can still show
the saved percentage, total, maximum and five-point scores by original
pillar ID. It omits personal details, answers, band, narrative and delivery
controls. Other sites cannot display those numbers. Both sample fixtures
declare their editions explicitly, independent of their example dates.

Capability 1.0 asked a different question under `craft-2` and had no
`safe-3`. Applying 1.1 answer labels to it would change what the person
said. There is no archive of earlier editions in this renderer. Reading a
report never re-scores or rewrites it. A retry of an existing submission
must match the original edition.

When changing an instrument's questions, scoring interpretation or explanatory
copy, bump `meta.version` and add the edition to `report-version.test.ts`.
That test fingerprints the questions and report interpretation. Keep the
legacy mapping fixed. Before deploying a new edition, plan how to retain
access to the previous one or those links will show an unavailable message.

The download endpoint accepts the existing `{token, report}` payload. Its
compatibility check does not authenticate that payload. The email route
always loads its own stored record and recipient by token.

---

## Shared web and PDF model

`apps/web/src/lib/report-model.ts` exports the pure function
`projectReport(report, content, questionSet)`. Both `ReportView` and
`renderPdf` call it. It returns `null` for an unsupported record.

The projection orders scores by `pillarLabels`, ranks them by stored value
and resolves copy with `scoreLevelForPillar()`. Ties retain template order.
Only distinct extremes receive the highest and lowest labels on page one.

For the appendix, the projection assigns each question to its flow section
and calls `mapAnswersToPillars()` from `@scorekit/core`. This preserves
the question's input type and option labels, including unscored context.
Both renderers receive `scoredPillars` and `contextPillars`. Only the PDF
drawing step applies PDF punctuation to template copy. It preserves
respondents' free text.

---

## Adding a new template — what you must provide

For the PDF to render correctly with your template, your `content.ts` must include:

| Field | Used by | Notes |
|-------|---------|-------|
| `brand.colors` | Theme (all pages) | See `PdfTheme` type — needs primary, secondary, accent, text, mutedText, background, surface |
| `brand.logo.dark` (or `.light` fallback) | Theme (header logo) | Must resolve to a `.png` file under `apps/web/public/` |
| `meta.templateId` and `meta.version` | All pages | Must match the stored instrument |
| `meta.reportTitle` | Page 1 header | Defaults to `meta.templateName` |
| `pillarLabels` | All pages | `{ [pillarId]: "Human Name" }` |
| `bandIntros` | Page 1 hero | `{ [bandLabel]: { headline, intro } }` — one entry per band |
| `nextSteps` | Web report | The PDF draws the recommendation for the lowest score instead |
| `pillarInsights` | Page 2 | `{ [pillarId]: { low: { title, insight }, medium: {...}, high: {...} } }` |
| `recommendations` | Pages 1 and 2 | `{ [pillarId]: { headline, action } }` |
| `cta` | Pages 1, 2, and final page | `{ headline, body, buttonText, url }` |

These are read from the **active** template's content (resolved via `getActiveTemplateContent()`), so a registered template's copy appears in its PDF as long as `SCOREKIT_TEMPLATE_ID` (and its `NEXT_PUBLIC_` twin) are set.

---

## Styling and layout — what's customisable vs fixed

| Customisable (via `content.ts`) | Fixed in code |
|---------------------------------|---------------|
| All colours | Page dimensions (A4) |
| Logo | Margin sizes (48pt) |
| Band headlines, insights, recommendations and CTA | Font family (Helvetica/Helvetica-Bold — pdfkit built-in) |
| Pillar order (driven by `pillarLabels` key order) | Multi-page structure (exec → insights → appendix → CTA) |
| Band names and thresholds | Layout grid (two-column on page 1) |
| | Global footer on every page (report URL + page numbers) |

Font family is constrained to pdfkit's built-in fonts (`Helvetica`, `Helvetica-Bold`, `Times-Roman`, `Courier`) unless custom `.ttf` fonts are registered. The [web fonts](FONTS.md) apply only to browser content. PDF reports retain their built-in fonts.

---

## Testing

A dev test script generates a PDF from a saved fixture without needing to complete the quiz:

```bash
node apps/web/scripts/test-pdf.mjs          # requires dev server running (pnpm dev)
PORT=3001 node apps/web/scripts/test-pdf.mjs # if dev server is on a different port
```

Output: `apps/web/test-output.pdf` (git-ignored). On macOS, it opens in Preview automatically.

The default fixture is `apps/web/test-fixtures/report.json`. For capability,
restart the server with both template variables set to `ai-capability` and run
`FIXTURE=test-fixtures/report-ai-capability.json node apps/web/scripts/test-pdf.mjs`.
The opposite fixture on either server should return HTTP 409. Inspect the
matched file after each run because the script reuses the output path.
Use synthetic overrides in tests for edge cases so the committed fixtures stay
consistent with the scorer.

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

apps/web/src/lib/report-model.ts    — shared projection
apps/web/src/lib/report-version.ts  — compatibility and legacy mapping
apps/web/scripts/test-pdf.mjs       — PDF dev test script
apps/web/test-fixtures/report.json  — test fixture (ReportRecord)
```
