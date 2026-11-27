// Draws an AvatarLook onto a 32×40 pixel grid. Pure – the same function
// feeds the React <PixelAvatar/>, the creator thumbnails and unit tests.
//
// Layout (rows): 0–4 hats/ears · 5–22 head · 23–31 torso · 31–36 legs/shoes
import { mix, shade } from '../color';
import type { AvatarLook, EyeStyle, FaceShape, MouthStyle } from '../types';
import { dxOf, H, PixelCanvas, W } from './pixels';

const HEAD_TOP = 5;
/** Half-widths per head row (rows 5…22) for each face shape. */
const HEAD_SHAPES: Record<FaceShape, number[]> = {
  round: [4, 6, 7, 8, 8, 9, 9, 9, 9, 9, 9, 9, 9, 8, 8, 7, 6, 4],
  soft: [5, 6, 7, 8, 8, 8, 9, 9, 9, 9, 9, 9, 9, 9, 8, 7, 6, 4],
  oval: [4, 5, 6, 7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 7, 7, 6, 4],
  heart: [5, 7, 8, 9, 9, 9, 9, 9, 9, 9, 9, 8, 8, 7, 6, 5, 4, 2],
  square: [6, 7, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 7, 5],
  chubby: [4, 6, 7, 8, 8, 9, 9, 9, 9, 10, 10, 10, 10, 10, 9, 8, 7, 5],
};

export interface Head {
  hw: (y: number) => number;
  inHead: (x: number, y: number) => boolean;
  bottom: number;
}

function makeHead(face: FaceShape): Head {
  const rows = HEAD_SHAPES[face] ?? HEAD_SHAPES.round;
  const hw = (y: number) => {
    const i = y - HEAD_TOP;
    return i >= 0 && i < rows.length ? rows[i] : 0;
  };
  return {
    hw,
    inHead: (x, y) => dxOf(x) < hw(y),
    bottom: HEAD_TOP + rows.length - 1,
  };
}

interface Ramp {
  base: string;
  dark: string;
  darker: string;
  light: string;
}
const ramp = (c: string): Ramp => ({
  base: c,
  dark: shade(c, -0.45),
  darker: shade(c, -0.85),
  light: shade(c, 0.55),
});

/* ------------------------------------------------------------------ body */

function torsoHw(y: number) {
  if (y === 23) return 4;
  if (y >= 24 && y <= 31) return 5;
  return 0;
}
const inTorso = (x: number, y: number) => dxOf(x) < torsoHw(y);
const inArm = (x: number, y: number) => {
  const d = dxOf(x);
  return y >= 24 && y <= 30 && (d === 5 || d === 6) && !(y === 24 && d === 6);
};
const inLeg = (x: number, y: number) => {
  const d = dxOf(x);
  return y >= 32 && y <= 35 && d >= 1 && d <= 3;
};
const inShoe = (x: number, y: number) => {
  const d = dxOf(x);
  return (y === 35 && d >= 1 && d <= 3) || (y === 36 && d >= 1 && d <= 4);
};

interface OutfitColors {
  c: Ramp;
  skin: Ramp;
}

type OutfitPainter = (cv: PixelCanvas, k: OutfitColors) => void;

/** Fills body regions with a color function; arms end in hands (skin). */
function paintBody(
  cv: PixelCanvas,
  k: OutfitColors,
  f: {
    torso: (x: number, y: number) => string;
    sleeve?: (x: number, y: number) => string | null; // null = skin
    legs?: (x: number, y: number) => string | null;
    shoes?: (x: number, y: number) => string;
    hips?: (x: number, y: number) => string;
  },
) {
  for (let y = 22; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (inTorso(x, y)) cv.set(x, y, f.torso(x, y), 'body');
      else if (inArm(x, y)) {
        const handRow = y >= 29;
        const s = handRow ? null : f.sleeve ? f.sleeve(x, y) : f.torso(x, y);
        // shade the outer arm column slightly
        const skin = dxOf(x) === 6 ? k.skin.base : shade(k.skin.base, -0.12);
        cv.set(x, y, s ?? skin, s ? 'body' : 'skin');
      } else if (y === 31 && dxOf(x) < 5 && f.hips)
        cv.set(x, y, f.hips(x, y), 'body');
      else if (inShoe(x, y))
        cv.set(x, y, f.shoes ? f.shoes(x, y) : '#3b2f3a', 'body');
      else if (inLeg(x, y)) {
        const c = f.legs ? f.legs(x, y) : null;
        cv.set(
          x,
          y,
          c ?? (dxOf(x) === 3 ? shade(k.skin.base, -0.15) : k.skin.base),
          c ? 'body' : 'skin',
        );
      }
    }
  }
  // neck
  cv.symSpan(0, 1, 22, k.skin.dark, 'skin');
}

const denim = ramp('#4a6fa5');

