import { afterEach, describe, expect, it, vi } from "vitest";
import type { Question } from "./types";

// Keep one real answer combination per reachable sum. This covers all totals
// without enumerating 5^24 readiness response profiles.
function reachableTotals(questions: Question[]) {
  let profiles = new Map<number, Record<string, number>>([[0, {}]]);
  for (const q of questions) {
    if (q.category !== "diagnostic") continue;
    const next = new Map<number, Record<string, number>>();
    for (const [sum, answers] of profiles) {
      for (const option of q.options) {
        if (!("value" in option)) throw new Error(`Unscored option on ${q.id}`);
        const total = sum + option.value;
        if (!next.has(total)) next.set(total, { ...answers, [q.id]: option.value });
      }
    }
    profiles = next;
  }
  return profiles;
}

describe("observed scoring, before any recalibration", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it.each([
    {
      id: "ai-capability",
      min: 13, max: 65,
      // Getting Started ends below the lowest reachable score (20%).
      band: (n: number) => n < 26 ? "Exploring" : n < 42 ? "Applying" : n < 55 ? "Integrating" : "Leading",
    },
    {
      id: "ai-readiness",
      min: 24, max: 120,
      band: (n: number) => n < 48 ? "Starting" : n < 72 ? "Emerging" : n < 96 ? "Progressing" : "Leader",
    },
  ])("checks every reachable $id raw score and its rounded band", async ({ id, min, max, band }) => {
    vi.stubEnv("NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID", id);
    const { calculateScore, questions } = await import("./index");
    const profiles = reachableTotals(questions);
    expect([...profiles.keys()].sort((a, b) => a - b)).toEqual(
      Array.from({ length: max - min + 1 }, (_, i) => min + i),
    );
    for (const [total, answers] of profiles) {
      // Division first preserves the existing 69/120 edge (57.4999… → 57%).
      expect(calculateScore(answers), `${id} total ${total}`).toMatchObject({
        total, max, percentage: Math.round((total / max) * 100), band: band(total),
      });
    }
  });

  it.each([
    { responsible: 5, others: 4, total: 55, percentage: 85, band: "Leading", equalDimensions: 83 },
    { responsible: 1, others: 5, total: 53, percentage: 82, band: "Integrating", equalDimensions: 87 },
  ])("weights each capability question equally at $total/65", async ({
    responsible, others, total, percentage, band, equalDimensions,
  }) => {
    vi.stubEnv("NEXT_PUBLIC_SCOREKIT_TEMPLATE_ID", "ai-capability");
    const { calculateScore, questions } = await import("./index");
    const answers = Object.fromEntries(questions.filter(q => q.category === "diagnostic")
      .map(q => [q.id, q.pillarId === "responsible-use" ? responsible : others]));
    const result = calculateScore(answers);
    expect(result).toMatchObject({ total, percentage, band });
    const dimensions = Object.values(result.pillarScores);
    const mean = dimensions.reduce((sum, n) => sum + n, 0) / dimensions.length;
    expect(Math.round(100 * mean / 5)).toBe(equalDimensions);
  });
});
