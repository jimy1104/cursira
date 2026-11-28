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
  /**
   * Optional topic filter for curation (funnel stage 5). Each inner list is an
   * "any of" group; a video must match at least one term of EVERY group
   * (title + description + chapters). `forbidden` terms in the title drop it.
   */
  topic?: {
    mustMatch: string[][];
    forbidden?: string[];
    /** Search phrasings to use instead of the generic ones. */
    queries?: string[];
    /** Query for academic sources (OpenAlex / Semantic Scholar). */
    sourceQuery?: string;
    /** "build": the skill is about making something (min. length, steps matter more). */
    kind?: 'build' | 'knowledge';
  };
  /** Build-type skills get a "Your turn" project step after the games. */
  project?: { goal: string; deliverable: string };
}

/** One stage of the video/source selection funnel ("200 → 80 → 60 → …"). */
export interface FunnelStage {
  stage: number;
  label: string;
  /** Plain-English description of the rule applied in this stage. */
  rule?: string;
  kept: number;
  dropped: number;
  /** A few dropped items with the reason, e.g. '"I built X in 24h" — showcase, no steps'. */
  examplesDropped: string[];
}

/** Final Gemini judge: how one learner persona would experience a video. */
export interface PersonaNote {
  persona: string;
  engagement: number; // 0–100: would they keep watching?
  goalReach: number; // 0–100: would 1–2 videos get them to the course goal?
  showsSteps: number; // 0–100: does it show real, followable steps?
  note: string;
}

export interface JudgeVerdict {
  youtubeId: string;
  score: number; // 0–100
  personas: PersonaNote[];
  summary: string;
}

/** A trusted reading source (open-access paper) found for the skill. */
export interface SourceRef {
  id: string;
  title: string;
  url: string;
  pdfUrl?: string;
  year?: number;
  citations?: number;
  venue?: string;
  origin: 'openalex' | 'semanticscholar';
  /** Short abstract excerpt used as grounding material. */
  abstract?: string;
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
      /** Why the answer is right (shown after answering). */
      explanation?: string;
    }
  | {
      kind: 'fill-blank';
      id: string;
      sentence: string; // use "___" for the blank
      answer: string;
      atSec?: number;
      explanation?: string;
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
  /** How the video was picked (funnel stages, optional). */
  funnel?: FunnelStage[];
  /** True when the funnel ran on demo data (no YouTube key). */
  funnelDemo?: boolean;
  /** Gemini judge verdict for the chosen video, when available. */
  judge?: JudgeVerdict;
  /** Trusted sources to read deeper (open-access papers). */
  sources?: SourceRef[];
  /** Tips for the "Your turn" project step, grounded in video + sources. */
  projectTips?: string[];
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
/** avatar-v2: silhouette of the body under the clothes. */
export type BodyBuild = 'slim' | 'regular' | 'athletic' | 'muscular' | 'chubby';
export type BodyHeight = 'short' | 'regular' | 'tall';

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
  // ---- avatar-v2 (optional so old records/other code keep compiling;
  // sanitizeLook always fills them in) ----
  build?: BodyBuild;
  height?: BodyHeight;
  /** Separate bottoms; 'auto' = whatever the top/outfit comes with. */
  bottom?: string;
  bottomColor?: string;
  /** Shoes; 'auto' = the outfit's own. */
  shoes?: string;
  shoesColor?: string;
  /** Outerwear layer (jacket, cape…); 'none' = no layer. */
  outer?: string;
  outerColor?: string;
  /** Equipped companion pet key; 'none' = no pet. One at a time. */
  pet?: string;
  /** Names the learner gave their pets, by pet key. */
  petNames?: Record<string, string>;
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
