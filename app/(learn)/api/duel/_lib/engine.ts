// Pure duel state machine. All functions mutate the given Room and return
// whether something changed; persistence/broadcast lives in ./server.ts.
//
// lobby ──(all ready)──▶ countdown ──▶ question ──(first correct | all wrong | timeout)──▶ reveal
//                                         ▲                                                  │
//                                         └──────────────(more rounds)───────────────────────┘
//                                                                                            ▼
//                                                     finished ──(everyone taps rematch)──▶ countdown
import type { Medal } from '@/lib/learn/types';
import type {
  DuelAnswer,
  DuelPack,
  DuelQuestion,
  DuelStatus,
  DuelView,
  PublicQuestion,
  RoundResult,
} from './types';

export const MAX_PLAYERS = 2;
export const ROUNDS_PER_MATCH = 7;
const COUNTDOWN_MS = 3_000;
const REVEAL_MS = 3_500;
const QUESTION_MS: Record<DuelQuestion['kind'], number> = {
  'multiple-choice': 15_000,
  riddle: 25_000,
  'match-pairs': 30_000,
};

export interface Player {
  id: string;
  token: string;
  userId: string;
  name: string;
  score: number;
  roundsWon: number;
  matchesWon: number;
  ready: boolean;
  connections: number;
  lastSeen: number;
  wantsRematch: boolean;
  lockedOut: boolean;
  winStreak: number;
}

export interface Room {
  code: string;
  pack: DuelPack;
  hostId: string;
  players: Player[];
  status: DuelStatus;
  rounds: DuelQuestion[];
  /** match-pairs: shuffled position -> original pair index */
  rightOrder: number[];
  round: number;
  roundStartedAt: number | null;
  phaseEndsAt: number | null;
  currentAnswers: RoundResult['answers'];
  results: RoundResult[];
  winnerId: string | null;
  matchNumber: number;
  rewards: Record<string, { winStreak: number; newMedals: Medal[] }>;
  createdAt: number;
  updatedAt: number;
  version: number;
}

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Random rounds, but try to include every question kind. */
export function pickRounds(pack: DuelPack, n = ROUNDS_PER_MATCH): DuelQuestion[] {
  const shuffled = shuffle(pack.questions);
  const firstOfKind = new Map<string, DuelQuestion>();
  for (const q of shuffled) if (!firstOfKind.has(q.kind)) firstOfKind.set(q.kind, q);
  const picked = [...firstOfKind.values()];
  for (const q of shuffled) {
    if (picked.length >= n) break;
    if (!picked.includes(q)) picked.push(q);
  }
  return shuffle(picked.slice(0, n));
}

export function createRoom(
  code: string,
  pack: DuelPack,
  host: Player,
  now = Date.now(),
): Room {
  return {
    code,
    pack,
    hostId: host.id,
    players: [host],
    status: 'lobby',
    rounds: pickRounds(pack),
    rightOrder: [],
    round: 0,
    roundStartedAt: null,
    phaseEndsAt: null,
    currentAnswers: [],
    results: [],
    winnerId: null,
    matchNumber: 1,
    rewards: {},
    createdAt: now,
    updatedAt: now,
    version: 0,
  };
}

export function newPlayer(
  id: string,
  token: string,
  userId: string,
  name: string,
  winStreak = 0,
): Player {
  return {
    id,
    token,
    userId,
    name,
    score: 0,
    roundsWon: 0,
    matchesWon: 0,
    ready: false,
    connections: 0,
    lastSeen: Date.now(),
    wantsRematch: false,
    lockedOut: false,
    winStreak,
  };
}

function startRound(room: Room, now: number) {
  const q = room.rounds[room.round];
  room.status = 'question';
  room.roundStartedAt = now;
  room.phaseEndsAt = now + QUESTION_MS[q.kind];
  room.currentAnswers = [];
  room.rightOrder =
    q.kind === 'match-pairs' ? shuffle(q.pairs.map((_, i) => i)) : [];
  for (const p of room.players) p.lockedOut = false;
}

function describeAnswer(q: DuelQuestion): string {
  switch (q.kind) {
    case 'multiple-choice':
      return q.options[q.answerIndex];
    case 'riddle':
      return q.answer;
    case 'match-pairs':
      return q.pairs.map((p) => `${p.left} → ${p.right}`).join(' · ');
  }
}

function endRound(room: Room, winnerId: string | null, now: number) {
  const q = room.rounds[room.round];
  const winnerAnswer = room.currentAnswers.find(
    (a) => a.playerId === winnerId && a.correct,
  );
  room.results.push({
    round: room.round,
    winnerId,
    winnerMs: winnerAnswer?.ms ?? null,
    correctAnswer: describeAnswer(q),
    answers: [...room.currentAnswers],
  });
  room.status = 'reveal';
  room.phaseEndsAt = now + REVEAL_MS;
}

function finishMatch(room: Room) {
  room.status = 'finished';
  room.phaseEndsAt = null;
  const sorted = [...room.players].sort((a, b) => b.score - a.score);
  const tie = sorted.length > 1 && sorted[0].score === sorted[1].score;
  room.winnerId = tie || sorted.length === 0 ? null : sorted[0].id;
  const winner = room.players.find((p) => p.id === room.winnerId);
  if (winner) winner.matchesWon += 1;
}

/** Apply every time-based transition that is due. */
export function advance(room: Room, now = Date.now()): boolean {
  let changed = false;
  while (room.phaseEndsAt !== null && room.phaseEndsAt <= now) {
    changed = true;
    const at = room.phaseEndsAt;
    if (room.status === 'countdown') {
      startRound(room, at);
    } else if (room.status === 'question') {
      endRound(room, null, at);
    } else if (room.status === 'reveal') {
      if (room.round + 1 < room.rounds.length) {
        room.round += 1;
        startRound(room, at);
      } else {
        finishMatch(room);
      }
    } else {
      room.phaseEndsAt = null;
    }
  }
  return changed;
}