const OUTFIT_PAINTERS: Record<string, OutfitPainter> = {
  wetsuit(cv, k) {
    const stripe = '#2ed3c6';
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23 && d >= 2) return k.c.dark;
        if (y === 26) return stripe;
        if (d === 0 && y >= 24 && y <= 29) return k.c.light; // zipper
        return d === 4 ? k.c.dark : k.c.base;
      },
      sleeve: (_x, y) => (y === 26 ? stripe : k.c.base),
      hips: () => k.c.dark,
      legs: (x, y) => (y === 33 && dxOf(x) === 3 ? stripe : k.c.base),
      shoes: (x, y) => (y === 36 ? '#1b8c86' : stripe),
    });
    // flippers
    cv.symSpan(1, 5, 37, '#1b8c86', 'body');
  },
  hoodie(cv, k) {
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23) return k.c.dark;
        if (d === 1 && (y === 24 || y === 25)) return '#f6f1e8'; // strings
        if (y >= 28 && y <= 30 && d <= 3)
          return y === 28 ? k.c.dark : shade(k.c.base, -0.2);
        if (y === 31) return k.c.dark;
        return d === 4 ? shade(k.c.base, -0.25) : k.c.base;
      },
      legs: (x) => (dxOf(x) === 3 ? '#3a3f58' : '#4b5172'),
      shoes: (_x, y) => (y === 36 ? '#d7d2cc' : '#ffffff'),
    });
    // hood bunched behind the neck
    cv.symSpan(2, 5, 22, k.c.dark, 'body');
  },
  tee(cv, k) {
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23 && d <= 1) return k.skin.base;
        if (y >= 30) return denim.dark;
        if (d === 4) return shade(k.c.base, -0.25);
        return k.c.base;
      },
      sleeve: (_x, y) => (y <= 25 ? k.c.base : null),
      hips: (x) => (dxOf(x) === 0 ? denim.dark : denim.base),
      legs: (x) => (dxOf(x) === 3 ? denim.dark : denim.base),
      shoes: (_x, y) => (y === 36 ? '#e44d5f' : '#ffffff'),
    });
  },
  sailor(cv, k) {
    const white = '#f7f4ee';
    const red = '#e0384f';
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y <= 25 && d >= 4 - (y - 23)) return k.c.base; // big collar
        if (y === 24 && d <= 1) return k.c.base;
        if ((y === 25 || y === 26) && d <= 1) return red; // bow
        if (y === 27 && d === 1) return shade(red, -0.4);
        if (y >= 30) return d % 2 === 0 ? k.c.base : k.c.dark; // pleated skirt
        return d === 4 ? '#dcd6cc' : white;
      },
      sleeve: (_x, y) => (y === 28 ? k.c.base : white),
      hips: (x) => (dxOf(x) % 2 === 0 ? k.c.base : k.c.dark),
      shoes: (_x, y) => (y === 36 ? '#2a2230' : '#3d3346'),
    });
    // skirt flare
    for (const y of [31, 32]) {
      cv.sym(5, y, k.c.dark, 'body');
      cv.sym(4, y, k.c.base, 'body');
    }
    cv.symSpan(1, 3, 34, '#f7f4ee', 'body'); // socks
  },
  overalls(cv, k) {
    const shirt = '#f6efe2';
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y >= 26) {
          if (y === 27 && d === 2) return '#ffd166'; // buttons
          if (y === 28 && d <= 1) return k.c.dark; // bib pocket
          return d === 4 ? k.c.dark : k.c.base;
        }
        if (d === 2 || d === 3) return k.c.base; // straps
        return y === 23 ? '#e6dccb' : shirt;
      },
      sleeve: (x, y) => (y <= 26 ? (dxOf(x) === 6 ? shirt : '#e6dccb') : null),
      hips: () => k.c.dark,
      legs: (x) => (dxOf(x) === 3 ? k.c.dark : k.c.base),
      shoes: (_x, y) => (y === 36 ? '#5a3a24' : '#7a4f30'),
    });
  },
  sweater(cv, k) {
    const knit = '#f4ecdc';
    const knitD = '#ddd1bb';
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23) return knitD;
        if (y === 27 || y === 28) {
          // snowflake band
          return (d + y) % 3 === 0 ? '#ffffff' : k.c.base;
        }
        if (y === 31) return d % 2 ? knitD : knit;
        return (x + y) % 4 === 0 ? knitD : knit;
      },
      sleeve: (x, y) => (y === 28 ? knitD : (x + y) % 4 === 0 ? knitD : knit),
      legs: (x) => (dxOf(x) === 3 ? '#4d5b7c' : '#5e6d92'),
      shoes: (_x, y) => (y === 36 ? '#b98a5a' : '#d8b07c'),
    });
  },
  pajamas(cv, k) {
    const star = '#ffe27a';
    const pj = (x: number, y: number) => {
      if ((x * 7 + y * 3) % 11 === 0) return star;
      return dxOf(x) === 4 ? k.c.dark : k.c.base;
    };
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23 && d >= 2) return k.c.light;
        if (d === 0 && y >= 24 && y <= 30 && y % 2 === 0) return k.c.light;
        return pj(x, y);
      },
      legs: (x, y) => pj(x, y),
      hips: (x, y) => pj(x, y),
      shoes: (_x, y) => (y === 36 ? '#f2a7c3' : '#ffd0e1'),
    });
  },
  dress(cv, k) {
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23 && d <= 2) return '#ffffff';
        if (y === 27) return k.c.dark; // waist
        if (y >= 28 && (d + y) % 5 === 0) return k.c.light; // dots
        return d === 4 ? k.c.dark : k.c.base;
      },
      sleeve: (_x, y) => (y <= 25 ? k.c.light : null),
      hips: (x) => (dxOf(x) === 4 ? k.c.dark : k.c.base),
      shoes: (_x, y) => (y === 36 ? '#a12a3d' : '#d43c55'),
    });
    for (let y = 29; y <= 33; y++) {
      const flare = 5 + Math.min(2, Math.floor((y - 29) / 2));
      for (let d = 0; d <= flare; d++) {
        const c =
          d === flare ? k.c.dark : (d + y) % 5 === 0 ? k.c.light : k.c.base;
        cv.sym(d, y, c, 'body');
      }
    }
    cv.symSpan(0, 7, 33, k.c.dark, 'body');
  },
  puffer(cv, k) {
    const fur = '#fbf6ee';
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y % 2 === 1 && y > 23) return k.c.dark; // quilting seams
        if (d === 0 && y > 23) return k.c.dark;
        return d >= 4 ? shade(k.c.base, -0.2) : k.c.light;
      },
      sleeve: (_x, y) => (y % 2 === 1 ? k.c.dark : k.c.base),
      legs: (x) => (dxOf(x) === 3 ? '#2f2b3a' : '#3d3849'),
      shoes: (_x, y) => (y === 36 ? '#5a4636' : '#7d6350'),
      hips: () => k.c.dark,
    });
    // puffy shoulders
    cv.sym(5, 24, k.c.base, 'body');
    // fluffy fur collar
    cv.symSpan(0, 5, 23, fur, 'body');
    cv.symSpan(2, 5, 22, fur, 'body');
    cv.sym(5, 24, '#ece3d6', 'body');
    cv.sym(3, 21, fur, 'body');
  },
  yukata(cv, k) {
    const obi = shade(k.c.base, -0.6);
    const inner = '#fff6ea';
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 28 || y === 29) return y === 28 ? '#f2c14e' : obi;
        if (y < 28 && x >= 16 && d <= 26 - y && d >= 24 - y) return inner; // crossed collar
        if (y < 28 && x < 16 && d === 27 - y) return inner;
        if ((x + 2 * y) % 7 === 0) return k.c.light; // pattern
        return d === 4 ? k.c.dark : k.c.base;
      },
      sleeve: (x, y) => ((x + 2 * y) % 7 === 0 ? k.c.light : k.c.base),
      hips: () => k.c.base,
      legs: (x, y) =>
        y <= 34
          ? (x + 2 * y) % 7 === 0
            ? k.c.light
            : dxOf(x) === 3
              ? k.c.dark
              : k.c.base
          : null,
      shoes: (_x, y) => (y === 36 ? '#6b4a2e' : '#e9d9c2'),
    });
    // wide sleeves
    for (let y = 25; y <= 28; y++)
      cv.sym(7, y, y === 28 ? k.c.dark : k.c.base, 'body');
    // robe closes between the legs
    cv.symSpan(0, 3, 32, k.c.base, 'body');
    cv.symSpan(0, 3, 33, k.c.base, 'body');
    cv.symSpan(0, 3, 34, k.c.dark, 'body');
  },
  astronaut(cv, k) {
    const suit = '#f3f5fa';
    const suitD = '#c9cfdc';
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23) return suitD;
        if (y >= 25 && y <= 28 && d <= 2) {
          if (y === 25) return k.c.base;
          if (y === 26 && x === 14) return '#ff5d73';
          if (y === 26 && x === 16) return '#2ed3c6';
          if (y === 27 && x === 17) return '#ffd166';
          return '#d7dce8';
        }
        if (y === 30) return k.c.base; // belt
        return d === 4 ? suitD : suit;
      },
      sleeve: (_x, y) => (y === 27 ? k.c.base : suit),
      hips: () => suitD,
      legs: (x) => (dxOf(x) === 3 ? suitD : suit),
      shoes: (_x, y) => (y === 36 ? '#6d7486' : '#9aa1b3'),
    });
    // gloves
    cv.symSpan(5, 6, 29, suitD, 'body');
    cv.symSpan(5, 6, 30, suitD, 'body');
    // collar ring
    cv.symSpan(0, 4, 23, '#9aa1b3', 'body');
  },
  box(cv, k) {
    // A cardboard box, like the one Valko sits in. Hands rest on the rim.
    const card = k.c;
    paintBody(cv, k, {
      torso: () => k.c.base,
      legs: () => k.c.base,
    });
    for (let y = 26; y <= 37; y++) {
      for (let d = 0; d <= 8; d++) {
        let c = d === 8 ? card.dark : card.base;
        if (y === 26) c = card.darker; // inner rim shadow
        if (y === 27) c = card.light;
        if (d >= 6 && d <= 7 && y > 27) c = shade(card.base, -0.18);
        if (y === 37) c = card.dark;
        if (d === 0 && y >= 28 && y <= 31) c = '#e8d3a6'; // tape
        cv.sym(d, y, c, 'box');
      }
    }
    // open flaps
    cv.sprite(
      3,
      23,
      ['..##', '.##.', '##..'],
      { '#': card.light },
      { tag: 'box' },
    );
    cv.sprite(
      25,
      23,
      ['##..', '.##.', '..##'],
      { '#': card.light },
      { tag: 'box' },
    );
    cv.sym(8, 26, card.dark, 'box');
    // little paws on the rim
    for (const x of [11, 12, 19, 20]) cv.set(x, 27, k.skin.base, 'skin');
    for (const x of [11, 12, 19, 20]) cv.set(x, 26, k.skin.light, 'skin');
    // a printed fragile heart
    cv.sprite(
      18,
      31,
      ['#.#', '###', '.#.'],
      { '#': '#e0566e' },
      { tag: 'box' },
    );
  },
};

