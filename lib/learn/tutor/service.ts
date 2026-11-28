import 'server-only';

// "Teach Valko" orchestration: material (trusting the server's cached lesson
// over the client's copy), the cached pack, grading, state and remediation.
// Budget: ≤1 Gemini call per pack (cached per skill) and ≤1 per review.
// Remediation never searches YouTube: it only reads the cached curation.

import { getLearnCache } from '../curation/cache';
import { parseChapters } from '../curation/funnel';
import type { CurationResult } from '../curation/curate';
import { getSampleSkill } from '../skills';
import type { Lesson } from '../types';
import { gradeExplanation, gradeSequence, mergeBest, overallMastery } from './grader';
import { enrichPack, generateIllustration, imagesEnabled, llmStatus, reviewWithLlm } from './llm';
import { materialFromLesson } from './material';
import { type AltVideo, planRemediation } from './methods';
import { buildPack, PACK_VERSION, stretchCoverage } from './pack';
import { tileWhy } from './signs';
import { hash } from './text';
import {
  type ConceptResult,
  MASTERY_THRESHOLD,
  MAX_ATTEMPTS_PER_DAY,
  type RemedyPlan,
  type TutorMaterial,
  type TutorPack,
  type TutorQuestion,
  type TutorReview,
  type Tile,
  type TutorState,
} from './types';

const DAY = 86_400_000;
const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const today = () => new Date().toISOString().slice(0, 10);

/** Prefer the lesson the server built (cache) over what the client sent. */
export async function resolveMaterial(client: TutorMaterial): Promise<TutorMaterial> {
  const cache = getLearnCache();
  const skill = getSampleSkill(client.skillSlug);
  const lesson = await cache.get<Lesson>(`lesson:v2:${client.skillSlug}:${client.video.youtubeId}`);
  const base = lesson ? materialFromLesson(lesson, client.skillTitle, skill) : { ...client, ...(skill ? { category: skill.category, kind: skill.topic?.kind ?? client.kind, skillTitle: skill.title } : {}) };
  const [segs, curation] = await Promise.all([
    cache.get<{ start: number; text: string }[]>(`transcript:${client.video.youtubeId}`),
    cachedCuration(base.skillTitle, client.skillSlug),
  ]);
  const notes: { atSec: number; text: string }[] = [];
  for (const s of segs ?? []) {
    const last = notes[notes.length - 1];
    if (last && s.start - last.atSec < 15) last.text = `${last.text} ${s.text}`.slice(0, 300);
    else notes.push({ atSec: Math.round(s.start), text: s.text });
  }
  const description = curation?.descriptions?.[client.video.youtubeId] ?? '';
  const chapters = description ? parseChapters(description) : [];
  return { ...base, notes: notes.slice(0, 120), chapters };
}

/** Cached curation (ranked videos) — read only, never triggers a search. */
async function cachedCuration(title: string, slug: string): Promise<CurationResult | undefined> {
  const cache = getLearnCache();
  return (
    (await cache.get<CurationResult>(`curate:v2:${norm(title)}:${slug}`)) ??
    (await cache.get<CurationResult>(`curate:v2:${norm(title)}:`))
  );
}

export async function rankedAlternatives(m: TutorMaterial): Promise<AltVideo[]> {
  const cur = await cachedCuration(m.skillTitle, m.skillSlug);
  if (!cur || cur.source !== 'youtube') return [];
  return cur.videos.map((v) => ({ youtubeId: v.youtubeId, title: v.title, channel: v.channel, durationSec: v.durationSec, description: cur.descriptions?.[v.youtubeId] }));
}

function materialKey(m: TutorMaterial): string {
  return hash(JSON.stringify([m.keyPoints, m.checkpoints.map((c) => [c.prompt, c.answer]), m.steps ?? [], m.sources.map((s) => s.id)])).toString(36);
}

/** The pack: built once per skill + video (+ material hash), Gemini-enriched when possible. */
export async function loadPack(m: TutorMaterial): Promise<{ pack: TutorPack; resting: boolean }> {
  const cache = getLearnCache();
  const key = `tutor:pack:v${PACK_VERSION}:${m.skillSlug}:${m.video.youtubeId}:${materialKey(m)}`;
  const hit = await cache.get<TutorPack>(key);
  const status = llmStatus();
  if (hit) return { pack: hit, resting: hit.engine === 'quick' && status === 'blocked' };
  const pending = inflight.get(key);
  if (pending) return pending;
  const p = (async () => {
    const base = buildPack(m);
    const enriched = status === 'ok' ? await enrichPack(m, base) : null;
    const pack = enriched ?? base;
    // Quick packs are retried later when Gemini was only resting.
    const ttl = enriched ? 60 * DAY : status === 'off' ? 30 * DAY : 6 * 3600_000;
    await cache.set(key, pack, ttl);
    await cache.set(`tutor:manual:${m.skillSlug}`, { skillTitle: m.skillTitle, mistakes: pack.fieldManual.map((f) => f.mistake) }, 120 * DAY);
    return { pack, resting: !enriched && status !== 'off' };
  })().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}
