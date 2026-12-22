import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import type {
  ClientMessage,
  ClueEntry,
  GameEndReason,
  LetterStatus,
  LocaleCode,
  PlayerSummary,
  RoomPhase,
  RoomSettings,
  RoomSnapshot,
  ScoreBreakdown,
  ServerMessage,
} from './src/shared/types.ts';
import { buildAlphabetDeck, toPublicClues } from './src/data/questionBank.ts';
import { buildHintPattern, isAnswerCorrect } from './src/utils/textMatch.ts';
import {
  calculateAnswerPoints,
  calculateFinalScoreBreakdown,
  MAX_HINTS,
  MAX_PASSES,
} from './src/utils/scoring.ts';
import { ALL_CATEGORIES, LOCALES } from './src/data/locales.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isBundledServer =
  __filename.endsWith('server.js') && fs.existsSync(path.join(__dirname, 'index.html'));
const isProduction = process.env.NODE_ENV === 'production' || isBundledServer;

interface RoomPlayerState {
  id: string;
  name: string;
  connected: boolean;
  socket: WebSocket | null;
  statuses: LetterStatus[];
  userAnswers: string[];
  hintUsedByIndex: boolean[];
  passLeft: number;
  hintLeft: number;
  streak: number;
  basePoints: number;
  streakBonus: number;
  score: number;
  finished: boolean;
  finishedAtMs?: number;
  endReason?: GameEndReason;
  scoreBreakdown?: ScoreBreakdown;
}

interface RoomState {
  code: string;
  hostId: string;
  phase: RoomPhase;
  settings: RoomSettings;
  players: Map<string, RoomPlayerState>;
  deck: ClueEntry[];
  recentAnswers: string[];
  startedAt?: number;
  endsAt?: number;
  updatedAt: number;
  timeoutHandle?: ReturnType<typeof setTimeout>;
}

const rooms = new Map<string, RoomState>();
const socketMeta = new WeakMap<WebSocket, { roomCode: string; playerId: string }>();

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(): string {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 5; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!rooms.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').slice(0, 5).toUpperCase();
}

function sanitizeName(name: string): string {
  const cleaned = String(name || '').replace(/\s+/g, ' ').trim();
  return cleaned.slice(0, 20) || 'Player';
}

function sanitizeSettings(raw: Partial<RoomSettings>): RoomSettings {
  const locale: LocaleCode =
    raw.locale && raw.locale in LOCALES ? raw.locale : 'tr';
  const category =
    raw.category && ALL_CATEGORIES.includes(raw.category) ? raw.category : 'mixed';
  const durationSeconds = Math.min(
    600,
    Math.max(30, Math.round(Number(raw.durationSeconds) || 180))
  );
  return { locale, category, durationSeconds };
}

function toPlayerSummary(p: RoomPlayerState, hostId: string): PlayerSummary {
  let correctCount = 0;
  let wrongCount = 0;
  let passedCount = 0;
  for (const s of p.statuses) {
    if (s === 'correct') correctCount++;
    else if (s === 'wrong') wrongCount++;
    else if (s === 'passed') passedCount++;
  }
  return {
    id: p.id,
    name: p.name,
    isHost: p.id === hostId,
    connected: p.connected,
    statuses: [...p.statuses],
    score: p.score,
    correctCount,
    wrongCount,
    passedCount,
    finished: p.finished,
    finishedAtMs: p.finishedAtMs,
    endReason: p.endReason,
    scoreBreakdown: p.scoreBreakdown,
  };
}

function buildSnapshot(room: RoomState, viewerId: string): RoomSnapshot {
  const players = Array.from(room.players.values()).map((p) =>
    toPlayerSummary(p, room.hostId)
  );
  return {
    code: room.code,
    hostId: room.hostId,
    phase: room.phase,
    settings: room.settings,
    players,
    startedAt: room.startedAt,
    endsAt: room.endsAt,
    clues: room.phase !== 'lobby' ? toPublicClues(room.deck) : undefined,
    answersReview: room.phase === 'ended' ? room.deck : undefined,
    yourPlayerId: viewerId,
  };
}

