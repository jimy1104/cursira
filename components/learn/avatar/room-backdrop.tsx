'use client';

import { memo, useMemo } from 'react';
import { mix, seededRandom, shade } from '@/lib/learn/color';
import type { RoomStyle, RoomTheme } from '@/lib/learn/types';

// Pixel-art rooms drawn on an 80×50 grid and scaled to cover the stage.
// `color` tints the main surface (wall / water / sky), `color2` the accents.
const GW = 80;
const GH = 50;

type R = [
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  opacity?: number,
];

function bedroom(c: string, c2: string): R[] {
  const wall = mix(c, '#fff6ea', 0.45);
  const wallD = shade(wall, -0.18);
  const wood = '#c98b55';
  const woodD = '#a8693c';
  const r: R[] = [
    [0, 0, GW, 34, wall],
    // wallpaper stripes
    ...Array.from(
      { length: 10 },
      (_, i): R => [i * 8 + 3, 0, 2, 26, wallD, 0.35],
    ),
    [0, 26, GW, 8, shade(wall, -0.08)], // wainscot
    [0, 26, GW, 1, '#ffffff', 0.5],
    [0, 33, GW, 1, woodD],
    [0, 34, GW, 16, wood],
    ...Array.from(
      { length: 4 },
      (_, i): R => [0, 37 + i * 4, GW, 1, woodD, 0.55],
    ),
    ...Array.from(
      { length: 8 },
      (_, i): R => [
        (i * 13 + (i % 2) * 6) % GW,
        34 + (i % 4) * 4,
        1,
        3,
        woodD,
        0.5,
      ],
    ),
    // window
    [8, 5, 18, 15, '#ffffff'],
    [9, 6, 16, 13, '#a9e4ff'],
    [9, 14, 16, 5, '#d8f3ff'],
    [12, 8, 4, 2, '#ffffff'],
    [18, 10, 5, 2, '#ffffff'],
    [16, 6, 2, 13, '#ffffff'],
    [9, 12, 16, 1, '#ffffff'],
    [5, 4, 4, 19, c2],
    [25, 4, 4, 19, c2],
    [5, 4, 24, 2, shade(c2, -0.3)],
    [7, 20, 20, 2, '#e9d3b5'],
    // frame
    [56, 7, 12, 9, '#7a5233'],
    [57, 8, 10, 7, mix(c2, '#fff', 0.5)],
    [59, 11, 3, 3, shade(c2, -0.2)],
    [62, 10, 3, 4, c],
    // shelf + plant
    [50, 20, 24, 2, '#8a5a36'],
    [52, 16, 3, 4, '#e86b5a'],
    [55, 15, 2, 5, '#5fb8ff'],
    [57, 17, 3, 3, '#ffd166'],
    [66, 15, 4, 5, '#d98c5f'],
    [64, 11, 3, 4, '#4cb36b'],
    [68, 10, 3, 5, '#3f9e5c'],
    [66, 9, 2, 5, '#5fcf7d'],
    // bed corner
    [66, 27, 14, 9, '#f6f1e8'],
    [66, 27, 14, 3, shade(c2, 0.2)],
    [64, 25, 3, 13, '#8a5a36'],
    [66, 30, 14, 6, c2],
    [66, 33, 14, 3, shade(c2, -0.25)],
    // rug
    [22, 41, 36, 6, shade(c2, -0.1)],
    [24, 42, 32, 4, mix(c2, '#ffffff', 0.35)],
    [26, 43, 28, 2, shade(c2, -0.1), 0.7],
  ];
  return r;
}

