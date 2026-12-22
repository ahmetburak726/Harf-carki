import { useState } from 'react';
import { Check, Copy, LogOut, Play, Users } from 'lucide-react';
import type {
  CategoryId,
  LocaleCode,
  RoomSettings,
  RoomSnapshot,
} from '../shared/types.ts';
import {
  ALL_CATEGORIES,
  LOCALES,
  LOCALE_LIST,
  TIMER_PRESETS,
  UI_STRINGS,
} from '../data/locales.ts';

interface OnlineViewProps {
  locale: LocaleCode;
  defaultSettings: RoomSettings;
  room: RoomSnapshot | null;
  playerName: string;
  onPlayerNameChange: (name: string) => void;
  initialJoinCode: string;
  error: string | null;
  onCreateRoom: (name: string, settings: RoomSettings) => void;
  onJoinRoom: (code: string, name: string) => void;
  onUpdateSettings: (settings: RoomSettings) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
}

export function OnlineView({
  locale,
  defaultSettings,
  room,
  playerName,
  onPlayerNameChange,
  initialJoinCode,
  error,
  onCreateRoom,
  onJoinRoom,
  onUpdateSettings,
  onStartMatch,
  onLeaveRoom,
}: OnlineViewProps) {
  const t = UI_STRINGS[room?.settings.locale ?? locale];
  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [localError, setLocalError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!playerName.trim()) {
      setLocalError(t.enterNameError);
      return;
    }
    setLocalError(null);
    onCreateRoom(playerName.trim(), defaultSettings);
  }

  function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!playerName.trim()) {
      setLocalError(t.enterNameError);
      return;
    }
    if (joinCode.trim().length < 4) {
      setLocalError(t.enterCodeError);
      return;
    }
    setLocalError(null);
    onJoinRoom(joinCode.trim().toUpperCase(), playerName.trim());
  }

  async function handleCopyInvite() {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${room.code}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback silently
    }
  }

  if (room && room.phase === 'lobby') {
    const isHost = room.hostId === room.yourPlayerId;
    const roomLocale = LOCALES[room.settings.locale];
    const mins = Math.floor(room.settings.durationSeconds / 60);
    const secs = room.settings.durationSeconds % 60;

    return (
      <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-12">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-6 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-6">
            <div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                {t.roomLabel} · {t.playersCount(room.players.length)}
              </div>
              <div className="mt-1 flex items-center gap-4">
                <h1 className="font-mono text-4xl font-bold tracking-[0.14em] text-slate-900 dark:text-slate-100">
                  {room.code}
                </h1>
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer whitespace-nowrap"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      {t.copied}
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      {t.copyLink}
                    </>
                  )}
                </button>
              </div>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{t.waitingPlayers}</p>
            </div>

            <button
              type="button"
              onClick={onLeaveRoom}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-700 dark:hover:text-red-400 cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5" />
              {t.leaveRoom}
            </button>
          </div>

          <div className="py-6 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              {t.playersCount(room.players.length)}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {room.players.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between rounded-xl bg-slate-50 dark:bg-slate-800/70 px-4 py-3 text-sm"
                >
                  <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {p.name}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0 ml-2">
                    {p.isHost ? t.hostLabel : p.connected ? t.playingTag : t.disconnectedTag}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="py-6 space-y-5">
            {isHost ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                      {t.countryLabel}
                    </label>
                    <select
                      value={room.settings.locale}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          locale: e.target.value as LocaleCode,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-blue-700 focus:outline-none"
                    >
                      {LOCALE_LIST.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.languageName} ({l.alphabet.length})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                      {t.categoryLabel}
                    </label>
                    <select
                      value={room.settings.category}
                      onChange={(e) =>
                        onUpdateSettings({
                          ...room.settings,
                          category: e.target.value as CategoryId,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm font-medium text-slate-900 dark:text-slate-100 focus:border-blue-700 focus:outline-none"
                    >
                      {ALL_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {t.categories[c]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      {t.timerLabel}
                    </span>
                    <span className="font-mono text-xs font-bold text-blue-700 dark:text-blue-400 tabular-nums">
                      {t.minutesLabel(mins, secs)}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {TIMER_PRESETS.map((preset) => {
                      const active = room.settings.durationSeconds === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            onUpdateSettings({
                              ...room.settings,
                              durationSeconds: preset,
                            })
                          }
                          className={`rounded-lg border px-3 py-1.5 text-xs font-mono tabular-nums cursor-pointer ${
                            active
                              ? 'border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-bold'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {t.minutesLabel(Math.floor(preset / 60), preset % 60)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="button"
                    onClick={onStartMatch}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 dark:bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    {t.startMatch}
                  </button>
                </div>
              </>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-700 dark:text-slate-300">
                  <span>{roomLocale.languageName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t.alphabetCount(roomLocale.alphabet.length)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t.categories[room.settings.category]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold tabular-nums">
                    {t.minutesLabel(mins, secs)}
                  </span>
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400">{t.waitingHost}</p>
              </div>
            )}
          </div>
        </div>
      </main>
    );
  }

  const shownError = localError || error;

  return (
    <main className="mx-auto max-w-4xl px-5 py-8 sm:px-8 sm:py-12">
      <div className="mb-8">
        <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
          {t.onlineTitle}
        </h1>
        <p className="mt-2 text-base text-slate-600 dark:text-slate-400 max-w-xl">
          {t.onlineSubtitle}
        </p>
      </div>

      <div className="mb-6 max-w-sm">
        <label htmlFor="player-name" className="block text-sm font-semibold text-slate-800 dark:text-slate-200 mb-2">
          {t.playerNameLabel}
        </label>
        <input
          id="player-name"
          type="text"
          maxLength={20}
          value={playerName}
          onChange={(e) => onPlayerNameChange(e.target.value)}
          placeholder={t.playerNamePlaceholder}
          className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-3 text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/50"
        />
      </div>

      {shownError && (
        <div className="mb-6 rounded-xl border border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-sm font-medium text-red-800 dark:text-red-300">
          {shownError}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        <form
          onSubmit={handleCreate}
          className="flex flex-col justify-between rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-6 sm:p-7"
        >
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              {t.createRoom}
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              {LOCALES[defaultSettings.locale].languageName} ·{' '}
              {t.categories[defaultSettings.category]} ·{' '}
              {t.minutesLabel(
                Math.floor(defaultSettings.durationSeconds / 60),
                defaultSettings.durationSeconds % 60
              )}
            </p>
          </div>
          <button
            type="submit"
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 dark:bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 dark:hover:bg-blue-500 transition-colors cursor-pointer"
          >
            <Users className="h-4 w-4" />
            {t.createRoom}
          </button>
        </form>

        <form
          onSubmit={handleJoin}
          className="flex flex-col justify-between rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-sm p-6 sm:p-7"
        >
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              {t.joinRoom}
            </h2>
            <div className="mt-4">
              <label htmlFor="room-code" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.roomCodeLabel}
              </label>
              <input
                id="room-code"
                type="text"
                maxLength={5}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                placeholder={t.roomCodePlaceholder}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800 px-4 py-3 font-mono text-lg font-bold tracking-[0.18em] uppercase text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 placeholder:tracking-normal placeholder:font-sans placeholder:text-sm focus:border-blue-700 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-800 focus:outline-none focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/50"
              />
            </div>
          </div>
          <button
            type="submit"
            className="mt-6 inline-flex items-center justify-center rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-5 py-3 text-sm font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
          >
            {t.joinRoom}
          </button>
        </form>
      </div>
    </main>
  );
}
