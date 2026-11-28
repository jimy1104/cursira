// Adapters: turn any lesson Question into the data each arcade game needs.
//
// Every game works on "rounds". A question can expand into one or more rounds
// (e.g. a 4-pair match question becomes 4 small rounds). A Tally collects the
// round results and reports each underlying question exactly once, so the
// lesson's progress/coins keep working whatever game is played.
//
// Pure functions only (no React, no DOM) so they can be unit-tested with tsx.

import type { Question } from '../types';

/* ------------------------------------------------------------------ */
/* Randomness                                                          */
/* ------------------------------------------------------------------ */

export type Rng = () => number;

/** Small deterministic PRNG (mulberry32) so tests and replays are stable. */
export function seededRng(seed: number | string): Rng {
  let h =
    typeof seed === 'number'
      ? seed >>> 0
      : Array.from(seed).reduce(
          (acc, ch) => Math.imul(acc ^ ch.charCodeAt(0), 16777619) >>> 0,
          2166136261,
        );
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWith<T>(items: readonly T[], rng: Rng): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function pickOne<T>(items: readonly T[], rng: Rng): T {
  return items[Math.floor(rng() * items.length)];
}

/* ------------------------------------------------------------------ */
/* Text helpers                                                         */
/* ------------------------------------------------------------------ */

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export function sameText(a: string, b: string): boolean {
  return norm(a) === norm(b);
}

function uniqueTexts(items: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const t = raw.trim();
    const k = norm(t);
    if (!t || !k || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out;
}

/** "Push hard and ___." → "Push hard and fast." */
export function fillSentence(sentence: string, word: string): string {
  return /_{2,}/.test(sentence)
    ? sentence.replace(/_{2,}/, word)
    : `${sentence} ${word}`;
}

/** Sentence with a visible gap, normalised to a single "____". */
export function gapSentence(sentence: string): string {
  return /_{2,}/.test(sentence)
    ? sentence.replace(/_{2,}/, '____')
    : `${sentence} ____`;
}

/* ------------------------------------------------------------------ */
/* Distractor pool                                                      */
/* ------------------------------------------------------------------ */

/**
 * Plausible wrong answers drawn from the lesson itself: every answer/option of
 * every question plus keyword-ish words from the key points and the word bank.
 */
export function buildPool(
  questions: readonly Question[],
  extra: readonly string[] = [],
): string[] {
  const texts: string[] = [];
  for (const q of questions) {
    switch (q.kind) {
      case 'multiple-choice':
        texts.push(...q.options);
        break;
      case 'fill-blank':
      case 'riddle':
        texts.push(q.answer);
        break;
      case 'match-pairs':
        for (const p of q.pairs) texts.push(p.left, p.right);
        break;
      case 'order-steps':
        texts.push(...q.steps);
        break;
    }
  }
  return uniqueTexts([...texts, ...extra]);
}

/** Pick `n` distractors that differ from the answer, preferring similar length. */
export function pickDistractors(
  answer: string,
  pool: readonly string[],
  n: number,
  rng: Rng,
  exclude: readonly string[] = [],
): string[] {
  const banned = [answer, ...exclude];
  const candidates = uniqueTexts(
    pool.filter((p) => !banned.some((b) => sameText(b, p))),
  );
  // Similar length reads as more plausible: sort by length distance with jitter.
  const scored = candidates
    .map((c) => ({
      c,
      s: Math.abs(c.length - answer.length) / Math.max(answer.length, 4) + rng(),
    }))
    .sort((a, b) => a.s - b.s);
  const out = scored.slice(0, n).map((x) => x.c);
  // Pad with generic fillers when the lesson is tiny.
  const fillers = ['None of these', 'It depends', 'Never', 'Always'];
  for (const f of fillers) {
    if (out.length >= n) break;
    if (!banned.some((b) => sameText(b, f)) && !out.includes(f)) out.push(f);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Round types                                                          */
/* ------------------------------------------------------------------ */

interface RoundBase {
  /** Underlying lesson question id. */
  qid: string;
  /** Unique round id (qid + suffix). */
  id: string;
}

/** A question with answer options: quizzes, maze rooms, doors, boss orbs. */
export interface ChoiceRound extends RoundBase {
  prompt: string;
  options: string[];
  answerIndex: number;
  hint?: string;
}

/** Shoot / collect the targets in order (shooter waves). */
export interface SequenceRound extends RoundBase {
  prompt: string;
  targets: { cue: string; answer: string }[];
  decoys: string[];
}

/** Guess the word letter by letter (hangman). */
export interface WordRound extends RoundBase {
  prompt: string;
  answer: string;
  hint?: string;
}

/** A statement to judge true or false. */
export interface TrueFalseRound extends RoundBase {
  statement: string;
  truth: boolean;
  /** Shown after answering, always the true fact. */
  fact: string;
}

const MAX_OPTIONS = 4;

function choice(
  qid: string,
  suffix: string,
  prompt: string,
  answer: string,
  wrong: string[],
  rng: Rng,
  hint?: string,
): ChoiceRound {
  const options = shuffleWith([answer, ...wrong.slice(0, MAX_OPTIONS - 1)], rng);
  return {
    qid,
    id: `${qid}:${suffix}`,
    prompt,
    options,
    answerIndex: options.indexOf(answer),
    hint,
  };
}

/**
 * Every question → one or more multiple-choice rounds.
 * Use for quick-fire games (game show, wheel, boxes, puffer pop).
 */
export function toChoiceRounds(
  q: Question,
  pool: readonly string[],
  rng: Rng,
): ChoiceRound[] {
  switch (q.kind) {
    case 'multiple-choice': {
      const answer = q.options[q.answerIndex];
      const wrong = shuffleWith(
        q.options.filter((_, i) => i !== q.answerIndex),
        rng,
      );
      return [choice(q.id, 'mc', q.prompt, answer, wrong, rng)];
    }
    case 'fill-blank':
      return [
        choice(
          q.id,
          'fill',
          gapSentence(q.sentence),
          q.answer,
          pickDistractors(q.answer, pool, 3, rng),
          rng,
        ),
      ];
    case 'riddle':
      return [
        choice(
          q.id,
          'riddle',
          q.prompt,
          q.answer,
          pickDistractors(q.answer, pool, 3, rng),
          rng,
          q.hint,
        ),
      ];
    case 'match-pairs': {
      const rights = q.pairs.map((p) => p.right);
      return q.pairs.map((p, i) => {
        const others = shuffleWith(
          rights.filter((r) => !sameText(r, p.right)),
          rng,
        );
        const wrong =
          others.length >= 3
            ? others
            : [...others, ...pickDistractors(p.right, pool, 3, rng, rights)];
        return choice(q.id, `pair${i}`, `${p.left} → ?`, p.right, wrong, rng);
      });
    }
    case 'order-steps': {
      const rounds: ChoiceRound[] = [];
      const steps = q.steps;
      if (steps.length === 0) return rounds;
      rounds.push(
        choice(
          q.id,
          'first',
          `${q.prompt} Which comes FIRST?`,
          steps[0],
          shuffleWith(steps.slice(1), rng),
          rng,
        ),
      );
      // "What comes right after X?" for a couple of middle links.
      const links = shuffleWith(
        steps.slice(0, -1).map((_, i) => i),
        rng,
      ).slice(0, Math.min(2, steps.length - 1));
      for (const i of links.sort((a, b) => a - b)) {
        const answer = steps[i + 1];
        const wrong = shuffleWith(
          steps.filter((s, j) => j !== i + 1 && j !== i),
          rng,
        );
        rounds.push(
          choice(
            q.id,
            `after${i}`,
            `What comes right after “${steps[i]}”?`,
            answer,
            wrong.length >= 1
              ? wrong
              : pickDistractors(answer, pool, 3, rng, steps),
            rng,
          ),
        );
      }
      return rounds;
    }
  }
}

/**
 * Every question → exactly one multiple-choice round.
 * Use for slow, exploratory games (maze rooms, platformer doors, boss fight).
 */
export function toSingleChoice(
  q: Question,
  pool: readonly string[],
  rng: Rng,
): ChoiceRound {
  switch (q.kind) {
    case 'match-pairs': {
      const pairs = q.pairs;
      const right = pickOne(pairs, rng);
      const fmt = (l: string, r: string) => `${l} → ${r}`;
      const wrong: string[] = [];
      for (const p of shuffleWith(pairs, rng)) {
        for (const o of shuffleWith(pairs, rng)) {
          if (wrong.length >= 3) break;
          if (sameText(o.right, p.right)) continue;
          const w = fmt(p.left, o.right);
          if (!wrong.includes(w)) wrong.push(w);
        }
      }
      return choice(
        q.id,
        'match',
        'Which match is correct?',
        fmt(right.left, right.right),
        wrong,
        rng,
      );
    }
    case 'order-steps': {
      const steps = q.steps;
      const i = Math.floor(rng() * Math.max(1, steps.length - 1));
      if (steps.length < 2) {
        return choice(q.id, 'only', q.prompt, steps[0] ?? '—', [], rng);
      }
      const answer = steps[i + 1];
      const wrong = shuffleWith(
        steps.filter((_, j) => j !== i + 1 && j !== i),
        rng,
      );
      return choice(
        q.id,
        `after${i}`,
        `What comes right after “${steps[i]}”?`,
        answer,
        wrong.length ? wrong : pickDistractors(answer, pool, 3, rng, steps),
        rng,
      );
    }
    default:
      return toChoiceRounds(q, pool, rng)[0];
  }
}

/**
 * Every question → a sequence of targets to shoot in order.
 * Order-steps and match-pairs are naturally sequences; the rest are a single
 * target hidden among decoys.
 */
export function toSequenceRound(
  q: Question,
  pool: readonly string[],
  rng: Rng,
): SequenceRound {
  const base = { qid: q.id, id: `${q.id}:seq` };
  switch (q.kind) {
    case 'order-steps':
      return {
        ...base,
        prompt: q.prompt,
        targets: q.steps.map((s, i) => ({
          cue: `Step ${i + 1} of ${q.steps.length}`,
          answer: s,
        })),
        decoys: pickDistractors(q.steps[0] ?? '', pool, 2, rng, q.steps),
      };
    case 'match-pairs':
      return {
        ...base,
        prompt: 'Shoot the partner of each word',
        targets: q.pairs.map((p) => ({ cue: `${p.left} →`, answer: p.right })),
        decoys: pickDistractors(
          q.pairs[0]?.right ?? '',
          pool,
          2,
          rng,
          q.pairs.map((p) => p.right),
        ),
      };
    case 'multiple-choice':
      return {
        ...base,
        prompt: q.prompt,
        targets: [{ cue: q.prompt, answer: q.options[q.answerIndex] }],
        decoys: q.options.filter((_, i) => i !== q.answerIndex),
      };
    case 'fill-blank':
      return {
        ...base,
        prompt: gapSentence(q.sentence),
        targets: [{ cue: gapSentence(q.sentence), answer: q.answer }],
        decoys: pickDistractors(q.answer, pool, 3, rng),
      };
    case 'riddle':
      return {
        ...base,
        prompt: q.prompt,
        targets: [{ cue: q.prompt, answer: q.answer }],
        decoys: pickDistractors(q.answer, pool, 3, rng),
      };
  }
}

/** Letters a player can guess; everything else is revealed for free. */
export function isGuessable(ch: string): boolean {
  return /^[A-Z0-9]$/.test(stripAccent(ch).toUpperCase());
}

export function stripAccent(s: string): string {
  return s.normalize('NFKD').replace(/\p{M}/gu, '');
}

const MAX_WORD = 28;

/** Every question → hangman words (short answers only, long ones are trimmed out). */
export function toWordRounds(
  q: Question,
  rng: Rng,
  maxRounds = 2,
): WordRound[] {
  const ok = (s: string) =>
    s.length <= MAX_WORD &&
    Array.from(s).filter(isGuessable).length >= 2;
  const round = (suffix: string, prompt: string, answer: string, hint?: string) =>
    ({ qid: q.id, id: `${q.id}:${suffix}`, prompt, answer, hint }) as WordRound;
  switch (q.kind) {
    case 'fill-blank':
      return [round('fill', gapSentence(q.sentence), q.answer)];
    case 'riddle':
      return [round('riddle', q.prompt, q.answer, q.hint)];
    case 'multiple-choice': {
      const answer = q.options[q.answerIndex];
      return [round('mc', q.prompt, ok(answer) ? answer : shortest(answer))];
    }
    case 'match-pairs': {
      const pairs = shuffleWith(
        q.pairs.filter((p) => ok(p.right)),
        rng,
      );
      const use = (pairs.length ? pairs : q.pairs).slice(0, maxRounds);
      return use.map((p, i) =>
        round(`pair${i}`, `${p.left} → ?`, ok(p.right) ? p.right : shortest(p.right)),
      );
    }
    case 'order-steps': {
      const first = q.steps[0] ?? '';
      const last = q.steps[q.steps.length - 1] ?? '';
      const out = [
        round(
          'first',
          `${q.prompt} What is the FIRST step?`,
          ok(first) ? first : shortest(first),
        ),
      ];
      if (maxRounds > 1 && q.steps.length > 2)
        out.push(
          round(
            'last',
            `${q.prompt} What is the LAST step?`,
            ok(last) ? last : shortest(last),
          ),
        );
      return out;
    }
  }
}

/** Longest meaningful word of a phrase (fallback for answers too long to guess). */
function shortest(phrase: string): string {
  const words = phrase
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}-]/gu, ''))
    .filter((w) => Array.from(w).filter(isGuessable).length >= 2);
  if (!words.length) return phrase.slice(0, MAX_WORD);
  return words.sort((a, b) => b.length - a.length)[0].slice(0, MAX_WORD);
}