function startCountdown(room: Room, now: number) {
  room.status = 'countdown';
  room.phaseEndsAt = now + COUNTDOWN_MS;
  room.round = 0;
  room.results = [];
  room.currentAnswers = [];
  room.winnerId = null;
  room.rewards = {};
  for (const p of room.players) {
    p.score = 0;
    p.roundsWon = 0;
    p.lockedOut = false;
    p.wantsRematch = false;
  }
}

export function setReady(room: Room, playerId: string, ready: boolean, now = Date.now()) {
  if (room.status !== 'lobby') return false;
  const p = room.players.find((x) => x.id === playerId);
  if (!p) return false;
  p.ready = ready;
  if (room.players.length >= 2 && room.players.every((x) => x.ready)) {
    startCountdown(room, now);
  }
  return true;
}

export function requestRematch(room: Room, playerId: string, now = Date.now()) {
  if (room.status !== 'finished') return false;
  const p = room.players.find((x) => x.id === playerId);
  if (!p) return false;
  p.wantsRematch = true;
  if (room.players.length >= 2 && room.players.every((x) => x.wantsRematch)) {
    room.matchNumber += 1;
    room.rounds = pickRounds(room.pack);
    startCountdown(room, now);
  }
  return true;
}

export function normalizeText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/^(the|a|an) /, '');
}

export function isCorrect(room: Room, answer: DuelAnswer): boolean {
  const q = room.rounds[room.round];
  switch (q.kind) {
    case 'multiple-choice':
      return typeof answer === 'number' && answer === q.answerIndex;
    case 'riddle': {
      if (typeof answer !== 'string') return false;
      const given = normalizeText(answer);
      return [q.answer, ...(q.accept ?? [])].some(
        (a) => normalizeText(a) === given,
      );
    }
    case 'match-pairs':
      return (
        Array.isArray(answer) &&
        answer.length === q.pairs.length &&
        answer.every((shuffledIdx, leftIdx) => room.rightOrder[shuffledIdx] === leftIdx)
      );
  }
}

export type AnswerOutcome =
  | { ok: true; correct: boolean; won: boolean; ms: number }
  | { ok: false; reason: string };

export function submitAnswer(
  room: Room,
  playerId: string,
  round: number,
  answer: DuelAnswer,
  now = Date.now(),
): AnswerOutcome {
  advance(room, now);
  if (room.status !== 'question' || room.round !== round) {
    return { ok: false, reason: 'Round is over' };
  }
  const p = room.players.find((x) => x.id === playerId);
  if (!p) return { ok: false, reason: 'Not in this room' };
  if (p.lockedOut) return { ok: false, reason: 'Already answered' };

  const ms = now - (room.roundStartedAt ?? now);
  const correct = isCorrect(room, answer);
  room.currentAnswers.push({ playerId, correct, ms });
  p.lockedOut = true;

  if (correct) {
    const q = room.rounds[room.round];
    const speedBonus = Math.max(
      0,
      Math.round(50 * (1 - ms / QUESTION_MS[q.kind])),
    );
    p.score += 100 + speedBonus;
    p.roundsWon += 1;
    endRound(room, playerId, now);
    return { ok: true, correct, won: true, ms };
  }
  if (room.players.every((x) => x.lockedOut)) endRound(room, null, now);
  return { ok: true, correct, won: false, ms };
}

function publicQuestion(room: Room): PublicQuestion | null {
  if (room.status !== 'question' && room.status !== 'reveal') return null;
  const q = room.rounds[room.round];
  if (!q) return null;
  switch (q.kind) {
    case 'multiple-choice':
      return {
        kind: q.kind,
        id: q.id,
        prompt: q.prompt,
        options: q.options,
        imageUrl: q.imageUrl,
      };
    case 'riddle':
      return {
        kind: q.kind,
        id: q.id,
        prompt: q.prompt,
        imageUrl: q.imageUrl,
        hint: q.hint,
        hintAt: (room.roundStartedAt ?? 0) + QUESTION_MS.riddle / 2,
        letters: q.answer.replace(/\s/g, '').length,
      };
    case 'match-pairs':
      return {
        kind: q.kind,
        id: q.id,
        prompt: q.prompt ?? 'Match the pairs.',
        left: q.pairs.map((p) => p.left),
        right: room.rightOrder.map((i) => q.pairs[i].right),
      };
  }
}

export function toView(room: Room, you: string | null, now = Date.now()): DuelView {
  return {
    code: room.code,
    status: room.status,
    you,
    packTitle: room.pack.title,
    packEmoji: room.pack.emoji,
    skillSlug: room.pack.slug,
    players: room.players.map((p) => ({
      id: p.id,
      name: p.name,
      score: p.score,
      roundsWon: p.roundsWon,
      matchesWon: p.matchesWon,
      ready: p.ready,
      online: p.connections > 0,
      wantsRematch: p.wantsRematch,
      isHost: p.id === room.hostId,
      lockedOut: p.lockedOut,
      winStreak: p.winStreak,
    })),
    maxPlayers: MAX_PLAYERS,
    round: room.round,
    totalRounds: room.rounds.length,
    phaseEndsAt: room.phaseEndsAt,
    roundStartedAt: room.roundStartedAt,
    serverNow: now,
    question: publicQuestion(room),
    lastResult: room.results.at(-1) ?? null,
    winnerId: room.winnerId,
    matchNumber: room.matchNumber,
    rewards: room.rewards,
  };
}