const inflight = new Map<string, Promise<{ pack: TutorPack; resting: boolean }>>();

export function findQuestion(pack: TutorPack, id: string | undefined): TutorQuestion | null {
  if (!id || id === 'main') return pack.main;
  if (id === 'stretch') return { id: 'stretch', mode: 'explain', ask: pack.stretch.ask, focus: [] };
  return Object.values(pack.followUps).find((q) => q.id === id) ?? null;
}

/** Fresh state for today (attempts reset daily; a new video resets progress). */
export function currentState(prev: TutorState | undefined, videoId: string): TutorState {
  const base: TutorState = { attempts: 0, day: today(), best: {}, lastMastery: 0, mastered: false, videoId };
  if (!prev) return base;
  if (prev.mastered) return { ...prev, day: today() };
  if (prev.videoId && prev.videoId !== videoId) return base;
  return prev.day === today() ? prev : { ...prev, attempts: 0, day: today() };
}

/** Status per core concept: this answer when it covered it, else best so far. */
export function coreStatuses(pack: TutorPack, best: Record<string, number>, current: ConceptResult[]): ConceptResult[] {
  return pack.main.focus.map((id) => {
    const c = pack.concepts.find((x) => x.id === id);
    const now = current.find((r) => r.id === id);
    const b = best[id] ?? 0;
    if (now && (now.status === 'wrong' || now.score >= b)) return now;
    return { id, text: c?.text ?? id, status: b >= 1 ? 'covered' : b > 0 ? 'partial' : 'missing', score: b };
  });
}

export interface ReviewOutcome {
  review: TutorReview;
  core: ConceptResult[];
  plans: RemedyPlan[];
  state: TutorState;
  capped: boolean;
  stretch?: string;
  fieldManual?: TutorPack['fieldManual'];
  illustration?: string | null;
  reward?: unknown;
  newMedals?: unknown[];
  snapshot?: unknown;
  autoSaved?: number;
}

export async function illustrationUrl(slug: string): Promise<string | null> {
  if (!imagesEnabled()) return null;
  const failed = await getLearnCache().get<boolean>(`tutor:img-fail:${slug}`);
  return failed ? null : `/api/tutor/illustration?slug=${encodeURIComponent(slug)}`;
}

/** Cached illustration bytes; generated once per skill. */
export async function getIllustration(slug: string): Promise<{ mediaType: string; base64: string } | null> {
  const cache = getLearnCache();
  const key = `tutor:img:v1:${slug}`;
  const hit = await cache.get<{ mediaType: string; base64: string }>(key);
  if (hit) return hit;
  if (!imagesEnabled() || (await cache.get<boolean>(`tutor:img-fail:${slug}`))) return null;
  const manual = await cache.get<{ skillTitle: string; mistakes: string[] }>(`tutor:manual:${slug}`);
  if (!manual) return null;
  const pending = imgInflight.get(slug);
  if (pending) return pending;
  const p = (async () => {
    const img = await generateIllustration(manual.skillTitle, manual.mistakes);
    if (img) await cache.set(key, img, 365 * DAY);
    else await cache.set(`tutor:img-fail:${slug}`, true, 6 * 3600_000);
    return img;
  })().finally(() => imgInflight.delete(slug));
  imgInflight.set(slug, p);
  return p;
}
const imgInflight = new Map<string, Promise<{ mediaType: string; base64: string } | null>>();

