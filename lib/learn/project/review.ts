// "Your turn" project review: the learner writes an idea, references and the
// prompt they would give an AI. Gemini reviews it against a rubric when a key
// is set; otherwise a deterministic rubric checklist does the job.

import type { Skill } from '../types';

export interface ProjectSubmission {
  skillSlug: string;
  idea: string;
  links: string[];
  prompt: string;
}

export type CriterionId = 'clarity' | 'scope' | 'references' | 'design' | 'technical';

export interface CriterionResult {
  id: CriterionId;
  label: string;
  /** 0 = missing, 1 = needs work, 2 = good, 3 = strong. */
  level: 0 | 1 | 2 | 3;
  note: string;
}

export interface ProjectReview {
  criteria: CriterionResult[];
  improvements: string[];
  improvedPrompt: string;
  summary: string;
  generator: 'llm' | 'deterministic';
}

export const CRITERIA: { id: CriterionId; label: string; what: string }[] = [
  { id: 'clarity', label: 'Clear idea', what: 'What it is, who it is for and the problem it solves' },
  { id: 'scope', label: 'Small scope', what: 'A first version you can finish: 2–4 must-have features' },
  { id: 'references', label: 'Good references', what: '2+ real links or examples that show what you mean' },
  { id: 'design', label: 'Design guidance', what: 'Style, colours, layout, mood, devices' },
  { id: 'technical', label: 'Technical detail', what: 'Tools/tech, data, constraints, how to test it' },
];

/** What a strong prompt contains (shown as tips in the UI). */
export const PROMPT_CHECKLIST = [
  { id: 'goal', label: 'Goal', example: '“Build a habit tracker web app…”' },
  { id: 'users', label: 'Users', example: '“…for students who forget to drink water”' },
  { id: 'features', label: 'Features', example: '“Must have: add habit, daily check-off, streak counter”' },
  { id: 'design', label: 'Design / style', example: '“Dark mode, rounded cards, playful like Duolingo”' },
  { id: 'tech', label: 'Tech', example: '“Single HTML file with vanilla JS, saves to localStorage”' },
  { id: 'constraints', label: 'Constraints', example: '“No login, works on phones, under 300 lines”' },
  { id: 'examples', label: 'Examples', example: '“Like the streak screen in this link: …”' },
] as const;

const URL_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

export function cleanLinks(links: string[]): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];
  for (const raw of links.map((l) => l.trim()).filter(Boolean)) (URL_RE.test(raw) ? valid : invalid).push(raw);
  return { valid: [...new Set(valid)], invalid };
}

const wc = (s: string) => (s.trim().match(/\S+/g) ?? []).length;

const USERS = /\b(for (me|my|students?|kids|teens?|friends|people|beginners|users|gamers|parents|teachers|small business(es)?|artists|players|anyone|someone)|users?|audience|who (want|need|like))\b/i;
const PROBLEM = /\b(so (that|they|i|people)|to help|helps?|because|problem|struggle|forget|hard to|without|easier|faster)\b/i;
const FEATURE_SPLIT = /,|;|\n|\band\b|•|- /i;
const SCOPE_CREEP = /\b(everything|all[- ]in[- ]one|like (facebook|instagram|tiktok|uber|amazon|netflix)|social network|marketplace|ai that does|millions of users|full (platform|ecosystem))\b/i;
const DESIGN = /\b(design|style|colou?rs?|palette|theme|dark|light mode|font|layout|minimal|playful|clean|modern|retro|cute|animation|icons?|mobile|responsive|look|feel|vibe|mood|cards?|buttons?|pixel|shading|outline)\b/i;
const TECH_SOFTWARE = /\b(html|css|javascript|js|typescript|react|next\.?js|vue|svelte|python|flask|django|node|api|database|db|sql|sqlite|supabase|firebase|localstorage|json|deploy|vercel|netlify|github|framework|library|single file|backend|frontend|test(s|ing)?)\b/i;
const TECH_ART = /\b(pencil|pen|paper|canvas|brush|layers?|aseprite|procreate|photoshop|krita|piskel|\d+\s*[x×]\s*\d+|pixels?|grid|resolution|size|palette of \d+|reference|light source|perspective|proportions?)\b/i;
const CONSTRAINT = /\b(no |without|only|must|should|under \d+|max(imum)?|at most|less than|keep it|simple|first version|v1|mvp)\b/i;
const EXAMPLE = /\b(like|similar to|inspired by|for example|e\.g\.|such as)\b/i;

export function isArtSkill(skill?: Pick<Skill, 'category'>): boolean {
  return skill?.category === 'drawing';
}