/* ------------------------------------------------------------------ hair */

interface HairSpec {
  /** Bottom row of hair inside the head for column x. */
  fringe: (x: number) => number;
  /** Bottom row of hair just outside the head outline (side locks). */
  side: number;
  /** Width (dx) of locks that cover the outer face columns, and how low. */
  frame?: { inset: number; to: number };
  /** Back hair behind head/body: bottom row and extra half-width. */
  back?: { to: number; extra: number };
  /** Extra puff around the cap (afro = 2). */
  volume?: number;
  /** Additional pixels: [x, y, 'b'ase/'d'ark/'l'ight/'a'ccent, layer]. */
  extra?: (
    put: (x: number, y: number, tone?: Tone, layer?: 'back' | 'front') => void,
    head: Head,
  ) => void;
  /** Skin above this row on the sides is "shaved" (mohawk). */
  shaved?: boolean;
}
type Tone = 'b' | 'd' | 'l' | 'a' | 'dd';

const jag = (pattern: number[]) => (x: number) => pattern[x % pattern.length];

const HAIR: Record<string, HairSpec> = {
  messy: {
    fringe: (x) =>
      [11, 12, 13, 11, 12, 10, 13, 12, 11, 13, 12, 10, 12, 13, 11, 12][x % 16],
    side: 18,
    frame: { inset: 1, to: 17 },
    back: { to: 21, extra: 1 },
    extra: (put) => {
      // ahoge + side flicks, like Valko's mop
      put(17, 3);
      put(18, 2);
      put(19, 2, 'l');
      put(20, 3);
      put(6, 16, 'd');
      put(5, 17, 'd');
      put(25, 16, 'd');
      put(26, 17, 'd');
      put(13, 4, 'b');
      put(12, 3, 'b');
    },
  },
  bob: {
    fringe: () => 11,
    side: 20,
    frame: { inset: 2, to: 19 },
    back: { to: 21, extra: 1 },
  },
  long: {
    fringe: (x) => {
      const d = dxOf(x);
      return d === 0 ? 7 : x < 16 ? 9 + Math.min(d, 3) : 9 + Math.min(d, 3);
    },
    side: 26,
    frame: { inset: 2, to: 22 },
    back: { to: 30, extra: 1 },
  },
  twintails: {
    fringe: jag([11, 11, 12, 11]),
    side: 16,
    frame: { inset: 1, to: 15 },
    back: { to: 17, extra: 1 },
    extra: (put) => {
      for (let y = 8; y <= 27; y++) {
        const w = y < 11 ? 2 : y < 22 ? 3 : y < 26 ? 2 : 1;
        for (let i = 0; i < w; i++) {
          const tone: Tone = i === w - 1 ? 'd' : y % 5 === 0 ? 'l' : 'b';
          put(4 - i + (y > 21 ? 1 : 0), y, tone, 'back');
          put(27 + i - (y > 21 ? 1 : 0), y, tone, 'back');
        }
      }
      for (const y of [9, 10]) {
        put(6, y, 'a', 'front');
        put(25, y, 'a', 'front');
      }
    },
  },
  bun: {
    fringe: (x) => (x < 16 ? 10 + Math.max(0, 3 - dxOf(x)) : 10),
    side: 15,
    frame: { inset: 1, to: 14 },
    extra: (put) => {
      for (let y = 0; y <= 4; y++) {
        const hw = y === 0 || y === 4 ? 2 : 3;
        for (let d = 0; d < hw; d++) {
          const tone: Tone = y === 1 && d === 1 ? 'l' : y === 4 ? 'd' : 'b';
          put(15 - d, y, tone);
          put(16 + d, y, tone);
        }
      }
      put(13, 4, 'a');
      put(18, 4, 'a');
    },
  },
  ponytail: {
    fringe: (x) =>
      x < 16 ? 12 - Math.floor(dxOf(x) / 3) : 9 + Math.floor(dxOf(x) / 3),
    side: 15,
    frame: { inset: 1, to: 14 },
    extra: (put) => {
      const tail = [
        [25, 7],
        [26, 7],
        [26, 8],
        [27, 8],
        [27, 9],
        [28, 9],
        [27, 10],
        [28, 10],
        [27, 11],
        [28, 11],
        [28, 12],
        [27, 12],
        [28, 13],
        [27, 13],
        [28, 14],
        [28, 15],
        [27, 16],
        [28, 16],
        [27, 17],
        [27, 18],
        [26, 19],
      ];
      tail.forEach(([x, y], i) =>
        put(x, y, i % 4 === 0 ? 'l' : x === 28 ? 'd' : 'b', 'back'),
      );
      put(25, 8, 'a', 'front');
      put(25, 9, 'a', 'front');
    },
  },
  pixie: {
    fringe: (x) =>
      x < 16
        ? 10 + Math.min(3, Math.floor((16 - x) / 2))
        : 10 - Math.min(2, Math.floor(dxOf(x) / 3)),
    side: 13,
    frame: { inset: 1, to: 12 },
  },
  spiky: {
    fringe: jag([12, 10, 11, 13, 10, 12, 11, 13]),
    side: 14,
    frame: { inset: 1, to: 13 },
    extra: (put) => {
      // triangular spikes rooted in the cap
      const tips: [number, number][] = [
        [8, 1],
        [12, 0],
        [16, -1],
        [20, 0],
        [24, 2],
      ];
      for (const [tx, ty] of tips) {
        for (let y = Math.max(0, ty); y <= 5; y++) {
          const w = Math.floor((y - ty) / 2);
          for (let x = tx - w; x <= tx + w; x++)
            put(
              x,
              y,
              x === tx - w && y > ty + 1 ? 'l' : x === tx + w ? 'd' : 'b',
            );
        }
      }
    },
  },
  afro: {
    fringe: jag([9, 10, 9, 10]),
    side: 15,
    frame: { inset: 1, to: 14 },
    volume: 2,
    back: { to: 17, extra: 3 },
  },
  sidepart: {
    fringe: (x) =>
      x < 16
        ? 8 + Math.min(4, Math.floor((16 - x) / 2))
        : 9 + Math.min(4, Math.floor((x - 15) / 2)),
    side: 16,
    frame: { inset: 1, to: 15 },
    extra: (put) => {
      put(14, 4, 'l');
      put(15, 4, 'b');
      put(22, 13, 'd');
      put(23, 14, 'd');
    },
  },
  mohawk: {
    fringe: (x) => (dxOf(x) <= 1 ? 8 : 4),
    side: 4,
    shaved: true,
    extra: (put) => {
      for (let y = 0; y <= 6; y++) {
        for (const x of [14, 15, 16, 17]) {
          if (y < 2 && (x === 14 || x === 17)) continue;
          put(x, y, x === 17 ? 'd' : y < 2 ? 'l' : 'b');
        }
      }
    },
  },
  buzz: {
    fringe: () => 8,
    side: 11,
    frame: { inset: 1, to: 10 },
  },
  braids: {
    fringe: (x) => {
      const d = dxOf(x);
      return d === 0 ? 7 : 10 + Math.min(d, 2);
    },
    side: 18,
    frame: { inset: 1, to: 16 },
    back: { to: 20, extra: 1 },
    extra: (put) => {
      for (let y = 19; y <= 31; y++) {
        const tone: Tone = y % 2 ? 'b' : 'd';
        put(7, y, tone, 'front');
        put(8, y, y % 2 ? 'd' : 'l', 'front');
        put(23, y, y % 2 ? 'd' : 'l', 'front');
        put(24, y, tone, 'front');
      }
      for (const x of [7, 8, 23, 24]) put(x, 32, 'a', 'front');
    },
  },
};

