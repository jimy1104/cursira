// Emoji/hand-sign tiles for physical skills. Tiles show the HANDSHAPE and
// MOTION (not the word), so building the phrase proves you know the sign.

import { hash } from './text';
import type { SequenceTask, Tile } from './types';

export interface Sign {
  id: string;
  gloss: string;
  emoji: string;
  /** Handshape + movement, shown on the tile. */
  motion: string;
  /** Words in a lesson that mean this sign was taught. */
  aliases: string[];
}

export const ASL_SIGNS: Sign[] = [
  { id: 'hello', gloss: 'HELLO', emoji: '🫡', motion: 'Flat hand at your forehead, salute outward', aliases: ['hello', 'hi'] },
  { id: 'thank-you', gloss: 'THANK YOU', emoji: '🤚', motion: 'Flat hand touches your chin, then moves forward', aliases: ['thank you', 'thanks'] },
  { id: 'please', gloss: 'PLEASE', emoji: '✋🔄', motion: 'Flat hand rubs a circle on your chest', aliases: ['please'] },
  { id: 'sorry', gloss: 'SORRY', emoji: '✊🔄', motion: 'Fist circles on your chest', aliases: ['sorry', 'apologize'] },
  { id: 'help', gloss: 'HELP', emoji: '👍✋', motion: 'Thumbs-up fist on a flat palm, lift both', aliases: ['help'] },
  { id: 'yes', gloss: 'YES', emoji: '✊↕️', motion: 'Fist nods up and down like a head', aliases: ['yes'] },
  { id: 'no', gloss: 'NO', emoji: '🤏', motion: 'Index + middle finger snap onto the thumb', aliases: ['no'] },
  { id: 'me', gloss: 'I / ME', emoji: '👈', motion: 'Point to your own chest', aliases: ['me', 'i'] },
  { id: 'you', gloss: 'YOU', emoji: '🫵', motion: 'Point at the other person', aliases: ['you'] },
  { id: 'your', gloss: 'YOUR', emoji: '✋➡️', motion: 'Flat palm pushes toward the other person', aliases: ['your'] },
  { id: 'my', gloss: 'MY', emoji: '🫳', motion: 'Flat palm pats your own chest', aliases: ['my', 'mine'] },
  { id: 'like', gloss: 'LIKE', emoji: '🤏💗', motion: 'Thumb + middle finger pull away from your chest', aliases: ['like'] },
  { id: 'love', gloss: 'LOVE', emoji: '🤗', motion: 'Cross both fists over your heart', aliases: ['love'] },
  { id: 'i-love-you', gloss: 'I LOVE YOU', emoji: '🤟', motion: 'Thumb, index and pinky up, palm out', aliases: ['i love you', 'ily'] },
  { id: 'name', gloss: 'NAME', emoji: '✌️✌️', motion: 'Tap two-finger hands together twice', aliases: ['name'] },
  { id: 'what', gloss: 'WHAT', emoji: '🤷', motion: 'Palms up, shake them a little', aliases: ['what'] },
  { id: 'good', gloss: 'GOOD', emoji: '🤚⬇️', motion: 'Flat hand from chin down onto the other palm', aliases: ['good', 'fine'] },
  { id: 'morning', gloss: 'MORNING', emoji: '🌅', motion: 'Flat arm rises from the other elbow like the sun', aliases: ['morning'] },
  { id: 'friend', gloss: 'FRIEND', emoji: '🪝🪝', motion: 'Hook index fingers together, then swap', aliases: ['friend', 'friends'] },
  { id: 'eat', gloss: 'EAT', emoji: '🤌👄', motion: 'Fingertips together tap your mouth', aliases: ['eat', 'food'] },
  { id: 'drink', gloss: 'DRINK', emoji: '🥤', motion: 'C-shaped hand tips toward your mouth', aliases: ['drink'] },
  { id: 'water', gloss: 'WATER', emoji: '🤟💧', motion: 'Three fingers up (W) tap your chin', aliases: ['water'] },
  { id: 'more', gloss: 'MORE', emoji: '🤌🤌', motion: 'Tap the fingertips of both pinched hands', aliases: ['more'] },
  { id: 'again', gloss: 'AGAIN', emoji: '🫴↪️', motion: 'Bent hand flips into the other palm', aliases: ['again', 'repeat'] },
  { id: 'understand', gloss: 'UNDERSTAND', emoji: '☝️💡', motion: 'Index flicks up next to your forehead', aliases: ['understand'] },
  { id: 'meet', gloss: 'MEET', emoji: '☝️☝️', motion: 'Two index fingers come together', aliases: ['meet', 'nice to meet you'] },
  { id: 'nice', gloss: 'NICE', emoji: '🫳🫴', motion: 'Flat palm slides across the other palm', aliases: ['nice'] },
  { id: 'bathroom', gloss: 'BATHROOM', emoji: '✊↔️', motion: 'T-hand shakes side to side', aliases: ['bathroom', 'toilet', 'restroom'] },
  { id: 'goodbye', gloss: 'GOODBYE', emoji: '👋', motion: 'Open hand, fingers fold down and up', aliases: ['goodbye', 'bye'] },
];

