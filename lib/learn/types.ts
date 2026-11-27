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
    }
  /* ---- v2 illustrated games (all built from real course content) ---- */
  | {
      /** Swipe right "I know it", left "teach me": flashcards from key facts. */
      kind: 'swipe-cards';
      id: string;
      cards: { front: string; back: string; emoji?: string }[];
    }
  | {
      /** Detective: characters make statements, one is wrong; find who. */
      kind: 'detective';
      id: string;
      scene: string; // short story setup grounded in the content
      suspects: { name: string; avatarSeed: string; says: string }[];
      culpritIndex: number; // the one whose statement is false
      explanation: string;
    }
  | {
      /** Tap words from a bank to fill several gaps in a real passage. */
      kind: 'tap-passage';
      id: string;
      passage: string; // gaps marked as {{word}}
      distractors: string[];
    }
  | {
      /** Drop labels on hotspots of an illustration (SVG scene or image). */
      kind: 'label-image';
      id: string;
      prompt: string;
      imageUrl?: string;
      sceneId?: string; // built-in illustrated scene when no image
      hotspots: { x: number; y: number; label: string }[]; // x,y in %
    }
  | {
      /** True/false speed round against a timer, combo multiplier. */
      kind: 'speed-round';
      id: string;
      seconds: number;
      statements: { text: string; isTrue: boolean }[];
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
  base: 'valko' | 'custom';
  equippedMedalIds: string[]; // shown on the character
  /** Custom pixel character (Focus-Town-like creator). Part ids from lib/learn/avatar. */
  look?: AvatarLook;
}

export interface AvatarLook {
  face: string;
  skin: string;
  eyes: string;
  hair: string;
  hairColor: string;
  outfit: string;
  accessory?: string;
}

/** Cosmetic item bought with coins earned by learning. */
export interface ShopItem {
  id: string;
  slot: 'hair' | 'outfit' | 'accessory' | 'eyes' | 'face';
  title: string;
  price: number; // coins
}

/** A course the user imported from text or a PDF (e.g. copied from Alison). */
export interface ImportedCourse {
  slug: string;
  title: string;
  source: 'text' | 'pdf';
  sections: { heading: string; text: string }[];
  createdAt: string;
}

export interface Progress {
  userId: string;
  completedSkills: string[];
  medals: Medal[];
  coupons: { id: CouponId; redeemedAt?: string }[];
  avatar: Avatar;
  streakDays: number;
  /** Earned by answering and finishing; spent in the avatar shop. */
  coins?: number;
  xp?: number;
  ownedItemIds?: string[];
}

/** Client → UI event so the ocean background can react (waves on correct answer). */
export type OceanEvent = 'correct' | 'wrong' | 'complete' | 'idle';
