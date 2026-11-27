// Pure, side-effect-free scoring functions for the curation engine.
// Everything here is unit-tested in __tests__/score.test.ts.

import type { VideoScore } from '../types';
import { SCORE_WEIGHTS } from './config';

export const clamp = (n: number, lo = 0, hi = 100) =>
  Math.min(hi, Math.max(lo, n));
const round = (n: number) => Math.round(n * 10) / 10;

/* ------------------------------------------------------------------ */
/* Duration                                                            */
/* ------------------------------------------------------------------ */

/** Parse an ISO-8601 duration from the YouTube API ("PT1H2M3S", "P1DT2H"). */
export function parseIsoDuration(iso: string | undefined | null): number {
  if (!iso) return 0;
  const m = /^P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(
    iso.trim(),
  );
  if (!m) return 0;
  const [, w, d, h, min, s] = m;
  return Math.round(
    Number(w ?? 0) * 604800 +
      Number(d ?? 0) * 86400 +
      Number(h ?? 0) * 3600 +
      Number(min ?? 0) * 60 +
      Number(s ?? 0),
  );
}

/* ------------------------------------------------------------------ */
/* Views + engagement                                                  */
/* ------------------------------------------------------------------ */

/** Log-scaled popularity: 1k views → 0, 10M+ views → 100. */
export function viewsScore(viewCount: number): number {
  if (viewCount <= 0) return 0;
  return round(clamp(((Math.log10(viewCount) - 3) / 4) * 100));
}

/** Likes/comments relative to views. ~4% like ratio and ~0.4% comment ratio ≈ 100. */
export function engagementScore(
  viewCount: number,
  likeCount: number,
  commentCount: number,
): number {
  if (viewCount <= 0) return 0;
  const likeRatio = likeCount / viewCount;
  const commentRatio = commentCount / viewCount;
  const likes = clamp((likeRatio / 0.04) * 100);
  const comments = clamp((commentRatio / 0.004) * 100);
  return round(0.75 * likes + 0.25 * comments);
}

