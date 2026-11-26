import type { Skill, SkillCategory } from './types';

/**
 * Sample skills shown on the Deep Dive home page.
 * Each card links to /learn/[slug].
 */
export const SAMPLE_SKILLS: Skill[] = [
  {
    slug: 'cpr-basics',
    title: 'First Aid & CPR Basics',
    category: 'first-aid',
    description:
      'Check for response, call for help and give chest compressions with confidence.',
    targetHours: 3,
    emoji: '🫀',
  },
  {
    slug: 'build-an-app-with-claude',
    title: 'Build an App with Claude',
    category: 'programming',
    description:
      'Go from idea to a working web app by pairing with Claude as your coding partner.',
    targetHours: 24,
    emoji: '🛠️',
  },
  {
    slug: 'prompting-ai-well',
    title: 'Prompting AI Well',
    category: 'ai',
    description:
      'Give context, examples and constraints so AI gives you exactly what you need.',
    targetHours: 4,
    emoji: '🤖',
  },
  {
    slug: 'asl-10-signs',
    title: '10 Everyday ASL Signs',
    category: 'sign-language',
    description:
      'Hello, thank you, please, sorry, help and more – the signs you will use every day.',
    targetHours: 2,
    emoji: '🤟',
  },
  {
    slug: 'drawing-basics',
    title: 'Drawing Basics',
    category: 'drawing',
    description:
      'Lines, shapes, shading and perspective: the fundamentals behind every sketch.',
    targetHours: 12,
    emoji: '✏️',
  },
  {
    slug: 'touch-typing',
    title: 'Touch Typing',
    category: 'productivity',
    description:
      'Home row, finger mapping and rhythm drills to type fast without looking.',
    targetHours: 10,
    emoji: '⌨️',
  },
  {
    slug: 'heimlich-maneuver',
    title: 'Choking Response',
    category: 'first-aid',
    description:
      'Recognise choking and perform back blows and abdominal thrusts safely.',
    targetHours: 1,
    emoji: '🩹',
  },
  {
    slug: 'python-in-a-day',
    title: 'Python in a Day',
    category: 'programming',
    description:
      'Variables, loops, functions and lists – write your first useful scripts.',
    targetHours: 8,
    emoji: '🐍',
  },
  {
    slug: 'ai-for-research',
    title: 'Research Faster with AI',
    category: 'ai',
    description:
      'Summarise papers, compare sources and fact-check answers with AI tools.',
    targetHours: 3,
    emoji: '🔎',
  },
  {
    slug: 'asl-fingerspelling',
    title: 'ASL Fingerspelling',
    category: 'sign-language',
    description:
      'Spell your name and any word with the 26 handshapes of the ASL alphabet.',
    targetHours: 5,
    emoji: '✋',
  },
  {
    slug: 'pixel-art',
    title: 'Pixel Art Characters',
    category: 'drawing',
    description:
      'Design a tiny sprite like Valko: palettes, outlines and clean shading.',
    targetHours: 6,
    emoji: '👾',
  },
  {
    slug: 'speed-reading',
    title: 'Speed Reading',
    category: 'productivity',
    description:
      'Cut subvocalisation and use a pacer to read faster while still remembering.',
    targetHours: 4,
    emoji: '📚',
  },
];

export const CATEGORY_LABELS: Record<SkillCategory, string> = {
  'first-aid': 'First Aid',
  programming: 'Programming',
  ai: 'AI',
  'sign-language': 'Sign Language',
  drawing: 'Drawing',
  productivity: 'Productivity',
  other: 'Other',
};

export function getSampleSkill(slug: string): Skill | undefined {
  return SAMPLE_SKILLS.find((s) => s.slug === slug);
}

/** "2 h", "1 day", "3 days" */
export function formatTargetTime(hours: number): string {
  if (hours < 24) return `${hours} h`;
  const days = Math.round(hours / 24);
  return days === 1 ? '1 day' : `${days} days`;
}
