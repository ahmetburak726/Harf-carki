import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AnswerReviewItem,
  CategoryId,
  ClientMessage,
  ClueEntry,
  GameEndReason,
  LetterStatus,
  LocaleCode,
  PlayerInventory,
  PlayerSummary,
  PublicClue,
  RoomSettings,
  RoomSnapshot,
  ScoreBreakdown,
  ServerMessage,
  StoreItemId,
  ThemeMode,
} from './shared/types.ts';
import { detectInitialLocale, UI_STRINGS } from './data/locales.ts';
import { buildAlphabetDeck, toPublicClues } from './data/questionBank.ts';
import { buildHintPattern, isAnswerCorrect } from './utils/textMatch.ts';
import {
  calculateAnswerPoints,
  calculateFinalScoreBreakdown,
  MAX_HINTS,
  MAX_PASSES,
} from './utils/scoring.ts';
import {
  loadInventory,
  loadRecentAnswers,
  loadTheme,
  loadWallet,
  recordRecentAnswers,
  saveInventory,
  saveTheme,
  saveWallet,
  STORE_PRICES,
} from './utils/storage.ts';
import { soundFx } from './utils/sound.ts';
import { Header, type NavTab } from './components/Header.tsx';
import { SetupView } from './components/SetupView.tsx';
import { GameView, type FeedbackNotice } from './components/GameView.tsx';
import { OnlineView } from './components/OnlineView.tsx';
import { ResultsView } from './components/ResultsView.tsx';
import { RulesView } from './components/RulesView.tsx';
import { StoreView } from './components/StoreView.tsx';
import { OfflineIndicator } from './components/OfflineIndicator.tsx';

type ScreenMode =
  | 'setup'
  | 'online'
  | 'store'
  | 'rules'
  | 'playing_solo'
  | 'results_solo'
  | 'playing_online'
  | 'results_online';

const STORAGE_LOCALE = 'harf_carki_locale';
const STORAGE_BEST = 'harf_carki_best';
const STORAGE_NAME = 'harf_carki_name';
const STORAGE_MUTED = 'harf_carki_muted';
const SESSION_ROOM = 'harf_carki_room_session';

function findNextIndex(statuses: LetterStatus[], fromIndex: number): number {
  const len = statuses.length;
  for (let step = 1; step <= len; step++) {
    const idx = (fromIndex + step) % len;
    if (statuses[idx] === 'pending') return idx;
  }
  for (let step = 1; step <= len; step++) {
    const idx = (fromIndex + step) % len;
    if (statuses[idx] === 'passed') return idx;
  }
  return -1;
}

