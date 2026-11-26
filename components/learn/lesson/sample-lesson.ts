import type { Lesson } from '@/lib/learn/types';

// Offline sample used while /api/lesson is unavailable (or fails).
export const sampleLesson: Lesson = {
  skillSlug: 'cpr-basics',
  video: {
    youtubeId: 'ILxjxfB4zNk',
    title: 'Hands-only CPR: the essential steps',
    channel: 'British Heart Foundation',
    durationSec: 180,
    viewCount: 4_200_000,
    likeCount: 38_000,
    commentCount: 2_100,
    language: 'en',
    thumbnailUrl: 'https://i.ytimg.com/vi/ILxjxfB4zNk/hqdefault.jpg',
    score: {
      views: 88,
      engagement: 74,
      sentiment: 91,
      concision: 97,
      relevance: 93,
      total: 89,
      passedViewGate: true,
    },
    topComments: [
      'Best explanation of CPR I have ever seen, so clear.',
      'Learned this here and used it two years later. Thank you.',
    ],
  },
  keyPoints: [
    'Check for danger, then check if the person responds and is breathing normally.',
    'Call emergency services (or ask someone to) before starting CPR.',
    'Place the heel of your hand in the centre of the chest, other hand on top.',
    'Push hard and fast: about 5–6 cm deep at 100–120 compressions per minute.',
    'Let the chest fully recoil between compressions and do not stop until help arrives.',
    'If an AED is available, switch it on and follow its spoken instructions.',
  ],
  checkpoints: [
    {
      kind: 'multiple-choice',
      id: 'cp-1',
      prompt: 'What is the very first thing you should do?',
      options: [
        'Start chest compressions immediately',
        'Check for danger and whether the person responds',
        'Give the person water',
        'Lift their legs',
      ],
      answerIndex: 1,
      atSec: 15,
    },
    {
      kind: 'fill-blank',
      id: 'cp-2',
      sentence: 'Push hard and ___ in the centre of the chest.',
      answer: 'fast',
      atSec: 30,
    },
  ],
  practice: [
    {
      kind: 'multiple-choice',
      id: 'p-1',
      prompt: 'How many compressions per minute should you aim for?',
      options: ['30–50', '60–80', '100–120', '150–200'],
      answerIndex: 2,
    },
    {
      kind: 'fill-blank',
      id: 'p-2',
      sentence: 'Let the chest fully ___ between compressions.',
      answer: 'recoil',
    },
    {
      kind: 'match-pairs',
      id: 'p-3',
      pairs: [
        { left: 'Depth', right: '5–6 cm' },
        { left: 'Rate', right: '100–120 / min' },
        { left: 'Hand position', right: 'Centre of chest' },
        { left: 'AED', right: 'Follow spoken prompts' },
      ],
    },
    {
      kind: 'riddle',
      id: 'p-4',
      prompt:
        'I talk you through the rescue, I shock a heart back into rhythm, and you will find me on many station walls. What am I?',
      answer: 'AED',
      hint: 'Three letters: Automated External …',
    },
    {
      kind: 'order-steps',
      id: 'p-5',
      prompt: 'Put the rescue steps in the right order.',
      steps: [
        'Check for danger',
        'Check response and breathing',
        'Call emergency services',
        'Start chest compressions',
        'Use an AED when it arrives',
      ],
    },
  ],
  podcastScript:
    'Welcome back to your CPR recap. First, make sure the area is safe for you and the person. Then check if they respond and are breathing normally. If not, call emergency services, or ask someone nearby to do it. Place the heel of one hand in the centre of the chest, with your other hand on top. Push hard and fast, about five to six centimetres deep, at one hundred to one hundred and twenty compressions per minute. Let the chest come all the way back up after each push. If someone brings an AED, switch it on and simply follow what it tells you. Keep going until help takes over. You have got this.',
};
