import { Coins, Play, Users } from 'lucide-react';
import type { CategoryId, LocaleCode } from '../shared/types.ts';
import {
  ALL_CATEGORIES,
  LOCALES,
  LOCALE_LIST,
  TIMER_PRESETS,
  UI_STRINGS,
} from '../data/locales.ts';
import { PWAInstallButton } from './PWAInstallButton.tsx';
import { STORE_STRINGS } from './StoreView.tsx';

interface SetupViewProps {
  locale: LocaleCode;
  category: CategoryId;
  durationSeconds: number;
  bestScore: number | null;
  walletPoints: number;
  onLocaleChange: (locale: LocaleCode) => void;
  onCategoryChange: (cat: CategoryId) => void;
  onDurationChange: (seconds: number) => void;
  onStartSolo: () => void;
  onOpenOnline: () => void;
  onOpenStore: () => void;
}

export function SetupView({
  locale,
  category,
  durationSeconds,
  bestScore,
  walletPoints,
  onLocaleChange,
  onCategoryChange,
  onDurationChange,
  onStartSolo,
  onOpenOnline,
  onOpenStore,
}: SetupViewProps) {
  const t = UI_STRINGS[locale];
  const storeT = STORE_STRINGS[locale];
  const currentLocale = LOCALES[locale];

  const mins = Math.floor(durationSeconds / 60);
  const secs = durationSeconds % 60;

  return (
    <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
        {/* Left column: Hero pitch + alphabet preview + primary CTAs */}
        <section className="lg:col-span-5 flex flex-col justify-between">
          <div>
            <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.06] text-balance">
              {t.heroTitle}
            </h1>
            <p className="mt-4 text-base sm:text-[17px] leading-relaxed text-slate-600 dark:text-slate-400 max-w-md">
              {t.heroSubtitle}
            </p>

            {/* Unboxed summary metadata */}
            <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
              <span>{currentLocale.countryName}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{t.alphabetCount(currentLocale.alphabet.length)}</span>
              <span aria-hidden="true">·</span>
              <span>{t.categories[category]}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                {t.minutesLabel(mins, secs)}
              </span>
            </div>

            {/* Clean alphabet strip preview */}
            <div className="mt-6 pt-6 border-t border-slate-200/80 dark:border-slate-800">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-3">
                {currentLocale.languageName} · {t.alphabetCount(currentLocale.alphabet.length)}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {currentLocale.alphabet.map((ch) => {
                  const isSpecialContains = currentLocale.containsLetters.includes(ch);
                  return (
                    <span
                      key={ch}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-md font-display text-sm font-bold ${
                        isSpecialContains
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700'
                      }`}
                      title={
                        isSpecialContains ? t.containsLetter(ch) : t.startsWith(ch)
                      }
                    >
                      {ch}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* Primary & Secondary CTAs */}
            <div className="mt-8 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={onStartSolo}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 dark:bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm hover:bg-blue-800 dark:hover:bg-blue-500 active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                <Play className="h-4 w-4 fill-current" />
                {t.startSolo}
              </button>
              <button
                type="button"
                onClick={onOpenOnline}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 py-3.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 active:scale-[0.99] transition-all whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                <Users className="h-4 w-4 text-slate-600 dark:text-slate-300" />
                {t.playOnline}
              </button>
            </div>

            {/* Quiet personal best + wallet link + install button */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500 dark:text-slate-400">
                <span>
                  {t.bestScoreLabel}:{' '}
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    {bestScore !== null ? bestScore.toLocaleString() : t.noBestYet}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={onOpenStore}
                  className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer tabular-nums"
                >
                  <Coins className="h-3.5 w-3.5" />
                  <span>{walletPoints.toLocaleString()}</span>
                  <span className="font-sans font-semibold">{storeT.navLabel}</span>
                </button>
              </div>
              <PWAInstallButton locale={locale} />
            </div>
          </div>
        </section>

        {/* Right column: Clean configuration panel */}
        <section className="lg:col-span-7 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-6 sm:p-8 space-y-7">
          {/* Country / Alphabet selector */}
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              {t.countryLabel}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {LOCALE_LIST.map((item) => {
                const selected = item.code === locale;
                return (
                  <button
                    key={item.code}
                    type="button"
                    onClick={() => onLocaleChange(item.code)}
                    className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left text-sm cursor-pointer transition-colors ${
                      selected
                        ? 'border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-semibold'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="truncate">{item.languageName}</span>
                    <span className="ml-2 shrink-0 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {item.alphabet.length}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-slate-100 dark:border-slate-800" />

          {/* 10 categories + 1 mixed mode */}
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              {t.categoryLabel}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {ALL_CATEGORIES.map((catId) => {
                const selected = catId === category;
                const isMixed = catId === 'mixed';
                return (
                  <button
                    key={catId}
                    type="button"
                    onClick={() => onCategoryChange(catId)}
                    className={`rounded-lg border px-3.5 py-2.5 text-left text-sm cursor-pointer transition-colors whitespace-nowrap truncate ${
                      selected
                        ? 'border-blue-700 dark:border-blue-500 bg-blue-700 dark:bg-blue-600 text-white font-semibold'
                        : isMixed
                          ? 'border-slate-300 dark:border-slate-600 bg-slate-100/90 dark:bg-slate-800 text-slate-900 dark:text-slate-100 font-medium hover:bg-slate-200/70 dark:hover:bg-slate-700'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                    }`}
                  >
                    {t.categories[catId]}
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-slate-100 dark:border-slate-800" />

          {/* Configurable timer */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.timerLabel}
              </h2>
              <span className="font-mono text-sm font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                {t.minutesLabel(mins, secs)}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {TIMER_PRESETS.map((preset) => {
                const selected = preset === durationSeconds;
                const pm = Math.floor(preset / 60);
                const ps = preset % 60;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onDurationChange(preset)}
                    className={`rounded-lg border px-3.5 py-2 text-sm font-mono tabular-nums cursor-pointer transition-colors whitespace-nowrap ${
                      selected
                        ? 'border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {t.minutesLabel(pm, ps)}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center gap-4">
              <label htmlFor="custom-timer" className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {t.customTimer}
              </label>
              <input
                id="custom-timer"
                type="range"
                min={30}
                max={600}
                step={15}
                value={durationSeconds}
                onChange={(e) => onDurationChange(Number(e.target.value))}
                className="flex-1 accent-blue-700 dark:accent-blue-500 cursor-pointer"
              />
              <span className="font-mono text-xs text-slate-600 dark:text-slate-400 tabular-nums w-14 text-right">
                {t.secondsShort(durationSeconds)}
              </span>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
