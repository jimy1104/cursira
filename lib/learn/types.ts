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

// ---- games-v2 ----
// Arcade practice games (components/learn/arcade). Additive only.

/** Every playable practice game. Each one can play any lesson's questions. */
export type PracticeGameId =
  | 'sub-blaster'
  | 'reef-run'
  | 'lava-lagoon'
  | 'puffer-pop'
  | 'game-show'
  | 'cage-dive'
  | 'treasure'
  | 'wheel'
  | 'riptide';

/** How the practice step is being played. */
export type PracticeMode =
  | { kind: 'game'; game: PracticeGameId }
  | { kind: 'random' }
  | { kind: 'mix' }
  | { kind: 'simulator' }
  | { kind: 'quick' };
// ---- end games-v2 ----