export async function reviewAnswer(args: {
  userId: string;
  material: TutorMaterial;
  questionId: string;
  answer?: string;
  sequence?: string[];
}): Promise<ReviewOutcome | { error: string; status: number }> {
  const [{ getTutorState, saveTutorState, addDeckCards }] = await Promise.all([import('../progress/service')]);
  const m = await resolveMaterial(args.material);
  const { pack, resting: packResting } = await loadPack(m);
  const q = findQuestion(pack, args.questionId);
  if (!q) return { error: 'Unknown question', status: 404 };
  const prev = currentState(await getTutorState(args.userId, m.skillSlug), m.video.youtubeId);

  // Stretch question: never blocks, just shows the field manual.
  if (q.id === 'stretch') {
    const cov = stretchCoverage(args.answer ?? '', pack.fieldManual);
    const saved = await saveTutorState(args.userId, m.skillSlug, (p) => ({ ...currentState(p, m.video.youtubeId), stretchDone: true }));
    const review: TutorReview = {
      mastery: cov.total ? Math.round((100 * cov.matched) / cov.total) : 100,
      overall: saved.state.lastMastery,
      mastered: saved.state.mastered,
      concepts: [],
      misconceptions: [],
      vague: [],
      headline: cov.matched ? `Ooh, you spotted ${cov.matched} of the classic traps! Here’s our field manual 📒` : 'Good thinking! Here are the classic traps to watch for 📒',
      corrections: [],
      engine: 'quick',
    };
    return { review, core: [], plans: [], state: saved.state, capped: false, fieldManual: pack.fieldManual, illustration: await illustrationUrl(m.skillSlug) };
  }

  if (!prev.mastered && prev.attempts >= MAX_ATTEMPTS_PER_DAY) {
    return { error: 'Valko is sleepy — come back tomorrow to try again!', status: 429 };
  }

  const focus = pack.concepts.filter((c) => q.focus.includes(c.id));
  let graded: Omit<TutorReview, 'overall' | 'mastered' | 'engine'> & { engine?: 'gemini' | 'quick' };
  let resting = false;
  if (q.sequence) {
    const ids = new Set(pack.concepts.map((c) => c.id));
    const why = (tile: Tile) =>
      tile.reveal ? tileWhy(tile) : (pack.misconceptions.find((x) => x.wrong === tile.label)?.why ?? 'the lesson does not include this step');
    graded = { ...gradeSequence(args.sequence ?? [], q.sequence, focus, (id) => (ids.has(id) ? id : undefined), why), engine: 'quick' };
  } else {
    const answer = (args.answer ?? '').trim();
    if (answer.length < 2) return { error: 'Tell Valko something first!', status: 400 };
    const status = llmStatus();
    const ai = status === 'ok' ? await reviewWithLlm(m, q, focus, answer) : null;
    resting = status === 'blocked' || (status === 'ok' && !ai);
    graded = ai ?? { ...gradeExplanation(answer, focus, { misconceptions: pack.misconceptions, keyPoints: m.keyPoints }), engine: 'quick' };
  }

  const best = mergeBest(prev.best, graded.concepts);
  const openMis = graded.misconceptions.filter((x) => !x.conceptId).length;
  const overall = overallMastery(best, pack.main.focus, openMis);
  const mastered = prev.mastered || (overall >= MASTERY_THRESHOLD && openMis === 0);
  const attempts = prev.attempts + 1;
  const saved = await saveTutorState(args.userId, m.skillSlug, (p) => {
    const cur = currentState(p, m.video.youtubeId);
    return {
      ...cur,
      attempts,
      best,
      lastMastery: overall,
      mastered,
      ...(mastered && !cur.masteredAt ? { masteredAt: new Date().toISOString() } : {}),
    };
  });
  const core = coreStatuses(pack, best, graded.concepts);
  const capped = !mastered && attempts >= MAX_ATTEMPTS_PER_DAY;
  const plans = mastered ? [] : planRemediation({ pack, material: m, results: core, attempt: attempts, ranked: await rankedAlternatives(m) });

  // Out of tries today: save the gaps as flashcards so tomorrow starts there.
  let autoSaved: number | undefined;
  if (capped && plans.length) {
    const r = await addDeckCards(args.userId, plans.map((p) => ({ skillSlug: m.skillSlug, ...p.flashcard })));
    autoSaved = r.added;
  }

  // Headline reflects the whole journey, not just this answer.
  const headline =
    !mastered && graded.mastery >= MASTERY_THRESHOLD
      ? 'Yes!! That part clicked 💖 Just one more gap and I’ll really get it!'
      : graded.headline;
  const review: TutorReview = {
    ...graded,
    headline,
    engine: graded.engine ?? 'quick',
    overall,
    mastered,
    ...(resting || packResting ? { resting: true } : {}),
  };
  return {
    review,
    core,
    plans,
    state: saved.state,
    capped,
    ...(mastered ? { stretch: pack.stretch.ask, fieldManual: pack.fieldManual, illustration: await illustrationUrl(m.skillSlug) } : {}),
    ...(saved.reward ? { reward: saved.reward, newMedals: saved.newMedals, snapshot: saved.snapshot } : {}),
    ...(autoSaved !== undefined ? { autoSaved } : {}),
  };
}

/** What the client needs to start (or resume) the step. */
export async function startQuestion(userId: string, client: TutorMaterial, questionId?: string) {
  const { getTutorState } = await import('../progress/service');
  const m = await resolveMaterial(client);
  const { pack, resting } = await loadPack(m);
  const state = currentState(await getTutorState(userId, m.skillSlug), m.video.youtubeId);
  const core = coreStatuses(pack, state.best, []);
  // Continue later: resume on the first gap instead of starting over.
  const gap = !questionId && state.attempts > 0 && !state.mastered ? core.find((c) => c.status !== 'covered') : undefined;
  const q = (gap && pack.followUps[gap.id]) || findQuestion(pack, questionId) || pack.main;
  return {
    mode: pack.mode,
    question: q,
    engine: pack.engine,
    resting,
    state,
    core: core.map((c) => ({ id: c.id, status: c.status, score: c.score })),
    attemptsLeft: Math.max(0, MAX_ATTEMPTS_PER_DAY - state.attempts),
    ...(state.mastered ? { stretch: pack.stretch.ask, fieldManual: pack.fieldManual, illustration: await illustrationUrl(m.skillSlug) } : {}),
  };
}