/** Deterministic rubric checklist (also the fallback when Gemini fails). */
export function deterministicReview(sub: ProjectSubmission, skill?: Pick<Skill, 'category' | 'title' | 'project'>): ProjectReview {
  const { valid, invalid } = cleanLinks(sub.links);
  const all = `${sub.idea}\n${sub.prompt}`;
  const art = isArtSkill(skill);
  const crit: CriterionResult[] = [];
  const improvements: string[] = [];

  // clarity
  {
    let lv = 0;
    if (wc(sub.idea) >= 5) lv++;
    if (USERS.test(all)) lv++;
    if (PROBLEM.test(all)) lv++;
    const note =
      lv === 3 ? 'You say what it is, who it is for and why.' : lv === 0 ? 'Describe your idea in a sentence or two.' : 'Add who it is for and what problem it solves.';
    if (lv < 3) improvements.push(USERS.test(all) ? 'Say what problem it solves (“…so that they never miss a day”).' : 'Name your users (“for students who…”).');
    crit.push({ id: 'clarity', label: 'Clear idea', level: lv as CriterionResult['level'], note });
  }
  // scope
  {
    const features = sub.prompt.split(FEATURE_SPLIT).map((f) => f.trim()).filter((f) => wc(f) >= 2);
    const creep = SCOPE_CREEP.test(all);
    let lv: CriterionResult['level'] = 2;
    if (creep || features.length > 10) lv = 1;
    if (wc(sub.prompt) < 8) lv = 0;
    if (!creep && CONSTRAINT.test(sub.prompt) && features.length <= 10 && wc(sub.prompt) >= 20) lv = 3;
    const note =
      lv === 0 ? 'The prompt is too short to judge the scope.' : creep ? 'This sounds huge – start with a tiny first version.' : lv === 3 ? 'Small, finishable first version.' : 'Say what is in (and out of) the first version.';
    if (lv < 3) improvements.push('List 2–4 must-have features for version 1 and say what can wait.');
    crit.push({ id: 'scope', label: 'Small scope', level: lv, note });
  }
  // references
  {
    const lv = (valid.length >= 3 ? 3 : valid.length >= 2 ? 2 : valid.length === 1 ? 1 : 0) as CriterionResult['level'];
    const note =
      lv === 0 ? 'Add links to apps, sites or images you like.' : lv >= 2 ? `${valid.length} references – great for showing what you mean.` : 'One reference is a start; add one or two more.';
    if (invalid.length) improvements.push(`Fix ${invalid.length} link${invalid.length > 1 ? 's' : ''} that ${invalid.length > 1 ? "don't" : "doesn't"} start with https://.`);
    if (lv < 2) improvements.push('Add 2–3 reference links and say what you like about each (“the colours of…”, “the layout of…”).');
    crit.push({ id: 'references', label: 'Good references', level: lv, note });
  }
  // design
  {
    const hits = (all.match(new RegExp(DESIGN.source, 'gi')) ?? []).length;
    const lv = (hits >= 4 ? 3 : hits >= 2 ? 2 : hits === 1 ? 1 : 0) as CriterionResult['level'];
    const note = lv === 0 ? 'No design guidance yet.' : lv >= 2 ? 'The AI knows the look you want.' : 'Add a bit more about the look.';
    if (lv < 2) improvements.push(art ? 'Describe the style: line weight, palette, shading, mood.' : 'Describe the look: colours, mood, layout, phone or desktop.');
    crit.push({ id: 'design', label: 'Design guidance', level: lv, note });
  }
  // technical
  {
    const re = art ? TECH_ART : TECH_SOFTWARE;
    const hits = (sub.prompt.match(new RegExp(re.source, 'gi')) ?? []).length;
    const lv = (hits >= 3 ? 3 : hits >= 2 ? 2 : hits === 1 ? 1 : 0) as CriterionResult['level'];
    const note = lv === 0 ? (art ? 'Say which tools and size you will use.' : 'Say which tech it should use.') : lv >= 2 ? 'Enough technical detail to start.' : 'A little more technical detail would help.';
    if (lv < 2)
      improvements.push(
        art
          ? 'Name your tools and canvas (“pencil on A5”, “32×32 in Piskel”) and the light source.'
          : 'Name the tech (“one HTML file with vanilla JS”, “Next.js + localStorage”) and how you will test it.',
      );
    crit.push({ id: 'technical', label: 'Technical detail', level: lv, note });
  }
  if (!EXAMPLE.test(all) && valid.length === 0) improvements.push('Point to an example (“like …”) so the AI can copy the feel.');

  const total = crit.reduce((a, c) => a + c.level, 0);
  const summary =
    total >= 12 ? 'Strong plan – this prompt gives the AI almost everything it needs.' : total >= 8 ? 'Good start – a few additions will make the AI’s first try much better.' : 'Nice first draft – fill in the missing pieces below and try again.';
  return {
    criteria: crit,
    improvements: [...new Set(improvements)].slice(0, 6),
    improvedPrompt: improvedPromptTemplate(sub, skill, valid),
    summary,
    generator: 'deterministic',
  };
}

/** A fill-in improved prompt built from what the learner wrote. */
export function improvedPromptTemplate(
  sub: ProjectSubmission,
  skill: Pick<Skill, 'category' | 'title'> | undefined,
  links: string[],
): string {
  const idea = sub.idea.trim().replace(/\s+/g, ' ') || '[your idea in one sentence]';
  const refs = links.length ? links.map((l) => `- ${l} – [what you like about it]`).join('\n') : '- [link 1] – [what you like about it]\n- [link 2]';
  if (isArtSkill(skill)) {
    return [
      `I want to make: ${idea}`,
      'Goal: a finished piece I can share, made in one sitting.',
      'Style: [line weight, palette (max 4–6 colours), shading style, mood].',
      'Tools & size: [pencil/app], [canvas size, e.g. 32×32 or A5], light from the top-left.',
      `References:\n${refs}`,
      'Please give me a numbered step list (sketch → shapes → outline → shading → details), with one tip per step and the most common mistake to avoid.',
    ].join('\n\n');
  }
  return [
    `You are my coding partner. Help me build: ${idea}`,
    'Users: [who it is for] – they need it because [problem].',
    'Must-have features for version 1 (nothing else yet):\n1. [feature]\n2. [feature]\n3. [feature]',
    'Design: [mood/style, colours, layout], works well on phones.',
    'Tech: [e.g. a single HTML file with vanilla JavaScript, data saved in localStorage]. No login, no paid services.',
    `References:\n${refs}`,
    'First propose a short plan and the file structure. Then build step 1 only, explain how to run it, and wait for my feedback before continuing.',
  ].join('\n\n');
}
