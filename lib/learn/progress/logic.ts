// Pure state transitions for learner progress. No I/O – easy to unit test.
import { sanitizeLook, sanitizeRoom } from '../avatar/catalog';
import { sanitizeDeck } from '../tutor/leitner';
import type { ReviewCard, TutorState } from '../tutor/types';
import type { Attempt, CouponId, Medal, Progress } from '../types';
import {
  MAX_EQUIPPED,
  MILESTONE_MEDALS,
  couponCredits,
  getCoupon,
  skillMedal,
} from './catalog';

/** Persisted shape: the shared Progress plus bookkeeping fields. */
export interface ProgressRecord extends Progress {
  lastActiveDay: string | null; // YYYY-MM-DD (UTC)
  duelWins: number;
  duelWinStreak: number;
  // ---- profile-v2 economy (always present on records) ----
  coins: number;
  xp: number;
  ownedItemIds: string[];
  /** Skills whose completion coins were already paid (idempotency). */
  rewardedSkills: string[];
  /** Per-day count of rewarded answers per skill (anti-farming cap). */
  answerLog: { day: string; counts: Record<string, number> };
  // ---- tutor-v1 ----
  /** "Teach Valko" state per skill (continue later). */
  tutor: Record<string, TutorState>;
  /** Leitner flashcards. */
  reviewDeck: ReviewCard[];
}

export function emptyProgress(userId: string): ProgressRecord {
  return {
    userId,
    completedSkills: [],
    medals: [],
    coupons: [],
    avatar: { base: 'valko', equippedMedalIds: [] },
    streakDays: 0,
    lastActiveDay: null,
    duelWins: 0,
    duelWinStreak: 0,
    coins: 0,
    xp: 0,
    ownedItemIds: [],
    rewardedSkills: [],
    answerLog: { day: '', counts: {} },
    tutor: {},
    reviewDeck: [],
  };
}

/** Fill any missing fields (old rows / partial JSON). */
export function normalize(
  userId: string,
  raw: Partial<ProgressRecord> | null | undefined,
): ProgressRecord {
  const base = emptyProgress(userId);
  if (!raw) return base;
  const num = (v: unknown) =>
    typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
  const ownedItemIds = Array.isArray(raw.ownedItemIds) ? raw.ownedItemIds : [];
  const record: ProgressRecord = {
    ...base,
    ...raw,
    userId,
    coins: num(raw.coins),
    xp: num(raw.xp),
    ownedItemIds,
    rewardedSkills: Array.isArray(raw.rewardedSkills) ? raw.rewardedSkills : [],
    answerLog:
      raw.answerLog && typeof raw.answerLog.day === 'string'
        ? raw.answerLog
        : { day: '', counts: {} },
    tutor: sanitizeTutor(raw.tutor),
    reviewDeck: sanitizeDeck(raw.reviewDeck),
    avatar: {
      base: 'valko',
      equippedMedalIds: raw.avatar?.equippedMedalIds ?? [],
      ...(raw.avatar?.look
        ? { look: sanitizeLook(raw.avatar.look, ownedItemIds) }
        : {}),
    },
  };
  if (raw.room) record.room = sanitizeRoom(raw.room);
  return record;
}

function sanitizeTutor(raw: unknown): Record<string, TutorState> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, TutorState> = {};
  for (const [slug, v] of Object.entries(raw as Record<string, Partial<TutorState>>).slice(-100)) {
    if (!v || typeof v !== 'object') continue;
    out[slug] = {
      attempts: typeof v.attempts === 'number' ? v.attempts : 0,
      day: typeof v.day === 'string' ? v.day : '',
      best: v.best && typeof v.best === 'object' ? v.best : {},
      lastMastery: typeof v.lastMastery === 'number' ? v.lastMastery : 0,
      mastered: v.mastered === true,
      ...(v.masteredAt ? { masteredAt: v.masteredAt } : {}),
      ...(v.rewarded ? { rewarded: true } : {}),
      ...(v.stretchDone ? { stretchDone: true } : {}),
      ...(v.videoId ? { videoId: v.videoId } : {}),
    };
  }
  return out;
}

export function toPublic(record: ProgressRecord): Progress {
  const {
    lastActiveDay: _l,
    duelWins: _w,
    duelWinStreak: _s,
    rewardedSkills: _r,
    answerLog: _a,
    tutor: _t,
    reviewDeck: _d,
    ...rest
  } = record;
  return rest;
}

