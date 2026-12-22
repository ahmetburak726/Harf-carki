import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eye,
  Flag,
  Lightbulb,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  CategoryId,
  LetterStatus,
  LocaleCode,
  PlayerInventory,
  PlayerSummary,
  PublicClue,
} from '../shared/types.ts';
import { UI_STRINGS } from '../data/locales.ts';
import { AlphabetWheel } from './AlphabetWheel.tsx';

export interface FeedbackNotice {
  id: number;
  kind: 'correct' | 'wrong' | 'passed' | 'info';
  message: string;
}

const REVEAL_LABEL: Record<LocaleCode, string> = {
  tr: 'Cevabı göster',
  en: 'Reveal',
  de: 'Zeigen',
  es: 'Ver',
  fr: 'Voir',
  it: 'Mostra',
};

const REVEALED_PREFIX: Record<LocaleCode, string> = {
  tr: 'Doğru cevap',
  en: 'Answer',
  de: 'Lösung',
  es: 'Respuesta',
  fr: 'Réponse',
  it: 'Risposta',
};

interface GameViewProps {
  locale: LocaleCode;
  category: CategoryId;
  clues: PublicClue[];
  statuses: LetterStatus[];
  activeIndex: number;
  timeLeft: number;
  totalDuration: number;
  passLeft: number;
  hintLeft: number;
  inventory: PlayerInventory;
  activeHint: { pattern: string; extra: string } | null;
  revealedAnswer: string | null;
  score: number;
  streak: number;
  feedback: FeedbackNotice | null;
  muted: boolean;
  onToggleMute: () => void;
  onSubmit: (answer: string) => void;
  onPass: () => void;
  onHint: () => void;
  onReveal: () => void;
  onFinishEarly: () => void;
  rivals?: PlayerSummary[];
  yourPlayerId?: string;
}

