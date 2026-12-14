import { describe, expect, it } from "vitest";
import { templates, type TemplateContent } from "@scorekit/core";
import { gardenCheckContent } from "@/test/garden-check/content";
import { questions, sections } from "@/test/garden-check/questions";
import { questionSets } from "./registry";
import type { QuestionSet } from "./types";
import { validateTemplates } from "./validate";

const id = "garden-check";
const example = { [id]: gardenCheckContent };
const sets = { [id]: { questions, sections } };

type InvalidCase<T> = [string, (fixture: T) => void, RegExp];

describe("template validation before the quiz starts", () => {
  it("accepts the two bundled templates plus the test fixture", () => {
    expect(() => validateTemplates({ ...templates, ...example }, { ...questionSets, ...sets })).not.toThrow();
  });

  it("rejects incomplete and inconsistent registrations", () => {
    expect(() => validateTemplates(example, {})).toThrow(/missing "garden-check"/);
    expect(() => validateTemplates({}, sets)).toThrow(/unexpected "garden-check"/);
    expect(() => validateTemplates({ other: gardenCheckContent }, { other: sets[id] })).toThrow(/meta.templateId/);
    expect(() => validateTemplates(example, { [id]: questionSets["ai-readiness"] })).toThrow(/pillarLabels/);
  });

  const invalidSets: InvalidCase<QuestionSet>[] = [
    ["duplicate section", s => s.sections.push(s.sections[0]), /duplicate ID "care"/],
    ["empty section", s => s.sections[0].questionIds = [], /"care" is empty/],
    ["unknown reference", s => s.sections[0].questionIds.push("x"), /unknown question "x"/],
    ["duplicate reference", s => s.sections[0].questionIds.push("growth"), /repeats question "growth"/],
    ["unused question", s => s.sections[0].questionIds.pop(), /"growth" is missing/],
    ["duplicate question", s => s.questions.push(s.questions[0]), /duplicate ID "watering"/],
    ["context in pillar", s => s.sections[1].type = "pillar", /context mapping/],
    ["scored context", s => s.questions[2].pillarId = "care", /context mapping/],
    ["optional diagnostic", s => s.questions[0].required = false, /"watering" must be required/],
    ["unsupported required context", s => s.questions[2].inputType = "choice", /"recent".*choice/],
    ["wrong pillar", s => s.questions[0].pillarId = "other", /pillar mapping/],
    ["wrong option scale", s => s.questions[0].options?.reverse(), /options valued 1–5/],
  ];
  it.each(invalidSets)("rejects %s", (_, mutate, expected) => {
    const set = structuredClone(sets[id]);
    mutate(set);
    expect(() => validateTemplates(example, { [id]: set })).toThrow(expected);
  });

  it.each(["radio", "select", "multi-select"] as const)("checks required %s context options", inputType => {
    const set = structuredClone(sets[id]);
    const context = set.questions[2];
    if (context.category !== "context") throw new Error("Expected the garden context question");
    context.inputType = inputType;
    const validate = () => validateTemplates(example, { [id]: set });
    expect(validate).toThrow(/"recent".*options/);
    delete context.required; // Required by default, just like the quiz.
    context.options = [];
    expect(validate).toThrow(/"recent".*options/);
    context.options = [{ id: " ", label: "Basil" }];
    expect(validate).toThrow(/invalid ID/);
    context.options = [{ id: "basil", label: " " }];
    expect(validate).toThrow(/"recent".*options/);
    context.options = [{ id: "basil", label: "Basil" }];
    expect(validate).not.toThrow();
    context.options.push({ id: "basil", label: "Mint" });
    expect(validate).toThrow(/duplicate ID "basil"/);
  });

  const invalidContents: InvalidCase<TemplateContent>[] = [
    ["empty version", c => c.meta.version = "", /meta.version/],
    ["whitespace version", c => c.meta.version = "  ", /meta.version/],
    ["no bands", c => delete c.bands, /five bands/],
    ["gap", c => c.bands![2].minScore = 51, /invalid range/],
    ["overlap", c => c.bands![2].minScore = 49, /invalid range/],
    ["incomplete top band", c => c.bands![4].maxScore = 99, /end at 100/],
    ["duplicate band", c => c.bands![2].name = "Seed", /duplicate ID "Seed"/],
    ["missing intro", c => delete c.bandIntros.Seed, /bandIntros missing "Seed"/],
    ["extra label", c => c.pillarLabels.other = "Other", /pillarLabels has unexpected "other"/],
    ["missing recommendation", c => delete c.recommendations.care, /recommendations missing "care"/],
    ["missing insight", c => delete c.pillarInsights.care, /pillarInsights missing "care"/],
    ["missing insight level", c => Reflect.deleteProperty(c.pillarInsights.care, "medium"), /care missing "medium"/],
  ];
  it.each(invalidContents)("rejects %s", (_, mutate, expected) => {
    const content = structuredClone(gardenCheckContent);
    mutate(content);
    expect(() => validateTemplates({ [id]: content }, sets)).toThrow(expected);
  });
});
