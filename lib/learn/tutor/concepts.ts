// Concepts = the lesson's key points, with the words that prove the learner
// knows them and where in the video they are explained.

import { canon, contentCanon, hash, isDomainWord, numbers, tokens } from './text';
import type { TutorConcept, TutorMaterial } from './types';

const GENERIC = new Set(
  'person people someone someon somebo thing video learn know good better well right time import always sure try able help availa fully arrive normal other top bottom minute second really often usually also lot actual simply instead whole part give take put find come base'
    .split(' ')
    .map((w) => canon(w)),
);

/** Up to 4 salient keyword groups for a sentence. */
export function keywordsFor(text: string, others: string[] = [], extra: string[][] = []): string[][] {
  const words = contentCanon(text).filter((w) => w.length >= 3 && !GENERIC.has(w));
  const otherSet = new Set(others.flatMap((o) => contentCanon(o)));
  const uniq = [...new Set(words)];
  const scored = uniq
    .map((w, i) => ({ w, s: 3 + (otherSet.has(w) ? 0 : 1.2) + (w.length >= 5 ? 0.4 : 0) + (isDomainWord(w) ? 1.5 : 0) - i * 0.25 }))
    .sort((a, b) => b.s - a.s);
  const k = Math.min(4, Math.max(2, Math.ceil(uniq.length * 0.6)));
  const groups = scored.slice(0, k).map((x) => [x.w]);
  const nums = numbers(text).filter((n) => n.lo > 1 || n.unit);
  if (nums[0]) groups.push([`#${nums[0].lo}-${nums[0].hi}${nums[0].unit ? `:${nums[0].unit}` : ''}`]);
  for (const g of extra) {
    const c = [...new Set(g.map((w) => canon(w)))].filter(Boolean);
    if (!c.length) continue;
    // Merge synonyms into the group they overlap with, else add a group.
    const hit = groups.find((gr) => gr.some((x) => c.includes(x)));
    if (hit) for (const x of c) if (!hit.includes(x)) hit.push(x);
  }
  return groups.slice(0, 5);
}

/** Overlap of content words (0–1, relative to the smaller side). */
export function overlap(a: string, b: string): number {
  const A = new Set(contentCanon(a));
  const B = new Set(contentCanon(b));
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const x of A) if (B.has(x)) n++;
  return n / Math.min(A.size, B.size);
}

/** Best matching timestamp for a sentence (checkpoints → notes → chapters). */
export function locate(text: string, m: Pick<TutorMaterial, 'checkpoints' | 'notes' | 'chapters' | 'video'>): { atSec?: number; endSec?: number } {
  const cands: { at: number; score: number; back: number }[] = [];
  for (const c of m.checkpoints) if (typeof c.atSec === 'number') cands.push({ at: c.atSec, back: 25, score: overlap(text, `${c.prompt} ${c.answer} ${c.explanation ?? ''}`) * 1.1 });
  for (const n of m.notes ?? []) cands.push({ at: n.atSec, back: 3, score: overlap(text, n.text) });
  for (const ch of m.chapters ?? []) cands.push({ at: ch.atSec, back: 0, score: overlap(text, ch.title) * 0.9 });
  const best = cands.filter((c) => c.score >= 0.34).sort((a, b) => b.score - a.score)[0];
  if (!best) return {};
  // Rewatch from a little before the moment; checkpoints sit at the END of a segment.
  const start = Math.max(0, Math.round(best.at - best.back));
  const nextChapter = (m.chapters ?? []).find((c) => c.atSec > best.at + 5)?.atSec;
  const end = Math.min(m.video.durationSec || best.at + 60, nextChapter ?? start + 45);
  return { atSec: start, endSec: Math.max(start + 15, Math.round(end)) };
}

export function conceptId(text: string): string {
  return `c${hash(text.toLowerCase()).toString(36).slice(0, 6)}`;
}

/** Concepts from key points (deterministic). */
export function buildConcepts(m: TutorMaterial, synonyms: Record<number, string[][]> = {}): TutorConcept[] {
  const kps = m.keyPoints.map((k) => k.trim()).filter((k) => k.length > 3).slice(0, 10);
  return kps.map((text, i) => {
    const others = kps.filter((_, j) => j !== i);
    const cp = m.checkpoints
      .map((c) => ({ c, s: overlap(text, `${c.prompt} ${c.answer}`) }))
      .sort((a, b) => b.s - a.s)[0];
    return {
      id: conceptId(text),
      text,
      keywords: keywordsFor(text, others, synonyms[i] ?? []),
      ...locate(text, m),
      ...(cp && cp.s >= 0.34 && cp.c.explanation ? { explanation: cp.c.explanation } : {}),
    };
  });
}

/** Steps-mode concepts: one per step of the procedure. */
export function stepConcepts(steps: string[], m: TutorMaterial): TutorConcept[] {
  return steps.map((text, i) => ({
    id: `s${i + 1}-${hash(text).toString(36).slice(0, 4)}`,
    text,
    keywords: keywordsFor(text, steps.filter((_, j) => j !== i)),
    ...locate(text, m),
  }));
}

/** The 3 core concepts Valko asks about first (spread over the lesson). */
export function pickFocus(concepts: TutorConcept[], n = 3): string[] {
  if (concepts.length <= n) return concepts.map((c) => c.id);
  const withNums = (c: TutorConcept) => (/\d/.test(c.text) ? 1 : 0);
  // Prefer informative points, keep lesson order.
  const ranked = concepts
    .map((c, i) => ({ c, i, s: c.keywords.length + withNums(c) + (i === 0 ? 0.5 : 0) + tokens(c.text).length / 40 }))
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .sort((a, b) => a.i - b.i);
  return ranked.map((x) => x.c.id);
}
