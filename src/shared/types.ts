export type LocaleCode = 'tr' | 'en' | 'de' | 'es' | 'fr' | 'it';

export type CategoryId =
  | 'general'
  | 'geography'
  | 'science'
  | 'history'
  | 'sports'
  | 'food'
  | 'nature'
  | 'art'
  | 'cinema'
  | 'daily'
  | 'mixed';

export type BaseCategoryId = Exclude<CategoryId, 'mixed'>;

export type MatchMode = 'starts' | 'contains';

export interface ClueEntry {
  letter: string;
  answer: string;
  clue: string;
  category: BaseCategoryId;
  matchMode?: MatchMode;
  aliases?: string[];
  hintExtra?: string;
}

export interface PublicClue {
  index: number;
  letter: string;
  clue: string;
  category: BaseCategoryId;
  matchMode: MatchMode;
  length: number;
}

export type LetterStatus = 'pending' | 'correct' | 'wrong' | 'passed';

export interface AnswerReviewItem {
  index: number;
  letter: string;
  clue: string;
  category: BaseCategoryId;
  matchMode: MatchMode;
  correctAnswer: string;
  userAnswer: string;
  status: LetterStatus;
  hintUsed: boolean;
  pointsEarned: number;
}

export type GameEndReason = 'all_correct' | 'all_answered' | 'timeout' | 'manual';

export interface ScoreBreakdown {
  basePoints: number;
  streakBonus: number;
  timeBonus: number;
  perfectBonus: number;
  total: number;
}

export interface PlayerSummary {
  id: string;
  name: string;
  isHost: boolean;
  connected: boolean;
  statuses: LetterStatus[];
  score: number;
  correctCount: number;
  wrongCount: number;
  passedCount: number;
  finished: boolean;
  finishedAtMs?: number;
  endReason?: GameEndReason;
  scoreBreakdown?: ScoreBreakdown;
}

export type RoomPhase = 'lobby' | 'playing' | 'ended';

export interface RoomSettings {
  locale: LocaleCode;
  category: CategoryId;
  durationSeconds: number;
}

export interface RoomSnapshot {
  code: string;
  hostId: string;
  phase: RoomPhase;
  settings: RoomSettings;
  players: PlayerSummary[];
  endsAt?: number;
  startedAt?: number;
  clues?: PublicClue[];
  answersReview?: ClueEntry[];
  yourPlayerId: string;
}

export interface PersonalGameState {
  currentIndex: number;
  statuses: LetterStatus[];
  userAnswers: string[];
  hintUsedByIndex: boolean[];
  passLeft: number;
  hintLeft: number;
  revealedHints: Record<number, { pattern: string; extra: string }>;
  streak: number;
  score: number;
  basePoints: number;
  streakBonus: number;
  finished: boolean;
  endReason?: GameEndReason;
  timeLeft: number;
}

export type StoreItemId = 'extra_hint' | 'extra_pass' | 'reveal_answer';

export interface PlayerInventory {
  extraHints: number;
  extraPasses: number;
  reveals: number;
}

export type ThemeMode = 'light' | 'dark';

export type ClientMessage =
  | { type: 'room:create'; name: string; settings: RoomSettings }
  | { type: 'room:join'; code: string; name: string; playerId?: string }
  | { type: 'room:reconnect'; code: string; playerId: string }
  | { type: 'room:update_settings'; settings: RoomSettings }
  | { type: 'room:start' }
  | { type: 'room:submit'; index: number; answer: string; hintUsed: boolean }
  | { type: 'room:pass'; index: number; useExtra?: boolean }
  | { type: 'room:hint'; index: number; useExtra?: boolean }
  | { type: 'room:reveal'; index: number }
  | { type: 'room:finish'; reason: 'timeout' | 'manual' }
  | { type: 'room:restart' }
  | { type: 'room:leave' };

export type ServerMessage =
  | { type: 'room:snapshot'; room: RoomSnapshot }
  | { type: 'room:error'; message: string; code?: string }
  | { type: 'room:player_joined'; player: PlayerSummary }
  | { type: 'room:player_updated'; player: PlayerSummary }
  | { type: 'room:player_left'; playerId: string; hostId: string }
  | {
      type: 'room:submit_result';
      index: number;
      correct: boolean;
      correctAnswer: string;
      userAnswer: string;
      pointsEarned: number;
      streak: number;
      score: number;
      basePoints: number;
      streakBonus: number;
      player: PlayerSummary;
      finished: boolean;
      endReason?: GameEndReason;
      scoreBreakdown?: ScoreBreakdown;
    }
  | { type: 'room:hint_result'; index: number; pattern: string; extra: string; hintLeft: number; usedExtra: boolean }
  | { type: 'room:reveal_result'; index: number; answer: string }
  | { type: 'room:ended'; answersReview: ClueEntry[]; players: PlayerSummary[] };
