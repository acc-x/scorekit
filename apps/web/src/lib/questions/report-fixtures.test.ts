import { afterEach, describe, expect, it, vi } from "vitest";
import readiness from "../../../test-fixtures/report.json";
import capability from "../../../test-fixtures/report-ai-capability.json";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("published report examples", () => {
  for (const fixture of [readiness, capability]) {
    it(fixture.templateId + " agrees with its answers and the current instrument", async () => {
      vi.stubEnv("SCOREKIT_TEMPLATE_ID", fixture.templateId);
      vi.stubEnv("NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID", fixture.templateId);
      vi.resetModules();
      const { ACTIVE_TEMPLATE_ID, questions, calculateScore } = await import("./index");
      expect(ACTIVE_TEMPLATE_ID).toBe(fixture.templateId);
      const answers: Record<string, unknown> = fixture.answers;
      const scored: Record<string, number> = {};
      for (const q of questions) {
        const value = answers[q.id];
        if (q.category === "context") {
          if (q.options) {
            const choices = q.inputType === "multi-select" ? value : [value];
            if (!Array.isArray(choices)) throw new Error("Expected selections for " + q.id);
            for (const selection of choices) {
              expect(q.options.map(o => o.id), q.id).toContain(selection);
            }
          }
          continue;
        }
        if (typeof value !== "number") throw new Error("Missing answer for " + q.id);
        expect(q.options.some(o => "value" in o && o.value === value)).toBe(true);
        scored[q.id] = value;
      }
      expect(Object.keys(scored).length).toBeGreaterThan(0);
      expect(calculateScore(scored)).toEqual(fixture.result);
    });
  }
});
