import type { TemplateContent } from "@scorekit/core";
import type { QuestionSet } from "./types";

function check(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function checkKeys(path: string, entries: object, expected: string[]) {
  for (const key of expected) {
    check(Object.hasOwn(entries, key), `${path} missing "${key}"`);
  }
  for (const key of Object.keys(entries)) {
    check(expected.includes(key), `${path} has unexpected "${key}"`);
  }
}

function checkIds(path: string, ids: string[]) {
  const seen = new Set<string>();
  for (const id of ids) {
    check(id.trim() && !Object.hasOwn(Object.prototype, id), `${path} invalid ID "${id}"`);
    check(!seen.has(id), `${path} duplicate ID "${id}"`);
    seen.add(id);
  }
}

function validateBands(id: string, { bands, bandIntros }: TemplateContent) {
  // Readiness predates custom bands. Its top label is "Leader".
  if (id === "ai-readiness" && bands === undefined) {
    checkKeys(`${id}.bandIntros`, bandIntros, ["Starting", "Emerging", "Progressing", "Leader"]);
    return;
  }
  check(bands?.length === 5, `${id} must declare five bands`);
  checkIds(`${id}.bands`, bands.map(b => b.id));
  checkIds(`${id}.band names`, bands.map(b => b.name));
  checkKeys(`${id}.bandIntros`, bandIntros, bands.map(b => b.name));
  let boundary = 0;
  for (const band of [...bands].sort((a, b) => a.minScore - b.minScore)) {
    check(band.minScore === boundary && band.maxScore > band.minScore,
      `${id}.bands invalid range for "${band.id}", expected to start at ${boundary}`);
    boundary = band.maxScore;
  }
  check(boundary === 100, `${id}.bands must end at 100`);
}

function validateQuestions(id: string, { sections, questions }: QuestionSet) {
  checkIds(`${id}.sections`, sections.map(s => s.id));
  checkIds(`${id}.questions`, questions.map(q => q.id));
  const byId = new Map(questions.map(q => [q.id, q]));
  const used = new Set<string>();
  for (const section of sections) {
    const path = `${id} section "${section.id}"`;
    check(section.questionIds.length, `${path} is empty`);
    for (const key of section.questionIds) {
      const q = byId.get(key);
      check(q, `${path} references unknown question "${key}"`);
      check(!used.has(key), `${path} repeats question "${key}"`);
      used.add(key);
      if (q.category === "context") {
        check(section.type === "context" && q.pillarId === undefined,
          `${path} invalid context mapping for "${key}"`);
        if (q.required === false) continue;
        check(q.inputType !== "choice", `${path} "${key}" does not support choice for context`);
        if (q.inputType === "select" || q.inputType === "multi-select" || q.inputType === "radio") {
          check(q.options?.length && q.options.every(opt => opt.label.trim()),
            `${path} "${key}" needs labelled options`);
          checkIds(`${path} "${key}" options`, q.options.map(opt => opt.id));
        }
      } else {
        check(q.required !== false, `${path} diagnostic "${key}" must be required`);
        check(section.type === "pillar" && q.pillarId === section.id,
          `${path} invalid pillar mapping for "${key}"`);
        check(q.inputType === "radio" && q.options.length === 5 &&
          q.options.every((opt, i) => "value" in opt && opt.value === i + 1 && opt.label.trim()),
          `${path} "${key}" needs labelled radio options valued 1–5`);
      }
    }
  }
  for (const key of byId.keys()) {
    check(used.has(key), `${id} question "${key}" is missing from sections`);
  }
  const pillars = sections.filter(s => s.type === "pillar").map(s => s.id);
  check(pillars.length, `${id} needs at least one scored pillar`);
  return pillars;
}

/** Check the cross-file constraints that the content and question types can't express. */
export function validateTemplates(
  contents: Record<string, TemplateContent>,
  sets: Record<string, QuestionSet>,
) {
  checkKeys("Question sets", sets, Object.keys(contents));
  for (const [id, content] of Object.entries(contents)) {
    check(id && id === content.meta.templateId, `${id} does not match meta.templateId "${content.meta.templateId}"`);
    check(content.meta.version?.trim(), `${id}.meta.version must be non-empty`);
    const pillars = validateQuestions(id, sets[id]);
    validateBands(id, content);
    checkKeys(`${id}.pillarLabels`, content.pillarLabels, pillars);
    checkKeys(`${id}.pillarInsights`, content.pillarInsights, pillars);
    checkKeys(`${id}.recommendations`, content.recommendations, pillars);
    for (const key of pillars) {
      checkKeys(`${id}.pillarInsights.${key}`, content.pillarInsights[key], ["low", "medium", "high"]);
    }
  }
}
