// Deterministic grader ("quick check"): concept coverage against the lesson's
// key points (stems + synonyms + number ranges), negation flips, known
// misconceptions, vague words, and sequence order for emoji/steps answers.

import {
  comparableUnits,
  contentCanon,
  fmtRange,
  type NumRange,
  numberFits,
  numbers,
  tokens,
  truncate,
  wordCount,
} from './text';
import {
  type ConceptResult,
  type ConceptStatus,
  MASTERY_THRESHOLD,
  type Misconception,
  type MisconceptionHit,
  type SequenceTask,
  type Tile,
  type TutorConcept,
  type TutorReview,
} from './types';

const VAGUE: [RegExp, string][] = [
  [/\b(stuff|things?)\b/i, '“stuff/things” — name the exact thing'],
  [/\b(something|somehow|somewhere)\b/i, '“something/somehow” — say exactly what and how'],
  [/\bbasically\b/i, '“basically” — skip it and say the actual idea'],
  [/\b(etc\.?|and so on|whatever)\b/i, '“etc.” — list the parts that matter'],
  [/\b(kind of|sort of|you know)\b/i, '“kind of” — be precise'],
  [/\bjust do it\b/i, '“just do it” — tell me HOW'],
  [/\b(leverage|synergy|paradigm|holistic|optimi[sz]e|utili[sz]e|robust)\b/i, 'buzzword without explaining it — say it in plain words'],
];

export function vagueNotes(answer: string, minWords = 10): string[] {
  const out = VAGUE.filter(([re]) => re.test(answer)).map(([, note]) => note);
  if (wordCount(answer) < minWords) out.unshift('Too short — explain it in a full sentence or two, like you would to a friend');
  return out;
}

function parseNumGroup(g: string): NumRange | null {
  const m = /^#([\d.]+)-([\d.]+)(?::(.+))?$/.exec(g);
  return m ? { lo: Number(m[1]), hi: Number(m[2]), unit: m[3] } : null;
}

/** Is there a negation word within 4 words before position i? */
function negatedAt(toks: ReturnType<typeof tokens>, i: number): boolean {
  for (let j = Math.max(0, i - 4); j < i; j++) if (toks[j].neg) return true;
  return false;
}

export interface ConceptGrade extends ConceptResult {
  hits: number;
  groups: number;
}

/** Grade one concept against the answer. */
export function gradeConcept(answer: string, c: TutorConcept): ConceptGrade {
  const aToks = tokens(answer);
  const cToks = tokens(c.text);
  const aNums = numbers(answer);
  let hits = 0;
  let wrongNote: string | undefined;
  const groups = c.keywords.filter((g) => g.length);
  for (const g of groups) {
    const range = parseNumGroup(g[0]);
    if (range) {
      if (aNums.some((n) => numberFits(range, n))) hits++;
      else {
        const off = aNums.find((n) => comparableUnits(range, n) && !numberFits(range, n));
        if (off) wrongNote = `the lesson says ${fmtRange(range)}, not ${fmtRange(off)}`;
      }
      continue;
    }
    const idx = aToks.findIndex((t) => !t.stop && g.includes(t.canon));
    if (idx < 0) continue;
    hits++;
    // Negation flip: "don't let the chest recoil" vs "let the chest recoil".
    const cIdx = cToks.findIndex((t) => g.includes(t.canon));
    const aNeg = negatedAt(aToks, idx);
    const cNeg = cIdx >= 0 && negatedAt(cToks, cIdx);
    if (aNeg !== cNeg && !wrongNote) {
      wrongNote = cNeg
        ? `the lesson says NOT to ${aToks[idx].raw} here`
        : `the lesson says you DO ${aToks[idx].raw} here`;
    }
  }
  const n = Math.max(1, groups.length);
  const ratio = hits / n;
  let status: ConceptStatus = ratio >= 0.66 ? 'covered' : ratio >= 0.34 ? 'partial' : 'missing';
  if (wrongNote && hits > 0) status = 'wrong';
  if (wrongNote && status !== 'wrong' && hits === 0) status = 'wrong';
  const score = status === 'covered' ? 1 : status === 'partial' ? ratio : 0;
  return { id: c.id, text: c.text, status, score, hits, groups: n, ...(wrongNote ? { note: wrongNote } : {}) };
}

