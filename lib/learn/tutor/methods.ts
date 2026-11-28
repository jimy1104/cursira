// Remediation: pick the study technique for each gap (from the study-methods
// sources: active recall, spaced repetition/Leitner, Feynman, deliberate
// practice, Pomodoro, applied project, SQ4R, chunking) and assemble the
// resources — never a new YouTube search, only already-curated material.

import { conceptTerms } from './pack';
import { locate, overlap } from './concepts';
import { contentCanon, numbers, tokens, truncate } from './text';
import type {
  ConceptResult,
  MethodPick,
  MiniQuestion,
  RemedyPlan,
  StudyMethod,
  TutorConcept,
  TutorMaterial,
  TutorMode,
  TutorPack,
} from './types';

export { METHOD_INFO } from './methods-info';

export interface MethodContext {
  mode: TutorMode;
  category?: string;
  kind?: 'build' | 'knowledge';
  status: ConceptResult['status'];
  attempt: number;
  gapCount: number;
  theoryHeavy: boolean;
  lessonMinutes: number;
  sequenceLength?: number;
}

const THEORY = /philosoph|ethic|moral|history|theory|theor|economic|politic|psycholog|law\b|sociolog|literature/i;

/** Long, abstract, theory-heavy lessons (philosophy, ethics…) → SQ4R. */
export function isTheoryHeavy(m: Pick<TutorMaterial, 'skillTitle' | 'keyPoints' | 'category' | 'video'>): boolean {
  if (THEORY.test(m.skillTitle)) return true;
  const avg = m.keyPoints.reduce((s, k) => s + tokens(k).length, 0) / Math.max(1, m.keyPoints.length);
  return m.category === 'other' && avg > 22 && m.video.durationSec > 20 * 60;
}

/** Ordered techniques for one gap; the first is the main one. */
export function selectMethods(ctx: MethodContext): MethodPick[] {
  const out: MethodPick[] = [];
  const add = (method: StudyMethod, why: string) => {
    if (!out.some((m) => m.method === method)) out.push({ method, why });
  };
  if (ctx.theoryHeavy) add('sq4r', 'Long, theory-heavy topic: survey it, ask questions, read, then recite it back.');
  if (ctx.status === 'wrong') add('feynman', 'You mixed something up: rewatch the moment, then explain it again in simple words.');
  if (ctx.mode !== 'explain') add('deliberate-practice', ctx.mode === 'emoji' ? 'Signs live in your hands: repeat the exact handshape slowly, then faster.' : 'Procedures stick by doing: rehearse the order with your hands.');
  if ((ctx.sequenceLength ?? 0) > 4 || ctx.gapCount >= 3) add('chunking', 'Lots to hold at once: learn it in small chunks of 2–3 pieces.');
  if (ctx.kind === 'build') add('applied-project', 'Build-type skill: use the idea on a tiny real thing right away.');
  if (ctx.status === 'missing' || ctx.status === 'partial') add('active-recall', 'You skipped this part: quiz yourself before peeking at the answer.');
  add('spaced-repetition', 'Save a flashcard so it comes back in 1, 7, 15 and 30 days.');
  if (ctx.attempt >= 2 || ctx.lessonMinutes > 20) add('pomodoro', 'Your brain is working hard: take a 5-minute break, then come back.');
  add('feynman', 'Then teach Valko again in your own words.');
  return out;
}

