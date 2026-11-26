import 'server-only';

import { getProgress, recordDuel } from '@/lib/learn/progress/service';
import {
  advance,
  createRoom,
  MAX_PLAYERS,
  newPlayer,
  type Room,
  requestRematch,
  setReady,
  submitAnswer,
  toView,
} from './engine';
import { findPack, getPack, sanitizeQuestions } from './sample-pack';
import { getDuelStore } from './store';
import type { DuelAnswer, DuelCredentials, DuelPack } from './types';

export class DuelError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 2 * 60 * 60 * 1000;

function randomCode(len = 5) {
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

export function normalizeCode(code: string) {
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

function cleanName(name: unknown): string {
  const n = typeof name === 'string' ? name.trim().slice(0, 24) : '';
  return n || `Diver ${Math.floor(100 + Math.random() * 900)}`;
}

// ---- timers & locking (per process) --------------------------------------

const g = globalThis as unknown as {
  __duelTimers?: Map<string, ReturnType<typeof setTimeout>>;
  __duelLocks?: Map<string, Promise<unknown>>;
  __duelSweeper?: ReturnType<typeof setInterval>;
};
if (!g.__duelTimers) g.__duelTimers = new Map();
if (!g.__duelLocks) g.__duelLocks = new Map();
const timers = g.__duelTimers;
const locks = g.__duelLocks;

if (!g.__duelSweeper) {
  g.__duelSweeper = setInterval(async () => {
    const store = getDuelStore();
    for (const code of await store.staleCodes(Date.now() - ROOM_TTL_MS)) {
      clearTimeout(timers.get(code));
      timers.delete(code);
      await store.delete(code);
    }
  }, 10 * 60 * 1000);
  g.__duelSweeper.unref?.();
}

function schedule(room: Room) {
  clearTimeout(timers.get(room.code));
  timers.delete(room.code);
  if (room.phaseEndsAt === null) return;
  const delay = Math.max(0, room.phaseEndsAt - Date.now()) + 15;
  const t = setTimeout(() => {
    timers.delete(room.code);
    void mutate(room.code, () => true).catch(() => undefined);
  }, delay);
  t.unref?.();
  timers.set(room.code, t);
}

/** Serialised read-modify-write of one room, then save + broadcast. */
async function mutate<T>(code: string, fn: (room: Room) => T): Promise<T> {
  const prev = locks.get(code) ?? Promise.resolve();
  const run = prev
    .catch(() => undefined)
    .then(async () => {
      const store = getDuelStore();
      const room = await store.get(code);
      if (!room) throw new DuelError('Room not found', 404);
      const before = `${room.status}:${room.matchNumber}`;
      advance(room);
      const result = fn(room);
      advance(room);
      await store.save(room);
      schedule(room);
      if (room.status === 'finished' && before !== `finished:${room.matchNumber}`) {
        void awardRewards(room.code, room.matchNumber);
      }
      return result;
    });
  locks.set(code, run);
  try {
    return await run;
  } finally {
    if (locks.get(code) === run) locks.delete(code);
  }
}

async function awardRewards(code: string, matchNumber: number) {
  const store = getDuelStore();
  const room = await store.get(code);
  if (!room || room.matchNumber !== matchNumber) return;
  const distinctUsers = new Set(room.players.map((p) => p.userId));
  // Same person in two tabs: no streak farming.
  if (distinctUsers.size < room.players.length) return;
  const outcomes = await Promise.all(
    room.players.map(async (p) => {
      if (room.winnerId === null) return { p, res: null };
      try {
        return { p, res: await recordDuel(p.userId, p.id === room.winnerId) };
      } catch (error) {
        console.warn('[duel] could not record result', error);
        return { p, res: null };
      }
    }),
  );
  await mutate(code, (r) => {
    if (r.matchNumber !== matchNumber) return;
    for (const { p, res } of outcomes) {
      const player = r.players.find((x) => x.id === p.id);
      if (!player || !res) continue;
      player.winStreak = res.winStreak;
      r.rewards[p.id] = { winStreak: res.winStreak, newMedals: res.newMedals };
    }
  }).catch(() => undefined);
}

/**
 * Questions for a skill without a built-in pack: reuse the curated lesson
 * (checkpoints + practice games). Falls back to the sample packs when the
 * curation pipeline is unavailable, slow or only has mock content.
 */
async function packFromLesson(skillSlug: string): Promise<DuelPack | null> {
  try {
    const { getSampleSkill } = await import('@/lib/learn/skills');
    const skill = getSampleSkill(skillSlug);
    if (!skill) return null;
    const { getLesson } = await import('@/lib/learn/curation');
    const lesson = await Promise.race([
      getLesson(skill.slug, skill.title),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 8_000)),
    ]);
    if (!lesson || lesson.mock) return null;
    const questions = sanitizeQuestions([...lesson.practice, ...lesson.checkpoints]);
    if (questions.length < 3) return null;
    return { slug: skill.slug, title: skill.title, emoji: skill.emoji, questions };
  } catch (error) {
    console.warn('[duel] lesson questions unavailable', error);
    return null;
  }
}

