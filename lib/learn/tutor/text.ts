// Tiny text toolkit for the deterministic grader: tokenizer, stemmer,
// synonym groups, number ranges and negation. Pure, client-safe.

const STOP = new Set(
  (
    'a an the and or but of to in on for with how what why when where which who whom is are was were be been being by at from ' +
    'your you yours my me mine i we our us they them their it its this that these those do does did doing done can could should would ' +
    'will shall may might must have has had having as if then than so such very really just also too into onto out up down over under ' +
    'about again once here there all any both each few more most other some own same only same not no nor yes ok okay like get got ' +
    'go goes going make makes made let lets way thing one two use used using need needs want wants every while before after during until ' +
    'because through between he she him her his hers am'
  ).split(/\s+/),
);

/** Words that flip the meaning of what follows. */
export const NEGATIONS = new Set(['not', 'no', 'never', "don't", 'dont', "doesn't", 'doesnt', "didn't", 'without', 'avoid', "shouldn't", 'shouldnt', "can't", 'cant', 'cannot', "isn't", "aren't", 'nor', 'neither']);

/** Synonym groups → one canonical key per group (matching is by stem). */
const SYNONYM_GROUPS: string[][] = [
  ['call', 'phone', 'dial', 'ring', '911', '112', '999', 'ambulance', 'paramedic', 'ems'],
  ['push', 'press', 'compress', 'compression', 'pump'],
  ['fast', 'quick', 'quickly', 'rapid', 'rapidly', 'speed', 'rate', 'tempo'],
  ['hard', 'firm', 'firmly', 'deep', 'depth', 'strong', 'strongly', 'forceful'],
  ['chest', 'breastbone', 'sternum'],
  ['breath', 'breathe', 'breathing', 'airway'],
  ['check', 'look', 'assess', 'verify', 'confirm', 'notice', 'inspect', 'scan'],
  ['danger', 'safe', 'safety', 'hazard', 'risk', 'threat'],
  ['respond', 'responsive', 'response', 'react', 'awake', 'conscious', 'unresponsive'],
  ['help', 'assist', 'aid', 'support'],
  ['defibrillator', 'aed'],
  ['hand', 'palm', 'heel'],
  ['center', 'centre', 'middle', 'central'],
  ['stop', 'quit', 'pause', 'halt'],
  ['start', 'begin', 'beginning', 'first'],
  ['continue', 'keep', 'until', 'nonstop'],
  ['recoil', 'rebound', 'release'],
  ['prompt', 'instruction', 'instructions', 'request', 'message'],
  ['example', 'examples', 'sample', 'instance', 'demo'],
  ['context', 'background', 'detail', 'details', 'info', 'information'],
  ['constraint', 'limit', 'limits', 'rule', 'rules', 'requirement', 'restriction'],
  ['goal', 'aim', 'objective', 'purpose', 'target', 'outcome'],
  ['code', 'program', 'script', 'coding', 'programming'],
  ['bug', 'error', 'mistake', 'issue', 'problem', 'fault'],
  ['fix', 'repair', 'correct', 'solve', 'debug'],
  ['test', 'testing', 'verify'],
  ['loop', 'repeat', 'iterate', 'iteration'],
  ['function', 'method', 'procedure'],
  ['list', 'array'],
  ['draw', 'sketch', 'drawing', 'sketching'],
  ['shade', 'shading', 'shadow', 'shadows'],
  ['line', 'lines', 'stroke', 'strokes'],
  ['shape', 'shapes', 'form', 'forms'],
  ['finger', 'fingers', 'digit'],
  ['eye', 'eyes', 'gaze', 'vision'],
  ['big', 'large', 'huge'],
  ['small', 'tiny', 'little', 'short'],
  ['many', 'lots', 'multiple', 'several'],
  ['apply', 'utilize', 'utilise'],
  ['create', 'build', 'generate', 'produce'],
  ['explain', 'describe', 'tell'],
  ['specific', 'precise', 'exact', 'concrete', 'clear'],
  ['step', 'steps', 'stage', 'phase'],
  ['iterate', 'refine', 'improve', 'tweak', 'revise'],
];

