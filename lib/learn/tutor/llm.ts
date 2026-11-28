// Gemini helpers for "Teach Valko": ONE call to write the questions (cached
// per skill) and ONE call per review. Both are grounded only in the lesson
// material; any failure falls back to the deterministic pack/grader.

import { generateObject } from 'ai';
import { z } from 'zod';
import { getLearnModel, llmStatus } from '../curation/llm';
import { buildConcepts } from './concepts';
import { lowerFirst, scoreOf } from './grader';
import { ASL_SIGNS, SIGN_BY_ID, signTask } from './signs';
import { signConcepts } from './pack';
import { truncate } from './text';
import type {
  ConceptResult,
  ConceptStatus,
  MisconceptionHit,
  TutorConcept,
  TutorMaterial,
  TutorPack,
  TutorQuestion,
  TutorReview,
} from './types';

/** DEEPDIVE_TUTOR_MODEL (cheaper) → DEEPDIVE_MODEL → DEFAULT_MODEL. */
export function tutorModelId(): string | undefined {
  return process.env.DEEPDIVE_TUTOR_MODEL || undefined;
}

export async function getTutorModel() {
  return getLearnModel(tutorModelId());
}

export { llmStatus };

/** Lesson material as prompt text (the ONLY ground truth). */
export function materialForPrompt(m: TutorMaterial, maxChars = 9000): string {
  const parts: string[] = [];
  parts.push(`Skill: ${m.skillTitle}`);
  parts.push(`Video: "${m.video.title}" (${Math.round(m.video.durationSec / 60)} min)`);
  parts.push(`Key points:\n${m.keyPoints.map((k, i) => `[${i}] ${k}`).join('\n')}`);
  if (m.checkpoints.length)
    parts.push(
      `Checkpoint questions:\n${m.checkpoints
        .map((c) => `- Q: ${c.prompt} | A: ${c.answer}${c.explanation ? ` | Why: ${c.explanation}` : ''}${c.wrong?.length ? ` | Wrong options: ${c.wrong.join('; ')}` : ''}`)
        .join('\n')}`,
    );
  if (m.steps?.length) parts.push(`Steps in order:\n${m.steps.map((s, i) => `${i + 1}. ${s}`).join('\n')}`);
  if (m.notes?.length) parts.push(`Transcript notes:\n${m.notes.slice(0, 60).map((n) => `[${n.atSec}s] ${n.text}`).join('\n')}`);
  if (m.sources.length) parts.push(`Sources (abstracts):\n${m.sources.map((s) => `- ${s.title}: ${truncate(s.abstract ?? '', 400)}`).join('\n')}`);
  return parts.join('\n\n').slice(0, maxChars);
}

const VOICE =
  'You write lines for Valko, a cute young cat-eared pixel mascot who asks the learner for help in a playful, warm voice ' +
  '(short sentences, 1–2 emoji, never condescending). Write "{name}" where the learner\'s name goes. English only.';

const signIds = ASL_SIGNS.map((s) => s.id) as [string, ...string[]];

const packSchema = z.object({
  ask: z.string().describe('Valko asks for help applying the skill in a concrete, cute scenario. Must contain {name}. Max 240 chars.'),
  focus: z.array(z.number().int()).min(2).max(4).describe('Indexes of the 2–4 most important key points the answer must explain'),
  synonyms: z
    .array(z.object({ index: z.number().int(), words: z.array(z.string()).max(8) }))
    .max(10)
    .describe('Per key point: words/phrases a learner might use for its main idea'),
  followUps: z
    .array(z.object({ index: z.number().int(), ask: z.string() }))
    .max(10)
    .describe('Per key point: a rephrased question that checks ONLY that key point, in Valko voice, with {name}'),
  stretch: z.string().describe('Stretch question: what mistakes could someone make and how to avoid them. With {name}.'),
  fieldManual: z
    .array(z.object({ mistake: z.string(), fix: z.string(), why: z.string() }))
    .min(3)
    .max(5)
    .describe('Common mistakes → fixes, ONLY from the material'),
  misconceptions: z
    .array(z.object({ wrong: z.string(), correct: z.string(), why: z.string(), index: z.number().int() }))
    .max(6)
    .describe('Typical wrong statements a learner might make (short), the correct idea, why, and the key point index'),
  signs: z
    .object({ phrase: z.string(), sequence: z.array(z.enum(signIds)).min(1).max(5), alternatives: z.array(z.array(z.enum(signIds)).min(1).max(5)).max(3) })
    .optional()
    .describe('Sign-language skills only: a short phrase to sign, using only the given sign ids, plus other accepted orders'),
});

