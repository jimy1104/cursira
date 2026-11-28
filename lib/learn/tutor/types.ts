// "Teach Valko" (Feynman step) contract. Client-safe: no server imports.

import type { SkillCategory } from '../types';

/** How the learner answers Valko. */
export type TutorMode = 'explain' | 'emoji' | 'steps';

/** Lesson material the tutor may use. Grading is grounded ONLY in this. */
export interface TutorMaterial {
  skillSlug: string;
  skillTitle: string;
  category?: SkillCategory;
  kind?: 'build' | 'knowledge';
  video: { youtubeId: string; title: string; durationSec: number; channel?: string };
  keyPoints: string[];
  checkpoints: {
    prompt: string;
    answer: string;
    explanation?: string;
    atSec?: number;
    /** Wrong options of a multiple-choice checkpoint (known misconceptions). */
    wrong?: string[];
  }[];
  /** Correct order of an order-steps practice item, if the lesson has one. */
  steps?: string[];
  sources: { id: string; title: string; url: string; abstract?: string }[];
  /** Timestamped transcript lines (server adds them from the cache). */
  notes?: { atSec: number; text: string }[];
  /** Video chapters (server adds them from the cached curation). */
  chapters?: { atSec: number; title: string }[];
}

/** One idea the learner must be able to explain. */
export interface TutorConcept {
  id: string;
  text: string;
  /** Each inner list is one required idea; any synonym in it counts. */
  keywords: string[][];
  atSec?: number;
  endSec?: number;
  explanation?: string;
}

/** A tile in the emoji / steps builder. */
export interface Tile {
  id: string;
  emoji: string;
  /** What the tile shows (a handshape/motion or a step). */
  label: string;
  /** Revealed after checking (e.g. the ASL gloss). */
  reveal?: string;
}

export interface SequenceTask {
  /** What to "say" or do, e.g. "I like you". */
  phrase: string;
  palette: Tile[];
  /** Correct order of tile ids. */
  expected: string[];
  /** Other accepted orders. */
  alternatives: string[][];
}

export interface TutorQuestion {
  id: string;
  mode: TutorMode;
  /** Valko's playful line; "{name}" is replaced with the learner's name. */
  ask: string;
  /** Concepts this question checks. */
  focus: string[];
  hint?: string;
  sequence?: SequenceTask;
}

export interface FieldManualItem {
  mistake: string;
  fix: string;
  why: string;
}

export interface Misconception {
  /** Words that signal the wrong idea (all stems of one entry must appear). */
  triggers: string[];
  wrong: string;
  correct: string;
  why: string;
  conceptId?: string;
}

/** Everything generated once per skill + video (cached). */
export interface TutorPack {
  version: number;
  skillSlug: string;
  skillTitle: string;
  videoId: string;
  mode: TutorMode;
  concepts: TutorConcept[];
  main: TutorQuestion;
  /** Rephrased question per concept, asked after remediation. */
  followUps: Record<string, TutorQuestion>;
  stretch: { ask: string };
  fieldManual: FieldManualItem[];
  misconceptions: Misconception[];
  engine: 'gemini' | 'quick';
}

export type ConceptStatus = 'covered' | 'partial' | 'missing' | 'wrong';

export interface ConceptResult {
  id: string;
  text: string;
  status: ConceptStatus;
  /** 0–1 */
  score: number;
  note?: string;
}

export interface MisconceptionHit {
  said: string;
  correct: string;
  why: string;
  conceptId?: string;
}

export interface TutorReview {
  /** 0–100 for this answer. */
  mastery: number;
  /** 0–100 over all attempts (best score per concept). */
  overall: number;
  mastered: boolean;
  concepts: ConceptResult[];
  misconceptions: MisconceptionHit[];
  vague: string[];
  /** Friendly one-liner from Valko. */
  headline: string;
  /** "Almost! The correct idea is X; here it's wrong because Y". */
  corrections: string[];
  engine: 'gemini' | 'quick';
  /** Gemini was blocked/failed: "Valko is resting, using quick check". */
  resting?: boolean;
}

export type StudyMethod =
  | 'active-recall'
  | 'spaced-repetition'
  | 'feynman'
  | 'deliberate-practice'
  | 'pomodoro'
  | 'applied-project'
  | 'sq4r'
  | 'chunking';

export interface MethodPick {
  method: StudyMethod;
  why: string;
}

export type MiniQuestion =
  | { kind: 'mc'; prompt: string; options: string[]; answerIndex: number; explanation?: string }
  | { kind: 'cloze'; sentence: string; answer: string };

export interface RemedyPlan {
  conceptId: string;
  conceptText: string;
  status: ConceptStatus;
  methods: MethodPick[];
  rewatch?: { youtubeId: string; startSec: number; endSec: number; label: string };
  altVideo?: { youtubeId: string; title: string; channel: string; durationSec: number };
  note?: { title: string; url: string; text: string };
  flashcard: { front: string; back: string };
  miniTask: string[];
  practice: MiniQuestion[];
  followUp: TutorQuestion;
}

/** Saved per learner + skill so "continue later" works. */
export interface TutorState {
  attempts: number;
  day: string;
  /** Best 0–1 score per concept id. */
  best: Record<string, number>;
  lastMastery: number;
  mastered: boolean;
  masteredAt?: string;
  rewarded?: boolean;
  stretchDone?: boolean;
  videoId?: string;
}

export const MASTERY_THRESHOLD = 90;
export const MAX_ATTEMPTS_PER_DAY = 6;

/** Leitner card (boxes 1–4: daily, 7, 15, 30 days). */
export interface ReviewCard {
  id: string;
  skillSlug: string;
  front: string;
  back: string;
  box: 1 | 2 | 3 | 4;
  dueAt: string;
  createdAt: string;
  lastReviewedAt?: string;
  reviews: number;
  lapses: number;
}
