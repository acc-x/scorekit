import type { ScoreLevel } from './templates/ai-readiness/content';

/** Shared web/PDF interpretation of the existing pillar averages (1–5). */
export function scoreLevelForPillar(score: number): ScoreLevel {
  if (score <= 2.2) return 'low';
  if (score <= 3.6) return 'medium';
  return 'high';
}
