// Lesson builder: transcript → keyPoints → checkpoint questions (with atSec, so
// the player can pause mid-video) + practice items of every Question kind +
// a short podcast recap. LLM via generateObject when configured, otherwise a
// deterministic fallback. Questions are evaluated, never graded.

import { generateObject } from 'ai';
import { z } from 'zod';
import { getSampleSkill } from '../skills';
import type { CuratedVideo, FunnelStage, Lesson, Question, SourceRef } from '../types';
import { cached } from './cache';
import { getCurationConfig } from './config';
import { curateSkill, getTranscript, pickBest } from './curate';
import { parseChapters } from './funnel';
import { getLearnModel, getVideoModel, youtubeFilePart } from './llm';
import { mockLesson } from './mock';
import { getSources, type SourcesResult } from './sources';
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
  /** 'video': Gemini watched the video itself. */
  transcriptSource: 'captions' | 'description' | 'mock' | 'video';
  /** How the reading sources were picked. */
  sourceFunnel?: FunnelStage[];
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
// Comprehension / application questions (Coursera-style) built from step
// sequences and cause→effect sentences, instead of copying the speaker's
// words into a cloze. At most ONE fill-blank per lesson.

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

/** Every sentence of a transcript with the time it starts. */
export function timedSentences(segs: TranscriptSegment[]): TimedPoint[] {
  const out: TimedPoint[] = [];
  let buf = '';
  let bufStart = 0;
  const flush = () => {
    for (const s of sentencesOf(buf)) if (s.split(/\s+/).length >= 4) out.push({ text: cap(truncate(s, 200)), atSec: Math.round(bufStart) });
    buf = '';
  };
  for (const s of segs) {
    if (!buf) bufStart = s.start;
    buf += ` ${s.text}`;
    if (/[.!?]$/.test(s.text.trim()) || buf.split(' ').length > 35) flush();
  }
  if (buf) flush();
  return out;
}

