import { Play } from 'lucide-react';
import type { LocaleCode } from '../shared/types.ts';
import { UI_STRINGS } from '../data/locales.ts';

interface RulesViewProps {
  locale: LocaleCode;
  onStartPlay: () => void;
}

export function RulesView({ locale, onStartPlay }: RulesViewProps) {
  const t = UI_STRINGS[locale];

  return (
    <main className="mx-auto max-w-3xl px-5 py-10 sm:px-8 sm:py-14">
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-6 sm:p-10">
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          {t.rulesTitle}
        </h1>

        <ol className="mt-8 divide-y divide-slate-100 dark:divide-slate-800">
          {t.rulesItems.map((rule, i) => (
            <li key={rule.title} className="flex gap-5 py-5 first:pt-0 last:pb-0">
              <span className="font-mono text-sm font-bold text-blue-700 dark:text-blue-400 tabular-nums shrink-0 mt-0.5">
                0{i + 1}
              </span>
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                  {rule.title}
                </h2>
                <p className="mt-1 text-sm sm:text-[15px] leading-relaxed text-slate-600 dark:text-slate-400">
                  {rule.body}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={onStartPlay}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-700 dark:bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" />
            {t.startSolo}
          </button>
        </div>
      </div>
    </main>
  );
}