async function currentWinStreak(userId: string) {
  try {
    return (await getProgress(userId)).duel.winStreak;
  } catch {
    return 0;
  }
}

function authorize(room: Room, playerId: string, token: string) {
  const p = room.players.find((x) => x.id === playerId);
  if (!p || p.token !== token) throw new DuelError('Not a player in this room', 403);
  return p;
}

// ---- public API ------------------------------------------------------------

export async function createDuel(opts: {
  userId: string;
  name?: unknown;
  packSlug?: string;
  questions?: unknown;
  packTitle?: string;
}): Promise<DuelCredentials> {
  const store = getDuelStore();
  let pack: DuelPack =
    findPack(opts.packSlug) ??
    (opts.packSlug ? await packFromLesson(opts.packSlug) : null) ??
    getPack(undefined);
  const custom = sanitizeQuestions(opts.questions);
  if (custom.length >= 3) {
    pack = {
      slug: opts.packSlug ?? 'custom',
      title: opts.packTitle?.slice(0, 60) || 'Custom duel',
      emoji: '🎯',
      questions: custom,
    };
  }
  let code = randomCode();
  for (let i = 0; i < 10 && (await store.exists(code)); i++) code = randomCode();

  const host = newPlayer(
    crypto.randomUUID(),
    crypto.randomUUID(),
    opts.userId,
    cleanName(opts.name),
    await currentWinStreak(opts.userId),
  );
  const room = createRoom(code, pack, host);
  await store.save(room);
  return { code, playerId: host.id, token: host.token };
}

export async function joinDuel(
  rawCode: string,
  opts: { userId: string; name?: unknown },
): Promise<DuelCredentials> {
  const code = normalizeCode(rawCode);
  const winStreak = await currentWinStreak(opts.userId);
  return mutate(code, (room) => {
    if (room.players.length >= MAX_PLAYERS) {
      throw new DuelError('This duel is already full', 409);
    }
    if (room.status !== 'lobby') {
      throw new DuelError('This duel has already started', 409);
    }
    const p = newPlayer(
      crypto.randomUUID(),
      crypto.randomUUID(),
      opts.userId,
      cleanName(opts.name),
      winStreak,
    );
    room.players.push(p);
    return { code, playerId: p.id, token: p.token };
  });
}

export async function answerDuel(
  rawCode: string,
  playerId: string,
  token: string,
  round: number,
  answer: DuelAnswer,
) {
  return mutate(normalizeCode(rawCode), (room) => {
    authorize(room, playerId, token);
    return submitAnswer(room, playerId, round, answer);
  });
}

export type DuelAction = 'ready' | 'unready' | 'rematch' | 'leave';

export async function actOnDuel(
  rawCode: string,
  playerId: string,
  token: string,
  action: DuelAction,
) {
  return mutate(normalizeCode(rawCode), (room) => {
    authorize(room, playerId, token);
    switch (action) {
      case 'ready':
        return setReady(room, playerId, true);
      case 'unready':
        return setReady(room, playerId, false);
      case 'rematch':
        return requestRematch(room, playerId);
      case 'leave': {
        if (room.status === 'lobby') {
          room.players = room.players.filter((p) => p.id !== playerId);
          if (room.hostId === playerId && room.players[0]) {
            room.hostId = room.players[0].id;
          }
        }
        return true;
      }
    }
  });
}

/** Public, unauthenticated summary (used for invites / "friend is waiting"). */
export async function peekDuel(rawCode: string) {
  const room = await getDuelStore().get(normalizeCode(rawCode));
  if (!room) return null;
  advance(room);
  return toView(room, null);
}

/**
 * Subscribe a player's SSE stream. Marks them online while connected.
 * Returns an unsubscribe function.
 */
export async function connectDuel(
  rawCode: string,
  playerId: string | null,
  token: string | null,
  send: (payload: string) => void,
): Promise<() => void> {
  const code = normalizeCode(rawCode);
  const store = getDuelStore();
  const room = await store.get(code);
  if (!room) throw new DuelError('Room not found', 404);
  const isPlayer = Boolean(
    playerId && token && room.players.some((p) => p.id === playerId && p.token === token),
  );
  const you = isPlayer ? playerId : null;

  const unsubscribe = store.subscribe(code, (r) => {
    send(JSON.stringify(toView(r, you)));
  });

  if (isPlayer && you) {
    await mutate(code, (r) => {
      const p = r.players.find((x) => x.id === you);
      if (p) {
        p.connections += 1;
        p.lastSeen = Date.now();
      }
    });
  } else {
    send(JSON.stringify(toView(room, null)));
  }

  return () => {
    unsubscribe();
    if (isPlayer && you) {
      void mutate(code, (r) => {
        const p = r.players.find((x) => x.id === you);
        if (p) {
          p.connections = Math.max(0, p.connections - 1);
          p.lastSeen = Date.now();
        }
      }).catch(() => undefined);
    }
  };
}
