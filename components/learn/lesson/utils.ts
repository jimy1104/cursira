import type { Lesson, Question } from '@/lib/learn/types';

export function shuffle<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Shuffle, but never return the original order when there is a choice. */
export function shuffleNotIdentity<T>(items: readonly T[]): T[] {
  if (items.length < 2) return [...items];
  let out = shuffle(items);
  let guard = 0;
  while (out.every((v, i) => v === items[i]) && guard < 10) {
    out = shuffle(items);
    guard++;
  }
  return out;
}

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(
        dp[j] + 1,
        dp[j - 1] + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = tmp;
    }
  }
  return dp[b.length];
}

/** Forgiving free-text comparison (case, punctuation, small typos). */
export function isCloseEnough(given: string, expected: string): boolean {
  const g = normalize(given);
  const e = normalize(expected);
  if (!g) return false;
  if (g === e) return true;
  const strip = (s: string) => s.replace(/^(a|an|the) /, '');
  if (strip(g) === strip(e)) return true;
  const tolerance = e.length <= 4 ? 0 : e.length <= 8 ? 1 : 2;
  return levenshtein(strip(g), strip(e)) <= tolerance;
}

export function answerText(q: Question): string {
  switch (q.kind) {
    case 'multiple-choice':
      return q.options[q.answerIndex] ?? '';
    case 'fill-blank':
      return q.sentence.replace(/_{2,}/, q.answer);
    case 'match-pairs':
      return q.pairs.map((p) => `${p.left} → ${p.right}`).join(' · ');
    case 'riddle':
      return q.answer;
    case 'order-steps':
      return q.steps.map((s, i) => `${i + 1}. ${s}`).join('  ');
  }
}

export function questionText(q: Question): string {
  switch (q.kind) {
    case 'multiple-choice':
    case 'riddle':
    case 'order-steps':
      return q.prompt;
    case 'fill-blank':
      return q.sentence;
    case 'match-pairs':
      return q.pairs.map((p) => `${p.left} ${p.right}`).join(' ');
  }
}

/** Pick the key point that shares the most words with the question. */
export function findKeyPoint(lesson: Lesson, q: Question): string | undefined {
  if (!lesson.keyPoints.length) return undefined;
  const words = new Set(
    normalize(`${questionText(q)} ${answerText(q)}`)
      .split(' ')
      .filter((w) => w.length > 3),
  );
  let best = lesson.keyPoints[0];
  let bestScore = -1;
  for (const kp of lesson.keyPoints) {
    const score = normalize(kp)
      .split(' ')
      .filter((w) => words.has(w)).length;
    if (score > bestScore) {
      best = kp;
      bestScore = score;
    }
  }
  return best;
}

/** Distractor words for fill-blank tiles, drawn from the lesson itself. */
export function wordBank(lesson: Lesson): string[] {
  const fromAnswers = [...lesson.checkpoints, ...lesson.practice].flatMap(
    (q) => (q.kind === 'fill-blank' ? [q.answer] : []),
  );
  const fromPoints = lesson.keyPoints
    .join(' ')
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}–-]/gu, ''))
    .filter((w) => w.length >= 4 && w.length <= 12);
  return Array.from(new Set([...fromAnswers, ...fromPoints]));
}

export function splitSentences(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]+["')\]]*|[^.!?]+$/g) ?? [])
    .map((s) => s.trim())
    .filter(Boolean);
}

export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