function drawHair(
  layer: 'back' | 'front',
  cv: PixelCanvas,
  look: AvatarLook,
  head: Head,
) {
  const spec = HAIR[look.hair] ?? HAIR.messy;
  const r = ramp(look.hairColor);
  const accent = shade(look.outfitColor, 0.2);
  const toneColor = (t: Tone) =>
    t === 'd'
      ? r.dark
      : t === 'dd'
        ? r.darker
        : t === 'l'
          ? r.light
          : t === 'a'
            ? accent
            : r.base;
  const mask = new Set<number>();
  const put = (x: number, y: number) => {
    if (x >= 0 && x < W && y >= 0 && y < H) mask.add(y * W + x);
  };

  const vol = spec.volume ?? 0;
  if (layer === 'back') {
    if (spec.back) {
      const maxHw = Math.max(
        ...Array.from({ length: 18 }, (_, i) => head.hw(HEAD_TOP + i)),
      );
      for (let y = HEAD_TOP; y <= spec.back.to; y++) {
        const taper = y > spec.back.to - 2 ? 1 : 0;
        const hw =
          (y < 22 ? Math.max(head.hw(y), maxHw - 1) : maxHw) +
          spec.back.extra -
          taper;
        for (let d = 0; d < hw; d++) {
          put(15 - d, y);
          put(16 + d, y);
        }
      }
    }
    if (vol) {
      // big cloud: dilate the upper head by `vol` with a scalloped edge
      for (let y = HEAD_TOP - vol; y <= 15; y++) {
        for (let x = 0; x < W; x++) {
          for (let k = 1; k <= vol; k++) {
            const near =
              head.inHead(x, y + k) ||
              head.inHead(x - k, y) ||
              head.inHead(x + k, y) ||
              head.inHead(x, y);
            const scallop = (x + y) % 3 === 0 && k === vol;
            if (near && !scallop) put(x, y);
          }
        }
      }
    }
  } else {
    for (let y = 0; y < 24; y++) {
      for (let x = 0; x < W; x++) {
        const inside = head.inHead(x, y);
        const d = dxOf(x);
        if (inside) {
          const frame =
            spec.frame &&
            d >= head.hw(y) - spec.frame.inset &&
            y <= spec.frame.to;
          if (y <= spec.fringe(x) || frame) {
            if (spec.shaved && d > 1) continue;
            put(x, y);
          }
        } else {
          // 1px rim around the head (and the row above it)
          const rim =
            head.inHead(x - 1, y) ||
            head.inHead(x + 1, y) ||
            head.inHead(x, y + 1) ||
            (head.inHead(x, y + 1) === false && head.inHead(x - 1, y + 1)) ||
            head.inHead(x + 1, y + 1);
          if (rim && y <= spec.side && !spec.shaved) put(x, y);
        }
      }
    }
  }

  // paint with shading
  for (const i of mask) {
    const x = i % W;
    const y = Math.floor(i / W);
    let c = r.base;
    const below = mask.has(i + W);
    if (!below && layer === 'front' && head.inHead(x, y + 1)) c = r.darker;
    else if (!below) c = r.dark;
    else if (dxOf(x) >= (head.hw(y) || 9) - 1 && y > 10)
      c = shade(r.base, -0.25);
    // glossy arc on the upper-left
    if (
      layer === 'front' &&
      ((y === 7 && x >= 10 && x <= 12) || (y === 8 && (x === 9 || x === 13)))
    ) {
      c = r.light;
    }
    cv.set(x, y, c, 'hair');
  }
  // shaved scalp hint for the mohawk
  if (layer === 'front' && spec.shaved) {
    for (let y = HEAD_TOP; y <= 9; y++) {
      for (let x = 0; x < W; x++) {
        if (head.inHead(x, y) && dxOf(x) > 1) cv.tint(x, y, r.dark, 0.25);
      }
    }
  }
  spec.extra?.((x, y, tone = 'b', l = 'front') => {
    if (l === layer) cv.set(x, y, toneColor(tone), 'hair');
  }, head);
}

