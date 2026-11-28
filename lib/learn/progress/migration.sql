-- Deep Dive learning tables. Apply manually (psql "$POSTGRES_URL" -f lib/learn/progress/migration.sql)
-- Safe to re-run.

CREATE TABLE IF NOT EXISTS "LearnProgress" (
  "userId" text PRIMARY KEY NOT NULL,
  "completedSkills" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "medals" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "coupons" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "equippedMedalIds" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "streakDays" integer DEFAULT 0 NOT NULL,
  "lastActiveDay" text,
  "duelWins" integer DEFAULT 0 NOT NULL,
  "duelWinStreak" integer DEFAULT 0 NOT NULL,
  "updatedAt" timestamp DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "LearnAttempt" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "userId" text NOT NULL,
  "skillSlug" text NOT NULL,
  "questionId" text NOT NULL,
  "correct" boolean NOT NULL,
  "answeredAt" timestamp NOT NULL
);

CREATE INDEX IF NOT EXISTS "LearnAttempt_user_skill_idx"
  ON "LearnAttempt" ("userId", "skillSlug");

-- profile-v2: character look, room style, coins/xp and owned shop items.
ALTER TABLE "LearnProgress"
  ADD COLUMN IF NOT EXISTS "profile" jsonb DEFAULT '{}'::jsonb NOT NULL;
