// Duel types shared by the server engine and the client UI (type-only on the
// client). Answers are never sent to clients before the round is revealed.
import type { Medal, Question } from '@/lib/learn/types';

type DuelBase = Extract<
  Question,
  { kind: 'multiple-choice' | 'riddle' | 'match-pairs' }
>;

/** A duel round. Extends the shared Question with optional image/aliases. */
export type DuelQuestion = DuelBase & {
  imageUrl?: string;
  /** Riddles: extra accepted spellings. */
  accept?: string[];
  /** Match pairs: optional instruction line. */
  prompt?: string;
};

export interface DuelPack {
  slug: string;
  title: string;
  emoji: string;
  questions: DuelQuestion[];
}

export type DuelStatus =
  | 'lobby'
  | 'countdown'
  | 'question'
  | 'reveal'
  | 'finished';

export type PublicQuestion =
  | {
      kind: 'multiple-choice';
      id: string;
      prompt: string;
      options: string[];
      imageUrl?: string;
    }
  | {
      kind: 'riddle';
      id: string;
      prompt: string;
      imageUrl?: string;
      hint?: string;
      /** Epoch ms after which the UI may show the hint. */
      hintAt: number;
      letters: number;
    }
  | {
      kind: 'match-pairs';
      id: string;
      prompt: string;
      left: string[];
      right: string[]; // shuffled
    };

/** mc: option index · riddle: text · match-pairs: right index per left item */
export type DuelAnswer = number | string | number[];

export interface PublicPlayer {
  id: string;
  name: string;
  score: number;
  roundsWon: number;
  matchesWon: number;
  ready: boolean;
  online: boolean;
  wantsRematch: boolean;
  isHost: boolean;
  lockedOut: boolean;
  winStreak: number;
}

export interface RoundResult {
  round: number;
  winnerId: string | null;
  winnerMs: number | null;
  correctAnswer: string;
  answers: { playerId: string; correct: boolean; ms: number }[];
}

export interface DuelView {
  code: string;
  status: DuelStatus;
  you: string | null;
  packTitle: string;
  packEmoji: string;
  skillSlug: string;
  players: PublicPlayer[];
  maxPlayers: number;
  round: number; // 0-based
  totalRounds: number;
  phaseEndsAt: number | null;
  roundStartedAt: number | null;
  serverNow: number;
  question: PublicQuestion | null;
  lastResult: RoundResult | null;
  winnerId: string | null; // finished: null = tie
  matchNumber: number;
  rewards: Record<string, { winStreak: number; newMedals: Medal[] }>;
}

export interface DuelCredentials {
  code: string;
  playerId: string;
  token: string;
}