/* ------------------------------------------------------------------ face */

const EYE_SPRITES: Record<
  Exclude<EyeStyle, 'wink'> | 'closed',
  { y: number; rows: string[] }
> = {
  // columns 9…12 for the left eye; the right eye is mirrored
  sparkle: { y: 13, rows: ['.kkk', '.kwi', '.kiI', '.kII'] },
  dot: { y: 14, rows: ['..kw', '..kk', '..kk'] },
  round: { y: 13, rows: ['.kk.', 'kwik', 'kiIk', '.kk.'] },
  happy: { y: 14, rows: ['.kk.', 'k..k'] },
  sleepy: { y: 15, rows: ['kkkk', '.k..'] },
  cat: { y: 13, rows: ['.kkk', '.iki', '.iki', '.kkk'] },
  star: { y: 13, rows: ['..s.', '.sws', '..s.', '.s.s'] },
  determined: { y: 12, rows: ['kk..', '..kk', '..kw', '..kk'] },
  closed: { y: 15, rows: ['.kkk'] },
};

function drawEyes(
  cv: PixelCanvas,
  look: AvatarLook,
  mode: 'open' | 'closed' | 'happy',
) {
  const ink = mix(shade(look.eyeColor, -1), '#1a0f1f', 0.6);
  const pal = {
    k: ink,
    w: '#ffffff',
    i: look.eyeColor,
    I: shade(look.eyeColor, 0.5),
    s: '#ffd34d',
  };
  const pick = (side: 'L' | 'R') => {
    if (mode === 'closed') return EYE_SPRITES.closed;
    if (mode === 'happy') return EYE_SPRITES.happy;
    if (look.eyes === 'wink')
      return side === 'L' ? EYE_SPRITES.sparkle : EYE_SPRITES.happy;
    return EYE_SPRITES[look.eyes] ?? EYE_SPRITES.sparkle;
  };
  const left = pick('L');
  const right = pick('R');
  cv.sprite(9, left.y, left.rows, pal, { tag: 'eye' });
  cv.sprite(19, right.y, right.rows, pal, { mirror: true, tag: 'eye' });
}