/** Enrich the deterministic pack with ONE Gemini call. null on any failure. */
export async function enrichPack(m: TutorMaterial, base: TutorPack): Promise<TutorPack | null> {
  const model = await getTutorModel();
  if (!model) return null;
  const signNote =
    base.mode === 'emoji' && !base.main.sequence?.expected[0]?.startsWith('letter:')
      ? `\n\nThis is a sign-language skill. Also fill "signs" with a short everyday phrase built ONLY from these sign ids: ${signIds.join(', ')}. Prefer signs the lesson teaches.`
      : '';
  try {
    const { object } = await generateObject({
      model,
      schema: packSchema,
      temperature: 0.4,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(45_000),
      system: `${VOICE}\nYou design a Feynman-style "teach it back" check. Use ONLY facts from the lesson material below; never add outside facts.`,
      prompt: `${materialForPrompt(m)}${signNote}\n\nWrite the tutor pack.`,
    });
    const n = m.keyPoints.length;
    const syn: Record<number, string[][]> = {};
    for (const s of object.synonyms) if (s.index >= 0 && s.index < n) syn[s.index] = [s.words];
    const concepts = buildConcepts(m, syn);
    const withName = (s: string) => (s.includes('{name}') ? s : `{name}! ${s}`);
    let pack: TutorPack = { ...base, engine: 'gemini' };
    if (base.mode === 'explain') {
      const focus = [...new Set(object.focus.filter((i) => i >= 0 && i < concepts.length))].map((i) => concepts[i].id);
      const followUps: Record<string, TutorQuestion> = { ...base.followUps };
      for (const f of object.followUps) {
        const c = concepts[f.index];
        if (c) followUps[c.id] = { id: `fu-${c.id}`, mode: 'explain', ask: withName(truncate(f.ask, 260)), focus: [c.id] };
      }
      pack = {
        ...pack,
        concepts,
        main: { ...base.main, ask: withName(truncate(object.ask, 280)), focus: focus.length >= 2 ? focus : base.main.focus },
        followUps,
      };
    }
    if (base.mode === 'emoji' && object.signs && object.signs.sequence.every((s) => SIGN_BY_ID.has(s))) {
      const task = signTask(object.signs.phrase, object.signs.sequence, object.signs.alternatives, `${m.skillSlug}:${m.video.youtubeId}`);
      if (task) pack = { ...pack, ...signConcepts(task, truncate(object.signs.phrase, 60), `${m.skillSlug}`, (q) => q) };
    }
    const kp = pack.mode === 'explain' ? pack.concepts : concepts;
    return {
      ...pack,
      stretch: { ask: withName(truncate(object.stretch, 260)) },
      fieldManual: object.fieldManual.map((f) => ({ mistake: truncate(f.mistake, 140), fix: truncate(f.fix, 200), why: truncate(f.why, 200) })),
      misconceptions: [
        ...base.misconceptions,
        ...object.misconceptions.map((x) => ({
          triggers: [x.wrong],
          wrong: truncate(x.wrong, 140),
          correct: truncate(x.correct, 200),
          why: truncate(x.why, 200),
          ...(kp[x.index] ? { conceptId: kp[x.index].id } : {}),
        })),
      ].slice(0, 16),
    };
  } catch (err) {
    console.warn('[cursito] tutor pack via Gemini failed, using quick pack:', (err as Error).message);
    return null;
  }
}

const GRADING_RULES =
  'Ground every judgement ONLY in the lesson material provided; if the material does not say it, do not require it and do not call it wrong. ' +
  'covered = the idea is explained correctly in their words (synonyms are fine); partial = mentioned but incomplete or too vague; missing = absent; wrong = contradicts the material.';

const reviewSchema = z.object({
  concepts: z.array(
    z.object({
      id: z.string(),
      status: z.enum(['covered', 'partial', 'missing', 'wrong']),
      note: z.string().describe('If wrong/partial: what exactly is wrong or missing, citing the material. Else empty.'),
    }),
  ),
  misconceptions: z
    .array(z.object({ said: z.string(), correct: z.string(), why: z.string(), conceptId: z.string().optional() }))
    .max(4)
    .describe('Statements in the answer that contradict the material'),
  vague: z.array(z.string()).max(4).describe('Vague words or unexplained jargon in the answer, with a tip'),
  headline: z.string().describe('One cute line from Valko reacting to the answer (max 90 chars)'),
});

