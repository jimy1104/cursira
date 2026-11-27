// Deterministic SAMPLE candidates for the funnel. Used by unit tests and to
// show a demo "How we picked this video" funnel when no YOUTUBE_API_KEY is
// set. Every title starts with "[DEMO]"; statistics are synthetic.

import type { Skill } from '../types';
import type { RawComment, RawVideo } from './youtube';

function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 3266489909) >>> 0;
    return (h >>> 0) / 4294967296;
  };
}

type Archetype = {
  weight: number;
  title: (s: string, n: number) => string;
  desc: (s: string) => string;
  dur: [number, number]; // seconds range
  views: [number, number]; // log10 range
  likeRatio: [number, number];
  chapters?: boolean;
  comments: string[];
  lang?: string;
};

const CHAPTERS = '0:00 Intro\n1:10 Plan the idea\n3:30 Set up the project\n7:45 First working version\n12:20 Add the main feature\n18:05 Fix bugs and polish\n22:40 Share it';

export function archetypes(): Archetype[] {
  return [
    {
      weight: 14,
      title: (s, n) => `${['Part ' + (1 + (n % 3)) + ':', 'Beginner', 'Weekend', 'Real project', 'Easy'][n % 5]} ${s} – step by step tutorial`,
      desc: (s) => `In this tutorial you'll learn ${s} step by step. Follow along!\n${CHAPTERS}\nSource code: https://github.com/example/demo`,
      dur: [600, 1800],
      views: [4.6, 6.3],
      likeRatio: [0.025, 0.05],
      chapters: true,
      comments: ['Followed along and it worked for me!', 'Best tutorial, so clear', 'Easy to follow, thank you', 'I made my own version thanks to this'],
    },
    {
      weight: 10,
      title: (s, n) => `How to ${s} – full guide from scratch #${n}`,
      desc: (s) => `We will build everything from scratch. ${s} explained clearly with examples.`,
      dur: [420, 2400],
      views: [4.2, 6],
      likeRatio: [0.015, 0.04],
      comments: ['Great explanation', 'Thanks, finally understood', 'Straight to the point'],
    },
    {
      weight: 6,
      title: (s) => `I tried ${s} for 24 hours (reaction)`,
      desc: () => 'Watch me react! Like and subscribe.',
      dur: [480, 1200],
      views: [5, 6.6],
      likeRatio: [0.02, 0.05],
      comments: ['lol this was funny', 'haha', 'so good'],
    },
    {
      weight: 5,
      title: (s) => `${s} #shorts`,
      desc: () => '#shorts',
      dur: [20, 58],
      views: [4.5, 6.5],
      likeRatio: [0.02, 0.06],
      comments: ['wow', 'cool'],
    },
    {
      weight: 4,
      title: (s) => `${s} in 2 minutes`,
      desc: (s) => `Quick overview of ${s}.`,
      dur: [90, 170],
      views: [4, 5.5],
      likeRatio: [0.02, 0.04],
      comments: ['Short and sweet'],
    },
    {
      weight: 4,
      title: () => 'Top 10 AI news this week',
      desc: () => 'All the news about AI tools this week.',
      dur: [600, 1500],
      views: [4, 5.8],
      likeRatio: [0.01, 0.03],
      comments: ['Thanks for the update'],
    },
    {
      weight: 3,
      title: (s) => `${s} – tutorial (low views)`,
      desc: (s) => `Step by step ${s} tutorial.`,
      dur: [400, 1200],
      views: [2.3, 3.5],
      likeRatio: [0.01, 0.05],
      comments: [],
    },
    {
      weight: 3,
      title: (s) => `${s} tutorial – clickbait?`,
      desc: (s) => `${s} tutorial for beginners.`,
      dur: [500, 900],
      views: [4.5, 5.5],
      likeRatio: [0.004, 0.01],
      comments: ['Clickbait, did not explain anything', 'Waste of time', 'So confusing', 'Too long, get to the point', 'Useless'],
    },
    {
      weight: 3,
      title: () => 'Tutorial completo paso a paso para principiantes',
      desc: () => 'En este video aprenderás todo lo que necesitas para empezar.',
      dur: [600, 1500],
      views: [4.5, 6],
      likeRatio: [0.02, 0.05],
      comments: [],
      lang: 'es',
    },
    {
      weight: 4,
      title: () => 'Painting tutorial step by step: Claude Monet water lilies',
      desc: () => 'Step by step painting tutorial inspired by Claude Monet.',
      dur: [900, 1800],
      views: [4.5, 6],
      likeRatio: [0.02, 0.05],
      chapters: true,
      comments: ['Followed along, worked for me!'],
    },
  ];
}

/** ~200 synthetic candidates (plus their comments) for a skill title. */
export function demoCandidates(
  title: string,
  _skill?: Skill,
  count = 200,
): { raw: RawVideo[]; comments: Record<string, RawComment[]> } {
  const r = rng(title);
  const kinds = archetypes();
  const bag = kinds.flatMap((k, i) => Array.from({ length: k.weight }, () => i));
  const raw: RawVideo[] = [];
  const comments: Record<string, RawComment[]> = {};
  const lerp = ([a, b]: [number, number]) => a + (b - a) * r();
  for (let n = 0; n < count; n++) {
    const k = kinds[bag[Math.floor(r() * bag.length)]];
    const id = `demo${String(n).padStart(3, '0')}`;
    const viewCount = Math.round(10 ** lerp(k.views));
    raw.push({
      youtubeId: id,
      title: `[DEMO] ${k.title(title, n)}`,
      description: k.desc(title),
      channel: `Demo channel ${1 + (n % 17)}`,
      durationSec: Math.round(lerp(k.dur)),
      viewCount,
      likeCount: Math.round(viewCount * lerp(k.likeRatio)),
      commentCount: Math.round(viewCount * 0.002),
      thumbnailUrl: '',
      embeddable: n % 41 !== 7,
      liveBroadcastContent: n % 53 === 11 ? 'live' : 'none',
      defaultAudioLanguage: k.lang ?? 'en',
    });
    comments[id] = k.comments.map((text, i) => ({ text, likeCount: 10 * (k.comments.length - i) }));
  }
  return { raw, comments };
}
