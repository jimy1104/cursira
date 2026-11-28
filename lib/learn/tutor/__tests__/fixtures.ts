import type { TutorMaterial } from '../types';

export const CPR: TutorMaterial = {
  skillSlug: 'cpr-basics',
  skillTitle: 'First Aid & CPR Basics',
  category: 'first-aid',
  kind: 'knowledge',
  video: { youtubeId: 'hizBdM1Ob68', title: 'Learn How To Do CPR', durationSec: 243 },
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
      prompt: 'What is the very first thing you should do?',
      answer: 'Check for danger and whether the person responds',
      atSec: 15,
      wrong: ['Start chest compressions immediately', 'Give the person water', 'Lift their legs'],
      explanation: 'You cannot help anyone if you get hurt too, so check the scene first.',
    },
    { prompt: 'Push hard and ___ in the centre of the chest.', answer: 'fast', atSec: 30 },
    {
      prompt: 'How deep should compressions be?',
      answer: 'About 5–6 cm',
      atSec: 95,
      wrong: ['About 1 cm', 'As deep as possible'],
      explanation: 'Shallow pushes do not move enough blood.',
    },
  ],
  steps: ['Check for danger', 'Check response and breathing', 'Call emergency services', 'Start chest compressions', 'Use an AED when it arrives'],
  sources: [
    {
      id: 'openalex:W1',
      title: 'Bystander CPR quality and survival',
      url: 'https://doi.org/10.1000/cpr',
      abstract:
        'Background text here. Compression depth of 5 to 6 cm and full chest recoil were associated with better survival in bystander resuscitation. Other findings follow.',
    },
  ],
};

export const PROMPTING: TutorMaterial = {
  skillSlug: 'prompting-ai-well',
  skillTitle: 'Prompting AI Well',
  category: 'ai',
  kind: 'knowledge',
  video: { youtubeId: 'abc123', title: 'Prompting 101', durationSec: 900 },
  keyPoints: [
    'Give the AI context about who you are and what the result is for.',
    'Show an example of the output you want.',
    'Add constraints like length, format and tone.',
    'Iterate: refine the prompt based on the answer.',
  ],
  checkpoints: [],
  sources: [],
};

export const ASL: TutorMaterial = {
  skillSlug: 'asl-10-signs',
  skillTitle: '10 Everyday ASL Signs',
  category: 'sign-language',
  kind: 'knowledge',
  video: { youtubeId: 'asl1', title: '10 ASL signs', durationSec: 400 },
  keyPoints: ['Hello is a salute from the forehead.', 'Thank you starts at the chin.', 'Please is a circle on the chest.', 'Sorry is a fist circling the chest.', 'Help: thumbs up on a flat palm.'],
  checkpoints: [],
  sources: [],
};

let passed = 0;
let failed = 0;
export function test(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ✗ ${name}\n    ${(err as Error).message}`);
  }
}
export function done(file: string) {
  console.log(`${file}: ${passed} passed, ${failed} failed`);
  if (failed) process.exit(1);
}
