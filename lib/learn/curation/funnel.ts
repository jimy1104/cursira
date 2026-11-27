// The research funnel: start wide, then cut the pool with successive filters,
// the way a careful person researches ("200 → 80 → 60 → 40 → 20 → 1").
// Every stage is a pure function over fixture-friendly data (unit-tested in
// __tests__/funnel.test.ts). Network work (search, comments, Gemini) lives in
// curate.ts and only feeds these functions.

import type { FunnelStage, JudgeVerdict, Skill } from '../types';
import {
  clamp,
  commentPolarity,
  durationScore,
  engagementScore,
  keywordRelevance,
  looksEnglish,
  sentimentScore,
  viewsScore,
} from './score';
import type { RawComment, RawVideo } from './youtube';

export type TopicSpec = NonNullable<Skill['topic']>;

export interface Chapter {
  atSec: number;
  title: string;
}

export interface Candidate {
  raw: RawVideo;
  comments: RawComment[];
  chapters: Chapter[];
  /** Score per stage name, 0–100. */
  stageScores: Partial<Record<StageName, number>>;
  /** Set when a weak candidate was kept only so the pool would not be empty. */
  backfilled?: boolean;
}

export type StageName = 'popularity' | 'steps' | 'structure' | 'topic' | 'judge';

export interface FunnelSkill {
  title: string;
  topic?: TopicSpec;
  /** Build-type skills: min length rule and steps matter more. */
  kind: 'build' | 'knowledge';
}