const MOUTHS: Record<MouthStyle, { x: number; rows: string[] }> = {
  cat: { x: 13, rows: ['k.k.k', '.k.k.'] },
  smile: { x: 14, rows: ['k..k', '.kk.'] },
  open: { x: 14, rows: ['kkkk', 'krrk', '.kk.'] },
  grin: { x: 13, rows: ['kkkkk', 'kwwwk', '.kkk.'] },
  fang: { x: 14, rows: ['kkkk', '..w.'] },
  o: { x: 15, rows: ['kk', 'kk'] },
  tongue: { x: 14, rows: ['kkkk', '.kr.', '..r.'] },
  flat: { x: 14, rows: ['.kk.'] },
};

function drawFace(cv: PixelCanvas, look: AvatarLook, head: Head) {
  const skin = ramp(look.skin);
  // head fill + soft jaw shadow + ears
  for (let y = HEAD_TOP; y <= head.bottom; y++) {
    const hw = head.hw(y);
    for (let d = 0; d < hw; d++) {
      let c = skin.base;
      if (y >= head.bottom - 1 || (d === hw - 1 && y > 16))
        c = shade(look.skin, -0.18);
      if (y <= HEAD_TOP + 1 && d < hw - 2) c = skin.light;
      cv.sym(d, y, c, 'skin');
    }
  }
  for (const y of [15, 16]) {
    const d = head.hw(y);
    cv.sym(d, y, shade(look.skin, -0.12), 'skin');
  }
  // blush
  if (look.blush) {
    const blush = mix(look.skin, '#ff4f7a', 0.42);
    for (const x of [9, 10, 21, 22]) cv.set(x, 18, blush, 'skin');
    cv.set(10, 17, mix(look.skin, '#ff4f7a', 0.22), 'skin');
    cv.set(21, 17, mix(look.skin, '#ff4f7a', 0.22), 'skin');
  }
  const m = MOUTHS[look.mouth] ?? MOUTHS.cat;
  cv.sprite(m.x, 19, m.rows, {
    k: mix(shade(look.skin, -1), '#3a1220', 0.55),
    r: '#e8506a',
    w: '#ffffff',
  });
  // highlight on the cheek (chibi gloss)
  cv.set(23, 12, skin.light, 'skin');
}