/** Known wrong ideas (checkpoint distractors, Gemini's list) found in the answer. */
export function findMisconceptions(answer: string, list: Misconception[], keyPoints: string[] = []): MisconceptionHit[] {
  const said = new Set(contentCanon(answer));
  const taught = new Set(keyPoints.flatMap((k) => contentCanon(k)));
  const out: MisconceptionHit[] = [];
  for (const m of list) {
    const trig = [...new Set(m.triggers.flatMap((t) => contentCanon(t)))];
    if (!trig.length) continue;
    const present = trig.filter((t) => said.has(t));
    const need = Math.max(trig.length === 1 ? 1 : 2, Math.ceil(trig.length * 0.66));
    const distinctive = present.some((t) => !taught.has(t));
    if (present.length >= need && distinctive) {
      out.push({ said: m.wrong, correct: m.correct, why: m.why, ...(m.conceptId ? { conceptId: m.conceptId } : {}) });
    }
  }
  return out;
}

export const lowerFirst = (s: string) => (/^[A-Z][a-z]/.test(s) ? s[0].toLowerCase() + s.slice(1) : s);

export function correctionLine(c: { text: string; note?: string }): string {
  return `Almost! The correct idea is: ${c.text.replace(/\.$/, '')}${c.note ? ` — here it's wrong because ${c.note}.` : '.'}`;
}

export interface GradeOptions {
  misconceptions?: Misconception[];
  keyPoints?: string[];
  minWords?: number;
}

/** Score 0–100 for one answer over the focus concepts. */
export function scoreOf(results: { score: number }[], misconceptions: number, vague: number): number {
  const base = results.length ? (100 * results.reduce((s, r) => s + r.score, 0)) / results.length : 0;
  return Math.max(0, Math.min(100, Math.round(base - 12 * misconceptions - Math.min(12, 4 * vague))));
}

/** Free-text explanation → review (deterministic). */
export function gradeExplanation(answer: string, focus: TutorConcept[], opts: GradeOptions = {}): Omit<TutorReview, 'overall' | 'mastered' | 'engine'> {
  const concepts = focus.map((c) => gradeConcept(answer, c));
  const misconceptions = findMisconceptions(answer, opts.misconceptions ?? [], opts.keyPoints);
  for (const m of misconceptions) {
    const c = concepts.find((x) => x.id === m.conceptId);
    if (c && c.status !== 'wrong') Object.assign(c, { status: 'wrong', score: 0, note: m.why });
  }
  const vague = vagueNotes(answer, opts.minWords ?? Math.min(18, 6 + focus.length * 3));
  const unlinked = misconceptions.filter((m) => !m.conceptId || !focus.some((f) => f.id === m.conceptId)).length;
  const mastery = scoreOf(concepts, unlinked, vague.length);
  return {
    mastery,
    concepts: concepts.map(({ hits: _h, groups: _g, ...r }) => r),
    misconceptions,
    vague,
    headline: headlineFor(mastery, concepts),
    corrections: correctionsFor(concepts, misconceptions),
  };
}

export function correctionsFor(concepts: ConceptResult[], misconceptions: MisconceptionHit[]): string[] {
  const lines: string[] = [];
  for (const m of misconceptions) lines.push(`Almost! The correct idea is: ${m.correct.replace(/\.$/, '')} — “${truncate(m.said, 80)}” is wrong here because ${lowerFirst(m.why.replace(/\.$/, ''))}.`);
  for (const c of concepts) {
    if (c.status === 'wrong' && !misconceptions.some((m) => m.conceptId === c.id)) lines.push(correctionLine(c));
  }
  for (const c of concepts) if (c.status === 'missing') lines.push(`You skipped this one: ${c.text}`);
  return lines.slice(0, 6);
}

export function headlineFor(mastery: number, concepts: ConceptResult[]): string {
  if (mastery >= MASTERY_THRESHOLD) return 'Yay, I get it now!! You explained it perfectly ✨';
  if (concepts.some((c) => c.status === 'wrong')) return 'Hmm, wait… I think one part is mixed up 🙀';
  if (mastery >= 60) return 'Ooh, I almost get it! Just a little more 🐾';
  if (mastery >= 30) return 'I understood a bit! Can you tell me the missing parts? 🥺';
  return 'I’m still confused… let’s look at it together 💭';
}

/* ------------------------------------------------------------------ */
/* Sequences (emoji signs, ordered steps)                              */
/* ------------------------------------------------------------------ */

/** Longest common subsequence (returns the matched items, in order). */
export function lcs(a: string[], b: string[]): string[] {
  const dp: number[][] = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push(a[i]);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) i++;
    else j++;
  }
  return out;
}

