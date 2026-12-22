import type { LetterStatus, MatchMode } from '../shared/types.ts';
import { formatTimeClock } from '../utils/textMatch.ts';

interface AlphabetWheelProps {
  letters: string[];
  statuses: LetterStatus[];
  activeIndex: number;
  matchMode: MatchMode;
  timeLeft: number;
  totalDuration: number;
  startsWithLabel: (letter: string) => string;
  containsLetterLabel: (letter: string) => string;
  correctCount: number;
  wrongCount: number;
  remainingCount: number;
  correctLabel: string;
  wrongLabel: string;
  remainingLabel: string;
}

export function AlphabetWheel({
  letters,
  statuses,
  activeIndex,
  matchMode,
  timeLeft,
  totalDuration,
  startsWithLabel,
  containsLetterLabel,
  correctCount,
  wrongCount,
  remainingCount,
  correctLabel,
  wrongLabel,
  remainingLabel,
}: AlphabetWheelProps) {
  const count = letters.length;
  const activeLetter = letters[activeIndex] ?? '';
  const radiusPercent = count >= 28 ? 44.5 : 43;
  const progressRatio = totalDuration > 0 ? Math.max(0, Math.min(1, timeLeft / totalDuration)) : 0;
  const lowTime = timeLeft <= 15 && timeLeft > 0;
  const ringRadius = 46;
  const circumference = 2 * Math.PI * ringRadius;
  const dashOffset = circumference * (1 - progressRatio);

  const nodeSizeClass =
    count >= 28
      ? 'h-8 w-8 text-xs sm:h-9 sm:w-9 sm:text-[13px]'
      : count >= 25
        ? 'h-8 w-8 text-xs sm:h-10 sm:w-10 sm:text-sm'
        : 'h-9 w-9 text-sm sm:h-11 sm:w-11 sm:text-[15px]';

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[440px] select-none">
      {/* Subtle geometric guide ring behind letters */}
      <div className="absolute inset-[5.5%] rounded-full border border-dashed border-slate-300/75 dark:border-slate-700/80" />

      {/* Center studio dial with SVG countdown arc */}
      <div className="absolute inset-[21%] flex flex-col items-center justify-center rounded-full bg-white dark:bg-slate-900 shadow-sm border border-slate-200/80 dark:border-slate-800 px-4 text-center">
        <svg
          className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
          viewBox="0 0 100 100"
          aria-hidden="true"
        >
          <circle
            cx="50"
            cy="50"
            r={ringRadius}
            fill="none"
            className="stroke-slate-200 dark:stroke-slate-800"
            strokeWidth="2.5"
          />
          <circle
            cx="50"
            cy="50"
            r={ringRadius}
            fill="none"
            stroke={lowTime ? '#dc2626' : '#2563eb'}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-[stroke-dashoffset] duration-300 ease-linear"
          />
        </svg>

        <div className="relative z-10 flex flex-col items-center">
          <div className="font-display text-6xl sm:text-7xl font-extrabold leading-none text-slate-900 dark:text-slate-100 tracking-tight">
            {activeLetter}
          </div>
          <div className="mt-2 text-xs sm:text-[13px] font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap">
            {matchMode === 'contains'
              ? containsLetterLabel(activeLetter)
              : startsWithLabel(activeLetter)}
          </div>
          <div
            className={`mt-3 font-mono text-2xl sm:text-3xl font-bold tabular-nums leading-none ${
              lowTime ? 'text-red-600 dark:text-red-400' : 'text-slate-900 dark:text-slate-100'
            }`}
          >
            {formatTimeClock(timeLeft)}
          </div>
          <div className="mt-2.5 flex items-center gap-1.5 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
            <span className="font-semibold text-emerald-700 dark:text-emerald-400">{correctCount}</span>
            <span>{correctLabel.toLowerCase()}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-red-700 dark:text-red-400">{wrongCount}</span>
            <span>{wrongLabel.toLowerCase()}</span>
            <span aria-hidden="true">·</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">{remainingCount}</span>
            <span>{remainingLabel.toLowerCase()}</span>
          </div>
        </div>
      </div>

      {/* Circular alphabet nodes positioned clockwise from 12 o'clock */}
      {letters.map((letter, idx) => {
        const angle = (idx / count) * 2 * Math.PI - Math.PI / 2;
        const left = 50 + radiusPercent * Math.cos(angle);
        const top = 50 + radiusPercent * Math.sin(angle);
        const status = statuses[idx];
        const isActive = idx === activeIndex;

        let visualClass =
          'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.05)]';
        let statusText = 'pending';

        if (isActive) {
          visualClass =
            'bg-blue-700 dark:bg-blue-600 text-white border border-blue-800 dark:border-blue-500 shadow-md shadow-blue-900/25 ring-4 ring-blue-200 dark:ring-blue-500/40 scale-115 z-20';
          statusText = 'active';
        } else if (status === 'correct') {
          visualClass =
            'bg-emerald-600 text-white border border-emerald-700 shadow-sm shadow-emerald-900/15';
          statusText = 'correct';
        } else if (status === 'wrong') {
          visualClass =
            'bg-red-600 text-white border border-red-700 shadow-sm shadow-red-900/15';
          statusText = 'wrong';
        } else if (status === 'passed') {
          visualClass =
            'bg-amber-500 text-slate-950 border border-amber-600 shadow-sm shadow-amber-900/10';
          statusText = 'passed';
        }

        return (
          <div
            key={`${letter}-${idx}`}
            style={{
              left: `${left}%`,
              top: `${top}%`,
              transform: isActive ? 'translate(-50%, -50%) scale(1.12)' : 'translate(-50%, -50%)',
            }}
            aria-label={`${letter} (${statusText})`}
            className={`absolute flex items-center justify-center rounded-full font-display font-bold leading-none transition-[transform,background-color,color,border-color] duration-200 ${nodeSizeClass} ${visualClass}`}
          >
            {letter}
          </div>
        );
      })}
    </div>
  );
}