/** Skin directly under the fringe gets a soft shadow – reads as depth. */
function shadowUnderHair(cv: PixelCanvas, look: AvatarLook) {
  const s = shade(look.skin, -0.28);
  for (let y = 1; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (cv.tagAt(x, y) === 'skin' && cv.tagAt(x, y - 1) === 'hair')
        cv.set(x, y, s, 'skin');
    }
  }
}

/* ------------------------------------------------------------- accessories */

type AccPainter = (cv: PixelCanvas, look: AvatarLook, head: Head) => void;

const ACC_BEHIND: Record<string, AccPainter> = {
  'cat-ears'(cv, look) {
    const r = ramp(look.hairColor);
    const pink = mix('#ff9fb8', look.skin, 0.25);
    const rows = ['#.....', '##....', '#p#...', '#pp#..', '#ppp#.', '##pp##'];
    cv.sprite(6, 1, rows, { '#': r.base, p: pink }, { tag: 'hair' });
    cv.sprite(
      20,
      1,
      rows,
      { '#': r.base, p: pink },
      { mirror: true, tag: 'hair' },
    );
    cv.set(6, 1, r.light, 'hair');
    cv.set(25, 1, r.light, 'hair');
  },
  scarf(cv) {
    const a = '#e0566e';
    const b = '#fff1e6';
    for (let d = 0; d <= 5; d++) {
      cv.sym(d, 22, d % 2 ? a : b, 'acc');
      cv.sym(d, 23, d % 2 ? b : a, 'acc');
    }
    for (let y = 24; y <= 29; y++) {
      cv.set(19, y, y % 2 ? a : b, 'acc');
      cv.set(20, y, y % 2 ? b : a, 'acc');
    }
    cv.set(19, 30, a, 'acc');
    cv.set(20, 30, b, 'acc');
  },
};

