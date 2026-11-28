'use client';

import type {
  ConceptResult,
  FieldManualItem,
  RemedyPlan,
  ReviewCard,
  TutorMaterial,
  TutorMode,
  TutorQuestion,
  TutorReview,
  TutorState,
} from '@/lib/learn/tutor/types';
import type { Medal, RewardGrant } from '@/lib/learn/types';

export interface StartResponse {
  mode: TutorMode;
  question: TutorQuestion;
  engine: 'gemini' | 'quick';
  resting: boolean;
  state: TutorState;
  core: { id: string; status: ConceptResult['status']; score: number }[];
  attemptsLeft: number;
  stretch?: string;
  fieldManual?: FieldManualItem[];
  illustration?: string | null;
}

export interface ReviewResponse {
  review: TutorReview;
  core: ConceptResult[];
  plans: RemedyPlan[];
  state: TutorState;
  capped: boolean;
  stretch?: string;
  fieldManual?: FieldManualItem[];
  illustration?: string | null;
  reward?: RewardGrant;
  newMedals?: Medal[];
  snapshot?: unknown;
  autoSaved?: number;
}

export interface DeckResponse {
  cards: ReviewCard[];
  due: ReviewCard[];
  summary: { total: number; due: number; boxes: Record<1 | 2 | 3 | 4, number>; nextDueAt: string | null };
  added?: number;
  card?: ReviewCard | null;
}

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json;
}

export const tutorApi = {
  start: (material: TutorMaterial, questionId?: string) => post<StartResponse>('/api/tutor/question', { material, questionId }),
  review: (material: TutorMaterial, questionId: string, answer: { answer?: string; sequence?: string[] }) =>
    post<ReviewResponse>('/api/tutor/review', { material, questionId, ...answer }),
  deck: async (): Promise<DeckResponse> => {
    const res = await fetch('/api/review-deck', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },
  addCards: (cards: { skillSlug: string; front: string; back: string }[]) => post<DeckResponse>('/api/review-deck', { action: 'add', cards }),
  reviewCard: (cardId: string, correct: boolean) => post<DeckResponse>('/api/review-deck', { action: 'review', cardId, correct }),
};
