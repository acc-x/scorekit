import { scoreLevelForPillar, type TemplateContent } from "@scorekit/core";
import type { ReportRecord } from "./report-store/types";

export const REPORT_UNAVAILABLE = "This report version is unavailable";

// The same 24 scored IDs survived the April rewrites (5f52732), including
// a new meaning for process-2. The current band explanations arrived later
// in 3d221f3. Use the latter as a conservative compatibility boundary.
const READINESS_COPY_FROM = Date.parse("2026-12-03T10:55:19.000Z");
const RETIRED_EMPLOYEE_OPTIONS = new Set(["500+", "501-1500", "1500+"]);

/** Never assign an unversioned record to whatever happens to be deployed. */
export function reportVersion(report: ReportRecord): string | undefined {
  if (report.templateVersion !== undefined) return report.templateVersion;
  if (report.templateId === "ai-readiness") {
    if (typeof report.createdAt !== "string") return undefined;
    const created = Date.parse(report.createdAt);
    const size = report.answers?.["ctx-employees"];
    // Upstash writes a full UTC ISO timestamp. Do not guess from a partial
    // date, an invalid timestamp, or a response with a retired option.
    if (!Number.isFinite(created) || created < READINESS_COPY_FROM ||
        new Date(created).toISOString() !== report.createdAt) return undefined;
    if (report.result?.max !== 120 || report.answers?.["ctx-role"] === "individual" ||
        (typeof size === "string" && RETIRED_EMPLOYEE_OPTIONS.has(size))) return undefined;
    return "1.0.0";
  }
  // Capability 1.1 replaced craft-2 under the same ID. Version 1.0 did
  // not ask safe-3 and had a maximum score of 60, so its copy is unsafe.
  if (report.templateId === "ai-capability" && report.result?.max === 65 &&
      typeof report.answers?.["safe-3"] === "number") return "1.1.0";
}

export function supportsReport(report: ReportRecord, content: TemplateContent): boolean {
  if (report.templateId !== content.meta.templateId ||
      !content.meta.version || reportVersion(report) !== content.meta.version) return false;

  const { result } = report;
  const band = content.bandIntros[result?.band];
  if (!band?.headline || !band.intro || !result?.pillarScores ||
      !Number.isFinite(result.percentage) || !report.answers) return false;

  return Object.entries(result.pillarScores).every(([id, score]) => {
    const insight = content.pillarInsights[id]?.[scoreLevelForPillar(score)];
    const recommendation = content.recommendations[id];
    return Number.isFinite(score) && Boolean(content.pillarLabels[id] &&
      insight?.title && insight.insight && recommendation?.headline && recommendation.action);
  });
}

/** The server can show the saved numbers without sending a historical record to the client. */
export function historicalReadinessScores(report: ReportRecord, content: TemplateContent) {
  if (report.templateId !== "ai-readiness" || content.meta.templateId !== report.templateId ||
      report.templateVersion !== undefined || reportVersion(report) || !report.result) return null;

  const { percentage, total, max, pillarScores } = report.result;
  if (![percentage, total, max].every(Number.isFinite) || percentage < 0 || percentage > 100 ||
      max <= 0 || total < 0 || total > max) return null;

  // Only these stored identifiers have a known five-point scale.
  const known = ["leadership", "data", "people", "process", "culture"];
  const pillars = Object.entries(pillarScores ?? {});
  if (!pillars.every(([id, score]) => known.includes(id) && Number.isFinite(score) && score >= 1 && score <= 5)) {
    return null;
  }
  return { percentage, total, max, pillars };
}
