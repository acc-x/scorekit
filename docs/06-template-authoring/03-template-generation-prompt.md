# ScoreKit — Template Generation Prompt

**How to use this:** Paste your completed `02-worksheet.md` below the line marked `[PASTE YOUR WORKSHEET HERE]`, then paste the entire document into Claude (or any capable LLM). Review both generated modules before using them.

---

## My worksheet

[PASTE YOUR COMPLETED 02-worksheet.md CONTENT HERE]

---

## Your task

Draft the content and question modules for a ScoreKit quiz template based on the worksheet above.

### Content fields

Use this subset of the shared type as a reference. Import `TemplateContent` from `@scorekit/core` in the output.

```typescript
export type ScoreLevel = "low" | "medium" | "high";

export interface BandContent {
  headline: string;
  intro: string;
}

export interface PillarInsight {
  title: string;
  insight: string;
}

export interface RecommendationContent {
  headline: string;
  action: string;
  detail: string;
}

export interface ValueProp {
  title: string;
  body: string;
  /** Maps to a CSS accent variable: "teal" | "primary" | "pink" | "green" */
  accent?: string;
}

export interface TemplateContent {
  meta: {
    templateId: string;
    templateName: string;
    version: string;
    pageTitle?: string;
    description?: string;
    reportTitle?: string;
  };
  brand?: {
    name?: string;
    logoPath?: string;
    logo?: {
      light?: string;
      dark?: string;
    };
    colors: {
      primary: string;
      primaryHover?: string;
      secondary?: string;
      accent?: string;
      highlight?: string;
      accentTeal?: string;
      accentPink?: string;
      bgDark?: string;
      text: string;
      mutedText: string;
      background: string;
      surface: string;
    };
    typography?: {
      displayFont?: string;
      bodyFont?: string;
    };
    faviconPath?: string;
    ogImageUrl?: string;
  };
  landing: {
    headline: string;
    subheadline: string;
    ctaText: string;
    timeEstimate?: string;
    valueProps?: ValueProp[];
    trustLine?: string;
  };
  report?: {
    sectionHeadings?: {
      pillarScores?: string;
      keyInsights?: string;
      nextSteps?: string;
      howWeScore?: string;
      profile?: string;
    };
  };
  bands: Array<{ id: string; name: string; minScore: number; maxScore: number }>;
  bandIntros: Record<string, BandContent>;
  legal: { privacyPolicyUrl: string; consentText?: string };
  pillarLabels: Record<string, string>;
  pillarInsights: Record<string, Record<ScoreLevel, PillarInsight>>;
  recommendations: Record<string, RecommendationContent>;
  nextSteps: Array<{ title: string; description: string }>;
  cta: {
    headline: string;
    body: string;
    buttonText: string;
    url?: string;
  };
}
```

### Rules

1. **Match the interface exactly.** Do not add or invent fields not in the interface above. Do not omit required fields.
2. **Use the worksheet values verbatim** wherever possible. Do not paraphrase unless the original is clearly a placeholder or example.
3. Declare five bands with distinct IDs and names. Start at 0. Set each maximum to the next minimum and the final maximum to 100. Flag any band that the rounded scores cannot reach. **Band keys** in `bandIntros` must match the band labels from the worksheet exactly (e.g. `"Foundation Stage"`, `"Building Momentum"`).
4. **Pillar keys** in `pillarLabels`, `pillarInsights`, and `recommendations` must match the pillar IDs from the worksheet exactly.
5. **Colors**: If only a primary colour is given, set `text: "#111827"`, `mutedText: "#64748b"`, `background: "#ffffff"`, `surface: "#f8fafc"`. Derive `primaryHover` by darkening the primary ~10%.
6. **Optional fields**: Only include optional fields if the worksheet provides a value. Do not include them with placeholder values.
7. **Mark ambiguity**: If any worksheet field is missing, ambiguous, or clearly a placeholder, fill in a reasonable value and append `// [REVIEW]` on that line.
8. **Export name**: Name the exported constant after the templateId in camelCase + `Content` (e.g. `templateId: "fitness-readiness"` → `export const fitnessReadinessContent: TemplateContent`).
9. Use the supplied privacy policy URL. When it is missing, flag it for review and use `https://example.org/privacy` as a test placeholder.
10. **File header**: Start the file with:
    ```typescript
    /**
     * [Template Name] - Report Content
     *
     * All copy for the [Template Name] assessment report.
     */
    ```

### Output format

Output two TypeScript code blocks, one per file. Substitute the worksheet ID for `[id]`.

1. `packages/core/src/templates/[id]/content.ts` imports the shared type and exports the named content constant.
2. `apps/web/src/lib/questions/[id].ts` starts with `import type { Question, Section } from "@/lib/questions/types";`. Export `const sections: Section[]` and `const questions: Question[]`.

Each section uses `{ id, name, description, type, questionIds }`. Use `type: "pillar"` for scored sections and `type: "context"` for unscored sections. List every question ID exactly once across the sections. Use unique section and question IDs.

- Each diagnostic question needs `id`, `text`, `category: "diagnostic"`, `questionType: "maturity"`, `inputType: "radio"`, a `pillarId` matching its section ID, and five labelled options valued 1–5 in order.
- Each context question needs `id`, `text`, `category: "context"`, a `questionType` (aspiration, demographics or pain) and an `inputType` (select, multi-select or text). Omit `pillarId`. Give each select or multi-select option an `id` and a `label`.

Review any lines marked `// [REVIEW]` and register both modules as described in [the authoring guide](./README.md).
