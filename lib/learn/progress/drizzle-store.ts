import 'server-only';

import { eq, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import type { Attempt } from '../types';
import { normalize, type ProgressRecord } from './logic';
import { learnAttempt, learnProgress } from './schema';
import type { ProgressStore } from './store';

export class DrizzleProgressStore implements ProgressStore {
  readonly kind = 'postgres' as const;
  private db;

  constructor(url: string) {
    this.db = drizzle(postgres(url, { max: 5 }));
  }

  /** Fails fast if the DB or the LearnProgress table is missing. */
  async ping() {
    await this.db.execute(sql`select 1 from "LearnProgress" limit 1`);
    // profile-v2 column; idempotent so older databases upgrade themselves.
    await this.db.execute(
      sql`alter table "LearnProgress" add column if not exists "profile" jsonb default '{}'::jsonb not null`,
    );
  }

  async get(userId: string): Promise<ProgressRecord | null> {
    const [row] = await this.db
      .select()
      .from(learnProgress)
      .where(eq(learnProgress.userId, userId))
      .limit(1);
    if (!row) return null;
    const profile = row.profile ?? {};
    return normalize(userId, {
      ...profile,
      completedSkills: row.completedSkills,
      medals: row.medals,
      coupons: row.coupons,
      avatar: {
        base: 'valko',
        equippedMedalIds: row.equippedMedalIds,
        ...(profile.look ? { look: profile.look } : {}),
      },
      streakDays: row.streakDays,
      lastActiveDay: row.lastActiveDay,
      duelWins: row.duelWins,
      duelWinStreak: row.duelWinStreak,
    });
  }

  async save(record: ProgressRecord) {
    const values = {
      userId: record.userId,
      completedSkills: record.completedSkills,
      medals: record.medals,
      coupons: record.coupons,
      equippedMedalIds: record.avatar.equippedMedalIds,
      streakDays: record.streakDays,
      lastActiveDay: record.lastActiveDay,
      duelWins: record.duelWins,
      duelWinStreak: record.duelWinStreak,
      profile: {
        displayName: record.displayName,
        look: record.avatar.look,
        room: record.room,
        recentColors: record.recentColors,
        coins: record.coins,
        xp: record.xp,
        ownedItemIds: record.ownedItemIds,
        rewardedSkills: record.rewardedSkills,
        answerLog: record.answerLog,
        tutor: record.tutor,
        reviewDeck: record.reviewDeck,
      },
      updatedAt: new Date(),
    };
    const { userId: _id, ...update } = values;
    await this.db
      .insert(learnProgress)
      .values(values)
      .onConflictDoUpdate({ target: learnProgress.userId, set: update });
  }

  async recordAttempts(userId: string, skillSlug: string, attempts: Attempt[]) {
    if (attempts.length === 0) return;
    await this.db.insert(learnAttempt).values(
      attempts.map((a) => ({
        userId,
        skillSlug,
        questionId: a.questionId,
        correct: a.correct,
        answeredAt: new Date(a.answeredAt),
      })),
    );
  }
}