export default function App() {
  const [locale, setLocale] = useState<LocaleCode>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_LOCALE) as LocaleCode | null;
      if (saved && saved in UI_STRINGS) return saved;
    } catch {
      // Ignore storage error
    }
    return detectInitialLocale();
  });

  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [walletPoints, setWalletPoints] = useState<number>(() => loadWallet());
  const [inventory, setInventory] = useState<PlayerInventory>(() => loadInventory());

  const [category, setCategory] = useState<CategoryId>('mixed');
  const [durationSeconds, setDurationSeconds] = useState<number>(180);
  const [muted, setMuted] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_MUTED) === '1';
    } catch {
      return false;
    }
  });
  const [bestScore, setBestScore] = useState<number | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_BEST);
      return raw !== null ? Number(raw) : null;
    } catch {
      return null;
    }
  });
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_NAME) || '';
    } catch {
      return '';
    }
  });

  const [initialJoinCode, setInitialJoinCode] = useState<string>('');
  const [screen, setScreen] = useState<ScreenMode>('setup');
  const [feedback, setFeedback] = useState<FeedbackNotice | null>(null);
  const feedbackIdRef = useRef(0);
  const creditedMatchIdsRef = useRef<Set<string>>(new Set());

  // Sync Tailwind v4 `.dark` class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveTheme(theme);
  }, [theme]);

  const handleToggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const addWalletPoints = useCallback((earned: number, matchKey?: string) => {
    if (earned <= 0) return;
    if (matchKey) {
      if (creditedMatchIdsRef.current.has(matchKey)) return;
      creditedMatchIdsRef.current.add(matchKey);
    }
    setWalletPoints((prev) => {
      const next = prev + Math.floor(earned);
      saveWallet(next);
      return next;
    });
  }, []);

  const handleBuyItem = useCallback(
    (itemId: StoreItemId): boolean => {
      const price = STORE_PRICES[itemId];
      if (walletPoints < price) return false;

      const nextWallet = walletPoints - price;
      setWalletPoints(nextWallet);
      saveWallet(nextWallet);

      setInventory((prev) => {
        const next: PlayerInventory = { ...prev };
        if (itemId === 'extra_hint') next.extraHints += 1;
        else if (itemId === 'extra_pass') next.extraPasses += 1;
        else if (itemId === 'reveal_answer') next.reveals += 1;
        saveInventory(next);
        return next;
      });
      soundFx.correct(mutedRef.current);
      return true;
    },
    [walletPoints]
  );

  const consumeInventory = useCallback((key: keyof PlayerInventory) => {
    setInventory((prev) => {
      if (prev[key] <= 0) return prev;
      const next = { ...prev, [key]: prev[key] - 1 };
      saveInventory(next);
      return next;
    });
  }, []);

  // Solo game state
  const [soloDeck, setSoloDeck] = useState<ClueEntry[]>([]);
  const [soloStatuses, setSoloStatuses] = useState<LetterStatus[]>([]);
  const [soloUserAnswers, setSoloUserAnswers] = useState<string[]>([]);
  const [soloHintUsed, setSoloHintUsed] = useState<boolean[]>([]);
  const [soloEarnedPoints, setSoloEarnedPoints] = useState<number[]>([]);
  const [soloIndex, setSoloIndex] = useState(0);
  const [soloPassLeft, setSoloPassLeft] = useState(MAX_PASSES);
  const [soloHintLeft, setSoloHintLeft] = useState(MAX_HINTS);
  const [soloActiveHint, setSoloActiveHint] = useState<Record<number, { pattern: string; extra: string }>>({});
  const [soloRevealed, setSoloRevealed] = useState<Record<number, string>>({});
  const [soloStreak, setSoloStreak] = useState(0);
  const [soloBasePoints, setSoloBasePoints] = useState(0);
  const [soloStreakBonus, setSoloStreakBonus] = useState(0);
  const [soloTimeLeft, setSoloTimeLeft] = useState(180);
  const [soloEndReason, setSoloEndReason] = useState<GameEndReason>('all_answered');
  const [soloBreakdown, setSoloBreakdown] = useState<ScoreBreakdown>({
    basePoints: 0,
    streakBonus: 0,
    timeBonus: 0,
    perfectBonus: 0,
    total: 0,
  });

  // Online multiplayer state
  const wsRef = useRef<WebSocket | null>(null);
  const pendingSendRef = useRef<ClientMessage[]>([]);
  const [room, setRoom] = useState<RoomSnapshot | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineStatuses, setOnlineStatuses] = useState<LetterStatus[]>([]);
  const [onlineUserAnswers, setOnlineUserAnswers] = useState<string[]>([]);
  const [onlineCorrectAnswers, setOnlineCorrectAnswers] = useState<Record<number, string>>({});
  const [onlineHintUsed, setOnlineHintUsed] = useState<boolean[]>([]);
  const [onlineEarnedPoints, setOnlineEarnedPoints] = useState<number[]>([]);
  const [onlineIndex, setOnlineIndex] = useState(0);
  const [onlinePassLeft, setOnlinePassLeft] = useState(MAX_PASSES);
  const [onlineHintLeft, setOnlineHintLeft] = useState(MAX_HINTS);
  const [onlineActiveHint, setOnlineActiveHint] = useState<Record<number, { pattern: string; extra: string }>>({});
  const [onlineRevealed, setOnlineRevealed] = useState<Record<number, string>>({});
  const [onlineStreak, setOnlineStreak] = useState(0);
  const [onlineScore, setOnlineScore] = useState(0);
  const [onlineBasePoints, setOnlineBasePoints] = useState(0);
  const [onlineStreakBonus, setOnlineStreakBonus] = useState(0);
  const [onlineTimeLeft, setOnlineTimeLeft] = useState(180);
  const [onlineEndReason, setOnlineEndReason] = useState<GameEndReason>('all_answered');
  const [onlineBreakdown, setOnlineBreakdown] = useState<ScoreBreakdown | null>(null);
  const [onlineFinished, setOnlineFinished] = useState(false);

  const localeRef = useRef(locale);
  const mutedRef = useRef(muted);
  localeRef.current = locale;
  mutedRef.current = muted;

  const pushFeedback = useCallback((kind: FeedbackNotice['kind'], message: string) => {
    feedbackIdRef.current += 1;
    setFeedback({ id: feedbackIdRef.current, kind, message });
  }, []);

  const handleLocaleChange = useCallback((next: LocaleCode) => {
    setLocale(next);
    try {
      localStorage.setItem(STORAGE_LOCALE, next);
    } catch {
      // Ignore storage error
    }
  }, []);

  const handlePlayerNameChange = useCallback((next: string) => {
    setPlayerName(next);
    try {
      localStorage.setItem(STORAGE_NAME, next);
    } catch {
      // Ignore storage error
    }
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(STORAGE_MUTED, next ? '1' : '0');
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }, []);

  const saveBestScore = useCallback((score: number) => {
    setBestScore((prev) => {
      if (prev === null || score > prev) {
        try {
          localStorage.setItem(STORAGE_BEST, String(score));
        } catch {
          // Ignore storage error
        }
        return score;
      }
      return prev;
    });
  }, []);

  // --- Solo Game Lifecycle ---
  const startSolo = useCallback(() => {
    const recent = loadRecentAnswers(locale, category);
    const deck = buildAlphabetDeck(locale, category, Date.now(), recent);
    recordRecentAnswers(
      locale,
      category,
      deck.map((d) => d.answer)
    );

    setSoloDeck(deck);
    setSoloStatuses(Array(deck.length).fill('pending'));
    setSoloUserAnswers(Array(deck.length).fill(''));
    setSoloHintUsed(Array(deck.length).fill(false));
    setSoloEarnedPoints(Array(deck.length).fill(0));
    setSoloIndex(0);
    setSoloPassLeft(MAX_PASSES);
    setSoloHintLeft(MAX_HINTS);
    setSoloActiveHint({});
    setSoloRevealed({});
    setSoloStreak(0);
    setSoloBasePoints(0);
    setSoloStreakBonus(0);
    setSoloTimeLeft(durationSeconds);
    setFeedback(null);
    setScreen('playing_solo');
  }, [locale, category, durationSeconds]);

  const finishSolo = useCallback(
    (
      reason: GameEndReason,
      overrideBase?: number,
      overrideStreak?: number,
      overrideStatuses?: LetterStatus[],
      overrideTimeLeft?: number
    ) => {
      const statuses = overrideStatuses ?? soloStatuses;
      const basePts = overrideBase ?? soloBasePoints;
      const streakPts = overrideStreak ?? soloStreakBonus;
      const timeRemaining = overrideTimeLeft ?? soloTimeLeft;
      const correctCount = statuses.filter((s) => s === 'correct').length;

      const breakdown = calculateFinalScoreBreakdown({
        basePoints: basePts,
        streakBonus: streakPts,
        correctCount,
        totalLetters: soloDeck.length,
        remainingSeconds: timeRemaining,
        endReason: reason,
      });

      setSoloEndReason(reason);
      setSoloBreakdown(breakdown);
      saveBestScore(breakdown.total);
      addWalletPoints(breakdown.total);
      setScreen('results_solo');

      if (reason === 'all_correct') {
        soundFx.victory(mutedRef.current);
      } else {
        soundFx.gameOver(mutedRef.current);
      }
    },
    [soloStatuses, soloBasePoints, soloStreakBonus, soloTimeLeft, soloDeck.length, saveBestScore, addWalletPoints]
  );

  // Solo countdown timer
  useEffect(() => {
    if (screen !== 'playing_solo') return;
    const id = window.setInterval(() => {
      setSoloTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          return 0;
        }
        if (prev <= 11) {
          soundFx.tick(mutedRef.current);
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen]);

  useEffect(() => {
    if (screen === 'playing_solo' && soloTimeLeft === 0) {
      finishSolo('timeout', undefined, undefined, undefined, 0);
    }
  }, [screen, soloTimeLeft, finishSolo]);

  const handleSoloSubmit = useCallback(
    (rawAnswer: string) => {
      const clue = soloDeck[soloIndex];
      if (!clue) return;
      const t = UI_STRINGS[locale];
      const correct = isAnswerCorrect(rawAnswer, clue, locale);
      const hintUsed =
        soloHintUsed[soloIndex] ||
        Boolean(soloActiveHint[soloIndex]) ||
        Boolean(soloRevealed[soloIndex]);

      const nextStatuses = [...soloStatuses];
      nextStatuses[soloIndex] = correct ? 'correct' : 'wrong';
      const nextAnswers = [...soloUserAnswers];
      nextAnswers[soloIndex] = rawAnswer;
      const nextEarned = [...soloEarnedPoints];

      let nextBase = soloBasePoints;
      let nextStreakBonus = soloStreakBonus;
      let nextStreak = soloStreak;

      if (correct) {
        nextStreak += 1;
        const pts = calculateAnswerPoints(hintUsed, nextStreak);
        nextBase += pts.base;
        nextStreakBonus += pts.streakExtra;
        nextEarned[soloIndex] = pts.total;
        soundFx.correct(mutedRef.current);
        pushFeedback('correct', t.correctFeedback(pts.total));
      } else {
        nextStreak = 0;
        nextEarned[soloIndex] = 0;
        soundFx.wrong(mutedRef.current);
        pushFeedback('wrong', t.wrongFeedback(clue.answer));
      }

      setSoloStatuses(nextStatuses);
      setSoloUserAnswers(nextAnswers);
      setSoloEarnedPoints(nextEarned);
      setSoloStreak(nextStreak);
      setSoloBasePoints(nextBase);
      setSoloStreakBonus(nextStreakBonus);

      const nextIdx = findNextIndex(nextStatuses, soloIndex);
      if (nextIdx === -1) {
        const allCorrect = nextStatuses.every((s) => s === 'correct');
        finishSolo(
          allCorrect ? 'all_correct' : 'all_answered',
          nextBase,
          nextStreakBonus,
          nextStatuses,
          soloTimeLeft
        );
      } else {
        setSoloIndex(nextIdx);
      }
    },
    [
      soloDeck,
      soloIndex,
      locale,
      soloHintUsed,
      soloActiveHint,
      soloRevealed,
      soloStatuses,
      soloUserAnswers,
      soloEarnedPoints,
      soloBasePoints,
      soloStreakBonus,
      soloStreak,
      soloTimeLeft,
      pushFeedback,
      finishSolo,
    ]
  );

  const handleSoloPass = useCallback(() => {
    const t = UI_STRINGS[locale];
    const remaining = soloStatuses.filter((s) => s === 'pending' || s === 'passed').length;
    if (remaining <= 1) {
      pushFeedback('info', t.lastLetterNoPass);
      return;
    }

    if (soloPassLeft > 0) {
      setSoloPassLeft((p) => p - 1);
    } else if (inventory.extraPasses > 0) {
      consumeInventory('extraPasses');
    } else {
      return;
    }

    const nextStatuses = [...soloStatuses];
    nextStatuses[soloIndex] = 'passed';
    setSoloStatuses(nextStatuses);
    soundFx.pass(mutedRef.current);
    pushFeedback('passed', t.passedFeedback);

    const nextIdx = findNextIndex(nextStatuses, soloIndex);
    if (nextIdx !== -1) setSoloIndex(nextIdx);
  }, [locale, soloStatuses, soloPassLeft, inventory.extraPasses, consumeInventory, soloIndex, pushFeedback]);

  const handleSoloHint = useCallback(() => {
    if (soloActiveHint[soloIndex] || soloRevealed[soloIndex]) return;
    const clue = soloDeck[soloIndex];
    if (!clue) return;

    if (soloHintLeft > 0) {
      setSoloHintLeft((h) => h - 1);
    } else if (inventory.extraHints > 0) {
      consumeInventory('extraHints');
    } else {
      return;
    }

    const pattern = buildHintPattern(clue.answer, locale);
    setSoloActiveHint((prev) => ({
      ...prev,
      [soloIndex]: { pattern, extra: `${clue.answer.trim().length}` },
    }));
    setSoloHintUsed((prev) => {
      const next = [...prev];
      next[soloIndex] = true;
      return next;
    });
    soundFx.hint(mutedRef.current);
  }, [soloHintLeft, inventory.extraHints, consumeInventory, soloActiveHint, soloRevealed, soloIndex, soloDeck, locale]);

  const handleSoloReveal = useCallback(() => {
    if (inventory.reveals <= 0 || soloRevealed[soloIndex]) return;
    const clue = soloDeck[soloIndex];
    if (!clue) return;

    consumeInventory('reveals');
    setSoloRevealed((prev) => ({ ...prev, [soloIndex]: clue.answer }));
    setSoloHintUsed((prev) => {
      const next = [...prev];
      next[soloIndex] = true;
      return next;
    });
    soundFx.hint(mutedRef.current);
  }, [inventory.reveals, consumeInventory, soloRevealed, soloIndex, soloDeck]);

  // --- WebSocket Online Multiplayer Client ---
  const sendWs = useCallback((msg: ClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    } else {
      pendingSendRef.current.push(msg);
    }
  }, []);

  const syncOnlineFromSnapshot = useCallback((snapshot: RoomSnapshot) => {
    setRoom(snapshot);
    setOnlineError(null);
    setLocale(snapshot.settings.locale);

    try {
      sessionStorage.setItem(
        SESSION_ROOM,
        JSON.stringify({ code: snapshot.code, playerId: snapshot.yourPlayerId })
      );
    } catch {
      // Ignore
    }

    if (snapshot.phase === 'lobby') {
      setScreen('online');
      return;
    }

    if (snapshot.phase === 'playing' && snapshot.clues) {
      const me = snapshot.players.find((p) => p.id === snapshot.yourPlayerId);
      const len = snapshot.clues.length;
      const statuses = me ? me.statuses : Array(len).fill('pending');

      setOnlineStatuses(statuses);
      setOnlineUserAnswers(Array(len).fill(''));
      setOnlineCorrectAnswers({});
      setOnlineHintUsed(Array(len).fill(false));
      setOnlineEarnedPoints(Array(len).fill(0));
      setOnlineActiveHint({});
      setOnlineRevealed({});
      setOnlinePassLeft(MAX_PASSES);
      setOnlineHintLeft(MAX_HINTS);
      setOnlineStreak(0);
      setOnlineScore(me?.score ?? 0);
      setOnlineBasePoints(me?.score ?? 0);
      setOnlineStreakBonus(0);
      setOnlineFinished(Boolean(me?.finished));
      setOnlineBreakdown(me?.scoreBreakdown ?? null);
      setOnlineEndReason(me?.endReason ?? 'all_answered');

      const firstOpen = statuses.findIndex((s) => s === 'pending' || s === 'passed');
      setOnlineIndex(firstOpen >= 0 ? firstOpen : 0);

      if (snapshot.endsAt) {
        setOnlineTimeLeft(Math.max(0, Math.floor((snapshot.endsAt - Date.now()) / 1000)));
      }
      setFeedback(null);
      setScreen(me?.finished ? 'results_online' : 'playing_online');
      return;
    }

    if (snapshot.phase === 'ended') {
      const me = snapshot.players.find((p) => p.id === snapshot.yourPlayerId);
      if (me?.scoreBreakdown) setOnlineBreakdown(me.scoreBreakdown);
      if (me?.endReason) setOnlineEndReason(me.endReason);
      setOnlineFinished(true);
      setScreen('results_online');
    }
  }, []);

  const connectSocket = useCallback(() => {
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      while (pendingSendRef.current.length > 0) {
        const next = pendingSendRef.current.shift();
        if (next) ws.send(JSON.stringify(next));
      }
    };

    ws.onmessage = (event) => {
      let msg: ServerMessage;
      try {
        msg = JSON.parse(event.data) as ServerMessage;
      } catch {
        return;
      }

      if (msg.type === 'room:snapshot') {
        syncOnlineFromSnapshot(msg.room);
        return;
      }

      if (msg.type === 'room:error') {
        const t = UI_STRINGS[localeRef.current];
        if (msg.code === 'NOT_FOUND') {
          setOnlineError(t.roomErrorNotFound);
          try {
            sessionStorage.removeItem(SESSION_ROOM);
          } catch {
            // Ignore
          }
        } else if (msg.code === 'ALREADY_STARTED') {
          setOnlineError(t.roomErrorStarted);
        } else {
          setOnlineError(t.roomErrorGeneric);
        }
        return;
      }

      if (msg.type === 'room:player_joined') {
        setRoom((prev) => {
          if (!prev) return prev;
          if (prev.players.some((p) => p.id === msg.player.id)) return prev;
          return { ...prev, players: [...prev.players, msg.player] };
        });
        return;
      }

      if (msg.type === 'room:player_updated') {
        setRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            players: prev.players.map((p) => (p.id === msg.player.id ? msg.player : p)),
          };
        });
        return;
      }

      if (msg.type === 'room:player_left') {
        setRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            hostId: msg.hostId,
            players: prev.players
              .filter((p) => p.id !== msg.playerId)
              .map((p) => ({ ...p, isHost: p.id === msg.hostId })),
          };
        });
        return;
      }

      if (msg.type === 'room:hint_result') {
        setOnlineHintLeft(msg.hintLeft);
        setOnlineActiveHint((prev) => ({
          ...prev,
          [msg.index]: { pattern: msg.pattern, extra: msg.extra },
        }));
        setOnlineHintUsed((prev) => {
          const next = [...prev];
          next[msg.index] = true;
          return next;
        });
        soundFx.hint(mutedRef.current);
        return;
      }

      if (msg.type === 'room:reveal_result') {
        setOnlineRevealed((prev) => ({ ...prev, [msg.index]: msg.answer }));
        setOnlineHintUsed((prev) => {
          const next = [...prev];
          next[msg.index] = true;
          return next;
        });
        soundFx.hint(mutedRef.current);
        return;
      }

      if (msg.type === 'room:submit_result') {
        const t = UI_STRINGS[localeRef.current];
        setOnlineStatuses(msg.player.statuses);
        setOnlineUserAnswers((prev) => {
          const next = [...prev];
          next[msg.index] = msg.userAnswer;
          return next;
        });
        setOnlineCorrectAnswers((prev) => ({
          ...prev,
          [msg.index]: msg.correctAnswer,
        }));
        setOnlineEarnedPoints((prev) => {
          const next = [...prev];
          next[msg.index] = msg.pointsEarned;
          return next;
        });
        setOnlineStreak(msg.streak);
        setOnlineScore(msg.score);
        setOnlineBasePoints(msg.basePoints);
        setOnlineStreakBonus(msg.streakBonus);

        setRoom((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            players: prev.players.map((p) => (p.id === msg.player.id ? msg.player : p)),
          };
        });

        if (msg.correct) {
          soundFx.correct(mutedRef.current);
          pushFeedback('correct', t.correctFeedback(msg.pointsEarned));
        } else {
          soundFx.wrong(mutedRef.current);
          pushFeedback('wrong', t.wrongFeedback(msg.correctAnswer));
        }

        if (msg.finished) {
          setOnlineFinished(true);
          if (msg.endReason) setOnlineEndReason(msg.endReason);
          if (msg.scoreBreakdown) {
            setOnlineBreakdown(msg.scoreBreakdown);
            saveBestScore(msg.scoreBreakdown.total);
            setRoom((curr) => {
              const key = curr ? `${curr.code}:${curr.startedAt ?? 0}` : undefined;
              addWalletPoints(msg.scoreBreakdown!.total, key);
              return curr;
            });
          }
          setScreen('results_online');
          if (msg.endReason === 'all_correct') {
            soundFx.victory(mutedRef.current);
          } else {
            soundFx.gameOver(mutedRef.current);
          }
        } else {
          const nextIdx = findNextIndex(msg.player.statuses, msg.index);
          if (nextIdx !== -1) setOnlineIndex(nextIdx);
        }
        return;
      }

      if (msg.type === 'room:ended') {
        setRoom((prev) => {
          if (!prev) return prev;
          const me = msg.players.find((p) => p.id === prev.yourPlayerId);
          if (me?.scoreBreakdown) {
            setOnlineBreakdown(me.scoreBreakdown);
            saveBestScore(me.scoreBreakdown.total);
            addWalletPoints(me.scoreBreakdown.total, `${prev.code}:${prev.startedAt ?? 0}`);
          }
          if (me?.endReason) setOnlineEndReason(me.endReason);
          return {
            ...prev,
            phase: 'ended',
            answersReview: msg.answersReview,
            players: msg.players,
          };
        });
        setOnlineFinished(true);
        setScreen('results_online');
      }
    };

    ws.onclose = () => {
      wsRef.current = null;
    };
  }, [pushFeedback, saveBestScore, addWalletPoints, syncOnlineFromSnapshot]);

  // Deep-link ?room=CODE handling on initial load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('room');
    if (inviteCode && inviteCode.trim().length >= 4) {
      setInitialJoinCode(inviteCode.trim().toUpperCase());
      setScreen('online');
      return;
    }

    try {
      const saved = sessionStorage.getItem(SESSION_ROOM);
      if (saved) {
        const parsed = JSON.parse(saved) as { code?: string; playerId?: string };
        if (parsed.code && parsed.playerId) {
          connectSocket();
          sendWs({ type: 'room:reconnect', code: parsed.code, playerId: parsed.playerId });
        }
      }
    } catch {
      // Ignore
    }
  }, [connectSocket, sendWs]);

  // Online synchronized countdown timer
  useEffect(() => {
    if (screen !== 'playing_online' || !room?.endsAt) return;
    const tick = () => {
      const left = Math.max(0, Math.floor(((room.endsAt ?? 0) - Date.now()) / 1000));
      setOnlineTimeLeft((prev) => {
        if (left < prev && left <= 10 && left > 0) {
          soundFx.tick(mutedRef.current);
        }
        return left;
      });
      if (left === 0 && !onlineFinished) {
        sendWs({ type: 'room:finish', reason: 'timeout' });
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [screen, room?.endsAt, onlineFinished, sendWs]);

  const handleCreateRoom = useCallback(
    (name: string, settings: RoomSettings) => {
      setOnlineError(null);
      connectSocket();
      sendWs({ type: 'room:create', name, settings });
    },
    [connectSocket, sendWs]
  );

  const handleJoinRoom = useCallback(
    (code: string, name: string) => {
      setOnlineError(null);
      connectSocket();
      sendWs({ type: 'room:join', code, name });
    },
    [connectSocket, sendWs]
  );

  const handleLeaveRoom = useCallback(() => {
    sendWs({ type: 'room:leave' });
    setRoom(null);
    setOnlineError(null);
    try {
      sessionStorage.removeItem(SESSION_ROOM);
    } catch {
      // Ignore
    }
    setScreen('setup');
  }, [sendWs]);

  const handleOnlinePass = useCallback(() => {
    const t = UI_STRINGS[locale];
    const remaining = onlineStatuses.filter((s) => s === 'pending' || s === 'passed').length;
    if (remaining <= 1) {
      pushFeedback('info', t.lastLetterNoPass);
      return;
    }

    let useExtra = false;
    if (onlinePassLeft > 0) {
      setOnlinePassLeft((p) => p - 1);
    } else if (inventory.extraPasses > 0) {
      useExtra = true;
      consumeInventory('extraPasses');
    } else {
      return;
    }

    const nextStatuses = [...onlineStatuses];
    nextStatuses[onlineIndex] = 'passed';
    setOnlineStatuses(nextStatuses);
    soundFx.pass(mutedRef.current);
    pushFeedback('passed', t.passedFeedback);
    sendWs({ type: 'room:pass', index: onlineIndex, useExtra });

    const nextIdx = findNextIndex(nextStatuses, onlineIndex);
    if (nextIdx !== -1) setOnlineIndex(nextIdx);
  }, [locale, onlineStatuses, onlinePassLeft, inventory.extraPasses, consumeInventory, onlineIndex, pushFeedback, sendWs]);

  const handleOnlineHint = useCallback(() => {
    if (onlineActiveHint[onlineIndex] || onlineRevealed[onlineIndex]) return;
    let useExtra = false;
    if (onlineHintLeft <= 0) {
      if (inventory.extraHints <= 0) return;
      useExtra = true;
      consumeInventory('extraHints');
    }
    sendWs({ type: 'room:hint', index: onlineIndex, useExtra });
  }, [onlineHintLeft, inventory.extraHints, consumeInventory, onlineActiveHint, onlineRevealed, onlineIndex, sendWs]);

  const handleOnlineReveal = useCallback(() => {
    if (inventory.reveals <= 0 || onlineRevealed[onlineIndex]) return;
    consumeInventory('reveals');
    sendWs({ type: 'room:reveal', index: onlineIndex });
  }, [inventory.reveals, consumeInventory, onlineRevealed, onlineIndex, sendWs]);

  const handleOnlineSubmit = useCallback(
    (rawAnswer: string) => {
      sendWs({
        type: 'room:submit',
        index: onlineIndex,
        answer: rawAnswer,
        hintUsed:
          Boolean(onlineActiveHint[onlineIndex]) ||
          Boolean(onlineRevealed[onlineIndex]) ||
          onlineHintUsed[onlineIndex],
      });
    },
    [sendWs, onlineIndex, onlineActiveHint, onlineRevealed, onlineHintUsed]
  );

  const soloPublicClues: PublicClue[] = useMemo(() => toPublicClues(soloDeck), [soloDeck]);

  const soloReviewItems: AnswerReviewItem[] = useMemo(
    () =>
      soloDeck.map((entry, index) => ({
        index,
        letter: entry.letter,
        clue: entry.clue,
        category: entry.category,
        matchMode: entry.matchMode ?? 'starts',
        correctAnswer: entry.answer,
        userAnswer: soloUserAnswers[index] ?? '',
        status: soloStatuses[index] ?? 'pending',
        hintUsed: Boolean(soloHintUsed[index]),
        pointsEarned: soloEarnedPoints[index] ?? 0,
      })),
    [soloDeck, soloUserAnswers, soloStatuses, soloHintUsed, soloEarnedPoints]
  );

  const onlineReviewItems: AnswerReviewItem[] = useMemo(() => {
    const clues = room?.clues ?? [];
    const answers = room?.answersReview ?? [];
    return clues.map((c, index) => ({
      index,
      letter: c.letter,
      clue: c.clue,
      category: c.category,
      matchMode: c.matchMode,
      correctAnswer: answers[index]?.answer ?? onlineCorrectAnswers[index] ?? '—',
      userAnswer: onlineUserAnswers[index] ?? '',
      status: onlineStatuses[index] ?? 'pending',
      hintUsed: Boolean(onlineHintUsed[index]),
      pointsEarned: onlineEarnedPoints[index] ?? 0,
    }));
  }, [
    room?.clues,
    room?.answersReview,
    onlineCorrectAnswers,
    onlineUserAnswers,
    onlineStatuses,
    onlineHintUsed,
    onlineEarnedPoints,
  ]);

  const activeNavTab: NavTab =
    screen === 'rules'
      ? 'rules'
      : screen === 'store'
        ? 'store'
        : screen === 'online' || screen === 'playing_online' || screen === 'results_online'
          ? 'online'
          : 'play';

  const handleSelectNavTab = useCallback(
    (tab: NavTab) => {
      if (tab === 'rules') {
        setScreen('rules');
      } else if (tab === 'store') {
        setScreen('store');
      } else if (tab === 'online') {
        if (room?.phase === 'playing' && !onlineFinished) {
          setScreen('playing_online');
        } else if (room?.phase === 'ended' || (room && onlineFinished)) {
          setScreen('results_online');
        } else {
          setScreen('online');
        }
      } else {
        setScreen('setup');
      }
    },
    [room, onlineFinished]
  );

  const lockLocaleSwitch =
    screen === 'playing_solo' ||
    screen === 'playing_online' ||
    (screen === 'online' && Boolean(room));

  const onlineEffectiveBreakdown: ScoreBreakdown = onlineBreakdown ?? {
    basePoints: onlineBasePoints,
    streakBonus: onlineStreakBonus,
    timeBonus: 0,
    perfectBonus: 0,
    total: onlineScore,
  };

  return (
    <div className="min-h-screen studio-backdrop flex flex-col">
      <Header
        locale={locale}
        onLocaleChange={handleLocaleChange}
        activeTab={activeNavTab}
        onSelectTab={handleSelectNavTab}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        disabledLocaleSwitch={lockLocaleSwitch}
      />

      <div className="flex-1">
        {screen === 'setup' && (
          <SetupView
            locale={locale}
            category={category}
            durationSeconds={durationSeconds}
            bestScore={bestScore}
            walletPoints={walletPoints}
            onLocaleChange={handleLocaleChange}
            onCategoryChange={setCategory}
            onDurationChange={setDurationSeconds}
            onStartSolo={startSolo}
            onOpenOnline={() => {
              setOnlineError(null);
              setScreen('online');
            }}
            onOpenStore={() => setScreen('store')}
          />
        )}

        {screen === 'store' && (
          <StoreView
            locale={locale}
            walletPoints={walletPoints}
            inventory={inventory}
            onBuy={handleBuyItem}
          />
        )}

        {screen === 'rules' && (
          <RulesView locale={locale} onStartPlay={startSolo} />
        )}

        {screen === 'playing_solo' && (
          <GameView
            locale={locale}
            category={category}
            clues={soloPublicClues}
            statuses={soloStatuses}
            activeIndex={soloIndex}
            timeLeft={soloTimeLeft}
            totalDuration={durationSeconds}
            passLeft={soloPassLeft}
            hintLeft={soloHintLeft}
            inventory={inventory}
            activeHint={soloActiveHint[soloIndex] ?? null}
            revealedAnswer={soloRevealed[soloIndex] ?? null}
            score={soloBasePoints + soloStreakBonus}
            streak={soloStreak}
            feedback={feedback}
            muted={muted}
            onToggleMute={toggleMute}
            onSubmit={handleSoloSubmit}
            onPass={handleSoloPass}
            onHint={handleSoloHint}
            onReveal={handleSoloReveal}
            onFinishEarly={() => finishSolo('manual')}
          />
        )}

        {screen === 'results_solo' && (
          <ResultsView
            locale={locale}
            endReason={soloEndReason}
            breakdown={soloBreakdown}
            walletPoints={walletPoints}
            timeUsedSeconds={Math.max(0, durationSeconds - soloTimeLeft)}
            reviewItems={soloReviewItems}
            onPlayAgain={startSolo}
            onBackToMenu={() => setScreen('setup')}
            onOpenStore={() => setScreen('store')}
          />
        )}

        {screen === 'online' && (
          <OnlineView
            locale={locale}
            defaultSettings={{ locale, category, durationSeconds }}
            room={room}
            playerName={playerName}
            onPlayerNameChange={handlePlayerNameChange}
            initialJoinCode={initialJoinCode}
            error={onlineError}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onUpdateSettings={(settings) =>
              sendWs({ type: 'room:update_settings', settings })
            }
            onStartMatch={() => sendWs({ type: 'room:start' })}
            onLeaveRoom={handleLeaveRoom}
          />
        )}

        {screen === 'playing_online' && room?.clues && (
          <GameView
            locale={room.settings.locale}
            category={room.settings.category}
            clues={room.clues}
            statuses={onlineStatuses}
            activeIndex={onlineIndex}
            timeLeft={onlineTimeLeft}
            totalDuration={room.settings.durationSeconds}
            passLeft={onlinePassLeft}
            hintLeft={onlineHintLeft}
            inventory={inventory}
            activeHint={onlineActiveHint[onlineIndex] ?? null}
            revealedAnswer={onlineRevealed[onlineIndex] ?? null}
            score={onlineScore}
            streak={onlineStreak}
            feedback={feedback}
            muted={muted}
            onToggleMute={toggleMute}
            onSubmit={handleOnlineSubmit}
            onPass={handleOnlinePass}
            onHint={handleOnlineHint}
            onReveal={handleOnlineReveal}
            onFinishEarly={() => sendWs({ type: 'room:finish', reason: 'manual' })}
            rivals={room.players as PlayerSummary[]}
            yourPlayerId={room.yourPlayerId}
          />
        )}

        {screen === 'results_online' && room && (
          <ResultsView
            locale={room.settings.locale}
            endReason={onlineEndReason}
            breakdown={onlineEffectiveBreakdown}
            walletPoints={walletPoints}
            timeUsedSeconds={Math.max(0, room.settings.durationSeconds - onlineTimeLeft)}
            reviewItems={onlineReviewItems}
            onPlayAgain={() => sendWs({ type: 'room:restart' })}
            onBackToMenu={handleLeaveRoom}
            onOpenStore={() => setScreen('store')}
            canRestart={room.hostId === room.yourPlayerId && room.phase === 'ended'}
            leaderboard={room.players}
            yourPlayerId={room.yourPlayerId}
          />
        )}
      </div>
      <OfflineIndicator locale={locale} />
    </div>
  );
}
