import { useState } from 'react';
import { Check, Coins, Home, RotateCcw, Trophy, X } from 'lucide-react';
import type {
  AnswerReviewItem,
  GameEndReason,
  LocaleCode,
  PlayerSummary,
  ScoreBreakdown,
} from '../shared/types.ts';
import { UI_STRINGS } from '../data/locales.ts';
import { formatTimeClock } from '../utils/textMatch.ts';

interface ResultsViewProps {
  locale: LocaleCode;
  endReason: GameEndReason;
  breakdown: ScoreBreakdown;
  walletPoints: number;
  timeUsedSeconds: number;
  reviewItems: AnswerReviewItem[];
  onPlayAgain: () => void;
  onBackToMenu: () => void;
  onOpenStore: () => void;
  canRestart?: boolean;
  leaderboard?: PlayerSummary[];
  yourPlayerId?: string;
}

export function ResultsView({
  locale,
  endReason,
  breakdown,
  walletPoints,
  timeUsedSeconds,
  reviewItems,
  onPlayAgain,
  onBackToMenu,
  onOpenStore,
  canRestart = true,
  leaderboard,
  yourPlayerId,
}: ResultsViewProps) {
  const t = UI_STRINGS[locale];
  const [filter, setFilter] = useState<'all' | 'correct' | 'wrong'>('all');

  const correctCount = reviewItems.filter((i) => i.status === 'correct').length;
  const wrongCount = reviewItems.filter((i) => i.status === 'wrong').length;
  const totalCount = reviewItems.length;
  const accuracy = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

  const headingText =
    endReason === 'all_correct'
      ? t.gameOverAllCorrect
      : endReason === 'all_answered'
        ? t.gameOverAllAnswered
        : endReason === 'timeout'
          ? t.gameOverTimeout
          : t.gameOverManual;

  const filtered = reviewItems.filter((item) => {
    if (filter === 'correct') return item.status === 'correct';
    if (filter === 'wrong') return item.status !== 'correct';
    return true;
  });

  const sortedBoard = leaderboard
    ? [...leaderboard].sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
        return (a.finishedAtMs ?? Infinity) - (b.finishedAtMs ?? Infinity);
      })
    : null;

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 sm:px-8 sm:py-12 space-y-8">
      {/* Top Score Summary Card */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
          <div>
            <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {t.finalScore}
            </div>
            <h1 className="mt-1 font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
              {headingText}
            </h1>
            <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                {correctCount} {t.correctLabel.toLowerCase()}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-semibold text-red-700 dark:text-red-400">
                {wrongCount} {t.wrongLabel.toLowerCase()}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {t.accuracyLabel}: <strong className="text-slate-900 dark:text-slate-100">{accuracy}%</strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {t.timeUsedLabel}:{' '}
                <strong className="font-mono text-slate-900 dark:text-slate-100">
                  {formatTimeClock(timeUsedSeconds)}
                </strong>
              </span>
            </div>
          </div>

          <div className="md:text-right shrink-0">
            <div className="font-mono text-5xl sm:text-6xl font-bold tracking-tight text-blue-700 dark:text-blue-400 tabular-nums leading-none">
              {breakdown.total.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Score Breakdown line */}
        <div className="mt-6 pt-6 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.basePointsLabel}</div>
            <div className="mt-0.5 font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              +{breakdown.basePoints}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.streakBonusLabel}</div>
            <div className="mt-0.5 font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              +{breakdown.streakBonus}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.timeBonusLabel}</div>
            <div className="mt-0.5 font-mono font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              +{breakdown.timeBonus}
            </div>
          </div>
          <div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{t.perfectBonusLabel}</div>
            <div className="mt-0.5 font-mono font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              +{breakdown.perfectBonus}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            {canRestart && (
              <button
                type="button"
                onClick={onPlayAgain}
                className="inline-flex items-center gap-2 rounded-xl bg-blue-700 dark:bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
                {t.playAgain}
              </button>
            )}
            <button
              type="button"
              onClick={onBackToMenu}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
            >
              <Home className="h-4 w-4" />
              {t.backToMenu}
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenStore}
            className="inline-flex items-center gap-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-4 py-2.5 text-sm font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors cursor-pointer tabular-nums"
          >
            <Coins className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <span>{walletPoints.toLocaleString()}</span>
          </button>
        </div>
      </section>

      {/* Online Live Leaderboard */}
      {sortedBoard && sortedBoard.length > 0 && (
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-6 sm:p-8">
          <div className="flex items-center gap-2 mb-4">
            <Trophy className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              {t.leaderboardTitle}
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {sortedBoard.map((p, idx) => {
              const isYou = p.id === yourPlayerId;
              return (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-4 py-3 text-sm"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="font-mono text-xs font-bold text-slate-400 w-5 tabular-nums">
                      #{idx + 1}
                    </span>
                    <span
                      className={`truncate ${
                        isYou
                          ? 'font-bold text-blue-800 dark:text-blue-400'
                          : 'font-semibold text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {p.name}
                    </span>
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      {p.finished ? t.finishedTag : t.playingTag}
                    </span>
                  </div>
                  <div className="flex items-center gap-5 shrink-0 tabular-nums">
                    <span className="text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
                      {p.correctCount} {t.correctLabel.toLowerCase()}
                    </span>
                    <span className="font-mono text-base font-bold text-slate-900 dark:text-slate-100 w-16 text-right">
                      {p.score.toLocaleString()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Full A-Z Answer Review Table */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
            {t.answersReviewTitle}
          </h2>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
            {(
              [
                ['all', t.filterAll],
                ['correct', t.filterCorrect],
                ['wrong', t.filterWrong],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  filter === id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {filtered.map((item) => {
            const isCorrect = item.status === 'correct';
            const isWrong = item.status === 'wrong';

            return (
              <div
                key={`${item.letter}-${item.index}`}
                className="flex flex-col sm:flex-row sm:items-center gap-3 py-3.5"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <span
                    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full font-display text-sm font-bold ${
                      isCorrect
                        ? 'bg-emerald-600 text-white'
                        : isWrong
                          ? 'bg-red-600 text-white'
                          : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {item.letter}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm text-slate-800 dark:text-slate-200 leading-snug">
                      {item.clue}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {t.categories[item.category]}
                    </div>
                  </div>
                </div>

                <div className="sm:text-right pl-12 sm:pl-0 shrink-0">
                  <div className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 dark:text-slate-100">
                    {isCorrect && <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />}
                    {isWrong && <X className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />}
                    <span>{item.correctAnswer}</span>
                  </div>
                  {!isCorrect && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {t.yourAnswerLabel}:{' '}
                      <span className={isWrong ? 'text-red-700 dark:text-red-400 font-medium' : 'text-slate-400'}>
                        {item.userAnswer || t.unansweredLabel}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