export function dayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function previousDay(day: string): string {
  const d = new Date(`${day}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return dayKey(d);
}

/** Streak = consecutive UTC days with at least one completed skill. */
export function touchStreak(
  record: ProgressRecord,
  now = new Date(),
): ProgressRecord {
  const today = dayKey(now);
  if (record.lastActiveDay === today) return record;
  const streakDays =
    record.lastActiveDay === previousDay(today) ? record.streakDays + 1 : 1;
  return { ...record, streakDays, lastActiveDay: today };
}

/** Streak shown to the user: drops to 0 if they skipped a whole day. */
export function liveStreak(record: ProgressRecord, now = new Date()): number {
  if (!record.lastActiveDay) return 0;
  const today = dayKey(now);
  if (
    record.lastActiveDay === today ||
    record.lastActiveDay === previousDay(today)
  ) {
    return record.streakDays;
  }
  return 0;
}

function addMedals(
  record: ProgressRecord,
  medals: Medal[],
): { record: ProgressRecord; added: Medal[] } {
  const owned = new Set(record.medals.map((m) => m.id));
  const added = medals.filter((m) => !owned.has(m.id));
  if (added.length === 0) return { record, added };
  return { record: { ...record, medals: [...record.medals, ...added] }, added };
}

/** Award arbitrary medals (no duplicates). */
export function awardMedals(
  record: ProgressRecord,
  medals: Medal[],
): { record: ProgressRecord; newMedals: Medal[] } {
  const { record: next, added } = addMedals(record, medals);
  return { record: next, newMedals: added };
}

export interface CompleteSkillInput {
  skillSlug: string;
  attempts: Attempt[];
  title?: string;
  emoji?: string;
}

export function completeSkill(
  record: ProgressRecord,
  input: CompleteSkillInput,
  now = new Date(),
): { record: ProgressRecord; newMedals: Medal[] } {
  let next = touchStreak(record, now);
  if (!next.completedSkills.includes(input.skillSlug)) {
    next = {
      ...next,
      completedSkills: [...next.completedSkills, input.skillSlug],
    };
  }

  const candidates: Medal[] = [
    skillMedal(input.skillSlug, input.title, input.emoji),
  ];
  const n = next.completedSkills.length;
  if (n >= 1) candidates.push(MILESTONE_MEDALS.firstDive);
  if (n >= 3) candidates.push(MILESTONE_MEDALS.threeSkills);
  if (n >= 10) candidates.push(MILESTONE_MEDALS.tenSkills);
  if (next.streakDays >= 3) candidates.push(MILESTONE_MEDALS.streak3);
  if (next.streakDays >= 7) candidates.push(MILESTONE_MEDALS.streak7);

  const { record: withMedals, added } = addMedals(next, candidates);
  return { record: withMedals, newMedals: added };
}

export class RewardError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export function redeemCoupon(
  record: ProgressRecord,
  couponId: CouponId,
  now = new Date(),
): ProgressRecord {
  const coupon = getCoupon(couponId);
  if (!coupon) throw new RewardError('Unknown coupon', 404);
  const { available } = couponCredits(record);
  if (available < coupon.costSkills) {
    throw new RewardError(
      `You need ${coupon.costSkills - available} more completed skill(s) for this coupon.`,
      409,
    );
  }
  return {
    ...record,
    coupons: [
      ...record.coupons,
      { id: couponId, redeemedAt: now.toISOString() },
    ],
  };
}

export function equipMedals(
  record: ProgressRecord,
  medalIds: string[],
): ProgressRecord {
  const owned = new Set(record.medals.map((m) => m.id));
  const unique = Array.from(new Set(medalIds));
  if (unique.some((id) => !owned.has(id))) {
    throw new RewardError("You can only equip medals you've earned.", 403);
  }
  if (unique.length > MAX_EQUIPPED) {
    throw new RewardError(`Valko only has ${MAX_EQUIPPED} medal slots.`);
  }
  return {
    ...record,
    avatar: { ...record.avatar, base: 'valko', equippedMedalIds: unique },
  };
}

/** Called by the duel engine when a match ends. */
export function recordDuelResult(
  record: ProgressRecord,
  won: boolean,
): { record: ProgressRecord; newMedals: Medal[] } {
  const next: ProgressRecord = won
    ? {
        ...record,
        duelWins: record.duelWins + 1,
        duelWinStreak: record.duelWinStreak + 1,
      }
    : { ...record, duelWinStreak: 0 };
  const candidates: Medal[] = [];
  if (next.duelWins >= 1) candidates.push(MILESTONE_MEDALS.firstDuelWin);
  if (next.duelWinStreak >= 3) candidates.push(MILESTONE_MEDALS.duelStreak3);
  const { record: withMedals, added } = addMedals(next, candidates);
  return { record: withMedals, newMedals: added };
}
