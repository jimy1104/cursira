// Learning tables live here (not in lib/db/schema.ts) so the chat schema stays
// untouched. Apply lib/learn/progress/migration.sql to create them.
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import type { ReviewCard, TutorState } from '../tutor/types';
import type { AvatarLook, CouponId, Medal, RoomStyle } from '../types';

export interface LearnProfileJson {
  displayName?: string;
  look?: AvatarLook;
  room?: RoomStyle;
  recentColors?: string[];
  coins?: number;
  xp?: number;
  ownedItemIds?: string[];
  rewardedSkills?: string[];
  answerLog?: { day: string; counts: Record<string, number> };
  tutor?: Record<string, TutorState>;
  reviewDeck?: ReviewCard[];
}

export const learnProgress = pgTable('LearnProgress', {
  userId: text('userId').primaryKey().notNull(),
  completedSkills: jsonb('completedSkills').$type<string[]>().notNull().default([]),
  medals: jsonb('medals').$type<Medal[]>().notNull().default([]),
  coupons: jsonb('coupons')
    .$type<{ id: CouponId; redeemedAt?: string }[]>()
    .notNull()
    .default([]),
  equippedMedalIds: jsonb('equippedMedalIds').$type<string[]>().notNull().default([]),
  streakDays: integer('streakDays').notNull().default(0),
  lastActiveDay: text('lastActiveDay'),
  duelWins: integer('duelWins').notNull().default(0),
  duelWinStreak: integer('duelWinStreak').notNull().default(0),
  /** profile-v2: name, look, room, coins/xp, owned items, reward bookkeeping. */
  profile: jsonb('profile').$type<LearnProfileJson>().notNull().default({}),
  updatedAt: timestamp('updatedAt').notNull().defaultNow(),
});

export type LearnProgressRow = typeof learnProgress.$inferSelect;

export const learnAttempt = pgTable(
  'LearnAttempt',
  {
    id: uuid('id').primaryKey().notNull().defaultRandom(),
    userId: text('userId').notNull(),
    skillSlug: text('skillSlug').notNull(),
    questionId: text('questionId').notNull(),
    correct: boolean('correct').notNull(),
    answeredAt: timestamp('answeredAt').notNull(),
  },
  (table) => ({
    userSkillIdx: index('LearnAttempt_user_skill_idx').on(
      table.userId,
      table.skillSlug,
    ),
  }),
);