function library(c: string, c2: string): R[] {
  const wall = mix(c, '#6b3f2a', 0.55);
  const shelf = '#5a3420';
  const r: R[] = [
    [0, 0, GW, 36, wall],
    [0, 36, GW, 14, '#8c5634'],
    ...Array.from(
      { length: 4 },
      (_, i): R => [0, 38 + i * 3, GW, 1, '#6e3f25', 0.6],
    ),
    // arched windows
    ...[30, 44].flatMap((x): R[] => [
      [x, 6, 8, 18, '#ffe7b3'],
      [x + 1, 4, 6, 2, '#ffe7b3'],
      [x + 2, 3, 4, 1, '#ffe7b3'],
      [x + 3, 6, 2, 18, '#c79a5c', 0.6],
      [x, 14, 8, 1, '#c79a5c', 0.6],
    ]),
    [26, 26, 30, 2, '#ffe7b3', 0.25], // light on wall
  ];
  const rnd = seededRandom('library');
  const books = [
    '#c0392b',
    '#2f6fd6',
    '#e7a52b',
    '#3fbf6f',
    c2,
    '#8e44d8',
    '#f4efe6',
    shade(c2, -0.3),
  ];
  for (const sx of [0, 58]) {
    r.push([sx, 2, 22, 34, shelf]);
    for (let row = 0; row < 5; row++) {
      const y = 4 + row * 6.5;
      let x = sx + 1.5;
      while (x < sx + 20) {
        const w = 1 + Math.floor(rnd() * 2);
        const h = 4 + Math.floor(rnd() * 2);
        r.push([x, y + (5 - h), w, h, books[Math.floor(rnd() * books.length)]]);
        x += w + (rnd() > 0.85 ? 1 : 0);
      }
      r.push([sx, y + 5, 22, 1.5, '#3d2213']);
    }
  }
  // desk lamp glow
  r.push([24, 34, 32, 2, '#3d2213', 0.35]);
  return r;
}

function space(c: string, c2: string): R[] {
  const sky = mix(c, '#0b0630', 0.75);
  const r: R[] = [
    [0, 0, GW, GH, sky],
    [0, 22, GW, 28, mix(sky, c, 0.25)],
    [0, 34, GW, 16, mix(sky, c, 0.4)],
  ];
  const rnd = seededRandom('stars');
  for (let i = 0; i < 70; i++) {
    const big = rnd() > 0.88;
    r.push([
      Math.floor(rnd() * GW),
      Math.floor(rnd() * 38),
      big ? 1 : 0.5,
      big ? 1 : 0.5,
      '#ffffff',
      0.4 + rnd() * 0.6,
    ]);
  }
  // ringed planet
  r.push(
    [58, 8, 12, 10, c2],
    [57, 10, 14, 6, c2],
    [59, 7, 10, 1, c2],
    [59, 18, 10, 1, shade(c2, -0.3)],
    [58, 14, 12, 3, shade(c2, -0.25)],
    [60, 9, 3, 2, mix(c2, '#fff', 0.5)],
    [52, 13, 24, 1, '#ffe7b3'],
    [54, 12, 2, 1, '#ffe7b3'],
    [72, 14, 2, 1, '#ffe7b3'],
  );
  // moon
  r.push(
    [10, 6, 7, 7, '#f4efe6'],
    [9, 7, 9, 5, '#f4efe6'],
    [12, 8, 2, 2, '#d6cfc2'],
    [14, 11, 2, 1, '#d6cfc2'],
  );
  // moon-rock floor
  r.push([0, 38, GW, 12, '#4b4a68'], [0, 38, GW, 1, '#6f6e93']);
  for (let i = 0; i < 9; i++)
    r.push([i * 9 + 2, 41 + (i % 3) * 3, 4, 1.5, '#3a3955']);
  return r;
}