/** Small stemmer: plural/verb endings off, then a 6-char prefix. */
export function stem(word: string): string {
  let w = word.toLowerCase().replace(/[’']/g, "'");
  if (/^\d/.test(w)) return w;
  if (w.length > 4 && w.endsWith('ies')) w = `${w.slice(0, -3)}y`;
  else if (w.length > 4 && /(sh|ch|x|ss|z)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is')) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  else if (w.length > 5 && w.endsWith('ly')) w = w.slice(0, -2);
  // "type"/"typing", "make"/"making" → same stem.
  if (w.length > 3 && w.endsWith('e') && !w.endsWith('ee')) w = w.slice(0, -1);
  return w.slice(0, 6);
}

const CANON = new Map<string, string>();
const GROUP_KEYS = new Set<string>();
for (const group of SYNONYM_GROUPS) {
  const key = stem(group[0]);
  GROUP_KEYS.add(key);
  for (const w of group) if (!CANON.has(stem(w))) CANON.set(stem(w), key);
}

/** Part of a known synonym group (a meaningful domain word)? */
export function isDomainWord(canonical: string): boolean {
  return GROUP_KEYS.has(canonical);
}

/** Canonical form of a word: stem, then synonym group. */
export function canon(word: string): string {
  const s = stem(word);
  return CANON.get(s) ?? s;
}

export interface Tok {
  raw: string;
  canon: string;
  stop: boolean;
  neg: boolean;
  index: number;
}

/** Every word (stop words kept, so negation and position work). */
export function tokens(text: string): Tok[] {
  const raw = text
    .toLowerCase()
    .replace(/[’]/g, "'")
    .match(/[a-z0-9]+(?:'[a-z]+)?(?:\.\d+)?/g) ?? [];
  return raw.map((r, index) => ({
    raw: r,
    canon: canon(r),
    stop: STOP.has(r) || r.length < 2,
    neg: NEGATIONS.has(r) || r.endsWith("n't"),
    index,
  }));
}

/** Content words only, canonicalised. */
export function contentCanon(text: string): string[] {
  return tokens(text)
    .filter((t) => !t.stop && !t.neg && !/^\d/.test(t.raw))
    .map((t) => t.canon);
}

export interface NumRange {
  lo: number;
  hi: number;
  unit?: string;
}

const UNIT_ALIASES: Record<string, string> = {
  cm: 'cm', centimeter: 'cm', centimeters: 'cm', centimetre: 'cm', centimetres: 'cm',
  inch: 'in', inches: 'in', in: 'in',
  minute: 'min', minutes: 'min', min: 'min', mins: 'min',
  second: 's', seconds: 's', sec: 's', secs: 's',
  times: 'x', compressions: 'x', breaths: 'breaths', breath: 'breaths',
  percent: '%', '%': '%',
  words: 'words', wpm: 'wpm',
};

/** "5–6 cm", "100 to 120 per minute", "30 compressions" → ranges with units. */
export function numbers(text: string): NumRange[] {
  const out: NumRange[] = [];
  const re = /(\d+(?:\.\d+)?)(?:\s*(?:–|-|—|to)\s*(\d+(?:\.\d+)?))?\s*(%|[a-z]+)?/gi;
  for (const m of text.matchAll(re)) {
    const a = Number(m[1]);
    const b = m[2] ? Number(m[2]) : a;
    const unit = m[3] ? UNIT_ALIASES[m[3].toLowerCase()] : undefined;
    if (Number.isFinite(a)) out.push({ lo: Math.min(a, b), hi: Math.max(a, b), unit });
  }
  return out;
}

function toUnit(r: NumRange, unit?: string): NumRange {
  if (r.unit === 'in' && unit === 'cm') return { lo: r.lo * 2.54, hi: r.hi * 2.54, unit: 'cm' };
  if (r.unit === 'cm' && unit === 'in') return { lo: r.lo / 2.54, hi: r.hi / 2.54, unit: 'in' };
  return r;
}

/** Does an answer number fit the expected range (±15%, unit-aware)? */
export function numberFits(expected: NumRange, said: NumRange): boolean {
  const s = toUnit(said, expected.unit);
  const lo = expected.lo * 0.85;
  const hi = expected.hi * 1.15;
  return s.hi >= lo && s.lo <= hi;
}

/** Same kind of quantity? (same unit, or one side has none). */
export function comparableUnits(a: NumRange, b: NumRange): boolean {
  if (!a.unit || !b.unit) return false;
  if (a.unit === b.unit) return true;
  return (a.unit === 'cm' && b.unit === 'in') || (a.unit === 'in' && b.unit === 'cm');
}

export function fmtRange(r: NumRange): string {
  const u = r.unit === 'in' ? ' inches' : r.unit === 'min' ? ' per minute' : r.unit === 'x' ? '' : r.unit ? ` ${r.unit}` : '';
  return r.lo === r.hi ? `${r.lo}${u}` : `${r.lo}–${r.hi}${u}`;
}

/** Stable short hash (FNV-1a). */
export function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function wordCount(s: string): number {
  return (s.trim().match(/\S+/g) ?? []).length;
}

export function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), max - 15)).trim()}…`;
}
