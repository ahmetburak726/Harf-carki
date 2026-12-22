import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, generateRoomCode } from './firebase.js';
import type {
  AnswerReviewItem,
  CategoryId,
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

interface FirebaseRoomData {
  code: string;
  hostId: string;
  phase: 'lobby' | 'playing' | 'ended';
  settings: RoomSettings;
  deck: ClueEntry[];
  players: Record<string, PlayerSummary>;
  startedAt: number | null;
  endsAt: number | null;
}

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

function makePlayerId(): string {
  return 'p_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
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

  // Online multiplayer state (Firebase Firestore)
  const unsubscribeRef = useRef<(() => void) | null>(null);
  const myPlayerIdRef = useRef<string>('');
  const activeRoomCodeRef = useRef<string>('');
  const onlineStartedAtRef = useRef<number | null>(null);

  const [roomData, setRoomData] = useState<FirebaseRoomData | null>(null);
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [onlineStatuses, setOnlineStatuses] = useState<LetterStatus[]>([]);
  const [onlineUserAnswers, setOnlineUserAnswers] = useState<string[]>([]);
  const [onlineHintUsed, setOnlineHintUsed] = useState<boolean[]>([]);
  const [onlineEarnedPoints, setOnlineEarnedPoints] = useState<number[]>([]);
  const [onlineIndex, setOnlineIndex] = useState(0);
  const [onlinePassLeft, setOnlinePassLeft] = useState(MAX_PASSES);
  const [onlineHintLeft, setOnlineHintLeft] = useState(MAX_HINTS);
  const [onlineActiveHint, setOnlineActiveHint] = useState<Record<number, { pattern: string; extra: string }>>({});
  const [onlineRevealed, setOnlineRevealed] = useState<Record<number, string>>({});
  const [onlineStreak, setOnlineStreak] = useState(0);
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

  // --- Firebase Online Multiplayer ---
  const subscribeToRoom = useCallback((code: string, myPlayerId: string) => {
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
    }
    activeRoomCodeRef.current = code;
    myPlayerIdRef.current = myPlayerId;

    const roomRef = doc(db, 'rooms', code);
    const unsub = onSnapshot(roomRef, (snap) => {
      if (!snap.exists()) {
        setOnlineError(UI_STRINGS[localeRef.current].roomErrorNotFound);
        setRoomData(null);
        return;
      }

      const data = snap.data() as FirebaseRoomData;
      setRoomData(data);
      setLocale(data.settings.locale);

      if (data.phase === 'lobby') {
        onlineStartedAtRef.current = null;
        setScreen('online');
        return;
      }

      if (data.phase === 'playing' && data.startedAt !== onlineStartedAtRef.current) {
        onlineStartedAtRef.current = data.startedAt;
        const len = data.deck.length;
        setOnlineStatuses(Array(len).fill('pending'));
        setOnlineUserAnswers(Array(len).fill(''));
        setOnlineHintUsed(Array(len).fill(false));
        setOnlineEarnedPoints(Array(len).fill(0));
        setOnlineActiveHint({});
        setOnlineRevealed({});
        setOnlinePassLeft(MAX_PASSES);
        setOnlineHintLeft(MAX_HINTS);
        setOnlineStreak(0);
        setOnlineBasePoints(0);
        setOnlineStreakBonus(0);
        setOnlineIndex(0);
        setOnlineFinished(false);
        setOnlineBreakdown(null);
        setFeedback(null);
        if (data.endsAt) {
          setOnlineTimeLeft(Math.max(0, Math.floor((data.endsAt - Date.now()) / 1000)));
        }
        setScreen('playing_online');
      }

      if (data.phase === 'ended') {
        const me = data.players[myPlayerId];
        if (me?.scoreBreakdown) setOnlineBreakdown(me.scoreBreakdown);
        if (me?.endReason) setOnlineEndReason(me.endReason);
        setOnlineFinished(true);
        setScreen('results_online');
      }
    });

    unsubscribeRef.current = unsub;
  }, []);

  const handleCreateRoom = useCallback(
    async (name: string, settings: RoomSettings) => {
      setOnlineError(null);
      try {
        const code = generateRoomCode(6);
        const myId = makePlayerId();
        const player: PlayerSummary = {
          id: myId,
          name: name.trim() || 'Oyuncu 1',
          isHost: true,
          score: 0,
          correctCount: 0,
          wrongCount: 0,
          passedCount: 0,
          finished: false,
          statuses: [],
        };

        const payload: FirebaseRoomData = {
          code,
          hostId: myId,
          phase: 'lobby',
          settings,
          deck: [],
          players: { [myId]: player },
          startedAt: null,
          endsAt: null,
        };

        await setDoc(doc(db, 'rooms', code), payload);
        try {
          sessionStorage.setItem(SESSION_ROOM, JSON.stringify({ code, playerId: myId }));
        } catch {
          // Ignore
        }
        subscribeToRoom(code, myId);
      } catch (err) {
        setOnlineError(UI_STRINGS[localeRef.current].roomErrorGeneric);
        console.error(err);
      }
    },
    [subscribeToRoom]
  );

  const handleJoinRoom = useCallback(
    async (rawCode: string, name: string) => {
      setOnlineError(null);
      const code = rawCode.trim().toUpperCase();
      if (!code) return;

      try {
        const roomRef = doc(db, 'rooms', code);
        const snap = await getDoc(roomRef);
        if (!snap.exists()) {
          setOnlineError(UI_STRINGS[localeRef.current].roomErrorNotFound);
          return;
        }
        const data = snap.data() as FirebaseRoomData;
        if (data.phase !== 'lobby') {
          setOnlineError(UI_STRINGS[localeRef.current].roomErrorStarted);
          return;
        }

        const myId = makePlayerId();
        const player: PlayerSummary = {
          id: myId,
          name: name.trim() || 'Oyuncu 2',
          isHost: false,
          score: 0,
          correctCount: 0,
          wrongCount: 0,
          passedCount: 0,
          finished: false,
          statuses: [],
        };

        await updateDoc(roomRef, {
          [`players.${myId}`]: player,
        });

        try {
          sessionStorage.setItem(SESSION_ROOM, JSON.stringify({ code, playerId: myId }));
        } catch {
          // Ignore
        }
        subscribeToRoom(code, myId);
      } catch (err) {
        setOnlineError(UI_STRINGS[localeRef.current].roomErrorGeneric);
        console.error(err);
      }
    },
    [subscribeToRoom]
  );

  const handleUpdateRoomSettings = useCallback(async (settings: RoomSettings) => {
    const code = activeRoomCodeRef.current;
    if (!code) return;
    await updateDoc(doc(db, 'rooms', code), { settings });
  }, []);

  const handleStartMatch = useCallback(async () => {
    const code = activeRoomCodeRef.current;
    if (!code || !roomData) return;

    const deck = buildAlphabetDeck(
      roomData.settings.locale,
      roomData.settings.category,
      Date.now(),
      []
    );
    const now = Date.now();
    const endsAt = now + roomData.settings.durationSeconds * 1000;

    const resetPlayers: Record<string, PlayerSummary> = {};
    for (const [pid, p] of Object.entries(roomData.players)) {
      resetPlayers[pid] = {
        ...p,
        score: 0,
        correctCount: 0,
        wrongCount: 0,
        passedCount: 0,
        finished: false,
        statuses: Array(deck.length).fill('pending'),
      };
    }

    await updateDoc(doc(db, 'rooms', code), {
      phase: 'playing',
      deck,
      players: resetPlayers,
      startedAt: now,
      endsAt,
    });
  }, [roomData]);

  const handleLeaveRoom = useCallback(() => {
    if (unsubscribeRef.current) {
      unsubscribeRef.current();
      unsubscribeRef.current = null;
    }
    activeRoomCodeRef.current = '';
    myPlayerIdRef.current = '';
    onlineStartedAtRef.current = null;
    setRoomData(null);
    setOnlineError(null);
    try {
      sessionStorage.removeItem(SESSION_ROOM);
    } catch {
      // Ignore
    }
    setScreen('setup');
  }, []);

  const finishOnline = useCallback(
    async (
      reason: GameEndReason,
      overrideBase?: number,
      overrideStreak?: number,
      overrideStatuses?: LetterStatus[],
      overrideTimeLeft?: number
    ) => {
      if (!roomData || onlineFinished) return;
      const myId = myPlayerIdRef.current;
      const code = activeRoomCodeRef.current;
      const statuses = overrideStatuses ?? onlineStatuses;
      const basePts = overrideBase ?? onlineBasePoints;
      const streakPts = overrideStreak ?? onlineStreakBonus;
      const timeRemaining = overrideTimeLeft ?? onlineTimeLeft;
      const correctCount = statuses.filter((s) => s === 'correct').length;
      const wrongCount = statuses.filter((s) => s === 'wrong').length;
      const passedCount = statuses.filter((s) => s === 'passed').length;

      const breakdown = calculateFinalScoreBreakdown({
        basePoints: basePts,
        streakBonus: streakPts,
        correctCount,
        totalLetters: roomData.deck.length,
        remainingSeconds: timeRemaining,
        endReason: reason,
      });

      setOnlineFinished(true);
      setOnlineEndReason(reason);
      setOnlineBreakdown(breakdown);
      saveBestScore(breakdown.total);
      addWalletPoints(breakdown.total, `${code}:${roomData.startedAt ?? 0}`);
      setScreen('results_online');

      if (reason === 'all_correct') {
        soundFx.victory(mutedRef.current);
      } else {
        soundFx.gameOver(mutedRef.current);
      }

      const me = roomData.players[myId];
      if (me && code) {
        await updateDoc(doc(db, 'rooms', code), {
          [`players.${myId}`]: {
            ...me,
            score: breakdown.total,
            correctCount,
            wrongCount,
            passedCount,
            finished: true,
            endReason: reason,
            scoreBreakdown: breakdown,
            statuses,
          },
        });
      }
    },
    [roomData, onlineFinished, onlineStatuses, onlineBasePoints, onlineStreakBonus, onlineTimeLeft, saveBestScore, addWalletPoints]
  );

  useEffect(() => {
    if (screen !== 'playing_online' || !roomData?.endsAt) return;
    const tick = () => {
      const left = Math.max(0, Math.floor(((roomData.endsAt ?? 0) - Date.now()) / 1000));
      setOnlineTimeLeft((prev) => {
        if (left < prev && left <= 10 && left > 0) {
          soundFx.tick(mutedRef.current);
        }
        return left;
      });
      if (left === 0 && !onlineFinished) {
        finishOnline('timeout', undefined, undefined, undefined, 0);
      }
    };
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [screen, roomData?.endsAt, onlineFinished, finishOnline]);

  const handleOnlinePass = useCallback(async () => {
    const t = UI_STRINGS[locale];
    const remaining = onlineStatuses.filter((s) => s === 'pending' || s === 'passed').length;
    if (remaining <= 1) {
      pushFeedback('info', t.lastLetterNoPass);
      return;
    }

    if (onlinePassLeft > 0) {
      setOnlinePassLeft((p) => p - 1);
    } else if (inventory.extraPasses > 0) {
      consumeInventory('extraPasses');
    } else {
      return;
    }

    const nextStatuses = [...onlineStatuses];
    nextStatuses[onlineIndex] = 'passed';
    setOnlineStatuses(nextStatuses);
    soundFx.pass(mutedRef.current);
    pushFeedback('passed', t.passedFeedback);

    const nextIdx = findNextIndex(nextStatuses, onlineIndex);
    if (nextIdx !== -1) setOnlineIndex(nextIdx);

    const code = activeRoomCodeRef.current;
    const myId = myPlayerIdRef.current;
    if (code && roomData?.players[myId]) {
      await updateDoc(doc(db, 'rooms', code), {
        [`players.${myId}.statuses`]: nextStatuses,
        [`players.${myId}.passedCount`]: nextStatuses.filter((s) => s === 'passed').length,
      });
    }
  }, [locale, onlineStatuses, onlinePassLeft, inventory.extraPasses, consumeInventory, onlineIndex, pushFeedback, roomData]);

  const handleOnlineHint = useCallback(() => {
    if (!roomData || onlineActiveHint[onlineIndex] || onlineRevealed[onlineIndex]) return;
    const clue = roomData.deck[onlineIndex];
    if (!clue) return;

    if (onlineHintLeft > 0) {
      setOnlineHintLeft((h) => h - 1);
    } else if (inventory.extraHints > 0) {
      consumeInventory('extraHints');
    } else {
      return;
    }

    const pattern = buildHintPattern(clue.answer, roomData.settings.locale);
    setOnlineActiveHint((prev) => ({
      ...prev,
      [onlineIndex]: { pattern, extra: `${clue.answer.trim().length}` },
    }));
    setOnlineHintUsed((prev) => {
      const next = [...prev];
      next[onlineIndex] = true;
      return next;
    });
    soundFx.hint(mutedRef.current);
  }, [roomData, onlineHintLeft, inventory.extraHints, consumeInventory, onlineActiveHint, onlineRevealed, onlineIndex]);

  const handleOnlineReveal = useCallback(() => {
    if (!roomData || inventory.reveals <= 0 || onlineRevealed[onlineIndex]) return;
    const clue = roomData.deck[onlineIndex];
    if (!clue) return;

    consumeInventory('reveals');
    setOnlineRevealed((prev) => ({ ...prev, [onlineIndex]: clue.answer }));
    setOnlineHintUsed((prev) => {
      const next = [...prev];
      next[onlineIndex] = true;
      return next;
    });
    soundFx.hint(mutedRef.current);
  }, [roomData, inventory.reveals, consumeInventory, onlineRevealed, onlineIndex]);

  const handleOnlineSubmit = useCallback(
    async (rawAnswer: string) => {
      if (!roomData) return;
      const clue = roomData.deck[onlineIndex];
      if (!clue) return;

      const t = UI_STRINGS[roomData.settings.locale];
      const correct = isAnswerCorrect(rawAnswer, clue, roomData.settings.locale);
      const hintUsed =
        onlineHintUsed[onlineIndex] ||
        Boolean(onlineActiveHint[onlineIndex]) ||
        Boolean(onlineRevealed[onlineIndex]);

      const nextStatuses = [...onlineStatuses];
      nextStatuses[onlineIndex] = correct ? 'correct' : 'wrong';
      const nextAnswers = [...onlineUserAnswers];
      nextAnswers[onlineIndex] = rawAnswer;
      const nextEarned = [...onlineEarnedPoints];

      let nextBase = onlineBasePoints;
      let nextStreakBonus = onlineStreakBonus;
      let nextStreak = onlineStreak;

      if (correct) {
        nextStreak += 1;
        const pts = calculateAnswerPoints(hintUsed, nextStreak);
        nextBase += pts.base;
        nextStreakBonus += pts.streakExtra;
        nextEarned[onlineIndex] = pts.total;
        soundFx.correct(mutedRef.current);
        pushFeedback('correct', t.correctFeedback(pts.total));
      } else {
        nextStreak = 0;
        nextEarned[onlineIndex] = 0;
        soundFx.wrong(mutedRef.current);
        pushFeedback('wrong', t.wrongFeedback(clue.answer));
      }

      setOnlineStatuses(nextStatuses);
      setOnlineUserAnswers(nextAnswers);
      setOnlineEarnedPoints(nextEarned);
      setOnlineStreak(nextStreak);
      setOnlineBasePoints(nextBase);
      setOnlineStreakBonus(nextStreakBonus);

      const code = activeRoomCodeRef.current;
      const myId = myPlayerIdRef.current;
      if (code && roomData.players[myId]) {
        await updateDoc(doc(db, 'rooms', code), {
          [`players.${myId}.statuses`]: nextStatuses,
          [`players.${myId}.score`]: nextBase + nextStreakBonus,
          [`players.${myId}.correctCount`]: nextStatuses.filter((s) => s === 'correct').length,
          [`players.${myId}.wrongCount`]: nextStatuses.filter((s) => s === 'wrong').length,
        });
      }

      const nextIdx = findNextIndex(nextStatuses, onlineIndex);
      if (nextIdx === -1) {
        const allCorrect = nextStatuses.every((s) => s === 'correct');
        finishOnline(
          allCorrect ? 'all_correct' : 'all_answered',
          nextBase,
          nextStreakBonus,
          nextStatuses,
          onlineTimeLeft
        );
      } else {
        setOnlineIndex(nextIdx);
      }
    },
    [
      roomData,
      onlineIndex,
      onlineHintUsed,
      onlineActiveHint,
      onlineRevealed,
      onlineStatuses,
      onlineUserAnswers,
      onlineEarnedPoints,
      onlineBasePoints,
      onlineStreakBonus,
      onlineStreak,
      onlineTimeLeft,
      pushFeedback,
      finishOnline,
    ]
  );

  // Deep-link ?room=CODE handling
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inviteCode = params.get('room');
    if (inviteCode && inviteCode.trim().length >= 4) {
      setInitialJoinCode(inviteCode.trim().toUpperCase());
      setScreen('online');
    }
  }, []);

  const roomSnapshot: RoomSnapshot | null = useMemo(() => {
    if (!roomData) return null;
    return {
      code: roomData.code,
      hostId: roomData.hostId,
      yourPlayerId: myPlayerIdRef.current,
      phase: roomData.phase,
      settings: roomData.settings,
      players: Object.values(roomData.players),
      clues: roomData.deck.length > 0 ? toPublicClues(roomData.deck) : undefined,
      startedAt: roomData.startedAt ?? undefined,
      endsAt: roomData.endsAt ?? undefined,
    };
  }, [roomData]);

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
    const deck = roomData?.deck ?? [];
    return deck.map((c, index) => ({
      index,
      letter: c.letter,
      clue: c.clue,
      category: c.category,
      matchMode: c.matchMode ?? 'starts',
      correctAnswer: c.answer,
      userAnswer: onlineUserAnswers[index] ?? '',
      status: onlineStatuses[index] ?? 'pending',
      hintUsed: Boolean(onlineHintUsed[index]),
      pointsEarned: onlineEarnedPoints[index] ?? 0,
    }));
  }, [roomData?.deck, onlineUserAnswers, onlineStatuses, onlineHintUsed, onlineEarnedPoints]);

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
        if (roomData?.phase === 'playing' && !onlineFinished) {
          setScreen('playing_online');
        } else if (roomData?.phase === 'ended' || (roomData && onlineFinished)) {
          setScreen('results_online');
        } else {
          setScreen('online');
        }
      } else {
        setScreen('setup');
      }
    },
    [roomData, onlineFinished]
  );

  const lockLocaleSwitch =
    screen === 'playing_solo' ||
    screen === 'playing_online' ||
    (screen === 'online' && Boolean(roomData));

  const onlineEffectiveBreakdown: ScoreBreakdown = onlineBreakdown ?? {
    basePoints: onlineBasePoints,
    streakBonus: onlineStreakBonus,
    timeBonus: 0,
    perfectBonus: 0,
    total: onlineBasePoints + onlineStreakBonus,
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
            room={roomSnapshot}
            playerName={playerName}
            onPlayerNameChange={handlePlayerNameChange}
            initialJoinCode={initialJoinCode}
            error={onlineError}
            onCreateRoom={handleCreateRoom}
            onJoinRoom={handleJoinRoom}
            onUpdateSettings={handleUpdateRoomSettings}
            onStartMatch={handleStartMatch}
            onLeaveRoom={handleLeaveRoom}
          />
        )}

        {screen === 'playing_online' && roomSnapshot?.clues && (
          <GameView
            locale={roomSnapshot.settings.locale}
            category={roomSnapshot.settings.category}
            clues={roomSnapshot.clues}
            statuses={onlineStatuses}
            activeIndex={onlineIndex}
            timeLeft={onlineTimeLeft}
            totalDuration={roomSnapshot.settings.durationSeconds}
            passLeft={onlinePassLeft}
            hintLeft={onlineHintLeft}
            inventory={inventory}
            activeHint={onlineActiveHint[onlineIndex] ?? null}
            revealedAnswer={onlineRevealed[onlineIndex] ?? null}
            score={onlineBasePoints + onlineStreakBonus}
            streak={onlineStreak}
            feedback={feedback}
            muted={muted}
            onToggleMute={toggleMute}
            onSubmit={handleOnlineSubmit}
            onPass={handleOnlinePass}
            onHint={handleOnlineHint}
            onReveal={handleOnlineReveal}
            onFinishEarly={() => finishOnline('manual')}
            rivals={roomSnapshot.players as PlayerSummary[]}
            yourPlayerId={roomSnapshot.yourPlayerId}
          />
        )}

        {screen === 'results_online' && roomSnapshot && (
          <ResultsView
            locale={roomSnapshot.settings.locale}
            endReason={onlineEndReason}
            breakdown={onlineEffectiveBreakdown}
            walletPoints={walletPoints}
            timeUsedSeconds={Math.max(0, roomSnapshot.settings.durationSeconds - onlineTimeLeft)}
            reviewItems={onlineReviewItems}
            onPlayAgain={handleStartMatch}
            onBackToMenu={handleLeaveRoom}
            onOpenStore={() => setScreen('store')}
            canRestart={roomSnapshot.hostId === roomSnapshot.yourPlayerId}
            leaderboard={roomSnapshot.players}
            yourPlayerId={roomSnapshot.yourPlayerId}
          />
        )}
      </div>
      <OfflineIndicator locale={locale} />
    </div>
  );
}