const ACC_FRONT: Record<string, AccPainter> = {
  snorkel(cv) {
    const frame = '#ff6f91';
    const glass = '#7fe7f5';
    for (let y = 12; y <= 17; y++) {
      for (let x = 8; x <= 23; x++) {
        const edge = y === 12 || y === 17 || x === 8 || x === 23;
        if (edge)
          cv.set(
            x,
            y,
            y === 17 && x > 13 && x < 18 ? shade(frame, -0.3) : frame,
            'acc',
          );
        else cv.tint(x, y, glass, 0.38);
      }
    }
    cv.set(10, 13, '#ffffff', 'acc');
    cv.set(11, 13, '#ffffff', 'acc');
    cv.set(21, 13, '#e9fdff', 'acc');
    // strap
    cv.set(7, 14, '#3b3550', 'acc');
    cv.set(24, 14, '#3b3550', 'acc');
    // snorkel tube on the right
    for (let y = 4; y <= 18; y++)
      cv.set(26, y, y < 6 ? '#ffb020' : '#2ed3c6', 'acc');
    cv.set(25, 18, '#2ed3c6', 'acc');
    cv.set(24, 19, '#1b8c86', 'acc');
    cv.set(27, 4, '#ffb020', 'acc');
  },
  glasses(cv) {
    const f = '#3a2a33';
    const ring = ['.ff.', 'f..f', 'f..f', '.ff.'];
    cv.sprite(9, 13, ring, { f }, { tag: 'acc' });
    cv.sprite(19, 13, ring, { f }, { tag: 'acc' });
    for (const x of [13, 14, 17, 18]) cv.set(x, 14, f, 'acc');
    cv.set(7, 14, f);
    cv.set(8, 14, f);
    cv.set(23, 14, f);
    cv.set(24, 14, f);
    cv.tint(10, 14, '#ffffff', 0.5);
    cv.tint(20, 14, '#ffffff', 0.5);
  },
  sunnies(cv) {
    const f = '#ff4f8b';
    const heart = ['ff.ff', 'fffff', '.fff.', '..f..'];
    cv.sprite(8, 13, heart, { f }, { tag: 'acc' });
    cv.sprite(19, 13, heart, { f }, { tag: 'acc' });
    cv.set(9, 13, '#ffd1e3');
    cv.set(20, 13, '#ffd1e3');
    for (const x of [13, 14, 15, 16, 17, 18]) cv.set(x, 14, '#c2185b', 'acc');
  },
  beanie(cv, _look, head) {
    const a = '#f2c94c';
    const ad = shade(a, -0.4);
    const band = '#fff3d6';
    for (let y = 3; y <= 10; y++) {
      for (let x = 0; x < W; x++) {
        const d = dxOf(x);
        const hw = Math.max(head.hw(y), head.hw(y + 1)) + 1;
        if (d < hw && (y > 3 || d < 5)) {
          let c = (x + y) % 3 === 0 ? ad : a;
          if (y >= 9) c = d % 2 ? band : '#efdcaa';
          cv.set(x, y, c, 'acc');
        }
      }
    }
    cv.sprite(
      14,
      0,
      ['.ww.', 'wwww', '.ww.'],
      { w: '#fff8ec' },
      { tag: 'acc' },
    );
  },
  headphones(cv, _look, head) {
    const band = '#3b3550';
    const cup = '#ff7a59';
    for (let x = 7; x <= 24; x++) {
      const d = dxOf(x);
      const y = d >= 8 ? 6 : d >= 6 ? 5 : 4;
      cv.set(x, y, band, 'acc');
    }
    for (let y = 6; y <= 12; y++) {
      const hw = head.hw(y) + 1;
      cv.sym(hw - 1, y, band, 'acc');
    }
    for (let y = 12; y <= 17; y++) {
      const hw = head.hw(15);
      cv.sym(hw, y, y === 12 || y === 17 ? shade(cup, -0.4) : cup, 'acc');
      cv.sym(hw + 1, y, shade(cup, -0.3), 'acc');
      cv.sym(hw - 1, y, '#3b3550', 'acc');
    }
  },
  flower(cv) {
    cv.sprite(
      5,
      7,
      ['.p.', 'pyp', '.p.'],
      { p: '#ff8fbf', y: '#ffd34d' },
      { tag: 'acc' },
    );
    cv.set(5, 7, '#ffd1e3');
    cv.set(8, 9, '#55c27a');
  },
  bow(cv) {
    cv.sprite(
      4,
      4,
      ['rr...rr', 'rRr.rRr', 'rrrkrrr', 'rr...rr'],
      { r: '#ff5d8f', R: '#ffc2d6', k: '#c2185b' },
      { tag: 'acc' },
    );
  },
  'star-pin'(cv) {
    cv.sprite(
      22,
      6,
      ['..y..', '.yyy.', 'yyYyy', '.y.y.'],
      { y: '#ffd34d', Y: '#fff3b0' },
      { tag: 'acc' },
    );
  },
  'party-hat'(cv) {
    const rows = [
      '....w....',
      '...pp....',
      '...ppy...',
      '..yppp...',
      '..pyypp..',
      '.ppppyy..',
      '.yypppppy',
    ];
    cv.sprite(
      12,
      -2 + 2,
      rows,
      { p: '#7c5cff', y: '#ffd34d', w: '#ffffff' },
      { tag: 'acc' },
    );
  },
  horns(cv) {
    const rows = ['..h', '.hh', 'hhH'];
    cv.sprite(9, 2, rows, { h: '#e0384f', H: '#ff8a9b' }, { tag: 'acc' });
    cv.sprite(
      20,
      2,
      rows,
      { h: '#e0384f', H: '#ff8a9b' },
      { mirror: true, tag: 'acc' },
    );
  },
  halo(cv) {
    const y = '#ffe27a';
    for (let x = 11; x <= 20; x++) {
      cv.set(x, 0, x === 11 || x === 20 ? null : y, 'acc');
      cv.set(x, 2, x === 11 || x === 20 ? null : shade(y, -0.3), 'acc');
    }
    cv.set(10, 1, y, 'acc');
    cv.set(21, 1, shade(y, -0.3), 'acc');
  },
  crown(cv) {
    const g = '#ffc93c';
    const gd = '#d18f1a';
    const rows = [
      'g..g..g',
      'g..g..g',
      'gg.g.gg',
      'ggggggg',
      'gRgBgRg',
      'ddddddd',
    ];
    cv.sprite(
      12,
      0,
      rows,
      { g, d: gd, R: '#ff4f6d', B: '#4fb3ff' },
      { tag: 'acc' },
    );
    cv.set(12, 0, '#fff3b0');
    cv.set(18, 0, '#fff3b0');
    // crowns need an even width: extend one column
    for (let y = 3; y <= 5; y++) cv.set(19, y, y === 5 ? gd : g, 'acc');
    cv.set(19, 1, g, 'acc');
    cv.set(19, 2, g, 'acc');
    cv.set(19, 0, '#fff3b0', 'acc');
  },
};

/* ------------------------------------------------------------------ main */

export type EyeMode = 'open' | 'closed' | 'happy';

export function renderLook(
  look: AvatarLook,
  eyeMode: EyeMode = 'open',
): PixelCanvas {
  const cv = new PixelCanvas();
  const head = makeHead(look.face);
  const skin = ramp(look.skin);

  drawHair('back', cv, look, head);
  if (look.items.includes('cat-ears')) ACC_BEHIND['cat-ears'](cv, look, head);

  const paint = OUTFIT_PAINTERS[look.outfit] ?? OUTFIT_PAINTERS.wetsuit;
  paint(cv, { c: ramp(look.outfitColor), skin });
  if (look.items.includes('scarf')) ACC_BEHIND.scarf(cv, look, head);

  drawFace(cv, look, head);
  drawEyes(cv, look, eyeMode);
  drawHair('front', cv, look, head);
  shadowUnderHair(cv, look);

  for (const key of look.items) ACC_FRONT[key]?.(cv, look, head);

  cv.outline();
  return cv;
}

/** Thumbnails crop to the head; full body otherwise. viewBox strings. */
export const VIEWBOX_FULL = `0 0 ${W} ${H - 1}`;
export const VIEWBOX_HEAD = '3 -1 26 25';

export { H as GRID_H, W as GRID_W };
