// Run: npx tsx lib/learn/curation/__tests__/sources.test.ts
import assert from 'node:assert/strict';
import { getSampleSkill } from '../../skills';
import {
  abstractFromInvertedIndex,
  impactScore,
  parseOpenAlex,
  parseSemanticScholar,
  type RawSource,
  sourceFunnel,
  sourceRelevance,
} from '../sources';

const OPENALEX = {
  results: [
    {
      id: 'https://openalex.org/W1',
      doi: 'https://doi.org/10.1/abc',
      title: 'Large language model assisted software development: an empirical study',
      publication_year: 2024,
      cited_by_count: 120,
      abstract_inverted_index: { Large: [0], language: [1], models: [2], help: [3], developers: [4], write: [5], code: [6], 'faster.': [7], 'We': [8], study: [9], software: [10], 'development.': [11] },
      open_access: { is_oa: true, oa_url: 'https://arxiv.org/pdf/1.pdf' },
      best_oa_location: { pdf_url: 'https://arxiv.org/pdf/1.pdf', landing_page_url: 'https://arxiv.org/abs/1' },
      primary_location: { source: { display_name: 'ICSE' } },
    },
    { id: 'https://openalex.org/W2', title: null, display_name: '' },
  ],
};
const S2 = {
  data: [
    {
      paperId: 'p1',
      title: 'Large Language Model Assisted Software Development: An Empirical Study',
      abstract: 'Duplicate of the OpenAlex paper with a longer abstract about code generation and software development by large language models.',
      year: 2024,
      citationCount: 150,
      openAccessPdf: { url: 'https://arxiv.org/pdf/1.pdf' },
      url: 'https://www.semanticscholar.org/paper/p1',
      externalIds: { DOI: '10.1/ABC' },
    },
    { paperId: 'p2', title: 'No abstract paper on code generation', abstract: null, year: 2023, citationCount: 3, openAccessPdf: null },
  ],
};

function src(p: Partial<RawSource>): RawSource {
  return {
    id: `x:${Math.random()}`,
    title: 'Code generation with large language models for software development',
    abstract: 'We evaluate large language models that generate code for software development tasks, measuring correctness and developer productivity across many projects.',
    year: 2023,
    citations: 50,
    pdfUrl: 'https://example.org/a.pdf',
    url: 'https://example.org/a',
    isOpenAccess: true,
    origin: 'openalex',
    ...p,
  };
}

(async () => {
  assert.equal(abstractFromInvertedIndex({ world: [1], hello: [0] }), 'hello world');
  assert.equal(abstractFromInvertedIndex(null), '');

  const oa = parseOpenAlex(OPENALEX);
  assert.equal(oa.length, 1);
  assert.equal(oa[0].pdfUrl, 'https://arxiv.org/pdf/1.pdf');
  assert.equal(oa[0].doi, '10.1/abc');
  assert.ok(oa[0].abstract.startsWith('Large language models help'));
  assert.equal(oa[0].venue, 'ICSE');
  const s2 = parseSemanticScholar(S2);
  assert.equal(s2.length, 2);
  assert.equal(s2[0].doi, '10.1/abc');
  assert.equal(s2[1].isOpenAccess, false);
  console.log('ok   parsers (OpenAlex inverted index, Semantic Scholar)');

  const q = 'large language model assisted software development code generation';
  assert.ok(sourceRelevance(q, src({})) > sourceRelevance(q, src({ title: 'Bird migration patterns', abstract: 'Birds fly south in winter across continents and oceans for food.' })));
  assert.ok(impactScore({ year: 2025, citations: 500 }, 2026) > impactScore({ year: 1990, citations: 5 }, 2026));
  console.log('ok   relevance + impact scores');

  const skill = getSampleSkill('build-an-app-with-claude');
  const raw = [
    ...oa,
    ...s2,
    src({ title: 'Paywalled study of code generation with large language models', pdfUrl: undefined, isOpenAccess: false }),
    src({ title: 'Bird migration', abstract: 'Birds fly south in winter across continents and oceans for food and better weather conditions.' }),
    src({ title: 'Old software development code generation paper (1985)', year: 1985, citations: 2 }),
    ...Array.from({ length: 8 }, (_, i) => src({ title: `Large language model code generation study ${i}`, citations: i * 30, year: 2018 + i })),
  ];
  const { sources, funnel } = sourceFunnel(q, raw, { keep: 5, nowYear: 2026, topic: skill?.topic });
  assert.equal(funnel.length, 5);
  assert.deepEqual(funnel.map((f) => f.stage), [1, 2, 3, 4, 5]);
  assert.equal(funnel[0].dropped, 1, 'DOI duplicate merged');
  assert.ok(funnel.slice(1).every((f, i) => f.kept + f.dropped === funnel[i].kept), 'stages add up');
  assert.ok(sources.length <= 5 && sources.length >= 3, `sources=${sources.length}`);
  assert.ok(sources.every((s) => s.pdfUrl || s.url));
  assert.ok(!sources.some((s) => /Bird|Paywalled|1985/.test(s.title)));
  const merged = sources.find((s) => /Empirical Study/i.test(s.title));
  assert.ok(merged, 'merged OA+S2 paper kept');
  assert.equal(merged?.citations, 150, 'merge keeps max citations');
  assert.ok(funnel[2].examplesDropped.some((e) => /Paywalled/.test(e)));
  console.log('ok   source funnel: found → relevant → free full text → recent & cited → on topic');

  const empty = sourceFunnel(q, [], { keep: 5, nowYear: 2026 });
  assert.equal(empty.sources.length, 0);
  assert.equal(empty.funnel[0].kept, 0);
  console.log('ok   empty input');
  console.log('\nsource tests passed');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
