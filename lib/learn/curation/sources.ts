// Trusted sources: open-access papers from free, no-key academic APIs
// (OpenAlex + Semantic Scholar), funnelled like the videos:
//   found → relevant → open-access full text → recent / well cited → on topic (~5)
// Google Scholar has no API and Google Custom Search is closed to new
// customers, so these two are the honest free options.

import type { FunnelStage, SourceRef } from '../types';
import { cached } from './cache';
import { getCurationConfig } from './config';
import { distinctExamples, hasTerm, type TopicSpec } from './funnel';
import { clamp, stem, tokenize } from './score';

export const USER_AGENT = 'Cursito/1.0';

export interface RawSource {
  id: string;
  title: string;
  abstract: string;
  year?: number;
  citations: number;
  pdfUrl?: string;
  url: string;
  isOpenAccess: boolean;
  venue?: string;
  doi?: string;
  origin: 'openalex' | 'semanticscholar';
}

/* ------------------------------------------------------------------ */
/* Parsing (pure)                                                      */
/* ------------------------------------------------------------------ */

/** OpenAlex ships abstracts as an inverted index {word: [positions]}. */
export function abstractFromInvertedIndex(idx: Record<string, number[]> | null | undefined): string {
  if (!idx) return '';
  const words: string[] = [];
  for (const [w, positions] of Object.entries(idx)) for (const p of positions) words[p] = w;
  return words.filter(Boolean).join(' ');
}

interface OpenAlexWork {
  id?: string;
  doi?: string | null;
  title?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  cited_by_count?: number | null;
  abstract_inverted_index?: Record<string, number[]> | null;
  open_access?: { is_oa?: boolean; oa_url?: string | null } | null;
  best_oa_location?: { pdf_url?: string | null; landing_page_url?: string | null } | null;
  primary_location?: {
    pdf_url?: string | null;
    landing_page_url?: string | null;
    source?: { display_name?: string | null } | null;
  } | null;
}

