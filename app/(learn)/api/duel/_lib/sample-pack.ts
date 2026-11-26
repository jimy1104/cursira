// Built-in question packs so duels work without the curation API.
import type { DuelPack, DuelQuestion } from './types';

/** Tiny inline SVG "picture riddles" (no network, no asset files). */
function svg(body: string, bg = '#0b3954'): string {
  const markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><rect width="320" height="180" rx="18" fill="${bg}"/>${body}</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(markup)}`;
}

const text = (
  x: number,
  y: number,
  value: string,
  size = 28,
  fill = '#fff',
) =>
  `<text x="${x}" y="${y}" font-family="monospace" font-size="${size}" font-weight="700" fill="${fill}" text-anchor="middle">${value}</text>`;

const HEART =
  '<path d="M80 70c0-22 30-30 40-8c10-22 40-14 40 8c0 26-40 46-40 58c0-12-40-32-40-58z" fill="#ff4d6d"/>';

export const CPR_PACK: DuelPack = {
  slug: 'cpr-basics',
  title: 'CPR Basics',
  emoji: '🫀',
  questions: [
    {
      kind: 'multiple-choice',
      id: 'cpr-rate',
      prompt: 'How fast should chest compressions be for an adult?',
      options: [
        '60–80 per minute',
        '100–120 per minute',
        '140–160 per minute',
        'As fast as possible',
      ],
      answerIndex: 1,
    },
    {
      kind: 'riddle',
      id: 'cpr-ratio',
      prompt:
        'Picture riddle: the heart pumps, the lungs fill. What is this ratio called? (compressions : ___)',
      imageUrl: svg(
        `${HEART}${text(230, 85, '30 : 2', 40, '#ffd166')}${text(230, 125, '🫁 ?', 26)}`,
      ),
      answer: 'breaths',
      accept: ['breath', 'rescue breaths', 'rescue breath'],
      hint: 'You give 2 of them after every 30 pushes.',
    },
    {
      kind: 'match-pairs',
      id: 'cpr-match',
      prompt: 'Match each step with what it means.',
      pairs: [
        { left: 'Check', right: 'Is the scene safe? Is the person responsive?' },
        { left: 'Call', right: 'Dial emergency services / get an AED' },
        { left: 'Compress', right: 'Push hard and fast in the center of the chest' },
      ],
    },
    {
      kind: 'multiple-choice',
      id: 'cpr-depth',
      prompt: 'How deep should adult compressions be?',
      options: ['About 1 cm', 'About 2 cm', 'At least 5 cm', 'At least 10 cm'],
      answerIndex: 2,
    },
    {
      kind: 'riddle',
      id: 'cpr-aed',
      prompt:
        'Picture riddle: I talk, I shock, I live on the wall in a green box. What am I? (3 letters)',
      imageUrl: svg(
        `<rect x="110" y="30" width="100" height="120" rx="12" fill="#2a9d8f"/>${text(160, 85, '⚡', 44)}${text(160, 132, '???', 26, '#e9f5db')}`,
        '#073b4c',
      ),
      answer: 'aed',
      accept: ['defibrillator', 'automated external defibrillator'],
      hint: 'Automated External ...',
    },
    {
      kind: 'multiple-choice',
      id: 'cpr-hands',
      prompt: 'Where do you place your hands for adult compressions?',
      options: [
        'Lower half of the breastbone',
        'Upper belly',
        'Left side of the chest',
        'Neck',
      ],
      answerIndex: 0,
    },
    {
      kind: 'match-pairs',
      id: 'cpr-who',
      prompt: 'Match the casualty with the compression technique.',
      pairs: [
        { left: 'Adult', right: 'Two hands' },
        { left: 'Child', right: 'One or two hands' },
        { left: 'Infant', right: 'Two fingers or two thumbs' },
      ],
    },
    {
      kind: 'multiple-choice',
      id: 'cpr-song',
      prompt: 'Which song has roughly the right tempo for compressions?',
      options: [
        'Clair de Lune',
        'Stayin’ Alive',
        'Happy Birthday (slowly)',
        'A lullaby',
      ],
      answerIndex: 1,
    },
  ],
};

export const PYTHON_PACK: DuelPack = {
  slug: 'python-in-a-day',
  title: 'Python Basics',
  emoji: '🐍',
  questions: [
    {
      kind: 'multiple-choice',
      id: 'py-len',
      prompt: 'What does len([3, 1, 4]) return?',
      options: ['3', '4', '8', 'An error'],
      answerIndex: 0,
    },
    {
      kind: 'riddle',
      id: 'py-snake',
      prompt:
        'Picture riddle: I start every Python block that loops over things. Which keyword am I?',
      imageUrl: svg(
        `${text(160, 80, '___ x in range(3):', 26, '#ffd166')}${text(160, 125, '    print(x)', 24, '#8ecae6')}`,
        '#1d3557',
      ),
      answer: 'for',
      hint: 'Three letters. Also a preposition.',
    },
    {
      kind: 'match-pairs',
      id: 'py-types',
      prompt: 'Match the value with its type.',
      pairs: [
        { left: '"hi"', right: 'str' },
        { left: '42', right: 'int' },
        { left: '[1, 2]', right: 'list' },
        { left: '{"a": 1}', right: 'dict' },
      ],
    },
    {
      kind: 'multiple-choice',
      id: 'py-index',
      prompt: 'Given s = "ocean", what is s[0]?',
      options: ['"n"', '"o"', '"oc"', 'An error'],
      answerIndex: 1,
    },
    {
      kind: 'riddle',
      id: 'py-def',
      prompt: 'Picture riddle: which keyword creates a function?',
      imageUrl: svg(
        `${text(160, 95, '??? dive(depth):', 30, '#ffd166')}${text(160, 135, '    return depth * 2', 20, '#8ecae6')}`,
        '#1d3557',
      ),
      answer: 'def',
      hint: 'Short for "define".',
    },
    {
      kind: 'multiple-choice',
      id: 'py-bool',
      prompt: 'What is the result of 3 > 2 and 2 > 5?',
      options: ['True', 'False', 'None', '2'],
      answerIndex: 1,
    },
  ],
};

export const MIXED_PACK: DuelPack = {
  slug: 'deep-dive-mixed',
  title: 'Deep Dive Mix',
  emoji: '🌊',
  questions: [
    ...CPR_PACK.questions.slice(0, 4),
    ...PYTHON_PACK.questions.slice(0, 4),
    {
      kind: 'riddle',
      id: 'mix-octopus',
      prompt:
        'Picture riddle: I have three hearts, blue blood and eight arms. Who am I?',
      imageUrl: svg(
        `${HEART.replace('#ff4d6d', '#5e60ce')}${text(230, 80, '× 3', 40, '#ffd166')}${text(230, 130, '🌊 8 arms', 22)}`,
      ),
      answer: 'octopus',
      accept: ['an octopus', 'octopuses', 'octopi'],
      hint: 'Starts with "octo".',
    },
  ],
};

export const PACKS: DuelPack[] = [MIXED_PACK, CPR_PACK, PYTHON_PACK];

export function findPack(slug: string | undefined): DuelPack | undefined {
  return PACKS.find((p) => p.slug === slug);
}

export function getPack(slug: string | undefined): DuelPack {
  return findPack(slug) ?? MIXED_PACK;
}

/** Accept questions from a curated lesson when the client sends them. */
export function sanitizeQuestions(input: unknown): DuelQuestion[] {
  if (!Array.isArray(input)) return [];
  const out: DuelQuestion[] = [];
  for (const raw of input.slice(0, 30)) {
    if (!raw || typeof raw !== 'object') continue;
    const q = raw as Record<string, unknown>;
    const id = typeof q.id === 'string' ? q.id.slice(0, 80) : null;
    if (!id) continue;
    if (
      q.kind === 'multiple-choice' &&
      typeof q.prompt === 'string' &&
      Array.isArray(q.options) &&
      q.options.length >= 2 &&
      q.options.every((o) => typeof o === 'string') &&
      typeof q.answerIndex === 'number' &&
      q.answerIndex >= 0 &&
      q.answerIndex < q.options.length
    ) {
      out.push({
        kind: 'multiple-choice',
        id,
        prompt: q.prompt.slice(0, 300),
        options: (q.options as string[]).slice(0, 6).map((o) => o.slice(0, 160)),
        answerIndex: q.answerIndex,
      });
    } else if (
      q.kind === 'riddle' &&
      typeof q.prompt === 'string' &&
      typeof q.answer === 'string'
    ) {
      out.push({
        kind: 'riddle',
        id,
        prompt: q.prompt.slice(0, 300),
        answer: q.answer.slice(0, 80),
        hint: typeof q.hint === 'string' ? q.hint.slice(0, 200) : undefined,
        imageUrl:
          typeof q.imageUrl === 'string' && /^(https:|\/)/.test(q.imageUrl)
            ? q.imageUrl
            : undefined,
      });
    } else if (
      q.kind === 'fill-blank' &&
      typeof q.sentence === 'string' &&
      typeof q.answer === 'string'
    ) {
      out.push({
        kind: 'riddle',
        id,
        prompt: `Fill the blank: ${q.sentence.slice(0, 300)}`,
        answer: q.answer.slice(0, 80),
      });
    } else if (
      q.kind === 'match-pairs' &&
      Array.isArray(q.pairs) &&
      q.pairs.length >= 2 &&
      q.pairs.every(
        (p) =>
          p &&
          typeof p === 'object' &&
          typeof (p as { left: unknown }).left === 'string' &&
          typeof (p as { right: unknown }).right === 'string',
      )
    ) {
      out.push({
        kind: 'match-pairs',
        id,
        prompt: 'Match the pairs.',
        pairs: (q.pairs as { left: string; right: string }[])
          .slice(0, 5)
          .map((p) => ({ left: p.left.slice(0, 120), right: p.right.slice(0, 160) })),
      });
    }
  }
  return out;
}