export function GameView({
  locale,
  category,
  clues,
  statuses,
  activeIndex,
  timeLeft,
  totalDuration,
  passLeft,
  hintLeft,
  inventory,
  activeHint,
  revealedAnswer,
  score,
  streak,
  feedback,
  muted,
  onToggleMute,
  onSubmit,
  onPass,
  onHint,
  onReveal,
  onFinishEarly,
  rivals,
  yourPlayerId,
}: GameViewProps) {
  const t = UI_STRINGS[locale];
  const [answer, setAnswer] = useState('');
  const [confirmEnd, setConfirmEnd] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const activeClue = clues[activeIndex];
  const letters = clues.map((c) => c.letter);

  const correctCount = statuses.filter((s) => s === 'correct').length;
  const wrongCount = statuses.filter((s) => s === 'wrong').length;
  const remainingCount = statuses.filter((s) => s === 'pending' || s === 'passed').length;

  // Automatically pre-fill the starting letter inside the answer box so players never look up
  useEffect(() => {
    if (!activeClue) return;
    const starter = activeClue.matchMode === 'starts' ? activeClue.letter : '';
    setAnswer(starter);

    const frame = requestAnimationFrame(() => {
      const el = inputRef.current;
      if (!el) return;
      el.focus();
      const pos = starter.length;
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        // Ignore selection errors on unsupported inputs
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [activeIndex, activeClue?.letter, activeClue?.matchMode]);

  // If the player uses "Reveal Answer", auto-fill it into the input for quick confirmation
  useEffect(() => {
    if (!revealedAnswer) return;
    setAnswer(revealedAnswer);
    inputRef.current?.focus();
  }, [revealedAnswer]);

  function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = answer.trim();
    if (!trimmed) return;
    // Guard against accidentally submitting only the pre-filled single starter letter
    if (
      activeClue &&
      activeClue.matchMode === 'starts' &&
      trimmed.length === activeClue.letter.length &&
      trimmed.toLowerCase() === activeClue.letter.toLowerCase()
    ) {
      return;
    }
    onSubmit(trimmed);
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Tab') {
      e.preventDefault();
      if (passLeft + inventory.extraPasses > 0 && remainingCount > 1) {
        onPass();
      }
    }
  }

  if (!activeClue) return null;

  const totalPassAvailable = passLeft + inventory.extraPasses;
  const totalHintAvailable = hintLeft + inventory.extraHints;
  const canPass = totalPassAvailable > 0 && remainingCount > 1;
  const canHint = totalHintAvailable > 0 && !activeHint && !revealedAnswer;
  const canReveal = inventory.reveals > 0 && !revealedAnswer;

  const passDisplay =
    inventory.extraPasses > 0 ? `${passLeft}+${inventory.extraPasses}` : `${passLeft}`;
  const hintDisplay =
    inventory.extraHints > 0 ? `${hintLeft}+${inventory.extraHints}` : `${hintLeft}`;

  return (
    <main className="mx-auto max-w-6xl px-5 py-6 sm:px-8 sm:py-8">
      {/* Compact game HUD strip — clean unboxed typography */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
          <span className="font-semibold text-slate-900 dark:text-slate-100">{t.categories[category]}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            {t.questionProgress(correctCount + wrongCount + 1, clues.length)}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-semibold tabular-nums">
            <Check className="h-3.5 w-3.5" />
            {correctCount}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5 text-red-700 dark:text-red-400 font-semibold tabular-nums">
            <X className="h-3.5 w-3.5" />
            {wrongCount}
          </span>
        </div>

        <div className="flex items-center gap-5">
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.scoreLabel}</span>
            <span className="font-mono text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums">
              {score.toLocaleString()}
            </span>
          </div>
          {streak >= 2 && (
            <div className="flex items-baseline gap-1.5 text-emerald-700 dark:text-emerald-400">
              <span className="text-xs font-medium">{t.streakLabel}</span>
              <span className="font-mono text-sm font-bold tabular-nums">×{streak}</span>
            </div>
          )}
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? t.soundOff : t.soundOn}
            className="rounded-lg p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Main split arena: Left Wheel, Right Clue & Controls */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
        <div className="lg:col-span-6">
          <AlphabetWheel
            letters={letters}
            statuses={statuses}
            activeIndex={activeIndex}
            matchMode={activeClue.matchMode}
            timeLeft={timeLeft}
            totalDuration={totalDuration}
            startsWithLabel={t.startsWith}
            containsLetterLabel={t.containsLetter}
            correctCount={correctCount}
            wrongCount={wrongCount}
            remainingCount={remainingCount}
            correctLabel={t.correctLabel}
            wrongLabel={t.wrongLabel}
            remainingLabel={t.remainingLabel}
          />
        </div>

        <div className="lg:col-span-6 flex flex-col justify-center">
          {/* Instant non-blocking feedback notice */}
          <div className="min-h-[32px] mb-2">
            {feedback && (
              <div
                key={feedback.id}
                className={`animate-pop-in inline-flex items-center gap-2 text-sm font-semibold ${
                  feedback.kind === 'correct'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : feedback.kind === 'wrong'
                      ? 'text-red-700 dark:text-red-400'
                      : feedback.kind === 'passed'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                {feedback.kind === 'correct' && <Check className="h-4 w-4" />}
                {feedback.kind === 'wrong' && <X className="h-4 w-4" />}
                {feedback.kind === 'passed' && <SkipForward className="h-4 w-4" />}
                <span>{feedback.message}</span>
              </div>
            )}
          </div>

          {/* Clue panel */}
          <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-6 sm:p-8">
            <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 mb-3">
              <span>
                {activeClue.matchMode === 'contains'
                  ? t.containsLetter(activeClue.letter)
                  : t.startsWith(activeClue.letter)}
                {' · '}
                {t.categories[activeClue.category]}
              </span>
              <span className="font-mono tabular-nums">{activeClue.length}</span>
            </div>

            <p className="font-display text-2xl sm:text-[28px] font-bold leading-snug text-slate-900 dark:text-slate-100 min-h-[76px]">
              {activeClue.clue}
            </p>

            {/* Revealed hint pattern */}
            {activeHint && !revealedAnswer && (
              <div className="animate-pop-in mt-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
                  <Lightbulb className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="text-xs font-semibold">{t.hintRevealedPrefix}:</span>
                </div>
                <span className="font-mono text-lg font-bold tracking-widest text-amber-950 dark:text-amber-100">
                  {activeHint.pattern}
                </span>
              </div>
            )}

            {/* Revealed full answer banner */}
            {revealedAnswer && (
              <div className="animate-pop-in mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-200">
                  <Eye className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="text-xs font-semibold">{REVEALED_PREFIX[locale]}:</span>
                </div>
                <span className="font-display text-lg font-extrabold text-emerald-950 dark:text-emerald-100">
                  {revealedAnswer}
                </span>
              </div>
            )}

            {/* Answer input with automatic starting letter */}
            <form onSubmit={handleFormSubmit} className="mt-6 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <input
                    ref={inputRef}
                    type="text"
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    onKeyDown={handleKeyDown}
                    placeholder={
                      activeClue.matchMode === 'contains'
                        ? t.containsLetter(activeClue.letter)
                        : t.answerPlaceholder
                    }
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/80 px-4 py-3.5 text-base font-semibold text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-700 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/50 transition-colors"
                  />
                  {activeClue.matchMode === 'contains' && (
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-display text-xs font-bold text-amber-700 dark:text-amber-300">
                      {activeClue.letter}
                    </span>
                  )}
                </div>
                <button
                  type="submit"
                  className="rounded-xl bg-blue-700 dark:bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white hover:bg-blue-800 dark:hover:bg-blue-500 active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  {t.submitBtn}
                </button>
              </div>

              {/* Action row: Free+Extra Passes, Free+Extra Hints, Reveal Answer, Finish Early */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={!canPass}
                    onClick={onPass}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-amber-50 dark:hover:bg-amber-950/50 hover:border-amber-300 dark:hover:border-amber-700 hover:text-amber-900 dark:hover:text-amber-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <SkipForward className="h-4 w-4" />
                    <span>{t.passedLabel} ({passDisplay})</span>
                  </button>

                  <button
                    type="button"
                    disabled={!canHint}
                    onClick={onHint}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-blue-50 dark:hover:bg-blue-950/50 hover:border-blue-300 dark:hover:border-blue-700 hover:text-blue-900 dark:hover:text-blue-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Lightbulb className="h-4 w-4" />
                    <span>{t.hintRevealedPrefix} ({hintDisplay})</span>
                  </button>

                  <button
                    type="button"
                    disabled={!canReveal}
                    onClick={onReveal}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:border-emerald-300 dark:hover:border-emerald-700 hover:text-emerald-900 dark:hover:text-emerald-200 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Eye className="h-4 w-4" />
                    <span>{REVEAL_LABEL[locale]} ({inventory.reveals})</span>
                  </button>
                </div>

                {!confirmEnd ? (
                  <button
                    type="button"
                    onClick={() => setConfirmEnd(true)}
                    className="inline-flex items-center gap-1.5 px-2 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Flag className="h-3.5 w-3.5" />
                    {t.finishEarly}
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={onFinishEarly}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer whitespace-nowrap"
                    >
                      {t.confirmFinish}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmEnd(false)}
                      className="px-2 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer whitespace-nowrap"
                    >
                      {t.cancel}
                    </button>
                  </div>
                )}
              </div>
            </form>
          </div>

          {/* Live Online Rivals strip */}
          {rivals && rivals.length > 1 && (
            <div className="mt-6">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                {t.liveRivals}
              </div>
              <div className="space-y-2">
                {[...rivals]
                  .sort((a, b) => b.score - a.score)
                  .map((p) => {
                    const isYou = p.id === yourPlayerId;
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-3 py-1.5 border-b border-slate-200/70 dark:border-slate-800 last:border-b-0"
                      >
                        <div className="min-w-0 flex items-center gap-2">
                          <span
                            className={`truncate text-sm ${
                              isYou
                                ? 'font-bold text-blue-800 dark:text-blue-400'
                                : 'font-medium text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            {p.name}
                          </span>
                          {p.finished && (
                            <span className="text-xs text-slate-400">{t.finishedTag}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <div className="hidden sm:flex items-center gap-[2px]">
                            {p.statuses.map((st, idx) => (
                              <span
                                key={idx}
                                className={`h-2.5 w-1.5 rounded-[2px] ${
                                  st === 'correct'
                                    ? 'bg-emerald-600'
                                    : st === 'wrong'
                                      ? 'bg-red-500'
                                      : st === 'passed'
                                        ? 'bg-amber-400'
                                        : 'bg-slate-200 dark:bg-slate-700'
                                }`}
                              />
                            ))}
                          </div>
                          <span className="font-mono text-xs font-bold text-slate-900 dark:text-slate-100 tabular-nums w-12 text-right">
                            {p.score}
                          </span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
