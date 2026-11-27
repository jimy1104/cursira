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
    topic: {
      mustMatch: [['cpr', 'cardiopulmonary', 'resuscitation', 'chest compression', 'compressions', 'first aid']],
      forbidden: ['infant', 'baby', 'dog', 'cat', 'pet', 'mannequin review'],
      sourceQuery: 'bystander cardiopulmonary resuscitation chest compression training',
      kind: 'knowledge',
    },
  },
  {
    slug: 'build-an-app-with-claude',
    title: 'Build an App with Claude',
    category: 'programming',
    description:
      'Go from idea to a working web app by pairing with Claude as your coding partner.',
    targetHours: 24,
    emoji: '🛠️',
    topic: {
      mustMatch: [
        ['claude'],
        ['build', 'building', 'built', 'make', 'making', 'create', 'creating', 'code', 'coding', 'develop', 'developing', 'ship', 'deploy', 'vibe coding', 'vibe code'],
        ['app', 'apps', 'application', 'website', 'web app', 'webapp', 'site', 'software', 'saas', 'game', 'tool', 'project', 'frontend', 'backend', 'full stack', 'full-stack', 'mvp', 'prototype', 'landing page', 'extension', 'dashboard'],
      ],
      forbidden: ['monet', 'debussy', 'van damme', 'stock', 'price prediction', 'jailbreak', 'claude vs chatgpt', 'news', 'reaction', 'leaked', 'drama', 'lawsuit'],
      queries: [
        'build an app with Claude step by step',
        'Claude Code tutorial build a web app from scratch',
        'how to build a website with Claude AI tutorial',
        'Claude AI coding tutorial for beginners full project',
      ],
      sourceQuery: 'large language model assisted software development code generation',
      kind: 'build',
    },
    project: {
      goal: 'Plan a small app you could build with Claude this weekend.',
      deliverable: 'An app idea, 2–3 reference links and the first prompt you would give Claude.',
    },
  },
  {
    slug: 'prompting-ai-well',
    title: 'Prompting AI Well',
    category: 'ai',
    description:
      'Give context, examples and constraints so AI gives you exactly what you need.',
    targetHours: 4,
    emoji: '🤖',
    topic: {
      mustMatch: [['prompt', 'prompts', 'prompting', 'prompt engineering'], ['ai', 'chatgpt', 'claude', 'gemini', 'llm', 'gpt']],
      forbidden: ['midjourney', 'stable diffusion', 'jailbreak'],
      sourceQuery: 'prompt engineering large language models',
      kind: 'knowledge',
    },
  },
  {
    slug: 'asl-10-signs',
    title: '10 Everyday ASL Signs',
    category: 'sign-language',
    description:
      'Hello, thank you, please, sorry, help and more – the signs you will use every day.',
    targetHours: 2,
    emoji: '🤟',
    topic: {
      mustMatch: [['asl', 'american sign language', 'sign language'], ['sign', 'signs', 'signing', 'words', 'phrases', 'basic', 'beginner', 'beginners']],
      forbidden: ['bsl', 'british sign language', 'auslan', 'reaction'],
      sourceQuery: 'American Sign Language vocabulary learning hearing learners',
      kind: 'knowledge',
    },
  },
  {
    slug: 'drawing-basics',
    title: 'Drawing Basics',
    category: 'drawing',
    description:
      'Lines, shapes, shading and perspective: the fundamentals behind every sketch.',
    targetHours: 12,
    emoji: '✏️',
    topic: {
      mustMatch: [['draw', 'drawing', 'sketch', 'sketching', 'shading', 'perspective', 'lines', 'shapes']],
      forbidden: ['digital painting review', 'speedpaint', 'speed paint', 'asmr', 'reaction', 'tier list'],
      sourceQuery: 'drawing skill learning observational drawing instruction',
      kind: 'build',
    },
    project: {
      goal: 'Plan a small drawing that uses lines, basic shapes and simple shading.',
      deliverable: 'A drawing idea, 2–3 reference images or links, and the step list (or AI prompt) you would follow.',
    },
  },
  {
    slug: 'touch-typing',
    title: 'Touch Typing',
    category: 'productivity',
    description:
      'Home row, finger mapping and rhythm drills to type fast without looking.',
    targetHours: 10,
    emoji: '⌨️',
    topic: {
      mustMatch: [['typing', 'type', 'keyboard', 'touch type', 'home row']],
      forbidden: ['keyboard review', 'mechanical keyboard build', 'unboxing', 'asmr'],
      sourceQuery: 'touch typing skill acquisition keyboard training',
      kind: 'knowledge',
    },
  },
  {
    slug: 'heimlich-maneuver',
    title: 'Choking Response',
    category: 'first-aid',
    description:
      'Recognise choking and perform back blows and abdominal thrusts safely.',
    targetHours: 1,
    emoji: '🩹',
    topic: {
      mustMatch: [['choking', 'heimlich', 'abdominal thrust', 'abdominal thrusts', 'back blows']],
      forbidden: ['dog', 'cat', 'pet', 'infant', 'baby', 'prank'],
      sourceQuery: 'foreign body airway obstruction choking first aid abdominal thrusts',
      kind: 'knowledge',
    },
  },
  {
    slug: 'python-in-a-day',
    title: 'Python in a Day',
    category: 'programming',
    description:
      'Variables, loops, functions and lists – write your first useful scripts.',
    targetHours: 8,
    emoji: '🐍',
    topic: {
      mustMatch: [['python'], ['variable', 'variables', 'loop', 'loops', 'function', 'functions', 'list', 'lists', 'beginner', 'beginners', 'tutorial', 'course', 'basics', 'script', 'project', 'code', 'coding']],
      forbidden: ['snake', 'ball python', 'monty python', 'reaction', 'tier list', 'salary'],
      sourceQuery: 'introductory programming python novice learning',
      kind: 'build',
    },
    project: {
      goal: 'Plan your first useful Python script.',
      deliverable: 'A script idea, 2–3 reference links and the prompt you would give an AI to help you write it.',
    },
  },
  {
    slug: 'ai-for-research',
    title: 'Research Faster with AI',
    category: 'ai',
    description:
      'Summarise papers, compare sources and fact-check answers with AI tools.',
    targetHours: 3,
    emoji: '🔎',
    topic: {
      mustMatch: [['research', 'paper', 'papers', 'literature', 'sources', 'study', 'studies'], ['ai', 'chatgpt', 'claude', 'gemini', 'llm', 'perplexity', 'elicit', 'consensus']],
      forbidden: ['stock', 'crypto', 'reaction'],
      sourceQuery: 'large language models literature review scientific research assistance',
      kind: 'knowledge',
    },
  },
  {
    slug: 'asl-fingerspelling',
    title: 'ASL Fingerspelling',
    category: 'sign-language',
    description:
      'Spell your name and any word with the 26 handshapes of the ASL alphabet.',
    targetHours: 5,
    emoji: '✋',
    topic: {
      mustMatch: [['asl', 'american sign language', 'sign language'], ['alphabet', 'fingerspelling', 'fingerspell', 'letters', 'abc']],
      forbidden: ['bsl', 'british sign language', 'auslan', 'reaction'],
      sourceQuery: 'American Sign Language fingerspelling learning',
      kind: 'knowledge',
    },
  },
  {
    slug: 'pixel-art',
    title: 'Pixel Art Characters',
    category: 'drawing',
    description:
      'Design a tiny sprite like Valko: palettes, outlines and clean shading.',
    targetHours: 6,
    emoji: '👾',
    topic: {
      mustMatch: [['pixel art', 'pixelart', 'sprite', 'sprites', 'aseprite', '8-bit', '16-bit']],
      forbidden: ['nft', 'reaction', 'tier list', 'review'],
      sourceQuery: 'pixel art sprite design video game graphics',
      kind: 'build',
    },
    project: {
      goal: 'Plan a tiny pixel-art character of your own.',
      deliverable: 'A character idea (size, palette, pose), 2–3 reference links and your step list or AI prompt.',
    },
  },
  {
    slug: 'speed-reading',
    title: 'Speed Reading',
    category: 'productivity',
    description:
      'Cut subvocalisation and use a pacer to read faster while still remembering.',
    targetHours: 4,
    emoji: '📚',
    topic: {
      mustMatch: [['read', 'reading', 'speed reading', 'speed read']],
      forbidden: ['reaction', 'book review', 'haul'],
      sourceQuery: 'speed reading comprehension eye movements',
      kind: 'knowledge',
    },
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