/**
 * Every question → a pair of statements, one true and one false (shuffled).
 * The question counts as correct when both are judged right.
 */
export function toTrueFalseRounds(
  q: Question,
  pool: readonly string[],
  rng: Rng,
): TrueFalseRound[] {
  const mk = (suffix: string, statement: string, truth: boolean, fact: string) =>
    ({ qid: q.id, id: `${q.id}:${suffix}`, statement, truth, fact }) as TrueFalseRound;
  const pair = (trueS: string, falseS: string, fact: string) =>
    shuffleWith([mk('t', trueS, true, fact), mk('f', falseS, false, fact)], rng);
  switch (q.kind) {
    case 'multiple-choice': {
      const answer = q.options[q.answerIndex];
      const wrong = pickOne(
        q.options.filter((_, i) => i !== q.answerIndex),
        rng,
      );
      const fact = `${q.prompt} → ${answer}`;
      return pair(
        `${q.prompt} → ${answer}`,
        `${q.prompt} → ${wrong ?? pickDistractors(answer, pool, 1, rng)[0]}`,
        fact,
      );
    }
    case 'fill-blank': {
      const wrong = pickDistractors(q.answer, pool, 1, rng)[0];
      const fact = fillSentence(q.sentence, q.answer);
      return pair(fact, fillSentence(q.sentence, wrong), fact);
    }
    case 'riddle': {
      const wrong = pickDistractors(q.answer, pool, 1, rng)[0];
      const fact = `${q.prompt} → ${q.answer}`;
      return pair(fact, `${q.prompt} → ${wrong}`, fact);
    }
    case 'match-pairs': {
      const p = pickOne(q.pairs, rng);
      const other =
        pickOne(
          q.pairs.filter((o) => !sameText(o.right, p.right)),
          rng,
        )?.right ?? pickDistractors(p.right, pool, 1, rng)[0];
      const fact = `${p.left} ↔ ${p.right}`;
      return pair(fact, `${p.left} ↔ ${other}`, fact);
    }
    case 'order-steps': {
      const s = q.steps;
      if (s.length < 2) {
        return [mk('t', `${q.prompt}: ${s[0] ?? ''}`, true, s[0] ?? '')];
      }
      const i = Math.floor(rng() * (s.length - 1));
      const j = i + 1 + Math.floor(rng() * (s.length - 1 - i));
      const fact = `“${s[i]}” comes before “${s[j]}”`;
      return pair(fact, `“${s[j]}” comes before “${s[i]}”`, fact);
    }
  }
}