export function funnelSkillOf(title: string, skill?: Pick<Skill, 'topic' | 'project' | 'category'>): FunnelSkill {
  const kind =
    skill?.topic?.kind ??
    (skill?.project || skill?.category === 'programming' || skill?.category === 'drawing' ? 'build' : 'knowledge');
  return { title, topic: skill?.topic, kind };
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const short = (s: string, n = 70) => (s.length <= n ? s : `${s.slice(0, n - 1).trim()}…`);
export const fmtSec = (sec: number) =>
  `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

/* ------------------------------------------------------------------ */
/* Generic stage runner                                                */
/* ------------------------------------------------------------------ */

export interface Evaluation {
  score: number;
  /** Hard-fail reason: the candidate is dropped regardless of rank. */
  fail?: string;
}

export interface StageSpec {
  stage: number;
  name: StageName;
  label: string;
  rule: string;
  keep: number;
  /** If fewer pass, backfill the best failures so later stages have something. */
  minKeep?: number;
}

/** Stage weights for the running rank (how much each filter's score counts). */
export const STAGE_WEIGHTS: Record<StageName, number> = {
  popularity: 1,
  steps: 1,
  structure: 0.8,
  topic: 1.2,
  judge: 2.5,
};

/** Weighted mean of all stage scores seen so far. */
export function combinedScore(c: Pick<Candidate, 'stageScores'>): number {
  let sum = 0;
  let w = 0;
  for (const [k, v] of Object.entries(c.stageScores)) {
    if (typeof v !== 'number') continue;
    const wk = STAGE_WEIGHTS[k as StageName] ?? 1;
    sum += v * wk;
    w += wk;
  }
  return w ? r1(sum / w) : 0;
}

export function runStage(
  spec: StageSpec,
  items: Candidate[],
  evaluate: (c: Candidate) => Evaluation,
): { kept: Candidate[]; record: FunnelStage } {
  const evals = items.map((c) => {
    const e = evaluate(c);
    c.stageScores[spec.name] = r1(clamp(e.score));
    return { c, e };
  });
  const byRank = (a: { c: Candidate }, b: { c: Candidate }) =>
    combinedScore(b.c) - combinedScore(a.c) ||
    b.c.raw.viewCount - a.c.raw.viewCount;
  const pass = evals.filter((x) => !x.e.fail).sort(byRank);
  const fail = evals.filter((x) => x.e.fail).sort(byRank);
  let kept = pass.slice(0, spec.keep);
  const minKeep = Math.min(spec.minKeep ?? 0, items.length, spec.keep);
  let backfilled = 0;
  if (kept.length < minKeep) {
    const extra = fail.slice(0, minKeep - kept.length);
    for (const x of extra) x.c.backfilled = true;
    backfilled = extra.length;
    kept = [...kept, ...extra];
  }
  const keptSet = new Set(kept.map((x) => x.c));
  const droppedFail = fail.filter((x) => !keptSet.has(x.c));
  const droppedRank = pass.slice(spec.keep);
  const examples = distinctExamples(
    [
      ...droppedFail.map((x) => ({ title: x.c.raw.title, why: x.e.fail as string })),
      ...droppedRank.map((x) => ({ title: x.c.raw.title, why: `ranked below the top ${spec.keep}` })),
    ],
    4,
  );
  return {
    kept: kept.map((x) => x.c),
    record: {
      stage: spec.stage,
      label: spec.label,
      rule: backfilled
        ? `${spec.rule} (kept ${backfilled} weaker match${backfilled > 1 ? 'es' : ''} so the lesson isn't empty)`
        : spec.rule,
      kept: kept.length,
      dropped: items.length - kept.length,
      examplesDropped: examples,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/** Up to n examples, one per distinct title and at most 2 per reason (variety). */
export function distinctExamples(items: { title: string; why: string }[], n: number): string[] {
  const titles = new Set<string>();
  const perWhy = new Map<string, number>();
  const out: string[] = [];
  for (const it of items) {
    if (out.length >= n) break;
    const t = it.title.toLowerCase();
    const w = it.why.replace(/[\d,.:]+/g, '#');
    if (titles.has(t) || (perWhy.get(w) ?? 0) >= 2) continue;
    titles.add(t);
    perWhy.set(w, (perWhy.get(w) ?? 0) + 1);
    out.push(`"${short(it.title)}" — ${it.why}`);
  }
  return out;
}

/** Chapter timestamps in a description ("2:15 Set up the project"). */
export function parseChapters(description: string): Chapter[] {
  const out: Chapter[] = [];
  for (const line of description.split('\n')) {
    const m = /^\s*[([]?(?:(\d{1,2}):)?(\d{1,2}):(\d{2})[)\]]?\s*[-–—:|.]?\s*(.{2,})$/.exec(line);
    if (!m) continue;
    const at = Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
    const title = m[4].replace(/https?:\/\/\S+/g, '').trim();
    if (title) out.push({ atSec: at, title });
  }
  // Real chapters start at 0:00 and go forward.
  const ordered = out.every((c, i) => i === 0 || c.atSec > out[i - 1].atSec);
  return ordered ? out : [];
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** Whole-word / whole-phrase, case-insensitive test. */
export function hasTerm(text: string, term: string): boolean {
  return new RegExp(`(^|[^a-z0-9])${esc(term.toLowerCase())}($|[^a-z0-9])`, 'i').test(text);
}

export function isShort(v: Pick<RawVideo, 'durationSec' | 'title' | 'description'>): boolean {
  return v.durationSec <= 60 || /#shorts?\b/i.test(`${v.title} ${v.description.slice(0, 300)}`);
}

/* ------------------------------------------------------------------ */
/* Stage 1 – search wide (eligibility)                                 */
/* ------------------------------------------------------------------ */

export function isEnglishVideo(v: RawVideo): boolean {
  const lang = (v.defaultAudioLanguage ?? v.defaultLanguage ?? '').toLowerCase();
  if (lang && !lang.startsWith('en') && lang !== 'zxx') return false;
  return looksEnglish(v.title) && looksEnglish(`${v.title} ${v.description.slice(0, 300)}`);
}

export function eligibility(v: RawVideo, hardMaxSec: number): string | undefined {
  if (!v.embeddable) return 'cannot be embedded';
  if ((v.liveBroadcastContent ?? 'none') !== 'none') return 'live or upcoming stream';
  if (v.durationSec <= 0) return 'unknown length';
  if (v.durationSec > hardMaxSec) return `too long (${fmtSec(v.durationSec)})`;
  if (!isEnglishVideo(v)) return 'not in English';
  return undefined;
}

export function stageSearch(
  raw: RawVideo[],
  opts: { hardMaxSec: number; queries: number; pages: number },
): { kept: Candidate[]; record: FunnelStage } {
  const seen = new Set<string>();
  const kept: Candidate[] = [];
  const examples: string[] = [];
  let dropped = 0;
  for (const v of raw) {
    if (seen.has(v.youtubeId)) continue;
    seen.add(v.youtubeId);
    const why = eligibility(v, opts.hardMaxSec);
    if (why) {
      dropped++;
      if (examples.length < 3) examples.push(`"${short(v.title)}" — ${why}`);
      continue;
    }
    kept.push({ raw: v, comments: [], chapters: parseChapters(v.description), stageScores: {} });
  }
  return {
    kept,
    record: {
      stage: 1,
      label: 'Search wide',
      rule: `${opts.queries} phrasings, ${opts.pages} result pages; English, embeddable, not live`,
      kept: kept.length,
      dropped,
      examplesDropped: examples,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Stage 2 – popularity                                                */
/* ------------------------------------------------------------------ */

/** Pre-rank by statistics only (decides whose comments are worth fetching). */
export function statsScore(v: Pick<RawVideo, 'viewCount' | 'likeCount' | 'commentCount'>): number {
  const likes = v.likeCount > 0 ? clamp(((Math.log10(v.likeCount) - 1) / 4) * 100) : 0;
  return r1(0.5 * viewsScore(v.viewCount) + 0.3 * engagementScore(v.viewCount, v.likeCount, v.commentCount) + 0.2 * likes);
}

export function evaluatePopularity(c: Candidate, minViews: number): Evaluation {
  const v = c.raw;
  const sentiment = sentimentScore(c.comments);
  const score = 0.75 * statsScore(v) + 0.25 * sentiment;
  if (v.viewCount < minViews) return { score, fail: `only ${v.viewCount.toLocaleString('en-US')} views` };
  const opinionated = c.comments.filter((x) => commentPolarity(x.text) !== 0).length;
  if (opinionated >= 5 && sentiment < 30) return { score, fail: 'comments are mostly complaints' };
  if (v.viewCount >= 50_000 && v.likeCount > 0 && v.likeCount / v.viewCount < 0.003)
    return { score, fail: 'very few likes for its views' };
  return { score };
}

export function stagePopularity(items: Candidate[], keep: number, minViews: number) {
  return runStage(
    {
      stage: 2,
      name: 'popularity',
      label: 'Popular & liked',
      rule: `views, likes, like/view ratio and positive comments; at least ${minViews.toLocaleString('en-US')} views`,
      keep,
      minKeep: 3,
    },
    items,
    (c) => evaluatePopularity(c, minViews),
  );
}

/* ------------------------------------------------------------------ */
/* Stage 3 – shows the steps                                           */
/* ------------------------------------------------------------------ */

const STEP_TITLE =
  /\b(tutorial|how to|step[- ]by[- ]step|steps?|walk-?through|guide|from scratch|for beginners|beginner'?s|course|lesson|crash course|let'?s (build|make|code|create|draw)|build(ing)? (an?|your|my|the)|make (an?|your)|create (an?|your)|full project|hands[- ]on)\b/i;
const STEP_DESC =
  /\b(step[- ]by[- ]step|in this (video|tutorial|lesson)[^.]{0,40}\b(learn|build|show|walk|create|make|teach|draw|cover)|we('ll| will)? (build|create|make|walk through)|you('ll| will) (learn|build|create|make)|follow along|source code|github\.com|starter (code|files)|step \d|part \d)\b/i;
const COMMENT_CUES =
  /\b(followed along|follow(ed)? (this|your|the) (tutorial|steps|video)|worked for me|it worked|works perfectly|step by step|easy to follow|got it (working|running)|i (made|built|drew) (it|mine|one|my own)|finally (built|made|got)|built (mine|my own|it) (following|with|thanks))\b/i;
const SHOWCASE =
  /\b(reacts?|reaction|reacting|showcase|i (built|made|tried|spent|let|asked|tested)|in 24 hours|24 hours|challenge|speed ?run|tier list|news|review|vs\.?|versus|trailer|podcast|interview|highlights|compilation|unboxing|prank|drama|is (dead|over)|will replace|top \d+|\d+ (best|tips|tools|ways|reasons))\b/i;

export function stepsSignals(c: Candidate): { score: number; showcase: boolean; evidence: string[] } {
  const v = c.raw;
  const desc = v.description.slice(0, 2500);
  const evidence: string[] = [];
  let s = 0;
  if (STEP_TITLE.test(v.title)) {
    s += 35;
    evidence.push('tutorial title');
  }
  if (STEP_DESC.test(desc)) {
    s += 20;
    evidence.push('step-by-step description');
  }
  if (c.chapters.length >= 3) {
    s += 25 + Math.min(10, c.chapters.length);
    evidence.push(`${c.chapters.length} chapters`);
  }
  const cues = c.comments.filter((x) => COMMENT_CUES.test(x.text)).length;
  if (cues) {
    s += Math.min(20, cues * 7);
    evidence.push(`${cues} "followed along" comment${cues > 1 ? 's' : ''}`);
  }
  const showcase = SHOWCASE.test(v.title);
  if (showcase) s -= 25;
  return { score: clamp(s), showcase, evidence };
}

export function evaluateSteps(c: Candidate): Evaluation {
  const { score, showcase, evidence } = stepsSignals(c);
  const strong = c.chapters.length >= 3 || /step[- ]by[- ]step|tutorial|from scratch/i.test(`${c.raw.title} ${c.raw.description.slice(0, 600)}`);
  if (showcase && !strong) return { score, fail: 'showcase / reaction — no steps shown' };
  if (evidence.length === 0) return { score, fail: 'no sign it teaches step by step' };
  return { score };
}

export function stageSteps(items: Candidate[], keep: number) {
  return runStage(
    {
      stage: 3,
      name: 'steps',
      label: 'Shows the steps',
      rule: 'tutorial / how-to / walkthrough signals, chapters, "followed along" comments; no showcases or reactions',
      keep,
      minKeep: 3,
    },
    items,
    evaluateSteps,
  );
}

/* ------------------------------------------------------------------ */
/* Stage 4 – structure & substance                                     */
/* ------------------------------------------------------------------ */

/** Length curve for build topics: building takes time, 8–45 min is the sweet spot. */
export function buildDurationScore(sec: number): number {
  const m = sec / 60;
  const pts: [number, number][] = [[0, 0], [3, 35], [8, 90], [15, 100], [45, 100], [60, 70], [90, 30], [180, 0]];
  if (m >= 180) return 0;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x0, y0] = pts[i - 1];
    if (m <= x1) return r1(y0 + ((y1 - y0) * (m - x0)) / (x1 - x0));
  }
  return 0;
}

const WHOLE_TOPIC =
  /\b(full|complete|entire|whole|end[- ]to[- ]end|start to finish|from idea to|from scratch|zero to|beginner to|everything you need|all the basics|part \d)\b/i;

function topicTerms(skill: FunnelSkill): string[] {
  const fromTopic = skill.topic?.mustMatch.flat() ?? [];
  const fromTitle = skill.title.toLowerCase().match(/[a-z0-9+#]{3,}/g) ?? [];
  return [...new Set([...fromTitle, ...fromTopic.map((t) => t.toLowerCase())])];
}

/** Share of the skill's sub-topics the video visibly covers (title, description, chapters). */
export function coverage(c: Candidate, skill: FunnelSkill): number {
  const text = `${c.raw.title}\n${c.raw.description.slice(0, 3000)}\n${c.chapters.map((x) => x.title).join('\n')}`;
  const groups = skill.topic?.mustMatch ?? [topicTerms(skill)];
  if (!groups.length) return 0.5;
  const hit = groups.filter((g) => g.some((t) => hasTerm(text, t))).length;
  return hit / groups.length;
}

export function evaluateStructure(c: Candidate, skill: FunnelSkill, minBuildSec: number): Evaluation {
  const v = c.raw;
  const dur = skill.kind === 'build' ? buildDurationScore(v.durationSec) : durationScore(v.durationSec);
  let s = 0.45 * dur;
  if (c.chapters.length >= 3) s += 25;
  if (c.chapters.length >= 6) s += 8;
  if (WHOLE_TOPIC.test(`${v.title} ${v.description.slice(0, 500)}`)) s += 10;
  s += 15 * coverage(c, skill);
  if (isShort(v)) return { score: s, fail: 'YouTube Short — too little substance' };
  if (skill.kind === 'build' && v.durationSec < minBuildSec)
    return { score: s, fail: `too short to build anything (${fmtSec(v.durationSec)})` };
  if (v.durationSec < 90) return { score: s, fail: `too short (${fmtSec(v.durationSec)})` };
  const meaningful = v.description.replace(/https?:\/\/\S+|#\w+/g, '').trim();
  if (meaningful.length < 40 && c.chapters.length === 0 && v.title.split(/\s+/).length < 4)
    return { score: s, fail: 'no description or structure at all' };
  return { score: s };
}

export function stageStructure(items: Candidate[], skill: FunnelSkill, keep: number, minBuildSec: number) {
  return runStage(
    {
      stage: 4,
      name: 'structure',
      label: 'Structure & substance',
      rule:
        skill.kind === 'build'
          ? `prefers chapters/parts and full coverage; drops Shorts and videos under ${fmtSec(minBuildSec)}`
          : 'prefers chapters/parts and full coverage; drops Shorts and very short clips',
      keep,
      minKeep: 3,
    },
    items,
    (c) => evaluateStructure(c, skill, minBuildSec),
  );
}

/* ------------------------------------------------------------------ */
/* Stage 5 – topic-specific filter                                     */
/* ------------------------------------------------------------------ */

export function evaluateTopic(c: Candidate, skill: FunnelSkill): Evaluation {
  const v = c.raw;
  const text = `${v.title}\n${v.description.slice(0, 3000)}\n${c.chapters.map((x) => x.title).join('\n')}`;
  const relevance = keywordRelevance(skill.title, v.title, `${v.description}\n${c.chapters.map((x) => x.title).join('. ')}`);
  const topic = skill.topic;
  if (!topic) {
    return relevance < 20 ? { score: relevance, fail: 'barely mentions the topic' } : { score: relevance };
  }
  const forbidden = (topic.forbidden ?? []).find((t) => hasTerm(v.title, t));
  const groups = topic.mustMatch;
  const missing = groups.filter((g) => !g.some((t) => hasTerm(text, t)));
  const titleHits = groups.filter((g) => g.some((t) => hasTerm(v.title, t))).length;
  const score = 0.5 * relevance + 50 * (groups.length ? titleHits / groups.length : 0.5);
  if (forbidden) return { score, fail: `off-topic ("${forbidden}")` };
  if (missing.length) {
    const ex = missing[0].slice(0, 3).join(', ');
    return { score, fail: `never mentions ${missing[0].length > 1 ? 'any of: ' : ''}${ex}` };
  }
  return { score };
}

export function stageTopic(items: Candidate[], skill: FunnelSkill, keep: number) {
  const rule = skill.topic
    ? `must match: ${skill.topic.mustMatch.map((g) => g.slice(0, 3).join('/')).join(' + ')}${
        skill.topic.forbidden?.length ? `; never: ${skill.topic.forbidden.slice(0, 3).join(', ')}` : ''
      }`
    : 'must actually be about the skill (keyword relevance)';
  return runStage(
    { stage: 5, name: 'topic', label: 'On topic', rule, keep, minKeep: 1 },
    items,
    (c) => evaluateTopic(c, skill),
  );
}

/* ------------------------------------------------------------------ */
/* Stage 6 – final pick (Gemini judge or ranking)                      */
/* ------------------------------------------------------------------ */

export function stageFinal(
  items: Candidate[],
  verdicts: JudgeVerdict[],
  judgeTop: number,
): { ranked: Candidate[]; record: FunnelStage } {
  const byId = new Map(verdicts.map((v) => [v.youtubeId, v]));
  for (const c of items) {
    const v = byId.get(c.raw.youtubeId);
    if (v) c.stageScores.judge = v.score;
  }
  const ranked = [...items].sort((a, b) => {
    // Judged videos compete on the judge-weighted score; unjudged ones follow.
    const ja = byId.has(a.raw.youtubeId) ? 1 : 0;
    const jb = byId.has(b.raw.youtubeId) ? 1 : 0;
    return jb - ja || combinedScore(b) - combinedScore(a);
  });
  const winner = ranked[0];
  const examples = distinctExamples(
    ranked.slice(1).map((c) => {
      const v = byId.get(c.raw.youtubeId);
      return v
        ? { title: c.raw.title, why: `judge ${v.score}/100: ${short(v.summary, 90)}` }
        : { title: c.raw.title, why: `lower overall score (${combinedScore(c)})` };
    }),
    3,
  );
  const judged = verdicts.length > 0;
  return {
    ranked,
    record: {
      stage: 6,
      label: judged ? 'Gemini watched the finalists' : 'Final pick',
      rule: judged
        ? `Gemini watched the top ${Math.min(judgeTop, items.length)} and scored them for 3 learners aged 15–25 with TikTok-length attention spans`
        : 'no Gemini key: best combined score from stages 2–5',
      kept: winner ? 1 : 0,
      dropped: Math.max(0, items.length - 1),
      examplesDropped: examples,
    },
  };
}

/** Score a verdict from persona notes: engagement, goal reach and real steps. */
export function verdictScore(personas: { engagement: number; goalReach: number; showsSteps: number }[]): number {
  if (!personas.length) return 0;
  const each = personas.map((p) => 0.35 * p.engagement + 0.4 * p.goalReach + 0.25 * p.showsSteps);
  return Math.round(each.reduce((a, b) => a + b, 0) / each.length);
}

/* ------------------------------------------------------------------ */
/* Whole funnel (pure; network inputs injected)                        */
/* ------------------------------------------------------------------ */

export interface FunnelOptions {
  hardMaxSec: number;
  queries: number;
  pages: number;
  minViews: number;
  minBuildSec: number;
  keepPopularity: number;
  keepSteps: number;
  keepStructure: number;
  keepTopic: number;
  judgeTop: number;
}

export interface FunnelHooks {
  /** Called after the stats pre-rank so the caller can attach comments. */
  attachComments?: (cands: Candidate[]) => Promise<void>;
  /** Final judge over the top N (returns [] when unavailable). */
  judge?: (cands: Candidate[]) => Promise<JudgeVerdict[]>;
  commentFetch?: number;
}

export interface FunnelOutput {
  ranked: Candidate[];
  /** Survivors of stage 2 (passed the popularity gate). */
  popular: Set<string>;
  funnel: FunnelStage[];
  verdicts: JudgeVerdict[];
  all: Candidate[];
}

export async function runFunnel(
  raw: RawVideo[],
  skill: FunnelSkill,
  opts: FunnelOptions,
  hooks: FunnelHooks = {},
): Promise<FunnelOutput> {
  const s1 = stageSearch(raw, opts);
  const all = s1.kept;
  if (hooks.attachComments) {
    const pre = [...all].sort((a, b) => statsScore(b.raw) - statsScore(a.raw));
    await hooks.attachComments(pre.slice(0, hooks.commentFetch ?? opts.keepPopularity));
  }
  const s2 = stagePopularity(all, opts.keepPopularity, opts.minViews);
  const s3 = stageSteps(s2.kept, opts.keepSteps);
  const s4 = stageStructure(s3.kept, skill, opts.keepStructure, opts.minBuildSec);
  const s5 = stageTopic(s4.kept, skill, opts.keepTopic);
  const finalists = s5.kept.slice(0, opts.judgeTop);
  const verdicts = hooks.judge && finalists.length ? await hooks.judge(finalists).catch(() => []) : [];
  const s6 = stageFinal(s5.kept, verdicts, opts.judgeTop);
  const inFinal = new Set(s6.ranked);
  const rest = all.filter((c) => !inFinal.has(c)).sort((a, b) => combinedScore(b) - combinedScore(a));
  return {
    ranked: [...s6.ranked, ...rest],
    popular: new Set(s2.kept.map((c) => c.raw.youtubeId)),
    funnel: [s1.record, s2.record, s3.record, s4.record, s5.record, s6.record],
    verdicts,
    all,
  };
}