export const SIGN_BY_ID = new Map(ASL_SIGNS.map((s) => [s.id, s]));

/** The 26 fingerspelling handshapes. */
export const ASL_LETTERS: Record<string, { emoji: string; motion: string }> = {
  A: { emoji: '✊', motion: 'Fist, thumb resting on the side' },
  B: { emoji: '✋', motion: 'Flat fingers up, thumb across the palm' },
  C: { emoji: '🫳', motion: 'Curved hand like holding a cup' },
  D: { emoji: '☝️', motion: 'Index up, other fingers touch the thumb' },
  E: { emoji: '✊', motion: 'Fingertips curled down onto the thumb' },
  F: { emoji: '👌', motion: 'Thumb + index circle, three fingers up' },
  G: { emoji: '👉', motion: 'Index + thumb point sideways, parallel' },
  H: { emoji: '✌️', motion: 'Index + middle together, pointing sideways' },
  I: { emoji: '🤙', motion: 'Only the pinky up' },
  J: { emoji: '🤙', motion: 'Pinky up, draw a J in the air' },
  K: { emoji: '✌️', motion: 'V up with the thumb between the fingers' },
  L: { emoji: '🫷', motion: 'Thumb + index make an L' },
  M: { emoji: '✊', motion: 'Thumb tucked under three fingers' },
  N: { emoji: '✊', motion: 'Thumb tucked under two fingers' },
  O: { emoji: '👌', motion: 'All fingertips touch the thumb: an O' },
  P: { emoji: '👇', motion: 'Like K, but pointing down' },
  Q: { emoji: '👇', motion: 'Like G, but pointing down' },
  R: { emoji: '🤞', motion: 'Index + middle crossed' },
  S: { emoji: '✊', motion: 'Fist, thumb across the front' },
  T: { emoji: '✊', motion: 'Thumb between index and middle' },
  U: { emoji: '✌️', motion: 'Index + middle up, together' },
  V: { emoji: '✌️', motion: 'Index + middle up, apart (peace)' },
  W: { emoji: '🤟', motion: 'Three fingers up, spread' },
  X: { emoji: '☝️', motion: 'Index finger hooked' },
  Y: { emoji: '🤙', motion: 'Thumb + pinky out' },
  Z: { emoji: '☝️', motion: 'Index draws a Z in the air' },
};

interface Phrase {
  phrase: string;
  seq: string[];
  alts: string[][];
}

export const ASL_PHRASES: Phrase[] = [
  { phrase: 'I like you', seq: ['me', 'like', 'you'], alts: [['you', 'me', 'like']] },
  { phrase: 'Thank you, friend!', seq: ['thank-you', 'friend'], alts: [['friend', 'thank-you']] },
  { phrase: 'Please help me', seq: ['please', 'help', 'me'], alts: [['help', 'me', 'please'], ['please', 'help']] },
  { phrase: 'Hello! What is your name?', seq: ['hello', 'your', 'name', 'what'], alts: [['hello', 'name', 'your', 'what'], ['hello', 'your', 'name']] },
  { phrase: 'I love you', seq: ['i-love-you'], alts: [['me', 'love', 'you']] },
  { phrase: 'Good morning!', seq: ['good', 'morning'], alts: [] },
  { phrase: 'More water, please', seq: ['more', 'water', 'please'], alts: [['water', 'more', 'please'], ['please', 'more', 'water']] },
  { phrase: 'Sorry! Again, please?', seq: ['sorry', 'again', 'please'], alts: [['sorry', 'please', 'again']] },
  { phrase: 'Yes, thank you!', seq: ['yes', 'thank-you'], alts: [] },
  { phrase: 'Nice to meet you', seq: ['nice', 'meet', 'you'], alts: [['meet', 'you', 'nice']] },
  { phrase: 'I understand', seq: ['me', 'understand'], alts: [['understand']] },
  { phrase: 'Where is the bathroom? Please', seq: ['bathroom', 'please'], alts: [['please', 'bathroom']] },
];