/** Grade a free-text answer with ONE Gemini call. null on failure. */
export async function reviewWithLlm(
  m: TutorMaterial,
  question: TutorQuestion,
  focus: TutorConcept[],
  answer: string,
): Promise<Omit<TutorReview, 'overall' | 'mastered'> | null> {
  const model = await getTutorModel();
  if (!model) return null;
  try {
    const { object } = await generateObject({
      model,
      schema: reviewSchema,
      temperature: 0,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(30_000),
      system:
        `${VOICE}\nYou grade a learner's own-words explanation (Feynman technique) against a rubric. ${GRADING_RULES}`,
      prompt:
        `${materialForPrompt(m, 7000)}\n\nRubric (concepts to check):\n${focus.map((c) => `- id=${c.id}: ${c.text}`).join('\n')}\n\n` +
        `Valko asked: ${question.ask.replace('{name}', 'friend')}\n\nLearner's answer:\n"""${answer.slice(0, 3000)}"""`,
    });
    const byId = new Map(object.concepts.map((c) => [c.id, c]));
    const concepts: ConceptResult[] = focus.map((c) => {
      const r = byId.get(c.id);
      const status: ConceptStatus = r?.status ?? 'missing';
      return { id: c.id, text: c.text, status, score: status === 'covered' ? 1 : status === 'partial' ? 0.5 : 0, ...(r?.note ? { note: truncate(r.note, 220) } : {}) };
    });
    const misconceptions: MisconceptionHit[] = object.misconceptions.map((x) => ({
      said: truncate(x.said, 160),
      correct: truncate(x.correct, 200),
      why: truncate(x.why, 200),
      ...(x.conceptId && focus.some((f) => f.id === x.conceptId) ? { conceptId: x.conceptId } : {}),
    }));
    const unlinked = misconceptions.filter((x) => !x.conceptId).length;
    const mastery = scoreOf(concepts, unlinked, Math.min(2, object.vague.length));
    const corrections: string[] = [
      ...misconceptions.map((x) => `Almost! The correct idea is: ${x.correct.replace(/\.$/, '')} — “${truncate(x.said, 80)}” is wrong here because ${lowerFirst(x.why.replace(/\.$/, ''))}.`),
      ...concepts.filter((c) => c.status === 'wrong' && !misconceptions.some((x) => x.conceptId === c.id)).map((c) => `Almost! The correct idea is: ${c.text.replace(/\.$/, '')}${c.note ? ` — here it's wrong because ${c.note.replace(/\.$/, '')}.` : '.'}`),
      ...concepts.filter((c) => c.status === 'missing').map((c) => `You skipped this one: ${c.text}`),
    ];
    return {
      mastery,
      concepts,
      misconceptions,
      vague: object.vague.map((v) => truncate(v, 140)),
      headline: truncate(object.headline, 120),
      corrections: corrections.slice(0, 6),
      engine: 'gemini',
    };
  } catch (err) {
    console.warn('[cursito] tutor review via Gemini failed, using quick check:', (err as Error).message);
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Field-manual illustration (once per skill, DEEPDIVE_IMAGES=on)       */
/* ------------------------------------------------------------------ */

export const DEFAULT_IMAGE_MODEL = 'gemini-2.5-flash-image';

export function imagesEnabled(): boolean {
  return process.env.DEEPDIVE_IMAGES === 'on' && llmStatus() === 'ok';
}

/** One image via a Gemini image model. null on failure. */
export async function generateIllustration(skillTitle: string, mistakes: string[]): Promise<{ mediaType: string; base64: string } | null> {
  if (!imagesEnabled()) return null;
  try {
    const [{ generateText }, { createGoogleGenerativeAI }, { quotaFetch }] = await Promise.all([
      import('ai'),
      import('@ai-sdk/google'),
      import('../curation/quota'),
    ]);
    const provider = createGoogleGenerativeAI({ fetch: quotaFetch('gemini') });
    const result = await generateText({
      model: provider(process.env.DEEPDIVE_IMAGE_MODEL || DEFAULT_IMAGE_MODEL),
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(60_000),
      providerOptions: { google: { responseModalities: ['TEXT', 'IMAGE'] } },
      prompt: `A cute, friendly pixel-art illustration for a "field manual" page about "${skillTitle}". Show a tiny cat-eared diver character demonstrating the right way, with small icons for these mistakes to avoid: ${mistakes.slice(0, 4).join('; ')}. Soft ocean-blue background, clean shapes, no text, no letters, no logos.`,
    });
    const file = result.files.find((f) => f.mediaType.startsWith('image/'));
    return file ? { mediaType: file.mediaType, base64: file.base64 } : null;
  } catch (err) {
    console.warn('[cursito] illustration failed:', (err as Error).message);
    return null;
  }
}