function reef(c: string, c2: string): R[] {
  const water = mix(c, '#0a4f80', 0.35);
  const r: R[] = [
    [0, 0, GW, GH, water],
    [0, 0, GW, 10, shade(water, 0.35)],
    [0, 10, GW, 10, shade(water, 0.15)],
    [0, 30, GW, 20, shade(water, -0.25)],
    // light rays
    [10, 0, 4, 34, '#ffffff', 0.08],
    [26, 0, 6, 30, '#ffffff', 0.07],
    [52, 0, 5, 32, '#ffffff', 0.08],
    // sand
    [0, 38, GW, 12, '#f1d29c'],
    [0, 38, GW, 1, '#fbe6bd'],
    ...Array.from(
      { length: 10 },
      (_, i): R => [i * 8 + 3, 41 + (i % 3) * 2, 2, 1, '#d9b47a'],
    ),
  ];
  // coral clusters
  const coral = (x: number, color: string) => {
    r.push(
      [x, 30, 2, 8, color],
      [x - 3, 33, 2, 5, color],
      [x + 3, 32, 2, 6, color],
      [x - 3, 36, 8, 2, color],
      [x, 29, 2, 1, shade(color, 0.4)],
      [x + 3, 31, 2, 1, shade(color, 0.4)],
    );
  };
  coral(8, c2);
  coral(70, shade(c2, -0.2));
  coral(62, '#ffb347');
  // seaweed
  for (const x of [18, 20, 74]) {
    for (let y = 26; y < 38; y += 2)
      r.push([x + ((y / 2) % 2), y, 1, 2, '#2fae6e']);
  }
  // fish
  const fish = (x: number, y: number, color: string) =>
    r.push(
      [x, y, 4, 2, color],
      [x + 4, y - 0.5, 1.5, 3, shade(color, -0.2)],
      [x + 0.5, y + 0.5, 0.6, 0.6, '#1a1022'],
    );
  fish(56, 12, '#ffb347');
  fish(14, 20, c2);
  fish(66, 22, '#ffd166');
  // bubbles
  for (const [x, y] of [
    [30, 8],
    [31, 4],
    [48, 16],
    [47, 11],
  ]) {
    r.push([x, y, 1.2, 1.2, '#ffffff', 0.6]);
  }
  return r;
}

const SCENES: Record<RoomTheme, (c: string, c2: string) => R[]> = {
  bedroom,
  library,
  space,
  reef,
};

/** Background of the character's corner: solid, gradient or a themed room. */
export const RoomBackdrop = memo(function RoomBackdrop({
  room,
  className,
}: {
  room: RoomStyle;
  className?: string;
}) {
  const rects = useMemo(
    () =>
      room.mode === 'theme'
        ? SCENES[room.theme](room.color, room.color2)
        : null,
    [room.mode, room.theme, room.color, room.color2],
  );
  if (!rects) {
    const bg =
      room.mode === 'gradient'
        ? `linear-gradient(160deg, ${room.color} 0%, ${room.color2} 100%)`
        : room.color;
    return (
      <div
        className={`absolute inset-0 ${className ?? ''}`}
        style={{ background: bg }}
        aria-hidden
      >
        {/* soft pixel dots + floor so a flat color still feels like a place */}
        <div
          className="absolute inset-0 opacity-[0.13]"
          style={{
            backgroundImage: 'radial-gradient(#fff 1.2px, transparent 1.3px)',
            backgroundSize: '18px 18px',
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-[26%]"
          style={{
            background: `linear-gradient(to top, ${shade(room.mode === 'gradient' ? room.color2 : room.color, -0.35)}aa, transparent)`,
          }}
        />
      </div>
    );
  }
  return (
    <svg
      className={`absolute inset-0 size-full ${className ?? ''}`}
      viewBox={`0 0 ${GW} ${GH}`}
      preserveAspectRatio="xMidYMax slice"
      shapeRendering="crispEdges"
      aria-hidden
    >
      {rects.map(([x, y, w, h, fill, opacity], i) => (
        <rect
          // biome-ignore lint/suspicious/noArrayIndexKey: static scene, order never changes
          key={i}
          x={x}
          y={y}
          width={w}
          height={h}
          fill={fill}
          opacity={opacity}
        />
      ))}
    </svg>
  );
});
