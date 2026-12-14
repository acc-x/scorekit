# ScoreKit — AI Agent Orientation

## What this is

ScoreKit is a template-based assessment platform. In a hosted deployment the user completes a quiz, submits the gate and opens a stored web report. Transactional delivery runs separately. A development preview can use a fictional identity and in-memory store. Start with [the contributor path](README.md).

## Stack

- **Monorepo**: pnpm workspace — `apps/web` (Next.js 16 App Router) + `packages/core` (shared types, templates, scoring)
- **PDF generation**: pdfkit (server-side, Node.js API route) — NOT Puppeteer/headless Chrome
- **Storage**: Upstash KV (Redis) for report persistence
- **Email**: Brevo (transactional) with PDF attachment
- **Webhook**: optional best-effort POST from the hosted gate
- **Deployment**: Vercel

## App routes

| Route | File | Role |
|-------|------|------|
| `/` | `apps/web/src/app/page.tsx` | Landing page |
| `/quiz` | `apps/web/src/app/quiz/page.tsx` | Quiz engine — writes `scorekit_answers` + `scorekit_result` to `sessionStorage` on completion |
| `/email` | `apps/web/src/app/email/EmailGatePage.tsx` | Email gate — reads sessionStorage, creates report token, pushes to `/report/[token]` |
| `/report/[id]` | `apps/web/src/app/report/[id]/page.tsx` | Report viewer — server-side report lookup with an explicit in-memory demo option |
| `/demo` | `apps/web/src/app/demo/` | Demo/preview route |

**State handoff:** Quiz → `sessionStorage` → Email gate → Upstash KV (keyed by token) → Report page. The token is the only thing that crosses page boundaries via the URL.

## Critical files

| File | What it does |
|------|-------------|
| `packages/core/src/templates/ai-readiness/content.ts` | All copy, brand, insights, recommendations for the live template |
| `apps/web/src/lib/questions/index.ts` | Questions, sections, scoring logic |
| `apps/web/src/app/api/report/pdf/route.ts` | **PDF renderer** — ~1200 lines of pdfkit layout code |
| `apps/web/src/app/api/report/pdf/theme.ts` | PDF theme builder — reads brand colours from template |
| `apps/web/src/app/api/report/email/route.ts` | Email delivery with PDF attachment |
| `apps/web/src/lib/active-template.ts` | Active selection via the paired template registry |

## The PDF is the highest-stakes output

For each supported edition, check both the shared report model and the layout. Authored insights, recommendations, labels and CTAs affect browser and PDF output. Use a new version for changed meaning.

Read `docs/05-open-source/PDF-RENDERER.md` before touching any PDF code. Key gotchas:
- pdfkit cannot render SVG — logos must be `.png`
- After `switchToPage()`: never use `continued: true` (spawns pages), never call `widthOfString()` (returns NaN)
- Footer drawing requires temporarily zeroing `doc.page.margins.bottom`
- All three CTA blocks (page 1, page 2, final appendix) use the shared `drawCtaCard()` helper — don't add a fourth inline, route changes through that function

## What NOT to do

- Register both the question set in `apps/web/src/lib/questions/registry.ts` and the template content in `packages/core`
- **Don't hardcode colours in the PDF** — all colours must come from the `PdfTheme` object
- **Don't use SVG logos in the PDF** — pdfkit can't render SVG; supply reviewed `.png` versions
- **Don't touch the PDF renderer without reading `docs/05-open-source/PDF-RENDERER.md` first** — there are multiple non-obvious constraints around `switchToPage()`, `continued: true`, and footer rendering
- **Don't duplicate template copy in `apps/web`** — landing page and email gate copy is still partially hardcoded (known gap); don't make it worse

## Template authoring

To create a new quiz template, follow `docs/06-template-authoring/README.md`. The critical fields for PDF quality are documented there with a "what goes wrong" table.

## Conventions

- Use pnpm (not npm/yarn)
- Secrets in env vars only — never committed
- CSS custom properties for web theming; `PdfTheme` object for PDF colours
- All colours in the PDF come from the theme — no inline colour literals

### `@scorekit/core` public API

Shared logic lives in `packages/core/src/` — import via `@scorekit/core`, never duplicate in `apps/web`.

Key exports: `Template`, `Question`, `Pillar`, `Band` types · `loadTemplate()` · `mapAnswersToPillars()` · template registry

Entry point: `packages/core/src/index.ts`

## Running locally

Use Node 22 and pnpm 10.18.3. Start from the repo root with no keys or env files. See [README](README.md) for the two instruments and [contributor checks](CONTRIBUTING.md).

```sh
pnpm install --frozen-lockfile
SCOREKIT_DEMO=1 pnpm dev --hostname 127.0.0.1
# In another terminal on the same port, default 3000
NO_OPEN=1 pnpm --filter web test:pdf
```

The fixed readiness example produces `apps/web/test-output.pdf`. For a server on port 3001 prepend `PORT=3001` to the PDF command. Set `FIXTURE=test-fixtures/report-ai-capability.json` when using the capability server. The demo expires after at most 15 minutes and sends nothing. Use the [hosted settings](docs/04-ops/ENV-VARS.md) only in a separate authorised environment.

## Docs structure

```
docs/
  05-open-source/
    PDF-RENDERER.md           ← PDF architecture deep-dive (read this first for PDF work)
  06-template-authoring/
    README.md                 ← 5-step template creation guide
    01-quiz-design-prompt.md  ← AI prompt to design a quiz from scratch
    02-worksheet.md           ← Structured fill-in questionnaire
    03-template-generation-prompt.md  ← AI prompt to generate content.ts
```

## Session protocol — repo config

This repo uses the canonical `session-start` / `session-end` skills. The block below tells those
skills how this repo works. Keep the YAML current; the comments explain each key.

```yaml
session_protocol:
  handoff_dir: docs/sessions
  handoff_filename: "{YYYY-MM-DD}-{HHMM}.md"
  verify_command: "pnpm typecheck && pnpm test && pnpm build"  # must pass before close (mirrors CI)
  deploy_check: null              # Vercel auto-deploys on merge to main; no CLI check wired
  review:
    enabled: true                 # fresh-eyes review of the session diff before merge
    command: "/code-review"
  stakeholder_summary:
    enabled: false                # opt-in; no stakeholder Slack channel configured yet
    channel: null
  work_tracking:
    issues: true                  # GitHub Issues drive the work (migrated off Beads, Jun 2026)
    labels: [bug, documentation, enhancement, template, chore, epic]
    branch_policy: worktree       # work each issue in a worktree branch
    push_policy: never-main       # never push main directly; session-end merges the reviewed PR
  structural_docs:
    decisions: docs/adr/          # numbered ADRs (e.g. 0001-architecture-baseline.md)
    architecture: docs/03-engineering/ARCHITECTURE.md
  extra_orientation:
    - "docs/00-overview/NOW.md — current status / focus"
    - "PDF is the highest-stakes output: read docs/05-open-source/PDF-RENDERER.md before any PDF change"
```