export function parseOpenAlex(json: unknown): RawSource[] {
  const results = (json as { results?: OpenAlexWork[] })?.results ?? [];
  return results
    .map((w): RawSource | null => {
      const title = (w.title ?? w.display_name ?? '').trim();
      if (!title || !w.id) return null;
      const pdf = w.best_oa_location?.pdf_url ?? w.primary_location?.pdf_url ?? undefined;
      const oaUrl = w.open_access?.oa_url ?? undefined;
      return {
        id: `openalex:${w.id.replace(/^https?:\/\/openalex\.org\//, '')}`,
        title,
        abstract: abstractFromInvertedIndex(w.abstract_inverted_index),
        year: w.publication_year ?? undefined,
        citations: w.cited_by_count ?? 0,
        pdfUrl: pdf ?? (oaUrl && /\.pdf($|\?)/i.test(oaUrl) ? oaUrl : undefined),
        url: w.doi ?? w.best_oa_location?.landing_page_url ?? w.primary_location?.landing_page_url ?? oaUrl ?? w.id,
        isOpenAccess: !!w.open_access?.is_oa,
        venue: w.primary_location?.source?.display_name ?? undefined,
        doi: w.doi?.replace(/^https?:\/\/doi\.org\//, '').toLowerCase(),
        origin: 'openalex',
      };
    })
    .filter((x): x is RawSource => x !== null);
}

interface S2Paper {
  paperId?: string;
  title?: string | null;
  abstract?: string | null;
  year?: number | null;
  citationCount?: number | null;
  openAccessPdf?: { url?: string | null } | null;
  url?: string | null;
  venue?: string | null;
  externalIds?: { DOI?: string } | null;
}

export function parseSemanticScholar(json: unknown): RawSource[] {
  const data = (json as { data?: S2Paper[] })?.data ?? [];
  return data
    .map((p): RawSource | null => {
      const title = (p.title ?? '').trim();
      if (!title || !p.paperId) return null;
      const pdf = p.openAccessPdf?.url || undefined;
      return {
        id: `s2:${p.paperId}`,
        title,
        abstract: (p.abstract ?? '').trim(),
        year: p.year ?? undefined,
        citations: p.citationCount ?? 0,
        pdfUrl: pdf,
        url: p.url ?? `https://www.semanticscholar.org/paper/${p.paperId}`,
        isOpenAccess: !!pdf,
        venue: p.venue || undefined,
        doi: p.externalIds?.DOI?.toLowerCase(),
        origin: 'semanticscholar',
      };
    })
    .filter((x): x is RawSource => x !== null);
}

/* ------------------------------------------------------------------ */
/* Funnel (pure)                                                       */
/* ------------------------------------------------------------------ */

const normTitle = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
const short = (s: string, n = 70) => (s.length <= n ? s : `${s.slice(0, n - 1).trim()}…`);

/** Share of query terms found in title (weighted ×2) + abstract, 0–100. */
export function sourceRelevance(query: string, s: Pick<RawSource, 'title' | 'abstract'>): number {
  const terms = [...new Set(tokenize(query).map(stem))];
  if (!terms.length) return 50;
  const t = new Set(tokenize(s.title).map(stem));
  const a = new Set(tokenize(s.abstract).map(stem));
  const inTitle = terms.filter((x) => t.has(x)).length / terms.length;
  const inAbs = terms.filter((x) => a.has(x)).length / terms.length;
  return Math.round(clamp(60 * inTitle + 40 * inAbs));
}

/** Recency + citations, 0–100. */
export function impactScore(s: Pick<RawSource, 'year' | 'citations'>, nowYear: number): number {
  const age = s.year ? Math.max(0, nowYear - s.year) : 15;
  const recency = age <= 3 ? 100 : age <= 6 ? 80 : age <= 10 ? 55 : age <= 20 ? 30 : 10;
  const cites = clamp((Math.log10(1 + s.citations) / 3) * 100); // 1000 citations ≈ 100
  return Math.round(0.45 * recency + 0.55 * cites);
}

export interface SourceFunnelOptions {
  keep: number;
  nowYear: number;
  topic?: TopicSpec;
}

export function sourceFunnel(
  query: string,
  raw: RawSource[],
  opts: SourceFunnelOptions,
): { sources: SourceRef[]; funnel: FunnelStage[] } {
  const funnel: FunnelStage[] = [];
  // 1. found (dedupe by DOI or normalised title, prefer entries with a PDF)
  const byKey = new Map<string, RawSource>();
  for (const s of raw) {
    const key = s.doi ?? normTitle(s.title);
    const prev = byKey.get(key);
    if (!prev) {
      byKey.set(key, s);
      continue;
    }
    byKey.set(key, {
      ...prev,
      abstract: s.abstract.length > prev.abstract.length ? s.abstract : prev.abstract,
      pdfUrl: prev.pdfUrl ?? s.pdfUrl,
      isOpenAccess: prev.isOpenAccess || s.isOpenAccess,
      citations: Math.max(prev.citations, s.citations),
      year: prev.year ?? s.year,
      venue: prev.venue ?? s.venue,
    });
  }
  let pool = [...byKey.values()];
  funnel.push({ stage: 1, label: 'Found', rule: 'OpenAlex + Semantic Scholar search, duplicates merged', kept: pool.length, dropped: raw.length - pool.length, examplesDropped: [] });

  const step = (stage: number, label: string, rule: string, next: RawSource[], why: (s: RawSource) => string) => {
    const keptSet = new Set(next);
    const dropped = pool.filter((s) => !keptSet.has(s));
    funnel.push({
      stage,
      label,
      rule,
      kept: next.length,
      dropped: dropped.length,
      examplesDropped: distinctExamples(dropped.map((s) => ({ title: s.title, why: why(s) })), 3),
    });
    pool = next;
  };

  // 2. relevance
  const rel = new Map(pool.map((s) => [s, sourceRelevance(query, s)]));
  const relevant = pool
    .filter((s) => (rel.get(s) ?? 0) >= 35 && s.abstract.length >= 80)
    .sort((a, b) => (rel.get(b) ?? 0) - (rel.get(a) ?? 0))
    .slice(0, 25);
  step(2, 'Relevant', 'title/abstract match the topic; has an abstract', relevant, (s) =>
    s.abstract.length < 80 ? 'no abstract to learn from' : `weak match (${rel.get(s)}%)`,
  );

  // 3. open-access full text
  const open = pool.filter((s) => !!s.pdfUrl || s.isOpenAccess);
  step(3, 'Free full text', 'open-access PDF or free full text available', open, () => 'paywalled / no free PDF');

  // 4. recency & citations
  const imp = new Map(pool.map((s) => [s, impactScore(s, opts.nowYear)]));
  const impactful = pool
    .filter((s) => !(s.year && opts.nowYear - s.year > 25 && s.citations < 50))
    .sort((a, b) => (imp.get(b) ?? 0) + (rel.get(b) ?? 0) - ((imp.get(a) ?? 0) + (rel.get(a) ?? 0)))
    .slice(0, Math.max(opts.keep * 2, opts.keep));
  step(4, 'Recent & cited', 'newer and more-cited papers first', impactful, (s) =>
    s.year && opts.nowYear - s.year > 25 ? `old (${s.year}) and rarely cited` : 'lower impact',
  );

  // 5. topic filter (skill's forbidden terms; at least one must-match term somewhere)
  const groups = opts.topic?.mustMatch ?? [];
  const forbidden = opts.topic?.forbidden ?? [];
  const onTopic = pool
    .filter((s) => {
      const text = `${s.title} ${s.abstract}`;
      if (forbidden.some((t) => hasTerm(s.title, t))) return false;
      return groups.length === 0 || groups.some((g) => g.some((t) => hasTerm(text, t)));
    })
    .slice(0, opts.keep);
  step(5, 'On topic', 'matches the skill’s topic terms; keeps the best few', onTopic, () => 'off-topic or below the top picks');

  return {
    sources: pool.map((s) => ({
      id: s.id,
      title: s.title,
      url: s.url,
      ...(s.pdfUrl ? { pdfUrl: s.pdfUrl } : {}),
      ...(s.year ? { year: s.year } : {}),
      citations: s.citations,
      ...(s.venue ? { venue: s.venue } : {}),
      origin: s.origin,
      abstract: short(s.abstract, 600),
    })),
    funnel,
  };
}

/* ------------------------------------------------------------------ */
/* Network                                                             */
/* ------------------------------------------------------------------ */

/** Polite per-host spacing (Semantic Scholar allows ~1 req/s without a key). */
const lastCall = new Map<string, number>();
async function politeFetch(url: string, minGapMs: number): Promise<Response> {
  const host = new URL(url).host;
  const wait = (lastCall.get(host) ?? 0) + minGapMs - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastCall.set(host, Date.now());
  return fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: AbortSignal.timeout(Math.min(8000, getCurationConfig().httpTimeoutMs)),
    cache: 'no-store',
  });
}

