# Add an assessment template

An assessment pairs **report content in core** with **questions in web**. One ID joins the two. The server uses the same registry as the quiz, so there is no separate server list to maintain.

This walkthrough adds a local three-question example. It uses fictional text, the included globe icon and synthetic answers. You need Node 22 and pnpm 10.18.3. You can run the tests without cloud accounts, credentials or a running server.

## 1. Run the example

From the repository root, run the following commands.

```bash
pnpm install --frozen-lockfile
pnpm --filter web test src/lib/questions/garden-check.test.tsx
```

The [Clover Club test](../../apps/web/src/lib/questions/garden-check.test.tsx) registers `garden-check` only inside Vitest. It scores two answers (2 and 5) and displays a third, unscored answer ("Basil"). The web report and in-memory PDF both show **Clover Club garden report**, **70%** and **Your garden is flourishing**. The normal selector rejects `garden-check`.

## 2. Copy the content and questions

Use a different ID for your own template. This example uses `allotment-check`.

```bash
mkdir -p packages/core/src/templates/allotment-check
cp apps/web/src/test/garden-check/content.ts packages/core/src/templates/allotment-check/content.ts
cp apps/web/src/test/garden-check/questions.ts apps/web/src/lib/questions/allotment-check.ts
```

In the **copied** `content.ts`, set `meta.templateId` to `"allotment-check"` and rename `gardenCheckContent` to `allotmentCheckContent`. Leave the rest intact for the first run.

| File | What to edit for your assessment |
|---|---|
| [Example content](../../apps/web/src/test/garden-check/content.ts) | Set the version, landing copy, brand, report headings, score bands, insights, recommendations, next steps, links and privacy policy. |
| [Example questions](../../apps/web/src/test/garden-check/questions.ts) | Export `sections: Section[]` in display order and `questions: Question[]`. List each question ID exactly once in a section's `questionIds`. |

## 3. Register the same ID in both places

In [packages/core/src/templates/index.ts](../../packages/core/src/templates/index.ts), add the import and the entry inside the existing `templates` object. Keep the existing entries and `as const`.

```ts
import { allotmentCheckContent } from "./allotment-check/content";

// Inside templates
"allotment-check": allotmentCheckContent,
```

In [apps/web/src/lib/questions/registry.ts](../../apps/web/src/lib/questions/registry.ts), add the import and entry inside `questionSets`. Keep the `satisfies Record<TemplateId, QuestionSet>` check.

```ts
import * as allotmentCheck from "./allotment-check";

// Inside questionSets
"allotment-check": allotmentCheck,
```

TypeScript checks both lists against the IDs in core. [Validation](../../apps/web/src/lib/questions/validate.ts) also checks every pair when the app loads, including inactive templates. If a check fails, fix the named template before continuing.

- Use unique section and question IDs. A scored section has `type: "pillar"`. Each diagnostic question needs that section ID as its `pillarId` and five labelled radio options valued 1 through 5 in order. Put unscored questions in a `context` section and omit `pillarId`.
- Use each pillar ID once in `pillarLabels`, `pillarInsights` and `recommendations`. Provide `low`, `medium` and `high` insights for every pillar.
- Give new templates five adjacent bands spanning 0–100. Each band's `name` must match a `bandIntros` key exactly. A lower bound counts towards the band that starts there. The final band includes 100. Only the original readiness assessment uses the four-band default.

## 4. Verify the new assessment

Run the checks from the repository root with the default environment.

```bash
pnpm typecheck
pnpm --filter web test src/lib/questions src/lib/active-template.test.ts
```

To test the new registration end to end, copy `garden-check.test.tsx` beside it as `allotment-check.test.tsx`. Remove the two data mocks for `@scorekit/core` and `./registry`, keep the navigation mock and change both `vi.stubEnv` values to `allotment-check`. Run `pnpm --filter web test src/lib/questions/allotment-check.test.tsx`. It should reproduce the same score, headings and answer labels using the newly registered files. Adapt the sample answers and expectations as you change the content.

For a browser preview, start a local demo with both selectors set before Next.js starts. Leave storage and provider credentials unset.

```bash
SCOREKIT_DEMO=1 SCOREKIT_TEMPLATE_ID=allotment-check NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID=allotment-check pnpm --filter web dev --hostname 127.0.0.1
```

Open the local URL shown in the terminal. Select the second watering option and fifth growth option, then enter "Basil". Check the web report and download the PDF. Review page breaks, colours, copy and links. The example uses a web icon only. For a PDF logo, provide your own PNG under `apps/web/public/` and set `brand.logo.dark` or its fallback `brand.logo.light`. See the [PDF guide](../05-open-source/PDF-RENDERER.md).

The public selector is compiled into the browser bundle. Restart development or rebuild after changing it. Empty and unset selectors both mean `ai-readiness`. Different effective IDs or an unregistered ID stop selection.

## 5. Design and review your own instrument

Read the [instrument design standard](./04-instrument-design-standard.md). The [design prompt](./01-quiz-design-prompt.md), [worksheet](./02-worksheet.md) and [generation prompt](./03-template-generation-prompt.md) are optional drafting aids. Review generated text and every marked assumption before use.

Check which totals actually reach each band. On this scale the lowest complete score is 20%, because each question contributes at least one point out of five. The overall percentage weights questions equally. A pillar with more questions contributes more to the total. Review any change to a published instrument's scoring, version and treatment of earlier reports with its owner.

Before collecting responses, replace the example links and branding. Set `legal.privacyPolicyUrl` to your own published policy and review the consent wording, actual data flows, retention and contact details. Run `pnpm typecheck`, `pnpm test` and `pnpm build` with the default environment and review the new template separately using your synthetic test.