export interface SequenceCheck {
  exact: boolean;
  /** 0–1 */
  score: number;
  /** Target order that matched best (expected or an alternative). */
  target: string[];
  inOrder: string[];
  misplaced: string[];
  missing: string[];
  extra: string[];
}

/** Deterministic check of an ordered answer against expected + alternatives. */
export function checkSequence(chosen: string[], expected: string[], alternatives: string[][] = []): SequenceCheck {
  const targets = [expected, ...alternatives].filter((t) => t.length);
  let best: SequenceCheck | null = null;
  for (const target of targets) {
    const exact = chosen.length === target.length && chosen.every((x, i) => x === target[i]);
    const inOrder = lcs(chosen, target);
    const inSet = new Set(target);
    const extra = chosen.filter((x) => !inSet.has(x));
    const chosenSet = new Set(chosen);
    const missing = target.filter((x) => !chosenSet.has(x));
    const ordered = new Set(inOrder);
    const misplaced = target.filter((x) => chosenSet.has(x) && !ordered.has(x));
    const score = exact ? 1 : Math.max(0, (inOrder.length + 0.4 * misplaced.length) / Math.max(target.length, chosen.length) - 0.1 * extra.length);
    const check: SequenceCheck = { exact, score, target, inOrder, misplaced, missing, extra };
    if (!best || check.score > best.score) best = check;
  }
  return best ?? { exact: false, score: 0, target: expected, inOrder: [], misplaced: [], missing: expected, extra: chosen };
}

/** Sequence answer → review. Concepts map 1:1 to tiles of the target. */
export function gradeSequence(
  chosen: string[],
  task: SequenceTask,
  concepts: TutorConcept[],
  conceptOfTile: (tileId: string) => string | undefined,
  why: (tile: Tile) => string,
): Omit<TutorReview, 'overall' | 'mastered' | 'engine'> {
  const check = checkSequence(chosen, task.expected, task.alternatives);
  const tile = (id: string) => task.palette.find((t) => t.id === id);
  const results: ConceptResult[] = [];
  const corrections: string[] = [];
  for (const id of check.target) {
    const cid = conceptOfTile(id);
    const c = concepts.find((x) => x.id === cid);
    if (!c || results.some((r) => r.id === c.id)) continue;
    const status: ConceptStatus = check.inOrder.includes(id) ? 'covered' : check.misplaced.includes(id) ? 'partial' : 'missing';
    results.push({ id: c.id, text: c.text, status, score: status === 'covered' ? 1 : status === 'partial' ? 0.5 : 0 });
  }
  if (check.misplaced.length) {
    const order = check.target.map((id) => `${tile(id)?.emoji ?? ''} ${tile(id)?.reveal ?? tile(id)?.label ?? id}`.trim());
    corrections.push(`Almost! The correct order is: ${order.join(' → ')}.`);
  }
  const misconceptions: MisconceptionHit[] = check.extra.map((id) => {
    const t = tile(id);
    return {
      said: `${t?.emoji ?? ''} ${t?.label ?? id}`.trim(),
      correct: `“${task.phrase}” doesn't use this`,
      why: t ? why(t) : 'it is not part of the answer',
    };
  });
  for (const m of misconceptions) corrections.push(`Almost! ${m.said} — here it's wrong because ${m.why}.`);
  for (const r of results) if (r.status === 'missing') corrections.push(`You skipped: ${r.text}`);
  const mastery = check.exact ? 100 : Math.max(0, Math.min(99, Math.round(check.score * 100)));
  return {
    mastery,
    concepts: results,
    misconceptions,
    vague: [],
    headline: headlineFor(mastery, results),
    corrections: corrections.slice(0, 6),
  };
}

/* ------------------------------------------------------------------ */
/* Across attempts                                                      */
/* ------------------------------------------------------------------ */

/** Merge this answer into the best-so-far scores per concept. */
export function mergeBest(prev: Record<string, number>, results: ConceptResult[]): Record<string, number> {
  const next = { ...prev };
  for (const r of results) {
    // A wrong statement erases earlier credit: the misconception must be fixed.
    next[r.id] = r.status === 'wrong' ? 0 : Math.max(next[r.id] ?? 0, r.score);
  }
  return next;
}

/** Overall mastery over the core concepts (0–100). */
export function overallMastery(best: Record<string, number>, core: string[], openMisconceptions = 0): number {
  if (!core.length) return 0;
  const base = (100 * core.reduce((s, id) => s + (best[id] ?? 0), 0)) / core.length;
  return Math.max(0, Math.min(100, Math.round(base - 12 * openMisconceptions)));
}
