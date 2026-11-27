// Shared contract for the "Deep Dive" learning app (app/(learn)).
// Every agent builds against these types. Change them only additively.

export type SkillCategory =
  | 'first-aid'
  | 'programming'
  | 'ai'
  | 'sign-language'
  | 'drawing'
  | 'productivity'
  | 'other';

export interface Skill {
  slug: string; // e.g. "cpr-basics"
  title: string; // English
  category: SkillCategory;
  description: string;
  /** Target time to learn, in hours (1–72, i.e. 1 day, 3 days max). */
  targetHours: number;
  emoji: string;
}

/** Score breakdown produced by the curation engine (0–100 each). */
export interface VideoScore {
  views: number; // popularity, log-scaled
  engagement: number; // likes/comments relative to views
  sentiment: number; // praise in comments: "best explanation", "so clear", "lol"
  concision: number; // shorter is better; > 50 min heavily penalised
  relevance: number; // transcript/description actually answers the topic
  total: number;
  passedViewGate: boolean; // hard filter: must have many views
}

export interface CuratedVideo {
  youtubeId: string;
  title: string;
  channel: string;
  durationSec: number;
  viewCount: number;
  likeCount: number;
  commentCount: number;
  language: 'en';
  thumbnailUrl: string;
  score: VideoScore;
  topComments: string[];
}

export type Question =
  | {
      kind: 'multiple-choice';
      id: string;
      prompt: string;
      options: string[];
      answerIndex: number;
      atSec?: number; // checkpoint inside the video
    }
  | {
      kind: 'fill-blank';
      id: string;
      sentence: string; // use "___" for the blank
      answer: string;
      atSec?: number;
    }
  | {
      kind: 'match-pairs';
      id: string;
      pairs: { left: string; right: string }[];
    }
  | {
      kind: 'riddle';
      id: string;
      prompt: string;
      imageUrl?: string;
      answer: string;
      hint?: string;
    }
  | {
      kind: 'order-steps';
      id: string;
      prompt: string;
      steps: string[]; // correct order
    };

export interface Lesson {
  skillSlug: string;
  video: CuratedVideo;
  /** Key points extracted from the transcript, stored so questions are grounded. */
  keyPoints: string[];
  checkpoints: Question[]; // shown while watching (atSec set)
  practice: Question[]; // games after the video
  podcastScript?: string; // short audio recap
}

/** Never graded with a score shown as a judgment – only "evaluated". */
export interface Attempt {
  questionId: string;
  correct: boolean;
  answeredAt: string; // ISO
}

export type CouponId = 'tell-me-a-secret' | 'infernal-punishment';

export interface Coupon {
  id: CouponId;
  title: string;
  description: string;
  costSkills: number; // 3 or 10 completed skills
}

export interface Medal {
  id: string;
  title: string;
  icon: string; // emoji or /learn/medals/*.png
  skillSlug?: string;
}

export interface Avatar {
  base: 'valko';
  equippedMedalIds: string[]; // shown on the character
}

export interface Progress {
  userId: string;
  completedSkills: string[];
  medals: Medal[];
  coupons: { id: CouponId; redeemedAt?: string }[];
  avatar: Avatar;
  streakDays: number;
}

/** Client → UI event so the ocean background can react (waves on correct answer). */
export type OceanEvent = 'correct' | 'wrong' | 'complete' | 'idle';

// ---- profile-v2 ----
// Character creator, room styling and the coin/XP economy. Interfaces below
// merge into Avatar/Progress above (declaration merging), all optional so
// older records and other agents' code keep compiling.

export type FaceShape = 'round' | 'soft' | 'oval' | 'heart' | 'square' | 'chubby';
export type MouthStyle = 'smile' | 'cat' | 'open' | 'o' | 'fang' | 'flat' | 'grin' | 'tongue';
export type EyeStyle =
  | 'dot'
  | 'sparkle'
  | 'happy'
  | 'sleepy'
  | 'wink'
  | 'cat'
  | 'star'
  | 'round'
  | 'determined';
export type HairStyle = string; // ids from lib/learn/avatar/catalog.ts
export type AvatarItemSlot = 'head' | 'ears' | 'face' | 'clip' | 'neck';

/** Everything needed to draw the pixel character. Colors are #rrggbb. */
export interface AvatarLook {
  face: FaceShape;
  mouth: MouthStyle;
  skin: string;
  blush: boolean;
  eyes: EyeStyle;
  eyeColor: string;
  hair: HairStyle;
  hairColor: string;
  outfit: string;
  outfitColor: string;
  /** Equipped accessory ids, at most one per slot. */
  items: string[];
}

export type RoomTheme = 'reef' | 'bedroom' | 'space' | 'library';

/** Background behind the character on /profile. */
export interface RoomStyle {
  mode: 'solid' | 'gradient' | 'theme';
  color: string;
  color2: string;
  theme: RoomTheme;
}

export interface Avatar {
  look?: AvatarLook;
}

export interface Progress {
  displayName?: string;
  coins?: number;
  xp?: number;
  ownedItemIds?: string[];
  room?: RoomStyle;
  recentColors?: string[];
}

/** What one reward call earned (returned by POST /api/progress/reward). */
export interface RewardGrant {
  coins: number;
  xp: number;
  streakBonus: number;
  levelBefore: number;
  levelAfter: number;
}