const STEP_START =
  /^(first(ly)?|second(ly)?|third(ly)?|then|next|after (that|this)|now|finally|lastly|step (\d+|one|two|three|four|five)|start (by|with)|begin (by|with)|once (you|it|that|the)|make sure|don'?t forget|remember to)\b/i;
const IMPERATIVE =
  /^(add|allow|avoid|ask|begin|build|call|check|choose|click|connect|copy|count|create|define|deploy|describe|download|draw|explain|fix|give|hold|install|keep|lean|let|list|look|make|move|open|outline|paste|pick|place|plan|press|push|put|remember|repeat|review|run|save|select|set|shade|sign|sketch|spell|start|stay|stop|tap|tell|test|tilt|try|type|upload|use|wait|write)\b/i;

export function isStepSentence(s: string): boolean {
  return STEP_START.test(s) || IMPERATIVE.test(s);
}

export interface CausePair {
  kind: 'because' | 'purpose' | 'if' | 'effect';
  claim: string;
  reason: string;
  atSec: number;
  source: string;
}

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const tidy = (s: string) => cap(s.trim().replace(/^[,;:\s-]+|[,;:\s-]+$/g, '').replace(/[.!?…]+$/, ''));

/** Split a sentence into claim → reason / condition → effect, if it has one. */
export function causePair(p: TimedPoint): CausePair | null {
  const s = p.text.replace(/[.!?…]+$/, '');
  let m = /^(.*?),?\s+\b(because|since)\b\s+(.*)$/i.exec(s);
  if (m && words(m[1]) >= 3 && words(m[3]) >= 3) return { kind: 'because', claim: stripSeq(tidy(m[1])), reason: tidy(m[3]), atSec: p.atSec, source: p.text };
  m = /^(.*?),?\s+\b(so that|in order to|to make sure|to avoid|so you can|so it|so the)\b\s+(.*)$/i.exec(s);
  if (m && words(m[1]) >= 3 && words(m[3]) >= 2) return { kind: 'purpose', claim: stripSeq(tidy(m[1])), reason: tidy(`${m[2]} ${m[3]}`), atSec: p.atSec, source: p.text };
  m = /^(.*?),?\s+\b(which|this|that|it) (helps|makes|lets|prevents|ensures|keeps|stops|means)\b\s+(.*)$/i.exec(s);
  if (m && words(m[1]) >= 3 && words(m[4]) >= 2) return { kind: 'effect', claim: stripSeq(tidy(m[1])), reason: tidy(`it ${m[3]} ${m[4]}`), atSec: p.atSec, source: p.text };
  m = /^(.*?)[,.]?\s+\b(that'?s why|this is why|which is why)\b\s+(.*)$/i.exec(s);
  if (m && words(m[1]) >= 3 && words(m[3]) >= 3) return { kind: 'because', claim: stripSeq(tidy(m[3])), reason: tidy(m[1]), atSec: p.atSec, source: p.text };
  m = /^if\s+(.*?),\s*(then\s+)?(.*)$/i.exec(s);
  if (m && words(m[1]) >= 2 && words(m[3]) >= 3) return { kind: 'if', claim: stripSeq(tidy(m[1])), reason: tidy(m[3]), atSec: p.atSec, source: p.text };
  return null;
}

const WHY_DISTRACTORS = [
  'Mostly so the result looks more professional',
  'It is only needed for advanced users',
  'It is just the creator’s personal preference',
  'It saves a little time but does not change the result',
];
const SEQ_DISTRACTORS = [
  'Skip ahead to the final result and fix problems later',
  'Start over from the very beginning to be safe',
];
const APPLY_DISTRACTORS = [
  'Watch a few more videos and only try once everything is memorised',
  'Start with the hardest, most advanced part to save time',
  'Skip checking your work – if it looks right, it is right',
  'Copy a finished result without understanding each step',
];

/** Drop sequence words ("First,", "Then", "Finally,") that would give the answer away. */
export function stripSeq(s: string): string {
  const out = s
    .replace(/^(first(ly)?|second(ly)?|third(ly)?|then|next|after (that|this)|now|finally|lastly|and then|so)\b[\s,]*/i, '')
    .trim();
  return out.length >= 8 ? cap(out) : s;
}
const IF_DISTRACTORS = [
  'Ignore it and keep going – it usually sorts itself out',
  'Start the whole thing over from scratch',
  'Stop and wait until an expert can take over',
];

const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

export function deterministicQuestions(
  slug: string,
  video: CuratedVideo,
  points: TimedPoint[],
  skillTitle: string,
  sentences: TimedPoint[] = points,
): { checkpoints: Question[]; practice: Question[]; podcastScript: string } {
  const short = (s: string, n = 90) => truncate(stripSeq(s), n);
  const quote = (s: string, n = 110) => short(s, n).replace(/[.!?]+$/, '');
  const dur = video.durationSec || 600;
  const pauseAt = (at: number) => Math.max(5, Math.min(dur - 5, at + 12));
  const pool = [...sentences].sort((a, b) => a.atSec - b.atSec);

  const mc = (id: string, prompt: string, answer: string, wrong: string[], explanation: string, atSec?: number): Question => {
    const uniq = [...new Set(wrong.filter((w) => w && w.toLowerCase() !== answer.toLowerCase()))].slice(0, 3);
    const options = seededShuffle([answer, ...uniq], id);
    return { kind: 'multiple-choice', id, prompt, options, answerIndex: options.indexOf(answer), explanation, ...(atSec !== undefined ? { atSec } : {}) };
  };

  const steps = pool.filter((p) => isStepSentence(p.text));
  const causes = pool.map(causePair).filter((c): c is CausePair => c !== null);

  type Cand = { kind: 'apply' | 'seq' | 'why' | 'if' | 'main'; atSec: number; build: (id: string, atSec?: number) => Question };
  const cands: Cand[] = [];

  // Application scenario: what should a beginner do first?
  const firstMove = steps[0] ?? points[0];
  if (firstMove) {
    const lateSteps = steps.slice(2).map((s) => short(s.text));
    cands.push({
      kind: 'apply',
      atSec: firstMove.atSec,
      build: (id, at) =>
        mc(
          id,
          `Scenario: a friend is about to try "${skillTitle}" for the first time and asks what to do first. Based on the video, what do you tell them?`,
          short(firstMove.text),
          [...APPLY_DISTRACTORS.slice(0, 2), ...lateSteps.slice(-1), APPLY_DISTRACTORS[2]],
          `The video starts here (around ${fmtTime(firstMove.atSec)}). Later steps only work once this one is done.`,
          at,
        ),
    });
  }
  // Sequence reasoning: what comes next after a step?
  for (let i = 0; i + 1 < steps.length; i++) {
    const cur = steps[i];
    const nxt = steps[i + 1];
    const wrong = [steps[i - 1]?.text, steps[i + 3]?.text, steps[i + 2]?.text].filter((x): x is string => !!x).map((x) => short(x));
    cands.push({
      kind: 'seq',
      atSec: nxt.atSec,
      build: (id, at) =>
        mc(
          id,
          `You have just done this: "${quote(cur.text)}". Following the video, what is the sensible next move?`,
          short(nxt.text),
          [...wrong, ...SEQ_DISTRACTORS],
          `In the video this comes right after (around ${fmtTime(nxt.atSec)}): each step sets up the next one.`,
          at,
        ),
    });
  }
  // Why / what-if reasoning from cause → effect sentences.
  causes.forEach((c, i) => {
    const otherReasons = causes.filter((_, j) => j !== i).map((o) => short(o.reason));
    const wrong = [...seededShuffle(otherReasons, `${slug}-${i}`).slice(0, 1), ...seededShuffle(WHY_DISTRACTORS, `${slug}-w${i}`)];
    if (c.kind === 'if') {
      cands.push({
        kind: 'if',
        atSec: c.atSec,
        build: (id, at) =>
          mc(id, `What if ${lowerFirst(c.claim)}? According to the video, what should you do?`, short(c.reason), [...steps.filter((x) => Math.abs(x.atSec - c.atSec) > 1).slice(0, 1).map((x) => short(x.text)), ...IF_DISTRACTORS], `At ${fmtTime(c.atSec)} the video covers exactly this situation: ${short(c.source, 160)}`, at),
      });
    } else {
      cands.push({
        kind: 'why',
        atSec: c.atSec,
        build: (id, at) =>
          mc(id, `Why does the video recommend this: "${quote(c.claim)}"?`, short(c.reason), wrong, `The reason is given around ${fmtTime(c.atSec)}: ${short(c.source, 160)}`, at),
      });
    }
  });
  // Fallback: main idea of a moment.
  points.forEach((p, i) => {
    const others = points.filter((_, j) => j !== i).map((o) => short(o.text));
    cands.push({
      kind: 'main',
      atSec: p.atSec,
      build: (id, at) =>
        mc(id, `What is the main point the video makes around ${fmtTime(p.atSec)}?`, short(p.text), seededShuffle(others, id), `That part of the video (≈${fmtTime(p.atSec)}) is about this idea; the other options come from different moments.`, at),
    });
  });

  // Checkpoints: up to 4, diverse kinds, spread over the video (≥ 30 s apart).
  const priority: Cand['kind'][] = ['apply', 'why', 'seq', 'if', 'why', 'seq', 'main', 'main'];
  const chosen: Cand[] = [];
  for (const k of priority) {
    if (chosen.length >= 4) break;
    const c = cands
      .filter((x) => x.kind === k && !chosen.includes(x))
      .find((x) => chosen.every((y) => Math.abs(y.atSec - x.atSec) >= 30));
    if (c) chosen.push(c);
  }
  for (const c of cands) {
    if (chosen.length >= 2) break;
    if (!chosen.includes(c)) chosen.push(c);
  }
  chosen.sort((a, b) => a.atSec - b.atSec);
  const checkpoints = chosen.map((c, i) => c.build(`${slug}-cp-${i + 1}`, pauseAt(c.atSec)));

  const practice: Question[] = [];
  // Two more reasoning questions not used as checkpoints.
  const rest = cands.filter((c) => !chosen.includes(c));
  const extra = [...rest.filter((c) => c.kind !== 'main'), ...rest.filter((c) => c.kind === 'main')].slice(0, 2);
  extra.forEach((c, i) => practice.push(c.build(`${slug}-pr-mc-${i + 1}`)));

  // ONE fill-blank: the key concept of the richest key point.
  const used = new Set<string>();
  const termed = points
    .map((p) => {
      const t = keyTerm(p.text, used);
      if (t) used.add(t.toLowerCase());
      return t ? { ...p, term: t } : null;
    })
    .filter((x): x is TimedPoint & { term: string } => x !== null);
  const fb = termed[termed.length - 1];
  if (fb) {
    practice.push({
      kind: 'fill-blank',
      id: `${slug}-pr-fill`,
      sentence: blankOut(fb.text, fb.term),
      answer: fb.term,
      explanation: `"${fb.term}" is the key idea of the part around ${fmtTime(fb.atSec)}.`,
    });
  }
  // match-pairs: action ↔ reason (cause pairs), else term ↔ idea.
  const pairable = causes.filter((c) => c.kind !== 'if');
  if (pairable.length >= 2) {
    practice.push({
      kind: 'match-pairs',
      id: `${slug}-pr-match`,
      pairs: pairable.slice(0, 4).map((c) => ({ left: truncate(c.claim, 60), right: truncate(c.reason, 60) })),
    });
  } else if (termed.length >= 2) {
    practice.push({
      kind: 'match-pairs',
      id: `${slug}-pr-match`,
      pairs: termed.slice(0, 4).map((p) => ({ left: p.term, right: truncate(blankOut(p.text, p.term), 80) })),
    });
  }
  // riddle: a key word, found by rewinding (no quote of the sentence).
  const rd = termed[Math.floor(termed.length / 2)];
  if (rd) {
    practice.push({
      kind: 'riddle',
      id: `${slug}-pr-riddle`,
      prompt: `I'm a key word from this lesson: ${rd.term.length} letters, starting with "${rd.term[0].toUpperCase()}". The video needs me to explain the part around ${fmtTime(rd.atSec)}. What am I?`,
      answer: rd.term,
      hint: `Rewind to around ${fmtTime(rd.atSec)}.`,
    });
  }
  // order-steps: the real steps if there are enough, else key moments.
  const orderSrc = steps.length >= 3 ? steps : points;
  if (orderSrc.length >= 3) {
    const pick = orderSrc.length > 5 ? orderSrc.filter((_, i) => i % Math.ceil(orderSrc.length / 5) === 0).slice(0, 5) : orderSrc;
    practice.push({
      kind: 'order-steps',
      id: `${slug}-pr-order`,
      prompt: steps.length >= 3 ? 'Put the steps in the order you would actually do them.' : 'Put these moments of the video in the order they were explained.',
      steps: pick.map((p) => short(p.text)),
    });
  }
  if (!practice.some((q) => q.kind === 'multiple-choice') && checkpoints.length) {
    const q = checkpoints[0];
    practice.unshift({ ...q, id: `${slug}-pr-mc-review` } as Question);
  }

  const podcastScript = [
    `Quick recap: ${skillTitle}, in about a minute.`,
    `You watched "${video.title}" by ${video.channel}.`,
    ...points.slice(0, 5).map((p, i) => `${['First', 'Then', 'Next', 'After that', 'Finally'][i]}, ${lowerFirst(stripSeq(p.text).replace(/[.!?…]*$/, ''))}.`),
    'Try the practice games once more tomorrow; repeating it is what makes it stick.',
  ].join(' ');

  // Unused but kept so callers relying on the export still type-check.
  void GENERIC_DISTRACTORS;
  return { checkpoints, practice, podcastScript };
}

/** Tips for the "Your turn" step, grounded in the video's steps and the sources. */
export function projectTipsFor(points: TimedPoint[], sources: SourceRef[] = [], max = 5): string[] {
  const tips: string[] = [];
  const steps = points.filter((p) => isStepSentence(p.text)).slice(0, 2);
  for (const p of steps.length ? steps : points.slice(0, 2)) tips.push(`From the video (${fmtTime(p.atSec)}): ${truncate(stripSeq(p.text), 140)}`);
  for (const s of sources.slice(0, 2)) {
    const first = (s.abstract ?? '').split(/(?<=[.!?])\s+/)[0] ?? '';
    tips.push(`Research says (${s.year ?? 'paper'}): ${truncate(first || s.title, 160)}`);
  }
  return tips.slice(0, max);
}

/* ------------------------------------------------------------------ */
/* LLM generation (Gemini watches the video when possible)             */
/* ------------------------------------------------------------------ */

const mcSchema = z.object({
  prompt: z.string().describe('A scenario, application, sequence or "why" question about reasoning and context – never a quote with a word removed'),
  options: z.array(z.string()).min(3).max(4),
  answerIndex: z.number().int().min(0).max(3),
  explanation: z.string().describe('1–2 sentences: why the answer is right, pointing at what the video shows'),
});
const lessonSchema = z.object({
  keyPoints: z.array(z.string()).min(3).max(8).describe('Most important ideas taught, plain English, one sentence each'),
  checkpoints: z
    .array(mcSchema.extend({ atSec: z.number().describe('Seconds into the video right AFTER the idea has been fully shown') }))
    .min(2)
    .max(4),
  practiceMultipleChoice: z.array(mcSchema).min(2).max(3),
  conceptFillBlank: z.object({
    sentence: z.string().describe('Your OWN paraphrase of a key concept with exactly one "___" (not a quote of the speaker)'),
    answer: z.string(),
    explanation: z.string(),
  }),
  matchPairs: z.array(z.object({ left: z.string().describe('An action or concept'), right: z.string().describe('Why it matters / what it does') })).min(3).max(5),
  riddle: z.object({ prompt: z.string(), answer: z.string(), hint: z.string() }),
  orderSteps: z.object({ prompt: z.string(), steps: z.array(z.string()).min(3).max(6).describe('In the correct order') }),
  podcastScript: z.string().describe('Friendly 120–180 word spoken recap'),
  projectTips: z.array(z.string()).max(6).describe('Short practical tips for planning your own project with this skill, grounded in the video and sources'),
});

const LESSON_SYSTEM =
  'You turn a YouTube tutorial into a short, playful English micro-lesson for learners aged 15–25. Ground EVERYTHING in the video and material given; never invent facts. ' +
  'Write Coursera/edX-style comprehension and application questions: realistic scenarios ("You are building X and Y happens – what do you do?"), "why does the video do this?", ' +
  '"what comes next?", and "which approach would work best for…". NEVER write cloze questions that copy the speaker’s words with a word blanked out. ' +
  'Distractors must be plausible (common beginner mistakes, steps in the wrong order), one option clearly correct. Every multiple-choice has a short explanation. ' +
  'Checkpoint atSec must be the second right after the moment the idea is fully shown in the video, within its duration. Questions are evaluated, never graded: keep the tone encouraging.';

type LlmLesson = Pick<Lesson, 'keyPoints' | 'checkpoints' | 'practice' | 'podcastScript' | 'projectTips'>;

function fromLlm(slug: string, video: CuratedVideo, o: z.infer<typeof lessonSchema>): LlmLesson | null {
  const dur = video.durationSec || 600;
  const at = (s: number) => Math.round(Math.max(10, Math.min(dur - 5, s)));
  const fixBlank = (sentence: string, answer: string) =>
    sentence.includes('___') ? sentence : blankOut(sentence, answer).includes('___') ? blankOut(sentence, answer) : `${sentence} ___`;
  const validMc = (q: z.infer<typeof mcSchema>) => q.answerIndex < q.options.length;
  const checkpoints: Question[] = o.checkpoints
    .filter(validMc)
    .map((q, i) => ({ kind: 'multiple-choice' as const, id: `${slug}-cp-mc-${i + 1}`, prompt: q.prompt, options: q.options, answerIndex: q.answerIndex, explanation: q.explanation, atSec: at(q.atSec) }))
    .sort((a, b) => a.atSec - b.atSec);
  const practice: Question[] = [
    ...o.practiceMultipleChoice.filter(validMc).map((q, i) => ({
      kind: 'multiple-choice' as const, id: `${slug}-pr-mc-${i + 1}`, prompt: q.prompt, options: q.options, answerIndex: q.answerIndex, explanation: q.explanation,
    })),
    { kind: 'fill-blank', id: `${slug}-pr-fill`, sentence: fixBlank(o.conceptFillBlank.sentence, o.conceptFillBlank.answer), answer: o.conceptFillBlank.answer, explanation: o.conceptFillBlank.explanation },
    { kind: 'match-pairs', id: `${slug}-pr-match`, pairs: o.matchPairs },
    { kind: 'riddle', id: `${slug}-pr-riddle`, ...o.riddle },
    { kind: 'order-steps', id: `${slug}-pr-order`, ...o.orderSteps },
  ];
  if (!checkpoints.length) return null;
  return { keyPoints: o.keyPoints, checkpoints, practice, podcastScript: o.podcastScript, projectTips: o.projectTips };
}

/** Timestamped transcript, evenly sampled to fit the prompt budget. */
export function transcriptForPrompt(segs: TranscriptSegment[], maxChars = 12000): string {
  const lines = segs.map((s) => `[${fmtTime(s.start)}] ${s.text}`);
  const full = lines.join('\n');
  if (full.length <= maxChars) return full;
  const keepEvery = Math.ceil(full.length / maxChars);
  return lines.filter((_, i) => i % keepEvery === 0).join('\n');
}

export function sourcesForPrompt(sources: SourceRef[]): string {
  if (!sources.length) return '';
  return `\n\nTrusted sources (open-access papers; use for accurate tips and explanations):\n${sources
    .map((s) => `- ${s.title} (${s.year ?? 'n.d.'}): ${(s.abstract ?? '').slice(0, 500)}`)
    .join('\n')}`;
}

async function llmLesson(
  slug: string,
  skillTitle: string,
  video: CuratedVideo,
  material: string,
  sources: SourceRef[],
): Promise<(LlmLesson & { watched: boolean }) | null> {
  const header = `Skill: ${skillTitle}\nVideo: "${video.title}" by ${video.channel}, ${video.durationSec} seconds long.`;
  // 1) Gemini watches the video itself (accurate timestamps, real context).
  const videoModel = await getVideoModel();
  if (videoModel && !video.youtubeId.startsWith('demo')) {
    try {
      const { object } = await generateObject({
        model: videoModel,
        schema: lessonSchema,
        temperature: 0.3,
        maxRetries: 1,
        abortSignal: AbortSignal.timeout(120_000),
        system: LESSON_SYSTEM,
        messages: [
          {
            role: 'user',
            content: [
              youtubeFilePart(video.youtubeId),
              { type: 'text', text: `${header}\nWatch the attached video and build the lesson from what is actually shown and said.\n\nExtra material:\n${material.slice(0, 6000)}${sourcesForPrompt(sources)}` },
            ],
          },
        ],
      });
      const l = fromLlm(slug, video, object);
      if (l) return { ...l, watched: true };
    } catch (err) {
      console.warn('[cursito] video-input lesson failed, trying text only:', (err as Error).message);
    }
  }
  // 2) Text-only from transcript/description.
  const model = await getLearnModel();
  if (!model) return null;
  try {
    const { object } = await generateObject({
      model,
      schema: lessonSchema,
      temperature: 0.3,
      system: LESSON_SYSTEM,
      prompt: `${header}\n\nMaterial:\n${material}${sourcesForPrompt(sources)}`,
    });
    const l = fromLlm(slug, video, object);
    return l ? { ...l, watched: false } : null;
  } catch (err) {
    console.warn('[cursito] LLM lesson generation failed, using fallback:', err);
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export interface LessonExtras {
  sources?: SourceRef[];
}

/** Build a lesson for an already chosen video (pure-ish; network only for LLM). */
export async function buildLessonForVideo(
  slug: string,
  skillTitle: string,
  video: CuratedVideo,
  transcript: TranscriptSegment[],
  description = '',
  extras: LessonExtras = {},
): Promise<LessonResult> {
  const sources = extras.sources ?? [];
  const transcriptSource = transcript.length ? 'captions' : 'description';
  const points = transcript.length
    ? keyPointsFromTranscript(transcript, video.durationSec)
    : keyPointsFromDescription(description || video.title, video.durationSec);
  const sentences = transcript.length ? timedSentences(transcript) : descriptionSentences(description, video.durationSec, points);

  const material = transcript.length
    ? transcriptForPrompt(transcript)
    : `(No transcript available; description only)\n${description.slice(0, 4000)}`;
  const ai = await llmLesson(slug, skillTitle, video, material, sources);
  if (ai) {
    const { watched, ...rest } = ai;
    return {
      skillSlug: slug,
      video,
      ...rest,
      projectTips: rest.projectTips?.length ? rest.projectTips : projectTipsFor(points, sources),
      generator: 'llm',
      transcriptSource: watched ? 'video' : transcriptSource,
    };
  }
  const det = deterministicQuestions(slug, video, points, skillTitle, sentences);
  return {
    skillSlug: slug,
    video,
    keyPoints: points.map((p) => p.text),
    ...det,
    projectTips: projectTipsFor(sentences.length ? sentences : points, sources),
    generator: 'deterministic',
    transcriptSource,
  };
}

/** Sentences of a description (chapters count as steps) with estimated times. */
export function descriptionSentences(description: string, durationSec: number, points: TimedPoint[]): TimedPoint[] {
  const chapters = parseChapters(description)
    .filter((c) => !/^(intro|introduction|outro|end|conclusion|sponsor)/i.test(c.title))
    .map((c) => ({ text: cap(truncate(c.title, 160)), atSec: c.atSec }));
  const lines = description
    .split('\n')
    .filter((l) => !/https?:\/\/|#\w|@\w|subscribe|patreon|instagram|twitter|tiktok|sponsor/i.test(l) && !/^\s*\d{1,2}:\d{2}/.test(l))
    .flatMap((l) => sentencesOf(l))
    .filter((s) => s.split(/\s+/).length >= 5);
  const est = lines.map((s, i) => ({ text: cap(truncate(s, 200)), atSec: Math.round(((i + 1) * durationSec) / (lines.length + 1)) }));
  const all = [...chapters, ...est];
  return all.length ? all : points;
}

/** Full pipeline: curate → best video → transcript + sources → lesson. Cached per slug. */
export async function getLesson(slug: string, skillTitle: string): Promise<LessonResult> {
  const skill = getSampleSkill(slug);
  const sourcesP = getSources(skill?.topic?.sourceQuery ?? skillTitle, skill?.topic).catch(
    (): SourcesResult => ({ sources: [], funnel: [], status: { openalex: 'failed', semanticscholar: 'failed' } }),
  );
  const curation = await curateSkill(skillTitle, skill);
  const best = curation.source === 'youtube' ? pickBest(curation) : undefined;
  if (!best) {
    const mock = mockLesson(slug, curation.mockReason ?? 'No suitable English video found');
    const src = await sourcesP;
    return {
      ...mock,
      funnel: curation.funnel,
      funnelDemo: curation.funnelDemo,
      sources: src.sources,
      sourceFunnel: src.funnel,
      projectTips: projectTipsFor([], src.sources),
    };
  }
  return cached(
    `lesson:v2:${slug}:${best.youtubeId}`,
    getCurationConfig().lessonTtlMs,
    async () => {
      const [transcript, src] = await Promise.all([getTranscript(best.youtubeId).catch(() => []), sourcesP]);
      const description = curation.descriptions?.[best.youtubeId] ?? '';
      const lesson = await buildLessonForVideo(slug, skillTitle, best, transcript, description, { sources: src.sources });
      return {
        ...lesson,
        funnel: curation.funnel,
        judge: curation.judge?.find((j) => j.youtubeId === best.youtubeId),
        sources: src.sources,
        sourceFunnel: src.funnel,
      };
    },
  );
}
