import type { GameEndReason, ScoreBreakdown } from '../shared/types.ts';

export const POINTS_CORRECT = 100;
export const POINTS_CORRECT_WITH_HINT = 75;
export const MAX_STREAK_BONUS_PER_ANSWER = 50;
export const PERFECT_SWEEP_BONUS = 500;
export const MAX_PASSES = 3;
export const MAX_HINTS = 1;

export function calculateAnswerPoints(hintUsed: boolean, nextStreak: number): {
  base: number;
  streakExtra: number;
  total: number;
} {
  const base = hintUsed ? POINTS_CORRECT_WITH_HINT : POINTS_CORRECT;
  const streakExtra =
    nextStreak >= 2 ? Math.min((nextStreak - 1) * 10, MAX_STREAK_BONUS_PER_ANSWER) : 0;
  return {
    base,
    streakExtra,
    total: base + streakExtra,
  };
}

export function calculateFinalScoreBreakdown(params: {
  basePoints: number;
  streakBonus: number;
  correctCount: number;
  totalLetters: number;
  remainingSeconds: number;
  endReason: GameEndReason;
}): ScoreBreakdown {
  const { basePoints, streakBonus, correctCount, totalLetters, remainingSeconds, endReason } =
    params;

  const accuracy = totalLetters > 0 ? correctCount / totalLetters : 0;
  const qualifiesTimeBonus =
    endReason === 'all_correct' || endReason === 'all_answered';
  const timeBonus = qualifiesTimeBonus
    ? Math.max(0, Math.round(remainingSeconds * 2 * accuracy))
    : 0;
  const perfectBonus = endReason === 'all_correct' ? PERFECT_SWEEP_BONUS : 0;

  return {
    basePoints,
    streakBonus,
    timeBonus,
    perfectBonus,
    total: basePoints + streakBonus + timeBonus + perfectBonus,
  };
}
