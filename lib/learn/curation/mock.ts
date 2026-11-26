// MOCK DATA — used when YOUTUBE_API_KEY is missing or YouTube fails, so the UI
// can be developed offline. Every mock object is clearly marked:
//   - video titles start with "[MOCK]"
//   - LessonResult has `mock: true`, `generator: 'mock'`
//   - the API routes add the `X-DeepDive-Mock: 1` response header.
// Videos are real, well-known English tutorials (3Blue1Brown). Statistics and
// timestamps are approximate.

import type { CuratedVideo, Lesson } from '../types';
import type { LessonResult } from './lesson';

export const MOCK_PRIMARY_VIDEO_ID = 'aircAruvnKk'; // 3Blue1Brown – But what is a neural network?

export function mockCuratedVideos(): CuratedVideo[] {
  return [
    {
      youtubeId: MOCK_PRIMARY_VIDEO_ID,
      title: '[MOCK] But what is a neural network? | Deep learning chapter 1',
      channel: '3Blue1Brown',
      durationSec: 1120,
      viewCount: 20_000_000,
      likeCount: 450_000,
      commentCount: 15_000,
      language: 'en',
      thumbnailUrl: `https://i.ytimg.com/vi/${MOCK_PRIMARY_VIDEO_ID}/hqdefault.jpg`,
      score: {
        views: 100,
        engagement: 74,
        sentiment: 88,
        concision: 100,
        relevance: 90,
        total: 91,
        passedViewGate: true,
      },
      topComments: [
        '[mock] This is the best explanation of neural networks I have ever seen.',
        '[mock] Finally understood what a hidden layer actually does.',
        '[mock] Love how clearly and quickly you explain this. Better than my university course.',
      ],
    },
    {
      youtubeId: 'IHZwWFHWa-w',
      title: '[MOCK] Gradient descent, how neural networks learn | Deep learning chapter 2',
      channel: '3Blue1Brown',
      durationSec: 1260,
      viewCount: 8_000_000,
      likeCount: 170_000,
      commentCount: 5_000,
      language: 'en',
      thumbnailUrl: 'https://i.ytimg.com/vi/IHZwWFHWa-w/hqdefault.jpg',
      score: {
        views: 98,
        engagement: 64,
        sentiment: 82,
        concision: 97,
        relevance: 70,
        total: 83,
        passedViewGate: true,
      },
      topComments: ['[mock] So clear, the visuals make it click.'],
    },
  ];
}

const KEY_POINTS = [
  'A neural network for digit recognition starts with 784 input neurons, one for each pixel of a 28×28 image.',
  'Each neuron holds a number between 0 and 1 called its activation.',
  'The example network has two hidden layers of 16 neurons each and an output layer of 10 neurons, one per digit.',
  'Each connection has a weight, and each neuron has a bias that shifts how easily it activates.',
  'The weighted sum is squished into the range 0 to 1 with the sigmoid function.',
  'All together the network has about 13,000 weights and biases, and learning means finding good values for them.',
  'Modern networks often use ReLU instead of sigmoid because it is easier to train.',
];

export function mockLesson(slug: string, reason: string): LessonResult {
  const video = mockCuratedVideos()[0];
  const id = (s: string) => `${slug}-mock-${s}`;
  const lesson: Lesson = {
    skillSlug: slug,
    video,
    keyPoints: KEY_POINTS,
    checkpoints: [
      {
        kind: 'fill-blank',
        id: id('cp-1'),
        sentence: 'The input layer has 784 neurons because the image is ___ by 28 pixels.',
        answer: '28',
        atSec: 190,
      },
      {
        kind: 'multiple-choice',
        id: id('cp-2'),
        prompt: 'What does the number inside a neuron (its activation) range between?',
        options: ['0 and 1', '-100 and 100', '1 and 784', '0 and 16'],
        answerIndex: 0,
        atSec: 260,
      },
      {
        kind: 'multiple-choice',
        id: id('cp-3'),
        prompt: 'How many neurons are in the output layer of the example network?',
        options: ['16', '784', '10', '2'],
        answerIndex: 2,
        atSec: 330,
      },
      {
        kind: 'fill-blank',
        id: id('cp-4'),
        sentence: 'The weighted sum is squished into the range 0 to 1 using the ___ function.',
        answer: 'sigmoid',
        atSec: 690,
      },
    ],
    practice: [
      {
        kind: 'multiple-choice',
        id: id('pr-mc'),
        prompt: 'What does it mean for this network to "learn"?',
        options: [
          'Finding good values for its weights and biases',
          'Adding more pixels to the image',
          'Removing the hidden layers',
          'Memorising every image it sees',
        ],
        answerIndex: 0,
      },
      {
        kind: 'fill-blank',
        id: id('pr-fill'),
        sentence: 'A ___ shifts how easily a neuron becomes active.',
        answer: 'bias',
      },
      {
        kind: 'match-pairs',
        id: id('pr-match'),
        pairs: [
          { left: 'Input layer', right: '784 neurons, one per pixel' },
          { left: 'Hidden layers', right: 'Two layers of 16 neurons' },
          { left: 'Output layer', right: '10 neurons, one per digit' },
          { left: 'Sigmoid', right: 'Squishes any number into 0–1' },
        ],
      },
      {
        kind: 'riddle',
        id: id('pr-riddle'),
        prompt:
          'I sit on every connection between two neurons. Make me big and the signal matters a lot; make me negative and I push back. What am I?',
        answer: 'weight',
        hint: 'There are about 13,000 of us (together with the biases).',
      },
      {
        kind: 'order-steps',
        id: id('pr-order'),
        prompt: 'Put the journey of an image through the network in order.',
        steps: [
          'Pixels set the activations of the 784 input neurons',
          'Weighted sums plus biases are computed for the next layer',
          'Sigmoid squishes each sum into 0–1',
          'Two hidden layers repeat this process',
          'The brightest of the 10 output neurons is the guessed digit',
        ],
      },
    ],
    podcastScript:
      "Quick recap. A neural network that reads handwritten digits starts with 784 neurons, one for every pixel of a 28 by 28 image. Each neuron just holds a number between 0 and 1, its activation. Those activations flow through two hidden layers of 16 neurons into 10 output neurons, one per digit. Every connection has a weight, every neuron a bias, and the weighted sum gets squished into 0 to 1 by the sigmoid function. That's about 13,000 knobs, and learning simply means finding good settings for them. One last thing: modern networks usually swap sigmoid for ReLU because it trains more easily. Nice work, see you in the practice games!",
  };
  return { ...lesson, mock: true, mockReason: reason, generator: 'mock', transcriptSource: 'mock' };
}
