import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Globe, Moon, Sun } from 'lucide-react';
import type { LocaleCode, ThemeMode } from '../shared/types.ts';
import { LOCALES, LOCALE_LIST, UI_STRINGS } from '../data/locales.ts';
import { STORE_STRINGS } from './StoreView.tsx';

export type NavTab = 'play' | 'online' | 'store' | 'rules';

interface HeaderProps {
  locale: LocaleCode;
  onLocaleChange: (locale: LocaleCode) => void;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  disabledLocaleSwitch?: boolean;
}

export function Header({
  locale,
  onLocaleChange,
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  disabledLocaleSwitch = false,
}: HeaderProps) {
  const t = UI_STRINGS[locale];
  const storeNav = STORE_STRINGS[locale].navLabel;
  const current = LOCALES[locale];
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <header className="w-full border-b border-slate-200/80 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 backdrop-blur-sm">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 sm:gap-8 px-4 py-3.5 sm:px-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectTab('play')}
          className="font-display text-lg sm:text-xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer hover:text-blue-700 dark:hover:text-blue-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 rounded"
        >
          {t.appName}
        </button>

        {/* Zone 2: Concise single-line text navigation */}
        <nav className="flex items-center gap-4 sm:gap-7 text-xs sm:text-sm font-medium overflow-x-auto">
          {(
            [
              ['play', t.navPlay],
              ['online', t.navOnline],
              ['store', storeNav],
              ['rules', t.navRules],
            ] as const
          ).map(([id, label]) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
                  active
                    ? 'text-blue-700 dark:text-blue-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {label}
                {active && (
                  <span className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-blue-700 dark:bg-blue-400 rounded-full" />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Theme switch + Country / Alphabet selector */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Açık tema' : 'Koyu tema'}
            title={theme === 'dark' ? 'Açık tema' : 'Koyu tema'}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer shrink-0"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-amber-400" />
            ) : (
              <Moon className="h-4 w-4 text-slate-600" />
            )}
          </button>

          <div className="relative shrink-0" ref={menuRef}>
            <button
              type="button"
              disabled={disabledLocaleSwitch}
              onClick={() => setOpen((v) => !v)}
              className="flex h-9 items-center gap-1.5 sm:gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 sm:px-3 text-sm font-medium text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer hover:border-slate-300 dark:hover:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              aria-expanded={open}
              aria-haspopup="listbox"
            >
              <Globe className="h-4 w-4 text-slate-500 dark:text-slate-400" />
              <span>{current.shortLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
            </button>

            {open && (
              <div
                role="listbox"
                className="animate-pop-in absolute right-0 top-full z-40 mt-2 w-60 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1.5 shadow-lg shadow-slate-900/10"
              >
                {LOCALE_LIST.map((item) => {
                  const selected = item.code === locale;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => {
                        onLocaleChange(item.code);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm cursor-pointer transition-colors ${
                        selected
                          ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 font-semibold'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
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
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
