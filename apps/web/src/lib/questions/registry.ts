import type { TemplateId } from "@scorekit/core";
import * as aiReadiness from "./ai-readiness";
import * as aiCapability from "./ai-capability";
import type { QuestionSet } from "./types";

// The core content registry defines the IDs. Missing or extra keys fail typecheck.
export const questionSets = {
  "ai-readiness": aiReadiness,
  "ai-capability": aiCapability,
} satisfies Record<TemplateId, QuestionSet>;
