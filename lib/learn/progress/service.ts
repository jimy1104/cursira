import 'server-only';

import type { CouponId, Medal, RewardGrant } from '../types';
import {
  buyItem,
  equipItem,
  levelFromXp,
  type ProfilePatch,
  rewardAnswer,
  rewardComplete,
  updateProfile,
} from './economy';
import { COUPONS, couponCredits, MILESTONE_MEDALS, type ProgressSnapshot } from './catalog';
import {
  awardMedals,
  type CompleteSkillInput,
  completeSkill,
  equipMedals,
  liveStreak,
  normalize,
  type ProgressRecord,
  recordDuelResult,
  redeemCoupon,
  toPublic,
} from './logic';
import { getProgressStore } from './store';

// Per-user serialisation so concurrent requests don't lose updates
// (within one instance; Postgres upserts are last-write-wins across instances).
const locks = new Map<string, Promise<unknown>>();

async function withUser<T>(
  userId: string,
  fn: (record: ProgressRecord) => Promise<{ record: ProgressRecord; result: T }>,
): Promise<T> {
  const prev = locks.get(userId) ?? Promise.resolve();
  const run = prev.catch(() => undefined).then(async () => {
    const store = await getProgressStore();
    const record = normalize(userId, await store.get(userId));
    const { record: next, result } = await fn(record);
    if (next !== record) await store.save(next);
    return result;
  });
  locks.set(userId, run);
  try {
    return await run;
  } finally {
    if (locks.get(userId) === run) locks.delete(userId);
  }
}

export function snapshot(
  record: ProgressRecord,
  newMedals?: Medal[],
): ProgressSnapshot & { duel: { wins: number; winStreak: number } } {
  const progress = { ...toPublic(record), streakDays: liveStreak(record) };
  return {
    progress,
    level: levelFromXp(record.xp),
    credits: couponCredits(record),
    coupons: COUPONS,
    duel: { wins: record.duelWins, winStreak: record.duelWinStreak },
    ...(newMedals ? { newMedals } : {}),
  };
}

export async function getProgress(userId: string) {
  const store = await getProgressStore();
  return snapshot(normalize(userId, await store.get(userId)));
}

export async function markSkillComplete(
  userId: string,
  input: CompleteSkillInput,
) {
  const store = await getProgressStore();
  await store
    .recordAttempts(userId, input.skillSlug, input.attempts)
    .catch((e) => console.warn('[learn/progress] attempts not saved', e));
  return withUser(userId, async (record) => {
    const { record: done, newMedals } = completeSkill(record, input);
    const { record: next, grant } = rewardComplete(done, input.skillSlug);
    return { record: next, result: { ...snapshot(next, newMedals), reward: grant } };
  });
}

export async function redeem(userId: string, couponId: CouponId) {
  return withUser(userId, async (record) => {
    const next = redeemCoupon(record, couponId);
    return { record: next, result: snapshot(next) };
  });
}

export async function equip(userId: string, medalIds: string[]) {
  return withUser(userId, async (record) => {
    const next = equipMedals(record, medalIds);
    return { record: next, result: snapshot(next) };
  });
}

export async function recordDuel(userId: string, won: boolean) {
  return withUser(userId, async (record) => {
    const { record: next, newMedals } = recordDuelResult(record, won);
    return {
      record: next,
      result: { winStreak: next.duelWinStreak, wins: next.duelWins, newMedals },
    };
  });
}

// ---- profile-v2 ----

export async function reward(
  userId: string,
  kind: 'answer' | 'complete',
  skillSlug: string,
): Promise<ReturnType<typeof snapshot> & { reward: RewardGrant }> {
  return withUser(userId, async (record) => {
    const { record: next, grant } =
      kind === 'answer'
        ? rewardAnswer(record, skillSlug)
        : rewardComplete(record, skillSlug);
    return { record: next, result: { ...snapshot(next), reward: grant } };
  });
}

export async function buy(userId: string, itemId: string, equipNow = true) {
  return withUser(userId, async (record) => {
    let next = buyItem(record, itemId);
    if (equipNow) next = equipItem(next, itemId, true);
    return { record: next, result: snapshot(next) };
  });
}

export async function equipShopItem(userId: string, itemId: string, equipped: boolean) {
  return withUser(userId, async (record) => {
    const next = equipItem(record, itemId, equipped);
    return { record: next, result: snapshot(next) };
  });
}

export async function editProfile(userId: string, patch: ProfilePatch) {
  return withUser(userId, async (record) => {
    const next = updateProfile(record, patch);
    return { record: next, result: snapshot(next) };
  });
}

/** "Your turn" project submitted: first-project medal (once). */
export async function awardProjectMedal(userId: string): Promise<Medal[]> {
  return withUser(userId, async (record) => {
    const { record: next, newMedals } = awardMedals(record, [MILESTONE_MEDALS.firstProject]);
    return { record: next, result: newMedals };
  });
}