/** Cloze from a concept: blank its most telling word. */
export function clozeFor(c: TutorConcept): MiniQuestion | null {
  const terms = conceptTerms(c, 3);
  const num = numbers(c.text).find((n) => n.lo > 1 || n.unit);
  const target = num ? String(num.lo) : terms.sort((a, b) => b.length - a.length)[0];
  if (!target) return null;
  const re = new RegExp(`\\b${target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
  if (!re.test(c.text)) return null;
  return { kind: 'cloze', sentence: c.text.replace(re, '___'), answer: c.text.match(re)?.[0] ?? target };
}

export function practiceFor(c: TutorConcept, m: TutorMaterial): MiniQuestion[] {
  const out: MiniQuestion[] = [];
  for (const cp of m.checkpoints) {
    if (out.length >= 2) break;
    if (overlap(c.text, `${cp.prompt} ${cp.answer} ${cp.explanation ?? ''}`) < 0.34) continue;
    if (cp.wrong?.length) {
      const options = [cp.answer, ...cp.wrong.slice(0, 3)];
      // Deterministic shuffle so the answer is not always first.
      const rot = (cp.prompt.length + options.length) % options.length;
      const rotated = [...options.slice(rot), ...options.slice(0, rot)];
      out.push({ kind: 'mc', prompt: cp.prompt, options: rotated, answerIndex: rotated.indexOf(cp.answer), explanation: cp.explanation });
    } else if (/___/.test(cp.prompt)) out.push({ kind: 'cloze', sentence: cp.prompt, answer: cp.answer });
  }
  const cz = clozeFor(c);
  if (cz) out.push(cz);
  return out.slice(0, 3);
}

/** Best sentence of a source abstract for the gap ("In this paper you'll find…"). */
export function noteFor(c: TutorConcept, m: TutorMaterial): RemedyPlan['note'] {
  const gap = new Set(contentCanon(c.text));
  let best: { s: number; title: string; url: string; text: string } | null = null;
  for (const src of m.sources) {
    for (const sentence of (src.abstract ?? '').split(/(?<=[.!?])\s+/)) {
      if (sentence.length < 40) continue;
      const words = contentCanon(sentence);
      const s = words.filter((w) => gap.has(w)).length;
      if (s >= 1 && (!best || s > best.s)) best = { s, title: src.title, url: src.url, text: truncate(sentence, 260) };
    }
  }
  return best ? { title: best.title, url: best.url, text: best.text } : undefined;
}

export interface AltVideo {
  youtubeId: string;
  title: string;
  channel: string;
  durationSec: number;
  description?: string;
}

/** Alternative video for the gap from the ALREADY curated ranked list. */
export function altVideoFor(c: TutorConcept, current: string, ranked: AltVideo[]): RemedyPlan['altVideo'] {
  const gap = new Set(contentCanon(c.text));
  const scored = ranked
    .filter((v) => v.youtubeId !== current && !v.youtubeId.startsWith('demo') && !v.youtubeId.startsWith('mock'))
    .slice(0, 12)
    .map((v, i) => ({ v, s: contentCanon(`${v.title} ${(v.description ?? '').slice(0, 600)}`).filter((w) => gap.has(w)).length - i * 0.1 }))
    .sort((a, b) => b.s - a.s);
  const pick = scored[0]?.v;
  return pick ? { youtubeId: pick.youtubeId, title: pick.title, channel: pick.channel, durationSec: pick.durationSec } : undefined;
}

/** "Do it yourself" mini task: 5 steps, shaped by the skill type. */
export function miniTaskFor(c: TutorConcept, m: Pick<TutorMaterial, 'category' | 'kind'>, mode: TutorMode): string[] {
  const doIt: Record<string, string> = {
    'first-aid': 'Practise it on a pillow or cushion: do the move 5 times while saying each part out loud.',
    'sign-language': 'Sign it in front of a mirror 3 times: slowly, normal, then fast.',
    programming: 'Open Claude and try it on a tiny example (one screen, one feature).',
    ai: 'Write a real prompt that uses it and compare the answer with and without it.',
    drawing: 'Do a 2-minute sketch that uses only this idea.',
    productivity: 'Do one 5-minute drill using only this idea.',
  };
  const real = doIt[m.category ?? ''] ?? (m.kind === 'build' ? 'Use it on a tiny real thing you are making.' : 'Find one real example of it from your own day.');
  return [
    `Read it once: “${truncate(c.text, 120)}”`,
    'Hide it and write it from memory in your own words (no peeking!).',
    mode === 'explain' ? real : mode === 'emoji' ? 'Do the handshapes with your own hands, in order, 3 times.' : 'Act the steps out with your hands, in order, saying each one.',
    'Check against the lesson: what did you miss? Fix it in red.',
    'Teach it to someone (or your plushie) in 30 seconds. Then tell Valko!',
  ];
}

export function flashcardFor(c: TutorConcept, practice: MiniQuestion[], skillTitle: string, mode: TutorMode = 'explain', index = 0): RemedyPlan['flashcard'] {
  if (mode === 'emoji') {
    const [gloss, ...rest] = c.text.split(':');
    return { front: `${skillTitle}: how do you sign “${gloss.trim()}”?`, back: rest.join(':').trim() || c.text };
  }
  if (mode === 'steps') return { front: `${skillTitle}: what is step ${index + 1}?`, back: c.text };
  const cloze = practice.find((p) => p.kind === 'cloze');
  if (cloze && cloze.kind === 'cloze') return { front: cloze.sentence, back: c.text };
  const terms = conceptTerms(c);
  return { front: `${skillTitle}: what do you need to know about ${terms.join(' & ') || 'this'}?`, back: c.text };
}

/** Plans for the weakest concepts (max 3), in lesson order. */
export function planRemediation(args: {
  pack: TutorPack;
  material: TutorMaterial;
  results: ConceptResult[];
  attempt: number;
  ranked?: AltVideo[];
  max?: number;
}): RemedyPlan[] {
  const { pack, material, results, attempt } = args;
  const gaps = results.filter((r) => r.status !== 'covered');
  const theoryHeavy = isTheoryHeavy(material);
  const order = (id: string) => pack.concepts.findIndex((c) => c.id === id);
  const sorted = [...gaps].sort((a, b) => (a.status === 'wrong' ? -1 : 0) - (b.status === 'wrong' ? -1 : 0) || order(a.id) - order(b.id));
  const plans: RemedyPlan[] = [];
  for (const g of sorted.slice(0, args.max ?? 3)) {
    const c = pack.concepts.find((x) => x.id === g.id);
    if (!c) continue;
    const methods = selectMethods({
      mode: pack.mode,
      category: material.category,
      kind: material.kind,
      status: g.status,
      attempt,
      gapCount: gaps.length,
      theoryHeavy,
      lessonMinutes: material.video.durationSec / 60,
      sequenceLength: pack.main.sequence?.expected.length,
    });
    const practice = pack.mode === 'explain' ? practiceFor(c, material) : [];
    const where = typeof c.atSec === 'number' ? { atSec: c.atSec, endSec: c.endSec } : locate(c.text.split(':')[0], material);
    const followUp = pack.followUps[c.id] ?? { ...pack.main, id: `fu-${c.id}`, focus: [c.id] };
    plans.push({
      conceptId: c.id,
      conceptText: c.text,
      status: g.status,
      methods,
      ...(typeof where.atSec === 'number'
        ? { rewatch: { youtubeId: material.video.youtubeId, startSec: where.atSec, endSec: where.endSec ?? where.atSec + 45, label: truncate(c.text, 60) } }
        : {}),
      ...(args.ranked ? { altVideo: altVideoFor(c, material.video.youtubeId, args.ranked) } : {}),
      note: noteFor(c, material),
      flashcard: flashcardFor(c, practice, material.skillTitle, pack.mode, order(c.id)),
      miniTask: miniTaskFor(c, material, pack.mode),
      practice,
      followUp,
    });
  }
  return plans;
}