/* ------------------------------------------------------------------ */
/* Tally: rounds → one verdict per question                             */
/* ------------------------------------------------------------------ */

/** Share of a question's rounds that must be right for it to count correct. */
export const PASS_RATIO = 0.75;

export interface Verdict {
  qid: string;
  correct: boolean;
}

/**
 * Collects round results. `record` returns a verdict the moment the last round
 * of a question is resolved, and never reports a question twice.
 */
export class Tally {
  private expected = new Map<string, number>();
  private seen = new Map<string, Map<string, boolean>>();
  private done = new Set<string>();

  constructor(rounds: readonly { qid: string; id: string }[]) {
    for (const r of rounds) {
      this.expected.set(r.qid, (this.expected.get(r.qid) ?? 0) + 1);
    }
  }

  /** First result per round wins (retries after a mistake do not erase it). */
  record(round: { qid: string; id: string }, ok: boolean): Verdict | null {
    if (this.done.has(round.qid)) return null;
    let m = this.seen.get(round.qid);
    if (!m) {
      m = new Map();
      this.seen.set(round.qid, m);
    }
    if (!m.has(round.id)) m.set(round.id, ok);
    const need = this.expected.get(round.qid) ?? 1;
    if (m.size < need) return null;
    this.done.add(round.qid);
    const right = Array.from(m.values()).filter(Boolean).length;
    return { qid: round.qid, correct: right / need >= PASS_RATIO - 1e-9 };
  }