/** Linear-interpolated quantile (q in [0,1]) of a numeric list. */
export function quantile(values: number[], q: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const pos = clamp(q, 0, 1) * (sorted.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

export interface ViewGateOptions {
  quantile: number; // e.g. 0.6 → must be in the top 40% of candidates
  medianFactor: number; // absolute minimum = median * factor …
  floor: number; // … but never below floor
  ceiling: number; // … and never above ceiling
}

/**
 * Hard view gate threshold. Scales with topic popularity: for a niche topic
 * (median 20k views) the absolute minimum drops toward `floor`, for a huge
 * topic it rises to `ceiling`; on top of that a candidate must be in the
 * top quantile among all candidates found for this skill.
 */
export function viewGateThreshold(
  candidateViews: number[],
  opts: ViewGateOptions,
): number {
  if (candidateViews.length === 0) return opts.floor;
  const median = quantile(candidateViews, 0.5);
  const absoluteMin = clamp(median * opts.medianFactor, opts.floor, opts.ceiling);
  return Math.max(absoluteMin, quantile(candidateViews, opts.quantile));
}

/* ------------------------------------------------------------------ */
/* Comment sentiment (lexicon)                                         */
/* ------------------------------------------------------------------ */

type Lex = [RegExp, number];

/** Praise that specifically signals good *teaching*, clarity, speed, humour. */
const POSITIVE: Lex[] = [
  [/\b(the )?best (explanation|tutorial|video|teacher|explainer)\b/i, 3],
  [/\bthis is the best\b/i, 3],
  [/\bfinally (understood|understand|get it|got it|makes sense)\b/i, 3],
  [/\b(now )?i (finally )?(understand|get it|got it)\b/i, 2],
  [/\b(so|very|super|really|crystal) clear\b/i, 2.5],
  [/\b(clearly explained|explained (so )?(clearly|well|simply|perfectly))\b/i, 2.5],
  [/\b(love|loved|like) how (fast|quick|quickly|simply|clearly|concise|short)\b/i, 3],
  [/\b(fast|quick|short|concise|straight to the point|to the point|no fluff|no bs)\b/i, 1.5],
  [/\b(in|under) (\d+|ten|five|fifteen) minutes\b/i, 1],
  [/\bbetter than (my|our|the) (teacher|professor|lecturer|class|course|textbook|school)\b/i, 3],
  [/\b(learned|learnt) more (here|in this|from this)\b/i, 3],
  [/\bmakes? (so much )?sense\b/i, 1.5],
  [/\b(easy|easier) to (understand|follow)\b/i, 2],
  [/\b(amazing|awesome|excellent|brilliant|fantastic|great|perfect|helpful|underrated|gem|masterpiece)\b/i, 1],
  [/\bthank(s| you)\b/i, 0.75],
  [/\b(saved|save) my (life|exam|grade|semester)\b/i, 2],
  [/\b(lol|lmao|haha+)\b|😂|🤣/i, 1],
  [/\b(made me laugh|so funny|hilarious)\b/i, 1.5],
  [/\bso good\b/i, 1.5],
  [/\bsubscribed\b/i, 1],
];

/** Complaints about the teaching itself. */
const NEGATIVE: Lex[] = [
  [/\bclick ?bait\b/i, 3.5],
  [/\b(didn'?t|did not|doesn'?t|does not|never) (even )?(explain|teach|show|answer)\b/i, 3],
  [/\btoo (long|slow|fast|complicated|confusing)\b/i, 2],
  [/\b(waste of (my )?time|wasted my time)\b/i, 3.5],
  [/\b(confusing|confused|unclear|misleading|boring|rambling|rambles)\b/i, 2],
  [/\b(wrong|incorrect|inaccurate|outdated|mistake)\b/i, 1.5],
  [/\b(still )?(don'?t|do not) understand\b/i, 1.5],
  [/\b(get|got|skip) to the point\b/i, 2],
  [/\b(too many ads|sponsor(ed|ship)?)\b/i, 1],
  [/\b(dislike|terrible|awful|worst video|useless|garbage)\b/i, 2.5],
];

/** Polarity of one comment in [-1, 1]. */
export function commentPolarity(text: string): number {
  let pos = 0;
  let neg = 0;
  for (const [re, w] of POSITIVE) if (re.test(text)) pos += w;
  for (const [re, w] of NEGATIVE) if (re.test(text)) neg += w;
  // "not the best" / "not clear" flips a hit.
  if (/\bnot (the best|clear|helpful|good|great)\b/i.test(text)) {
    neg += pos;
    pos = 0;
  }
  if (pos === 0 && neg === 0) return 0;
  return Math.tanh((pos - neg) / 3);
}

export interface CommentLike {
  text: string;
  likeCount?: number;
}

/**
 * Aggregate comment sentiment 0–100 (50 = neutral / no data). Comments are
 * weighted by their likes (log) so a liked "best explanation ever" counts more.
 * Neutral comments dilute the average only lightly so a few strong signals
 * still move the needle.
 */
export function sentimentScore(comments: CommentLike[]): number {
  if (comments.length === 0) return 50;
  let weighted = 0;
  let totalW = 0;
  let opinionated = 0;
  for (const c of comments) {
    const p = commentPolarity(c.text);
    const w = 1 + Math.log10(1 + Math.max(0, c.likeCount ?? 0));
    if (p !== 0) opinionated++;
    weighted += p * w;
    totalW += p === 0 ? w * 0.25 : w;
  }
  if (totalW === 0) return 50;
  const avg = weighted / totalW; // [-1,1]
  // Confidence: with few opinionated comments shrink toward neutral.
  const confidence = Math.min(1, opinionated / 5);
  return round(clamp(50 + 50 * avg * confidence));
}

/* ------------------------------------------------------------------ */
/* Concision                                                           */
/* ------------------------------------------------------------------ */

/** Piecewise curve: sweet spot 5–20 min, > 50 min heavily penalised. */
export function durationScore(durationSec: number): number {
  const m = durationSec / 60;
  const pts: [number, number][] = [
    [0, 10],
    [1, 30],
    [3, 70],
    [5, 100],
    [20, 100],
    [30, 75],
    [40, 50],
    [50, 25],
    [51, 5],
    [180, 0],
  ];
  if (m >= pts[pts.length - 1][0]) return 0;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x0, y0] = pts[i - 1];
    if (m <= x1) return round(y0 + ((y1 - y0) * (m - x0)) / (x1 - x0));
  }
  return 0;
}

const CONCISE_HINTS = /\b(in (\d+|one|two|three|five|ten|fifteen) minutes?|explained( simply)?|quick(ly)?|crash course|simple|simply|basics|for beginners|eli5|in a nutshell|fast)\b/i;
const BLOATED_HINTS = /\b(full course|complete course|masterclass|bootcamp|live ?stream|livestream|podcast|marathon|\d+ hours?|compilation|reaction|vlog|q ?& ?a)\b/i;

/** Concision 0–100 from duration plus title/description hints. */
export function concisionScore(
  durationSec: number,
  title: string,
  description: string,
): number {
  let s = durationScore(durationSec);
  const text = `${title}\n${description.slice(0, 600)}`;
  if (CONCISE_HINTS.test(text)) s += 5;
  if (BLOATED_HINTS.test(title)) s -= 20;
  else if (BLOATED_HINTS.test(description.slice(0, 300))) s -= 8;
  // Walls of links / sponsor blocks in the description are a mild smell.
  const links = (description.match(/https?:\/\//g) ?? []).length;
  if (links > 15) s -= 5;
  return round(clamp(s));
}

/* ------------------------------------------------------------------ */
/* Relevance (keyword fallback)                                        */
/* ------------------------------------------------------------------ */

const STOP = new Set(
  'a an the and or of to in on for with how what why is are be by at from your you my learn learning basics basic beginner beginners guide tutorial intro introduction to into it its this that do does explained'.split(
    ' ',
  ),
);

export function tokenize(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9+#]+/g) ?? []).filter(
    (t) => t.length > 1 && !STOP.has(t),
  );
}

/** Very small stemmer so "networks" matches "network", "coding" ~ "code". */
export function stem(t: string): string {
  return t
    .replace(/(ings|ing|ers|er|ies|es|s)$/u, (m) => (m === 'ies' ? 'y' : ''))
    .slice(0, 8);
}

const TEACHING = /\b(step|first|then|next|example|let'?s|means|because|so that|in other words|for instance|here'?s how|how to|you need to|make sure)\b/gi;

/**
 * Keyword relevance 0–100: are the skill's terms in the title, and does the
 * transcript (or description) actually talk about them, in a teaching tone?
 */
export function keywordRelevance(
  skill: string,
  title: string,
  body: string,
): number {
  const terms = [...new Set(tokenize(skill).map(stem))];
  if (terms.length === 0) return 50;
  const titleStems = new Set(tokenize(title).map(stem));
  const bodyTokens = tokenize(body).map(stem);
  const bodyStems = new Set(bodyTokens);

  const titleCov = terms.filter((t) => titleStems.has(t)).length / terms.length;
  const bodyCov = terms.filter((t) => bodyStems.has(t)).length / terms.length;
  const hits = bodyTokens.filter((t) => terms.includes(t)).length;
  // density per 1000 tokens; ~8 mentions / 1000 words saturates
  const density = bodyTokens.length
    ? clamp(((hits / bodyTokens.length) * 1000 * 100) / 8)
    : 0;
  const teachingHits = (body.match(TEACHING) ?? []).length;
  const teaching = clamp((teachingHits / Math.max(1, body.length / 1500)) * 20);

  let s = 45 * titleCov + 25 * bodyCov + 0.2 * density + 0.1 * teaching;
  s *= audienceMismatchFactor(skill, title);
  s *= metaVideoFactor(title);
  return round(clamp(s));
}

/**
 * Narrower audience than asked ("CPR" → "Infant CPR", "Heimlich" → "for Dogs"):
 * the video teaches a different variant of the skill. Strong penalty unless the
 * skill itself names that audience.
 */
const AUDIENCE: [RegExp, RegExp][] = [
  [/\b(dogs?|pupp(y|ies)|cats?|kittens?|pets?|horses?|animals?|veterinar\w*)\b/i, /\b(dog|pupp|cat|kitten|pet|horse|animal|vet)/i],
  [/\b(infants?|bab(y|ies)|newborns?|toddlers?|child(ren)?|kids?|pediatric|paediatric)\b/i, /\b(infant|bab|newborn|toddler|child|kid|pediatric|paediatric)/i],
  [/\b(pregnan\w*|elderly|seniors?)\b/i, /\b(pregnan|elder|senior)/i],
];

export function audienceMismatchFactor(skill: string, title: string): number {
  for (const [inTitle, inSkill] of AUDIENCE) {
    if (inTitle.test(title) && !inSkill.test(skill)) return 0.2;
  }
  return 1;
}

/** "How I would learn X", roadmaps, "learn X with ChatGPT": about learning, not teaching. */
const META =
  /\b(how (i|to|you) (would |should |can )?(learn|start learning)|roadmap|best way to learn|learn .{0,30}(with|using) (chat ?gpt|ai)|(should|why) you (learn|need to learn)|need to learn .{0,20}right now|tips (for|to) learn(ing)?|study (plan|routine)|i learned .{0,30} in \d+)/i;

export function metaVideoFactor(title: string): number {
  return META.test(title) ? 0.4 : 1;
}

/* ------------------------------------------------------------------ */
/* Total                                                               */
/* ------------------------------------------------------------------ */

export function computeTotal(
  parts: Omit<VideoScore, 'total' | 'passedViewGate'>,
  passedViewGate: boolean,
  durationSec: number,
): number {
  let t =
    SCORE_WEIGHTS.views * parts.views +
    SCORE_WEIGHTS.engagement * parts.engagement +
    SCORE_WEIGHTS.sentiment * parts.sentiment +
    SCORE_WEIGHTS.concision * parts.concision +
    SCORE_WEIGHTS.relevance * parts.relevance;
  if (durationSec > 50 * 60) t *= 0.5; // strong penalty beyond 50 min
  if (parts.relevance < 25) t *= 0.6; // off-topic videos sink
  if (!passedViewGate) t *= 0.5; // hard gate: never outranks a gated video (see rankVideos)
  return round(clamp(t));
}

export function buildScore(
  parts: Omit<VideoScore, 'total' | 'passedViewGate'>,
  passedViewGate: boolean,
  durationSec: number,
): VideoScore {
  return {
    ...parts,
    passedViewGate,
    total: computeTotal(parts, passedViewGate, durationSec),
  };
}

/** Gate first (hard filter), then total score. */
export function rankVideos<T extends { score: VideoScore }>(videos: T[]): T[] {
  return [...videos].sort(
    (a, b) =>
      Number(b.score.passedViewGate) - Number(a.score.passedViewGate) ||
      b.score.total - a.score.total,
  );
}

/** Heuristic: is this text mostly English (Latin script, common English words)? */
export function looksEnglish(text: string): boolean {
  const letters = text.replace(/[\s\d\p{P}\p{S}]/gu, '');
  if (!letters) return true;
  const latin = (letters.match(/[a-zA-Z]/g) ?? []).length;
  if (latin / letters.length < 0.85) return false;
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  if (words.length < 4) return true;
  const common = /^(the|and|to|of|a|in|is|you|how|what|for|this|it|with|on|explained|learn|minutes|your|in|tutorial|guide|beginners)$/;
  const nonEnglish = /^(el|la|los|las|de|del|que|para|como|und|der|die|das|ist|le|les|des|est|une|um|uma|não|com|por|il|di|che|per)$/;
  const en = words.filter((w) => common.test(w)).length;
  const other = words.filter((w) => nonEnglish.test(w)).length;
  return en >= other;
}
