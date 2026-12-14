import { createHash } from "node:crypto";
import { aiCapabilityContent, aiReadinessContent } from "@scorekit/core";
import { describe, expect, it } from "vitest";
import readiness from "../../test-fixtures/report.json";
import capability from "../../test-fixtures/report-ai-capability.json";
import * as readinessSet from "./questions/ai-readiness";
import * as capabilitySet from "./questions/ai-capability";
import type { ScoreResult } from "./report-store/types";
import { historicalReadinessScores, supportsReport } from "./report-version";

describe("stored instrument versions", () => {
  it("only recognises the unversioned records from known editions", () => {
    const recent = { ...readiness, templateVersion: undefined, createdAt: "2026-12-03T10:55:19.000Z" };
    expect(supportsReport(recent, aiReadinessContent)).toBe(true);
    expect(supportsReport({ ...capability, templateVersion: undefined }, aiCapabilityContent)).toBe(true);
    expect(supportsReport({
      ...capability, templateVersion: undefined,
      answers: { "craft-2": 2 }, result: { ...capability.result, max: 60 },
    }, aiCapabilityContent)).toBe(false);
    const future = { ...aiReadinessContent, meta: { ...aiReadinessContent.meta, version: "2.0.0" } };
    expect(supportsReport(recent, future)).toBe(false);
    expect(supportsReport({ ...readiness, templateVersion: "1.0.0" }, future)).toBe(false);
    expect(supportsReport({ ...readiness, templateVersion: "2.0.0" }, future)).toBe(true);
  });

  it.each([
    "2026-03-20T12:00:00.000Z", "2026-04-12T12:00:00.000Z", "2026-12-03T10:55:18.999Z",
    "2026-12-05", "2026-12-40T12:00:00.000Z", "invalid", "",
  ])("does not infer readiness copy for an old or ambiguous date %s", (createdAt) => {
    expect(supportsReport({ ...readiness, templateVersion: undefined, createdAt }, aiReadinessContent)).toBe(false);
  });

  it("treats retired options as evidence of an earlier quiz even on recent unversioned records", () => {
    const recent = { ...readiness, templateVersion: undefined, createdAt: "2026-12-08T12:00:00.000Z" };
    for (const value of [{ "ctx-role": "individual" }, { "ctx-employees": "500+" }]) {
      const answers = { ...readiness.answers, ...value };
      expect(supportsReport({ ...recent, answers }, aiReadinessContent)).toBe(false);
    }
    expect(supportsReport({ ...recent, result: { ...readiness.result, max: 100 } }, aiReadinessContent)).toBe(false);
    expect(supportsReport(readiness, aiReadinessContent)).toBe(true);
  });

  it("limits historical scores to valid numbers under recognised identifiers", () => {
    const legacy = { ...readiness, templateVersion: undefined, createdAt: "2026-03-20T10:00:00.000Z" };
    const cases: Partial<ScoreResult>[] = [
      { percentage: NaN }, { max: 0 }, { pillarScores: { other: 2 } }, { pillarScores: { data: 6 } },
    ];
    for (const invalid of cases) {
      expect(historicalReadinessScores({ ...legacy, result: { ...legacy.result, ...invalid } }, aiReadinessContent)).toBeNull();
    }
    expect(historicalReadinessScores(readiness, aiReadinessContent)).toBeNull();
  });

  it("requires the selected band's copy and the original scored areas", () => {
    expect(supportsReport(readiness, { ...aiReadinessContent, bandIntros: {} })).toBe(false);
    expect(supportsReport(readiness, { ...aiReadinessContent, pillarLabels: {} })).toBe(false);
    expect(supportsReport(readiness, { ...aiReadinessContent, pillarInsights: {} })).toBe(false);
    expect(supportsReport(readiness, { ...aiReadinessContent, recommendations: {} })).toBe(false);
  });

  // Lock the meaning of a stored result. For a changed instrument, bump
  // meta.version and add a new entry. Keep the old legacy mapping fixed.
  const editions: Record<string, string> = {
    "ai-readiness@1.0.0": "b7b92bab2c9ef492a6851a5685a43dbc0a08af31a03bf2ed5ce5a02562c64f82",
    "ai-capability@1.1.0": "eca7f5a856a391b3a2c6d9eea776e26996b9ae36147fd02ed033a42091dc7d60",
  };
  it.each([
    { content: aiReadinessContent, set: readinessSet },
    { content: aiCapabilityContent, set: capabilitySet },
  ])("keeps $content.meta.templateId questions and interpretation stable within an edition", ({ content, set }) => {
    const { bands, bandIntros, pillarLabels, pillarInsights, recommendations, nextSteps } = content;
    const data = [set.sections, set.questions, bands, bandIntros, pillarLabels, pillarInsights, recommendations, nextSteps];
    const key = `${content.meta.templateId}@${content.meta.version}`;
    expect(createHash("sha256").update(JSON.stringify(data)).digest("hex"), key).toBe(editions[key]);
  });
});
