import { templates, type TemplateId } from "@scorekit/core";
import { questionSets } from "./questions/registry";
import { validateTemplates } from "./questions/validate";

// Validate every pairing once, including templates other than the build default.
validateTemplates(templates, questionSets);

export const DEFAULT_TEMPLATE_ID: TemplateId = "ai-readiness";

export function resolveTemplate(
  id: string,
  selector: "SCOREKIT_TEMPLATE_ID" | "NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID",
) {
  if (!Object.hasOwn(templates, id)) {
    throw new Error(`Unknown ${selector}: "${id}". Available: ${Object.keys(templates).join(", ")}`);
  }
  const key = id as TemplateId;
  return { content: templates[key], questionSet: questionSets[key] };
}
