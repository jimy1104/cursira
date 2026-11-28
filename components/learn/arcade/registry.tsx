'use client';

import type { ComponentType, ReactNode } from 'react';
import type { PracticeGameId } from '@/lib/learn/types';
import { GameShow } from './game-show';
import { Hangman } from './hangman';
import { LavaLagoon } from './lava-lagoon';
import type { PlayProps } from './play';
import { PufferPop } from './puffer-pop';
import { ReefMaze } from './reef-maze';
import { SpinWheel } from './spin-wheel';
import { SubBlaster } from './sub-blaster';
import {
  BoxArt,
  DuoArt,
  HangArt,
  MazeArt,
  PufferArt,
  ShowArt,
  SubArt,
  TfArt,
  WheelArt,
} from './thumbs';
import { TreasureChests } from './treasure-chests';
import { TrueFalse } from './true-false';

export interface GameMeta {
  id: PracticeGameId;
  title: string;
  blurb: string;
  family: 'Arcade' | 'Party';
  art: ReactNode;
  /** Tailwind gradient for the card. */
  tone: string;
  Component: ComponentType<PlayProps>;
}

export const GAMES: GameMeta[] = [
  {
    id: 'sub-blaster',
    title: 'Sub Blaster',
    blurb: 'Shoot the jellyfish carrying the answers, in order. Boss at the end!',
    family: 'Arcade',
    art: <SubArt />,
    tone: 'from-amber-400/40 to-orange-600/30',
    Component: SubBlaster,
  },
  {
    id: 'reef-run',
    title: 'Reef Run',
    blurb: 'Maze chase: swim to the right answer room before the sharks get you.',
    family: 'Arcade',
    art: <MazeArt />,
    tone: 'from-emerald-400/40 to-teal-700/30',
    Component: ReefMaze,
  },
  {
    id: 'lava-lagoon',
    title: 'Lava & Lagoon',
    blurb: 'Platformer: swap between a lava crab and a water sprite to reach the right door.',
    family: 'Arcade',
    art: <DuoArt />,
    tone: 'from-orange-500/40 to-sky-600/30',
    Component: LavaLagoon,
  },
  {
    id: 'puffer-pop',
    title: 'Puffer Pop',
    blurb: 'Pop the pufferfish carrying the right answer before it floats away.',
    family: 'Arcade',
    art: <PufferArt />,
    tone: 'from-pink-400/40 to-yellow-500/30',
    Component: PufferPop,
  },
  {
    id: 'game-show',
    title: 'Deep Sea Showdown',
    blurb: 'TV quiz show with a clock, a points ladder and 3 lifelines.',
    family: 'Party',
    art: <ShowArt />,
    tone: 'from-violet-500/40 to-fuchsia-700/30',
    Component: GameShow,
  },
  {
    id: 'cage-dive',
    title: 'Cage Dive',
    blurb: 'Hangman: every wrong letter lowers your cage toward the shark.',
    family: 'Party',
    art: <HangArt />,
    tone: 'from-sky-400/40 to-indigo-700/30',
    Component: Hangman,
  },
  {
    id: 'treasure',
    title: 'Sunken Treasure',
    blurb: 'Open the chests: each hides a question… and maybe a bonus.',
    family: 'Party',
    art: <BoxArt />,
    tone: 'from-yellow-400/40 to-amber-700/30',
    Component: TreasureChests,
  },
  {
    id: 'wheel',
    title: 'Captain’s Wheel',
    blurb: 'Spin the wheel to pick your question and multiplier.',
    family: 'Party',
    art: <WheelArt />,
    tone: 'from-rose-400/40 to-amber-500/30',
    Component: SpinWheel,
  },
  {
    id: 'riptide',
    title: 'Riptide',
    blurb: 'True or false at speed. Swipe left or right — the current gets faster.',
    family: 'Party',
    art: <TfArt />,
    tone: 'from-cyan-400/40 to-emerald-700/30',
    Component: TrueFalse,
  },
];

export const GAME_BY_ID = Object.fromEntries(GAMES.map((g) => [g.id, g])) as Record<PracticeGameId, GameMeta>;