const word = (text: string, alias: string) => new RegExp(`(^|[^a-z])${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^a-z])`, 'i').test(text);

/** Signs the lesson actually mentions. */
export function signsInMaterial(text: string): string[] {
  return ASL_SIGNS.filter((s) => s.aliases.some((a) => word(text, a))).map((s) => s.id);
}

export function isFingerspelling(text: string): boolean {
  return /fingerspell|alphabet|\babc\b|letters?\b/i.test(text);
}

export function signTile(id: string): Tile {
  const s = SIGN_BY_ID.get(id);
  if (!s) return { id, emoji: '❔', label: id };
  return { id: s.id, emoji: s.emoji, label: s.motion, reveal: s.gloss };
}

export function letterTile(letter: string): Tile {
  const L = letter.toUpperCase();
  const l = ASL_LETTERS[L];
  return { id: `letter:${L}`, emoji: l?.emoji ?? '✋', label: l?.motion ?? L, reveal: L };
}

function pickDistractors(pool: string[], exclude: Set<string>, n: number, seed: string): string[] {
  return pool
    .filter((p) => !exclude.has(p))
    .map((p) => ({ p, h: hash(`${seed}:${p}`) }))
    .sort((a, b) => a.h - b.h)
    .slice(0, n)
    .map((x) => x.p);
}

function shuffle<T>(arr: T[], seed: string): T[] {
  return arr
    .map((x, i) => ({ x, h: hash(`${seed}#${i}`) }))
    .sort((a, b) => a.h - b.h)
    .map((v) => v.x);
}

/** Phrase whose signs best overlap what the lesson taught. */
export function choosePhrase(taught: string[], seed: string, exclude: string[] = []): Phrase {
  const t = new Set(taught);
  const scored = ASL_PHRASES.filter((p) => !exclude.includes(p.phrase))
    .map((p) => ({ p, s: p.seq.filter((x) => t.has(x)).length / p.seq.length + p.seq.filter((x) => t.has(x)).length * 0.1, h: hash(`${seed}${p.phrase}`) }))
    .sort((a, b) => b.s - a.s || a.h - b.h);
  return scored[0]?.p ?? ASL_PHRASES[0];
}

/** Build a sign-phrase task from known sign ids (validated). */
export function signTask(phrase: string, seq: string[], alts: string[][], seed: string, distractors = 4): SequenceTask | null {
  if (!seq.length || !seq.every((s) => SIGN_BY_ID.has(s))) return null;
  const used = new Set([...seq, ...alts.flat()]);
  const extra = pickDistractors(ASL_SIGNS.map((s) => s.id), used, distractors, seed);
  const ids = [...new Set([...seq, ...alts.flat().filter((a) => SIGN_BY_ID.has(a)), ...extra])];
  return {
    phrase,
    palette: shuffle(ids.map(signTile), seed),
    expected: seq,
    alternatives: alts.filter((a) => a.length && a.every((s) => SIGN_BY_ID.has(s))),
  };
}

/** Fingerspell a word: tiles are handshapes, the answer is the letters in order. */
export function spellTask(wordToSpell: string, seed: string, distractors = 3): SequenceTask {
  const letters = wordToSpell.toUpperCase().replace(/[^A-Z]/g, '').split('');
  const ids = letters.map((l) => `letter:${l}`);
  const pool = Object.keys(ASL_LETTERS).map((l) => `letter:${l}`);
  const extra = pickDistractors(pool, new Set(ids), distractors, seed);
  const uniq = [...new Set([...ids, ...extra])];
  return {
    phrase: letters.join('-'),
    palette: shuffle(uniq.map((id) => letterTile(id.slice(7))), seed),
    expected: ids,
    alternatives: [],
  };
}

export function tileWhy(tile: Tile): string {
  return tile.reveal ? `that handshape means “${tile.reveal}”` : 'it is not part of this phrase';
}