  /** Verdicts for questions never reached (e.g. player quit): counted wrong. */
  flush(): Verdict[] {
    const out: Verdict[] = [];
    for (const qid of this.expected.keys()) {
      if (this.done.has(qid)) continue;
      this.done.add(qid);
      const m = this.seen.get(qid);
      const need = this.expected.get(qid) ?? 1;
      const right = m ? Array.from(m.values()).filter(Boolean).length : 0;
      out.push({ qid, correct: right / need >= PASS_RATIO - 1e-9 });
    }
    return out;
  }

  get pending(): number {
    return this.expected.size - this.done.size;
  }
}

/* ------------------------------------------------------------------ */
/* Mixing games across a lesson                                         */
/* ------------------------------------------------------------------ */

/**
 * Split the questions into small chunks (1–2 each) and give each chunk a
 * different game, so one lesson feels like an arcade playlist.
 */
export function planMix<G extends string>(
  questions: readonly Question[],
  games: readonly G[],
  rng: Rng,
  chunk = 2,
): { game: G; questions: Question[] }[] {
  if (!games.length || !questions.length) return [];
  const out: { game: G; questions: Question[] }[] = [];
  let bag = shuffleWith(games, rng);
  let last: G | undefined;
  for (let i = 0; i < questions.length; i += chunk) {
    if (!bag.length) bag = shuffleWith(games, rng);
    let g = bag.shift() as G;
    if (g === last && bag.length) {
      bag.push(g);
      g = bag.shift() as G;
    }
    last = g;
    out.push({ game: g, questions: questions.slice(i, i + chunk) });
  }
  return out;
}
