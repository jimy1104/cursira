// Lesson builder: transcript → keyPoints → checkpoint questions (with atSec, so
// the player can pause mid-video) + practice items of every Question kind +
// a short podcast recap. LLM via generateObject when configured, otherwise a
// deterministic fallback. Questions are evaluated, never graded.

import { generateObject } from 'ai';
import { z } from 'zod';
import type { CuratedVideo, Lesson, Question } from '../types';
import { cached } from './cache';
import { getCurationConfig } from './config';
import { curateSkill, getTranscript, pickBest } from './curate';
import { getLearnModel } from './llm';
import { mockLesson } from './mock';
import { tokenize } from './score';
import type { TranscriptSegment } from './youtube';

export interface TimedPoint {
  text: string;
  atSec: number;
}

/** Lesson plus provenance flags (extra fields are safe for the UI to ignore). */
export type LessonResult = Lesson & {
  mock?: boolean;
  mockReason?: string;
  generator: 'llm' | 'deterministic' | 'mock';
  transcriptSource: 'captions' | 'description' | 'mock';
};

export const fmtTime = (sec: number) =>
  `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 15)).trim()}…`;
}

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Deterministic shuffle (same input → same order) so lessons are stable. */
export function seededShuffle<T>(arr: T[], seed: string): T[] {
  const a = [...arr];
  let h = hash(seed);
  for (let i = a.length - 1; i > 0; i--) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    const j = h % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/* ------------------------------------------------------------------ */
/* Key point extraction (deterministic)                                */
/* ------------------------------------------------------------------ */

const FILLER = /^(so|and|um|uh|okay|ok|alright|right|now|well|like|yeah)\b[\s,]*/i;
const NOISE = /\[(music|applause|laughter)\]|♪/gi;

function informativeness(sentence: string): number {
  const words = sentence.split(/\s+/).length;
  if (words < 6 || words > 40) return 0;
  const content = tokenize(sentence).filter((t) => t.length > 3).length;
  return content / Math.sqrt(words);
}

function sentencesOf(text: string): string[] {
  const clean = text.replace(NOISE, ' ').replace(/\s+/g, ' ').trim();
  let parts = clean.split(/(?<=[.!?])\s+/);
  // Auto captions often have no punctuation → window by ~20 words.
  if (parts.length <= 2 && clean.split(' ').length > 40) {
    const w = clean.split(' ');
    parts = [];
    for (let i = 0; i < w.length; i += 20) parts.push(w.slice(i, i + 20).join(' '));
  }
  return parts.map((p) => p.replace(FILLER, '').trim()).filter(Boolean);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Pick the most informative sentence from each of n time windows. */
export function keyPointsFromTranscript(
  segs: TranscriptSegment[],
  durationSec: number,
  n = 6,
): TimedPoint[] {
  if (segs.length === 0) return [];
  const end = Math.max(durationSec, segs[segs.length - 1].start + segs[segs.length - 1].dur, 1);
  const win = end / n;
  const points: TimedPoint[] = [];
  for (let i = 0; i < n; i++) {
    const inWin = segs.filter((s) => s.start >= i * win && s.start < (i + 1) * win);
    if (!inWin.length) continue;
    // Keep segment start times so the chosen sentence gets a timestamp.
    let best: TimedPoint | null = null;
    let bestScore = 0;
    let buf = '';
    let bufStart = inWin[0].start;
    for (const s of inWin) {
      if (!buf) bufStart = s.start;
      buf += ` ${s.text}`;
      const sents = sentencesOf(buf);
      if (sents.length > 1 || /[.!?]$/.test(buf.trim()) || buf.split(' ').length > 30) {
        for (const sent of sents) {
          const sc = informativeness(sent);
          if (sc > bestScore) {
            bestScore = sc;
            best = { text: cap(truncate(sent, 180)), atSec: Math.round(bufStart) };
          }
        }
        buf = '';
      }
    }
    if (buf) {
      for (const sent of sentencesOf(buf)) {
        const sc = informativeness(sent);
        if (sc > bestScore) {
          bestScore = sc;
          best = { text: cap(truncate(sent, 180)), atSec: Math.round(bufStart) };
        }
      }
    }
    if (best) points.push(best);
  }
  return points;
}

/** From description: chapter timestamps ("2:15 Chest compressions") or sentences. */
export function keyPointsFromDescription(
  description: string,
  durationSec: number,
  n = 6,
): TimedPoint[] {
  const chapters: TimedPoint[] = [];
  for (const line of description.split('\n')) {
    const m = /^\s*(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s*[-–—:|]?\s*(.{3,})$/.exec(line);
    if (m) {
      const at = Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      const text = m[4].replace(/https?:\/\/\S+/g, '').trim();
      if (text && !/^(intro|introduction|outro|end|conclusion|sponsor)/i.test(text))
        chapters.push({ text: cap(truncate(text, 160)), atSec: at });
    }
  }
  if (chapters.length >= 3) return chapters.slice(0, 8);
  const sents = description
    .split('\n')
    .filter((l) => !/https?:\/\/|#\w|@\w|subscribe|patreon|instagram|twitter|tiktok|sponsor/i.test(l))
    .flatMap((l) => sentencesOf(l))
    .filter((s) => informativeness(s) > 0)
    .slice(0, n);
  return sents.map((s, i) => ({
    text: cap(truncate(s, 160)),
    atSec: Math.round(((i + 1) * durationSec) / (sents.length + 1)),
  }));
}

/* ------------------------------------------------------------------ */
/* Deterministic question generation                                   */
/* ------------------------------------------------------------------ */

const GENERIC_DISTRACTORS = ['practice', 'pattern', 'process', 'structure', 'balance', 'feedback'];

const COMMON = new Set(
  'about above actually after again against almost along already also although always another anything around because become before being below between both cannot could different doing during each either enough every everything example first going gonna great having including inside instead into just little maybe might more most much never nothing other others people pretty probably really right should since something still their there these thing things think those though through today together under until using video watch where whether which while without would yourself basically literally okay'.split(' '),
);

/** The most "teachable" word in a sentence: longest uncommon content word. */
export function keyTerm(sentence: string, avoid: Set<string> = new Set()): string | null {
  const words = (sentence.match(/[A-Za-z][A-Za-z'-]{3,}/g) ?? []).filter(
    (w) =>
      tokenize(w).length > 0 &&
      !COMMON.has(w.toLowerCase()) &&
      !avoid.has(w.toLowerCase()) &&
      !w.includes("'"),
  );
  if (!words.length) return null;
  return [...words].sort((a, b) => b.length - a.length || a.localeCompare(b))[0];
}

function blankOut(sentence: string, term: string): string {
  const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`);
  return sentence.replace(re, '___');
}

export function deterministicQuestions(
  slug: string,
  video: CuratedVideo,
  points: TimedPoint[],
  skillTitle: string,
): { checkpoints: Question[]; practice: Question[]; podcastScript: string } {
  const used = new Set<string>();
  const termed = points
    .map((p) => {
      const t = keyTerm(p.text, used);
      if (t) used.add(t.toLowerCase());
      return t ? { ...p, term: t } : null;
    })
    .filter((x): x is TimedPoint & { term: string } => x !== null);

  const allTerms = termed.map((p) => p.term);
  const distractorsFor = (answer: string, seed: string) => {
    const pool = [...allTerms, ...GENERIC_DISTRACTORS].filter(
      (t, i, a) => t.toLowerCase() !== answer.toLowerCase() && a.indexOf(t) === i,
    );
    return seededShuffle(pool, seed).slice(0, 3);
  };
  const mc = (id: string, prompt: string, answer: string, wrong: string[], atSec?: number): Question => {
    const options = seededShuffle([answer, ...wrong], id);
    return { kind: 'multiple-choice', id, prompt, options, answerIndex: options.indexOf(answer), ...(atSec !== undefined ? { atSec } : {}) };
  };
  const pauseAt = (p: TimedPoint) =>
    Math.max(5, Math.min(video.durationSec - 5, p.atSec + 12));

  // Checkpoints: alternate fill-blank / multiple-choice, max 4, spread over the video.
  const cpSource = termed.length > 4 ? termed.filter((_, i) => i % Math.ceil(termed.length / 4) === 0) : termed;
  const checkpoints: Question[] = cpSource.slice(0, 4).map((p, i) => {
    const id = `${slug}-cp-${i + 1}`;
    const sentence = blankOut(p.text, p.term);
    return i % 2 === 0
      ? { kind: 'fill-blank', id, sentence, answer: p.term, atSec: pauseAt(p) }
      : mc(id, `You just heard: "${truncate(sentence, 140)}" Which word fills the gap?`, p.term, distractorsFor(p.term, id), pauseAt(p));
  });

  const practice: Question[] = [];
  const short = (s: string) => truncate(s, 90);

  // multiple-choice: which idea came first?
  if (points.length >= 2) {
    const opts = points.slice(0, 4);
    const id = `${slug}-pr-mc`;
    practice.push(
      mc(id, 'Which of these ideas did the video explain FIRST?', short(opts[0].text), opts.slice(1).map((p) => short(p.text))),
    );
  }
  // fill-blank from the last termed point (different from checkpoint 1)
  const fb = termed[termed.length - 1];
  if (fb) {
    practice.push({ kind: 'fill-blank', id: `${slug}-pr-fill`, sentence: blankOut(fb.text, fb.term), answer: fb.term });
  }
  // match-pairs: term ↔ its sentence
  if (termed.length >= 2) {
    practice.push({
      kind: 'match-pairs',
      id: `${slug}-pr-match`,
      pairs: termed.slice(0, 4).map((p) => ({ left: p.term, right: truncate(blankOut(p.text, p.term), 80) })),
    });
  }
  // riddle
  const rd = termed[Math.floor(termed.length / 2)];
  if (rd) {
    practice.push({
      kind: 'riddle',
      id: `${slug}-pr-riddle`,
      prompt: `I'm a word from this lesson with ${rd.term.length} letters, and I start with "${rd.term[0].toUpperCase()}". I showed up when the video said: "${truncate(blankOut(rd.text, rd.term), 120)}". What am I?`,
      answer: rd.term,
      hint: `Rewind to around ${fmtTime(rd.atSec)}.`,
    });
  }
  // order-steps: chronological key points
  if (points.length >= 3) {
    practice.push({
      kind: 'order-steps',
      id: `${slug}-pr-order`,
      prompt: 'Put these moments of the video in the order they were explained.',
      steps: points.slice(0, 5).map((p) => short(p.text)),
    });
  }

  const podcastScript = [
    `Quick recap: ${skillTitle}, in about a minute.`,
    `You watched "${video.title}" by ${video.channel}.`,
    ...points.slice(0, 5).map((p, i) => `${['First', 'Then', 'Next', 'After that', 'Finally'][i]}, ${p.text.replace(/[.!?…]*$/, '')}.`),
    'Try the practice games once more tomorrow; repeating it is what makes it stick.',
  ].join(' ');

  return { checkpoints, practice, podcastScript };
}

/* ------------------------------------------------------------------ */
/* LLM generation                                                      */
/* ------------------------------------------------------------------ */

const mcSchema = z.object({
  prompt: z.string(),
  options: z.array(z.string()).min(3).max(4),
  answerIndex: z.number().int().min(0).max(3),
});
const lessonSchema = z.object({
  keyPoints: z.array(z.string()).min(3).max(8).describe('Most important ideas taught, plain English, one sentence each'),
  checkpointMultipleChoice: z.array(mcSchema.extend({ atSec: z.number().describe('Seconds into the video right AFTER this idea is explained') })).min(1).max(3),
  checkpointFillBlank: z.array(z.object({ atSec: z.number(), sentence: z.string().describe('Contains exactly one "___"'), answer: z.string() })).min(1).max(3),
  practiceMultipleChoice: z.array(mcSchema).min(1).max(2),
  practiceFillBlank: z.array(z.object({ sentence: z.string(), answer: z.string() })).min(1).max(2),
  matchPairs: z.array(z.object({ left: z.string(), right: z.string() })).min(3).max(5),
  riddle: z.object({ prompt: z.string(), answer: z.string(), hint: z.string() }),
  orderSteps: z.object({ prompt: z.string(), steps: z.array(z.string()).min(3).max(6).describe('In the correct order') }),
  podcastScript: z.string().describe('Friendly 120–180 word spoken recap'),
});

/** Timestamped transcript, evenly sampled to fit the prompt budget. */
export function transcriptForPrompt(segs: TranscriptSegment[], maxChars = 12000): string {
  const lines = segs.map((s) => `[${fmtTime(s.start)}] ${s.text}`);
  const full = lines.join('\n');
  if (full.length <= maxChars) return full;
  const keepEvery = Math.ceil(full.length / maxChars);
  return lines.filter((_, i) => i % keepEvery === 0).join('\n');
}

async function llmLesson(
  slug: string,
  skillTitle: string,
  video: CuratedVideo,
  material: string,
): Promise<Pick<Lesson, 'keyPoints' | 'checkpoints' | 'practice' | 'podcastScript'> | null> {
  const model = await getLearnModel();
  if (!model) return null;
  try {
    const { object: o } = await generateObject({
      model,
      schema: lessonSchema,
      temperature: 0.3,
      system:
        'You turn a YouTube tutorial into a short, playful English micro-lesson. Ground EVERYTHING in the material given; never invent facts. ' +
        'Checkpoint questions pause the video to check the viewer is really watching: atSec must be a time (seconds) shortly after the idea is said, within the video duration. ' +
        'Questions are evaluated, never graded: keep the tone encouraging. Fill-blank sentences contain exactly one "___". ' +
        'multiple-choice: exactly one correct option, plausible distractors.',
      prompt: `Skill: ${skillTitle}\nVideo: "${video.title}" by ${video.channel}, ${video.durationSec} seconds long.\n\nMaterial:\n${material}`,
    });
    const dur = video.durationSec || 600;
    const at = (s: number) => Math.round(Math.max(10, Math.min(dur - 5, s)));
    const fixBlank = (sentence: string, answer: string) =>
      sentence.includes('___') ? sentence : blankOut(sentence, answer).includes('___') ? blankOut(sentence, answer) : `${sentence} ___`;
    const validMc = (q: z.infer<typeof mcSchema>) => q.answerIndex < q.options.length;

    const checkpoints: Question[] = [
      ...o.checkpointMultipleChoice.filter(validMc).map((q, i) => ({
        kind: 'multiple-choice' as const, id: `${slug}-cp-mc-${i + 1}`, prompt: q.prompt, options: q.options, answerIndex: q.answerIndex, atSec: at(q.atSec),
      })),
      ...o.checkpointFillBlank.map((q, i) => ({
        kind: 'fill-blank' as const, id: `${slug}-cp-fill-${i + 1}`, sentence: fixBlank(q.sentence, q.answer), answer: q.answer, atSec: at(q.atSec),
      })),
    ].sort((a, b) => (a.atSec ?? 0) - (b.atSec ?? 0));

    const practice: Question[] = [
      ...o.practiceMultipleChoice.filter(validMc).map((q, i) => ({
        kind: 'multiple-choice' as const, id: `${slug}-pr-mc-${i + 1}`, prompt: q.prompt, options: q.options, answerIndex: q.answerIndex,
      })),
      ...o.practiceFillBlank.map((q, i) => ({
        kind: 'fill-blank' as const, id: `${slug}-pr-fill-${i + 1}`, sentence: fixBlank(q.sentence, q.answer), answer: q.answer,
      })),
      { kind: 'match-pairs', id: `${slug}-pr-match`, pairs: o.matchPairs },
      { kind: 'riddle', id: `${slug}-pr-riddle`, ...o.riddle },
      { kind: 'order-steps', id: `${slug}-pr-order`, ...o.orderSteps },
    ];
    if (!checkpoints.length) return null;
    return { keyPoints: o.keyPoints, checkpoints, practice, podcastScript: o.podcastScript };
  } catch (err) {
    console.warn('[deep-dive] LLM lesson generation failed, using fallback:', err);
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

/** Build a lesson for an already chosen video (pure-ish; network only for LLM). */
export async function buildLessonForVideo(
  slug: string,
  skillTitle: string,
  video: CuratedVideo,
  transcript: TranscriptSegment[],
  description = '',
): Promise<LessonResult> {
  const transcriptSource = transcript.length ? 'captions' : 'description';
  const points = transcript.length
    ? keyPointsFromTranscript(transcript, video.durationSec)
    : keyPointsFromDescription(description || video.title, video.durationSec);

  const material = transcript.length
    ? transcriptForPrompt(transcript)
    : `(No transcript available; description only)\n${description.slice(0, 4000)}`;
  const ai = await llmLesson(slug, skillTitle, video, material);
  if (ai) {
    return { skillSlug: slug, video, ...ai, generator: 'llm', transcriptSource };
  }
  const det = deterministicQuestions(slug, video, points, skillTitle);
  return {
    skillSlug: slug,
    video,
    keyPoints: points.map((p) => p.text),
    ...det,
    generator: 'deterministic',
    transcriptSource,
  };
}

/** Full pipeline: curate → best video → transcript → lesson. Cached per slug. */
export async function getLesson(slug: string, skillTitle: string): Promise<LessonResult> {
  const curation = await curateSkill(skillTitle);
  const best = curation.source === 'youtube' ? pickBest(curation) : undefined;
  if (!best) {
    return mockLesson(slug, curation.mockReason ?? 'No suitable English video found');
  }
  return cached(
    `lesson:${slug}:${best.youtubeId}`,
    getCurationConfig().lessonTtlMs,
    async () => {
      const transcript = await getTranscript(best.youtubeId).catch(() => []);
      const description = curation.descriptions?.[best.youtubeId] ?? '';
      return buildLessonForVideo(slug, skillTitle, best, transcript, description);
    },
  );
}
