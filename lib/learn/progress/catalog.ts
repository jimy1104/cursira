// Client-safe catalog for rewards: coupons, medal factories and avatar slots.
// No server imports here – the profile UI imports this file too.
import type { Coupon, CouponId, Medal, Progress } from '../types';

export const COUPONS: Coupon[] = [
  {
    id: 'tell-me-a-secret',
    title: 'Tell me a secret',
    description: "Tell me something you're hiding.",
    costSkills: 3,
  },
  {
    id: 'infernal-punishment',
    title: 'Infernal punishment',
    description:
      'One infernal punishment of your choice. No appeals, no mercy.',
    costSkills: 10,
  },
];

export function getCoupon(id: CouponId): Coupon | undefined {
  return COUPONS.find((c) => c.id === id);
}

export function isCouponId(value: unknown): value is CouponId {
  return COUPONS.some((c) => c.id === value);
}

/** Positions (in % of the character box) where medals get pinned on Valko. */
export const AVATAR_SLOTS: { id: string; label: string; x: number; y: number }[] =
  [
    { id: 'hat', label: 'Hat tip', x: 70, y: 28 },
    { id: 'ear', label: 'Ear', x: 24, y: 40 },
    { id: 'box-left', label: 'Box (left)', x: 24, y: 80 },
    { id: 'box-center', label: 'Box (center)', x: 50, y: 85 },
    { id: 'box-right', label: 'Box (right)', x: 78, y: 78 },
  ];

export const MAX_EQUIPPED = AVATAR_SLOTS.length;

export function prettifySlug(slug: string): string {
  return slug
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1))
    .join(' ');
}

export function skillMedal(
  skillSlug: string,
  title?: string,
  emoji?: string,
): Medal {
  return {
    id: `skill:${skillSlug}`,
    title: `${title ?? prettifySlug(skillSlug)}`,
    icon: emoji ?? '🏅',
    skillSlug,
  };
}

/** Milestone medals awarded automatically. */
export const MILESTONE_MEDALS = {
  firstDive: { id: 'milestone:first-dive', title: 'First Dive', icon: '🤿' },
  threeSkills: { id: 'milestone:3-skills', title: 'Reef Explorer', icon: '🐠' },
  tenSkills: { id: 'milestone:10-skills', title: 'Abyss Master', icon: '🦑' },
  streak3: { id: 'milestone:streak-3', title: '3-Day Tide', icon: '🌊' },
  streak7: { id: 'milestone:streak-7', title: 'Week of Waves', icon: '🔱' },
  firstDuelWin: { id: 'duel:first-win', title: 'Duel Victor', icon: '⚔️' },
  duelStreak3: { id: 'duel:streak-3', title: 'Unstoppable Current', icon: '🦈' },
  firstProject: { id: 'milestone:first-project', title: 'Blueprint Diver', icon: '📐' },
  taughtValko: { id: 'milestone:taught-valko', title: 'Taught Valko', icon: '🎓' },
} satisfies Record<string, Medal>;

/** Skills are spent on coupons: credits = completed skills − spent. */
export function couponCredits(progress: Progress) {
  const spent = progress.coupons.reduce(
    (sum, c) => sum + (getCoupon(c.id)?.costSkills ?? 0),
    0,
  );
  return {
    earned: progress.completedSkills.length,
    spent,
    available: Math.max(0, progress.completedSkills.length - spent),
  };
}

/** Shape returned by GET/POST /api/progress. */
export interface ProgressSnapshot {
  progress: Progress;
  credits: { earned: number; spent: number; available: number };
  coupons: Coupon[];
  newMedals?: Medal[];
  /** profile-v2: level derived from progress.xp. */
  level?: { level: number; xpInto: number; xpNeeded: number };
  reward?: import('../types').RewardGrant;
}
