# How ScoreKit calculates scores

The current [scorer](../../apps/web/src/lib/questions/index.ts) gives each diagnostic question equal weight. The create endpoint checks the chosen option for each diagnostic question before scoring. An unanswered diagnostic item cannot produce a valid submission. Context is descriptive and carries no points.

1. Add the selected diagnostic values (1–5). The maximum is the number of diagnostics times five.
2. The reported integer is `Math.round((total / max) * 100)` with JavaScript number arithmetic. Keep this expression stable for historical comparisons. For example, 69/120 currently rounds to 57 because its floating point result is slightly below 57.5.
3. Each pillar score is its own mean on the 1–5 scale rounded to one decimal. Do not average these rounded means to reproduce the overall score.
4. Resolve the overall band from the integer percentage. The web and PDF [pillar helper](../../packages/core/src/score-level.ts) chooses low through 2.2, medium through 3.6 and high above that. These three copy variants are distinct from the overall bands.

| Instrument | Question counts | Bands and inclusive lower bounds |
|---|---|---|
| Readiness 1.0.0 | 24 scored across 5, 5, 5, 5, 4 plus six context | Starting 0, Emerging 40, Progressing 60, Leader 80 |
| Capability 1.1.0 | 13 scored across 2, 2, 2, 2, 3, 2 plus four context | Getting Started 0, Exploring 20, Applying 40, Integrating 65, Leading 85 |

The top band includes 100. The minimum valid total is 20% for both instruments. **Getting Started is unreachable in capability 1.1.0**. All 1s yield Exploring. All 2s yield Applying. This documents existing behaviour. Recalibration requires an instrument decision, a new version and an explicit comparison plan. Never rewrite existing scores to fit a new distribution.

## Worked profiles

- The readiness fixture scores 65 of 120, or 54% Emerging. Its culture mean 2.25 is displayed as 2.3.
- The capability fixture scores 37 of 65, or 57% Applying. If the three responsible-use items are 5 and the other ten are 4, the result is 55/65, or 85% Leading. Equal dimension weighting would give 83% Integrating. A level can change without any difference in the answers.

[Reachability tests](../../apps/web/src/lib/questions/score-distribution.test.ts) check the attainable totals. [Fixture checks](../../apps/web/src/lib/questions/report-fixtures.test.ts) replay the diagnostic answers for both examples. Use both when changing an assessment.

When a template omits its band definitions, the scorer uses the four readiness thresholds above. A declared custom scale must cover 0–100 without gaps. The maximum of the last band includes 100. A numeric score and authored copy do not constitute an independent AI interpretation.
