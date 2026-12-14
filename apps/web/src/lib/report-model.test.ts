import { aiCapabilityContent, aiReadinessContent } from "@scorekit/core";
import { describe, expect, it } from "vitest";
import readiness from "../../test-fixtures/report.json";
import capability from "../../test-fixtures/report-ai-capability.json";
import * as readinessSet from "./questions/ai-readiness";
import * as capabilitySet from "./questions/ai-capability";
import { projectReport } from "./report-model";

describe("report projection", () => {
  it.each([
    {
      // Exercise a multi-select in respondent order, opposite to option order.
      report: { ...readiness, answers: { ...readiness.answers, "ctx-pain": ["strategy", "skills"] } },
      content: aiReadinessContent, set: readinessSet,
      contextId: "ctx-pain", contextLabel: "Unclear where to start, Lack of skills",
      firstAnswer: "Fully integrated with business strategy", priority: "data", strength: "leadership",
    },
    {
      report: capability, content: aiCapabilityContent, set: capabilitySet,
      contextId: "ctx-role", contextLabel: "Team lead or manager",
      firstAnswer: "I have a general sense but I'm often surprised by their limits",
      priority: "building-scaling", strength: "workflow-integration",
    },
  ])("projects the stored $report.templateId score, copy and complete appendix", ({
    report, content, set, firstAnswer, priority, strength, contextId, contextLabel,
  }) => {
    const model = projectReport(report, content, set)!;
    const order = Object.keys(content.pillarLabels);
    expect(model.result).toEqual(report.result);
    expect(model.band).toEqual(content.bandIntros[report.result.band]);
    expect(model.scores.map(({ id }) => id)).toEqual(order);
    expect(model.scoredPillars.map(({ pillarId }) => pillarId)).toEqual(order);
    expect(model.scoredPillars[0].answers[0].displayAnswer).toBe(firstAnswer);
    const answers = [...model.scoredPillars, ...model.contextPillars].flatMap((pillar) => pillar.answers);
    expect(answers.map(({ questionId }) => questionId).sort()).toEqual(Object.keys(report.answers).sort());
    expect(answers.find((answer) => answer.questionId === contextId)?.displayAnswer).toBe(contextLabel);
    expect(model.priority?.id).toBe(priority);
    expect(model.strength?.id).toBe(strength);
    expect(model.focus).toHaveLength(3);
    expect(model.focus[0].recommendation).toEqual(content.recommendations[priority]);
    expect(model.focus[0].insight).toEqual(content.pillarInsights[priority].low);
    expect(model.cta).toEqual(content.cta);
  });

  it("uses template order for ties and never infers a different score from the answers", () => {
    const pillarScores = { culture: 4, process: 4, people: 3, data: 2, leadership: 2 };
    const result = { ...readiness.result, percentage: 42, band: "Emerging", pillarScores };
    const model = projectReport({ ...readiness, result }, aiReadinessContent, readinessSet)!;
    expect(model.focus.map(({ id }) => id)).toEqual(["leadership", "data", "people"]);
    expect(model).not.toHaveProperty("strongest");
    expect(model.strength).toBeUndefined();
    expect(model.priority).toBeUndefined();
    expect(model.result).toEqual(result);
  });

  it("keeps long free text intact without affecting recommendation, score or link", () => {
    const text = "We checked the draft — including the references. ".repeat(32).trim();
    const answers = { ...capability.answers, "ctx-recent-work": text };
    const model = projectReport({ ...capability, answers }, aiCapabilityContent, capabilitySet)!;
    expect(model.contextPillars[0].answers[0].displayAnswer).toBe(text);
    expect(model.result).toEqual(capability.result);
    expect(model.priority?.recommendation).toEqual(aiCapabilityContent.recommendations["building-scaling"]);
    expect(model.cta.url).toBe(aiCapabilityContent.cta.url);
  });

  it("refuses to project with another instrument's content", () => {
    expect(projectReport(capability, aiReadinessContent, readinessSet)).toBeNull();
  });
});