function send(ws: WebSocket | null, msg: ServerMessage): void {
  if (!ws || ws.readyState !== WebSocket.OPEN) return;
  try {
    ws.send(JSON.stringify(msg));
  } catch {
    // Ignore transient closed-socket errors
  }
}

function broadcast(room: RoomState, msg: ServerMessage, excludePlayerId?: string): void {
  for (const player of room.players.values()) {
    if (excludePlayerId && player.id === excludePlayerId) continue;
    send(player.socket, msg);
  }
}

function createFreshPlayer(id: string, name: string, socket: WebSocket, totalLetters: number): RoomPlayerState {
  return {
    id,
    name,
    connected: true,
    socket,
    statuses: Array(totalLetters).fill('pending'),
    userAnswers: Array(totalLetters).fill(''),
    hintUsedByIndex: Array(totalLetters).fill(false),
    passLeft: MAX_PASSES,
    hintLeft: MAX_HINTS,
    streak: 0,
    basePoints: 0,
    streakBonus: 0,
    score: 0,
    finished: false,
  };
}

function finishPlayer(room: RoomState, player: RoomPlayerState, reason: GameEndReason): void {
  if (player.finished) return;
  player.finished = true;
  player.finishedAtMs = Date.now();
  player.endReason = reason;

  const totalLetters = room.deck.length;
  const correctCount = player.statuses.filter((s) => s === 'correct').length;
  const remainingSeconds =
    room.endsAt ? Math.max(0, Math.floor((room.endsAt - Date.now()) / 1000)) : 0;

  const breakdown = calculateFinalScoreBreakdown({
    basePoints: player.basePoints,
    streakBonus: player.streakBonus,
    correctCount,
    totalLetters,
    remainingSeconds,
    endReason: reason,
  });
  player.scoreBreakdown = breakdown;
  player.score = breakdown.total;
}

function maybeEndRoom(room: RoomState): void {
  if (room.phase !== 'playing') return;
  const allFinished = Array.from(room.players.values()).every((p) => p.finished || !p.connected);
  if (!allFinished) return;

  room.phase = 'ended';
  room.updatedAt = Date.now();
  if (room.timeoutHandle) {
    clearTimeout(room.timeoutHandle);
    room.timeoutHandle = undefined;
  }

  for (const p of room.players.values()) {
    if (!p.finished) {
      finishPlayer(room, p, 'timeout');
    }
  }

  const summaries = Array.from(room.players.values()).map((p) =>
    toPlayerSummary(p, room.hostId)
  );
  broadcast(room, {
    type: 'room:ended',
    answersReview: room.deck,
    players: summaries,
  });
}

function handleStartRoom(room: RoomState): void {
  if (room.timeoutHandle) {
    clearTimeout(room.timeoutHandle);
    room.timeoutHandle = undefined;
  }

  const seed = Date.now() ^ Math.floor(Math.random() * 0xffffffff);
  room.deck = buildAlphabetDeck(
    room.settings.locale,
    room.settings.category,
    seed,
    room.recentAnswers
  );
  room.recentAnswers = Array.from(
    new Set([...room.deck.map((d) => d.answer), ...room.recentAnswers])
  ).slice(0, 120);
  room.phase = 'playing';
  const now = Date.now();
  room.startedAt = now;
  room.endsAt = now + room.settings.durationSeconds * 1000;
  room.updatedAt = now;

  for (const p of room.players.values()) {
    p.statuses = Array(room.deck.length).fill('pending');
    p.userAnswers = Array(room.deck.length).fill('');
    p.hintUsedByIndex = Array(room.deck.length).fill(false);
    p.passLeft = MAX_PASSES;
    p.hintLeft = MAX_HINTS;
    p.streak = 0;
    p.basePoints = 0;
    p.streakBonus = 0;
    p.score = 0;
    p.finished = false;
    p.finishedAtMs = undefined;
    p.endReason = undefined;
    p.scoreBreakdown = undefined;
  }

  for (const p of room.players.values()) {
    send(p.socket, {
      type: 'room:snapshot',
      room: buildSnapshot(room, p.id),
    });
  }

  room.timeoutHandle = setTimeout(() => {
    if (room.phase !== 'playing') return;
    for (const p of room.players.values()) {
      if (!p.finished) {
        finishPlayer(room, p, 'timeout');
      }
    }
    room.phase = 'ended';
    room.updatedAt = Date.now();
    const summaries = Array.from(room.players.values()).map((p) =>
      toPlayerSummary(p, room.hostId)
    );
    broadcast(room, {
      type: 'room:ended',
      answersReview: room.deck,
      players: summaries,
    });
  }, room.settings.durationSeconds * 1000 + 800);
}