export async function searchOpenAlex(query: string): Promise<RawSource[]> {
  const qs = new URLSearchParams({
    search: query,
    filter: 'open_access.is_oa:true,has_abstract:true',
    'per-page': '25',
    select: 'id,doi,title,display_name,publication_year,cited_by_count,abstract_inverted_index,open_access,best_oa_location,primary_location',
  });
  const res = await politeFetch(`https://api.openalex.org/works?${qs}`, 150);
  if (!res.ok) throw new Error(`OpenAlex ${res.status}`);
  return parseOpenAlex(await res.json());
}

export async function searchSemanticScholar(query: string): Promise<RawSource[]> {
  const qs = new URLSearchParams({
    query,
    limit: '20',
    fields: 'title,abstract,year,citationCount,openAccessPdf,url,venue,externalIds',
    openAccessPdf: '',
  });
  const res = await politeFetch(`https://api.semanticscholar.org/graph/v1/paper/search?${qs}`, 1100);
  if (!res.ok) throw new Error(`Semantic Scholar ${res.status}`);
  return parseSemanticScholar(await res.json());
}

export interface SourcesResult {
  sources: SourceRef[];
  funnel: FunnelStage[];
  /** Which APIs answered / failed (for logs and the UI note). */
  status: { openalex: 'ok' | 'failed' | 'off'; semanticscholar: 'ok' | 'failed' | 'off' };
}

/** Trusted sources for a skill. Never throws; cached for a week when non-empty. */
export async function getSources(query: string, topic?: TopicSpec): Promise<SourcesResult> {
  if (process.env.SOURCES_OFF === '1') {
    return { sources: [], funnel: [], status: { openalex: 'off', semanticscholar: 'off' } };
  }
  const cfg = getCurationConfig();
  return cached(
    `sources:v1:${query.toLowerCase()}`,
    cfg.sourcesTtlMs,
    async () => {
      const [oa, s2] = await Promise.allSettled([searchOpenAlex(query), searchSemanticScholar(query)]);
      const raw = [...(oa.status === 'fulfilled' ? oa.value : []), ...(s2.status === 'fulfilled' ? s2.value : [])];
      const { sources, funnel } = sourceFunnel(query, raw, { keep: cfg.sourcesKeep, nowYear: new Date().getUTCFullYear(), topic });
      return {
        sources,
        funnel,
        status: { openalex: oa.status === 'fulfilled' ? 'ok' : 'failed', semanticscholar: s2.status === 'fulfilled' ? 'ok' : 'failed' },
      } satisfies SourcesResult;
    },
    (r) => r.sources.length > 0,
  );
}
