import { mapAnswersToPillars, scoreLevelForPillar, type TemplateContent } from "@scorekit/core";
import type { QuestionSet } from "./questions/types";
import type { ReportRecord } from "./report-store/types";
import { supportsReport } from "./report-version";

/** Interpret a stored score once, without recomputing it from the answers. */
export function projectReport(report: ReportRecord, content: TemplateContent, set: QuestionSet) {
  if (!supportsReport(report, content)) return null;
  const { result, lead } = report;
  const { pillarScores } = result;

  // Use template order even when a store changes the order of JSON keys.
  const scores = Object.entries(content.pillarLabels)
    .filter(([id]) => Object.hasOwn(pillarScores, id))
    .map(([id, label]) => {
      const score = pillarScores[id];
      const level = scoreLevelForPillar(score);
      return {
        id, label, score, level,
        insight: content.pillarInsights[id][level],
        recommendation: content.recommendations[id],
      };
    });
  const ranked = [...scores].sort((a, b) => a.score - b.score);
  const [lowest, secondLowest] = ranked;
  const strongest = ranked.at(-1);
  const secondHighest = ranked.at(-2);

  // Context questions belong to a flow section even when they have no
  // scoring pillar. Preserve their original input type and option labels.
  const byId = new Map(set.questions.map((question) => [question.id, question]));
  const groups = mapAnswersToPillars({
    template: {
      pillars: set.sections.map((section, order) => ({
        ...section, order, name: content.pillarLabels[section.id] ?? section.name,
      })),
      questions: set.sections.flatMap((section) =>
        section.questionIds.flatMap((id, order) => {
          const question = byId.get(id);
          return question ? [{ ...question, pillarId: section.id, order }] : [];
        }),
      ),
    },
    answers: report.answers,
  });
  const pillars = Object.values(groups);

  return {
    result, lead, scores,
    reportTitle: content.meta.reportTitle ?? content.meta.templateName,
    band: content.bandIntros[result.band],
    sectionHeadings: content.report?.sectionHeadings ?? {},
    pdfLabels: content.report?.pdfLabels,
    cta: content.cta,
    nextSteps: content.nextSteps,
    focus: ranked.slice(0, 3),
    // Only single out a score when it is distinct.
    priority: secondLowest && lowest.score < secondLowest.score ? lowest : undefined,
    strength: strongest && secondHighest && strongest.score > secondHighest.score ? strongest : undefined,
    scoredPillars: pillars.filter((pillar) => Object.hasOwn(pillarScores, pillar.pillarId)),
    contextPillars: pillars.filter((pillar) => !Object.hasOwn(pillarScores, pillar.pillarId)),
  };
}

export type ReportModel = NonNullable<ReturnType<typeof projectReport>>;