function handleDisconnect(ws: WebSocket): void {
  const meta = socketMeta.get(ws);
  if (!meta) return;
  socketMeta.delete(ws);

  const room = rooms.get(meta.roomCode);
  if (!room) return;
  const player = room.players.get(meta.playerId);
  if (!player) return;
  if (player.socket !== ws) return;

  player.connected = false;
  player.socket = null;
  room.updatedAt = Date.now();

  if (room.phase === 'lobby') {
    room.players.delete(player.id);
    if (room.players.size === 0) {
      if (room.timeoutHandle) clearTimeout(room.timeoutHandle);
      rooms.delete(room.code);
      return;
    }
    if (room.hostId === player.id) {
      const nextHost = room.players.values().next().value;
      if (nextHost) room.hostId = nextHost.id;
    }
    broadcast(room, {
      type: 'room:player_left',
      playerId: player.id,
      hostId: room.hostId,
    });
  } else {
    broadcast(room, {
      type: 'room:player_updated',
      player: toPlayerSummary(player, room.hostId),
    });
    maybeEndRoom(room);
  }
}

// Cleanup idle rooms periodically
setInterval(() => {
  const cutoff = Date.now() - 2 * 60 * 60 * 1000;
  for (const [code, room] of rooms.entries()) {
    const anyConnected = Array.from(room.players.values()).some((p) => p.connected);
    if (!anyConnected && room.updatedAt < cutoff) {
      if (room.timeoutHandle) clearTimeout(room.timeoutHandle);
      rooms.delete(code);
    }
  }
}, 10 * 60 * 1000);

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, activeRooms: rooms.size });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws: WebSocket) => {
    ws.on('message', (rawData) => {
      let msg: ClientMessage;
      try {
        msg = JSON.parse(rawData.toString()) as ClientMessage;
      } catch {
        return;
      }

      if (msg.type === 'room:create') {
        const settings = sanitizeSettings(msg.settings);
        const code = generateRoomCode();
        const playerId = crypto.randomUUID();
        const totalLetters = LOCALES[settings.locale].alphabet.length;
        const player = createFreshPlayer(playerId, sanitizeName(msg.name), ws, totalLetters);

        const room: RoomState = {
          code,
          hostId: playerId,
          phase: 'lobby',
          settings,
          players: new Map([[playerId, player]]),
          deck: [],
          recentAnswers: [],
          updatedAt: Date.now(),
        };
        rooms.set(code, room);
        socketMeta.set(ws, { roomCode: code, playerId });

        send(ws, {
          type: 'room:snapshot',
          room: buildSnapshot(room, playerId),
        });
        return;
      }

      if (msg.type === 'room:join') {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          send(ws, { type: 'room:error', code: 'NOT_FOUND', message: 'Room not found' });
          return;
        }
        const existing = msg.playerId ? room.players.get(msg.playerId) : undefined;
        if (existing) {
          existing.connected = true;
          existing.socket = ws;
          existing.name = sanitizeName(msg.name || existing.name);
          socketMeta.set(ws, { roomCode: code, playerId: existing.id });
          room.updatedAt = Date.now();
          send(ws, { type: 'room:snapshot', room: buildSnapshot(room, existing.id) });
          broadcast(
            room,
            { type: 'room:player_updated', player: toPlayerSummary(existing, room.hostId) },
            existing.id
          );
          return;
        }

        if (room.phase !== 'lobby') {
          send(ws, { type: 'room:error', code: 'ALREADY_STARTED', message: 'Already started' });
          return;
        }

        if (room.players.size >= 12) {
          send(ws, { type: 'room:error', code: 'FULL', message: 'Room is full' });
          return;
        }

        const playerId = crypto.randomUUID();
        const totalLetters = LOCALES[room.settings.locale].alphabet.length;
        const player = createFreshPlayer(playerId, sanitizeName(msg.name), ws, totalLetters);
        room.players.set(playerId, player);
        room.updatedAt = Date.now();
        socketMeta.set(ws, { roomCode: code, playerId });

        send(ws, { type: 'room:snapshot', room: buildSnapshot(room, playerId) });
        broadcast(
          room,
          { type: 'room:player_joined', player: toPlayerSummary(player, room.hostId) },
          playerId
        );
        return;
      }

      if (msg.type === 'room:reconnect') {
        const code = String(msg.code || '').trim().toUpperCase();
        const room = rooms.get(code);
        if (!room) {
          send(ws, { type: 'room:error', code: 'NOT_FOUND', message: 'Room not found' });
          return;
        }
        const player = room.players.get(msg.playerId);
        if (!player) {
          send(ws, { type: 'room:error', code: 'NOT_FOUND', message: 'Player not found' });
          return;
        }
        player.connected = true;
        player.socket = ws;
        socketMeta.set(ws, { roomCode: code, playerId: player.id });
        room.updatedAt = Date.now();
        send(ws, { type: 'room:snapshot', room: buildSnapshot(room, player.id) });
        broadcast(
          room,
          { type: 'room:player_updated', player: toPlayerSummary(player, room.hostId) },
          player.id
        );
        return;
      }

      const meta = socketMeta.get(ws);
      if (!meta) return;
      const room = rooms.get(meta.roomCode);
      if (!room) return;
      const player = room.players.get(meta.playerId);
      if (!player) return;

      if (msg.type === 'room:leave') {
        handleDisconnect(ws);
        return;
      }

      if (msg.type === 'room:update_settings') {
        if (room.hostId !== player.id || room.phase !== 'lobby') return;
        room.settings = sanitizeSettings(msg.settings);
        room.updatedAt = Date.now();
        const totalLetters = LOCALES[room.settings.locale].alphabet.length;
        for (const p of room.players.values()) {
          p.statuses = Array(totalLetters).fill('pending');
        }
        for (const p of room.players.values()) {
          send(p.socket, { type: 'room:snapshot', room: buildSnapshot(room, p.id) });
        }
        return;
      }

      if (msg.type === 'room:start') {
        if (room.hostId !== player.id || room.phase !== 'lobby') return;
        handleStartRoom(room);
        return;
      }

      if (msg.type === 'room:restart') {
        if (room.hostId !== player.id || room.phase !== 'ended') return;
        handleStartRoom(room);
        return;
      }

      if (room.phase !== 'playing' || player.finished) return;

      if (msg.type === 'room:pass') {
        const idx = msg.index;
        if (idx < 0 || idx >= room.deck.length) return;
        const usingExtra = Boolean(msg.useExtra);
        if (!usingExtra && player.passLeft <= 0) return;
        if (player.statuses[idx] !== 'pending' && player.statuses[idx] !== 'passed') return;
        const unresolvedCount = player.statuses.filter(
          (s) => s === 'pending' || s === 'passed'
        ).length;
        if (unresolvedCount <= 1) return;

        if (!usingExtra) {
          player.passLeft -= 1;
        }
        player.statuses[idx] = 'passed';
        room.updatedAt = Date.now();

        broadcast(room, {
          type: 'room:player_updated',
          player: toPlayerSummary(player, room.hostId),
        });
        return;
      }

      if (msg.type === 'room:hint') {
        const idx = msg.index;
        if (idx < 0 || idx >= room.deck.length) return;
        const usingExtra = Boolean(msg.useExtra);
        if (!usingExtra && player.hintLeft <= 0) return;
        if (player.statuses[idx] !== 'pending' && player.statuses[idx] !== 'passed') return;

        const clue = room.deck[idx];
        if (!usingExtra) {
          player.hintLeft -= 1;
        }
        player.hintUsedByIndex[idx] = true;
        room.updatedAt = Date.now();

        send(ws, {
          type: 'room:hint_result',
          index: idx,
          pattern: buildHintPattern(clue.answer, room.settings.locale),
          extra: clue.hintExtra || `${clue.answer.trim().length}`,
          hintLeft: player.hintLeft,
          usedExtra: usingExtra,
        });
        return;
      }

      if (msg.type === 'room:reveal') {
        const idx = msg.index;
        if (idx < 0 || idx >= room.deck.length) return;
        if (player.statuses[idx] !== 'pending' && player.statuses[idx] !== 'passed') return;

        const clue = room.deck[idx];
        player.hintUsedByIndex[idx] = true;
        room.updatedAt = Date.now();

        send(ws, {
          type: 'room:reveal_result',
          index: idx,
          answer: clue.answer,
        });
        return;
      }

      if (msg.type === 'room:submit') {
        const idx = msg.index;
        if (idx < 0 || idx >= room.deck.length) return;
        if (player.statuses[idx] !== 'pending' && player.statuses[idx] !== 'passed') return;

        const clue = room.deck[idx];
        const userAnswer = String(msg.answer || '').trim().slice(0, 60);
        const correct = isAnswerCorrect(userAnswer, clue, room.settings.locale);
        const hintUsed = player.hintUsedByIndex[idx] || Boolean(msg.hintUsed);

        player.userAnswers[idx] = userAnswer;
        player.statuses[idx] = correct ? 'correct' : 'wrong';

        let pointsEarned = 0;
        if (correct) {
          player.streak += 1;
          const pts = calculateAnswerPoints(hintUsed, player.streak);
          player.basePoints += pts.base;
          player.streakBonus += pts.streakExtra;
          player.score = player.basePoints + player.streakBonus;
          pointsEarned = pts.total;
        } else {
          player.streak = 0;
        }

        const unresolvedLeft = player.statuses.filter(
          (s) => s === 'pending' || s === 'passed'
        ).length;
        if (unresolvedLeft === 0) {
          const allCorrect = player.statuses.every((s) => s === 'correct');
          finishPlayer(room, player, allCorrect ? 'all_correct' : 'all_answered');
        }

        room.updatedAt = Date.now();
        const summary = toPlayerSummary(player, room.hostId);

        send(ws, {
          type: 'room:submit_result',
          index: idx,
          correct,
          correctAnswer: clue.answer,
          userAnswer,
          pointsEarned,
          streak: player.streak,
          score: player.score,
          basePoints: player.basePoints,
          streakBonus: player.streakBonus,
          player: summary,
          finished: player.finished,
          endReason: player.endReason,
          scoreBreakdown: player.scoreBreakdown,
        });

        broadcast(room, { type: 'room:player_updated', player: summary }, player.id);
        maybeEndRoom(room);
        return;
      }

      if (msg.type === 'room:finish') {
        finishPlayer(room, player, msg.reason === 'timeout' ? 'timeout' : 'manual');
        room.updatedAt = Date.now();
        const summary = toPlayerSummary(player, room.hostId);
        broadcast(room, { type: 'room:player_updated', player: summary });
        maybeEndRoom(room);
      }
    });

    ws.on('close', () => {
      handleDisconnect(ws);
    });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, '.');
    const altDistPath = path.resolve(__dirname, 'dist');
    const staticDir = fs.existsSync(path.join(altDistPath, 'index.html'))
      ? altDistPath
      : distPath;
    app.use(express.static(staticDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
