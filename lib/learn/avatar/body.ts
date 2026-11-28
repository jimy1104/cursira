// avatar-v2: the body below the head – tops, separate bottoms, shoes and
// outerwear, painted on a "regular" body and then reshaped per body build
// (slim · regular · athletic · muscular · chubby) by remapping columns, so
// every outfit fits every build without per-build art. Pure, no DOM.
//
// Design rows (before the height stretch and the final shift in render.ts):
// 22 neck · 23 shoulders · 24–31 torso (arms 24–30, hands 29–30) ·
// 32–34 legs · 35–36 shoes · 37 flippers / box bottom.
import { mix, shade } from '../color';
import type { BodyBuild } from '../types';
import { dxOf, H, type PixelCanvas, W } from './pixels';

export interface Ramp {
  base: string;
  dark: string;
  darker: string;
  light: string;
}
export const ramp = (c: string): Ramp => ({
  base: c,
  dark: shade(c, -0.45),
  darker: shade(c, -0.85),
  light: shade(c, 0.55),
});

/* ------------------------------------------------------- regular regions */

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

/* ------------------------------------------------------------- the kit */

type Px = (x: number, y: number) => string;
type PxOrSkin = (x: number, y: number) => string | null;

export interface BottomSpec {
  /** Torso rows below the top's hem (waistband / hips). */
  waist: (x: number, y: number, k: Kit) => string;
  /** Leg rows 32–34; null = bare skin. */
  leg: (x: number, y: number, k: Kit) => string | null;
  extra?: (cv: PixelCanvas, k: Kit) => void;
  /** Mermaid tail: no feet, so no shoes. */
  hidesShoes?: boolean;
}

export interface ShoeSpec {
  /** Rows 35–36 (shoe pixels); null = bare skin (sandals). */
  shoe: (x: number, y: number, k: Kit) => string | null;
  extra?: (cv: PixelCanvas, k: Kit) => void;
}

export interface Kit {
  /** Top / outfit color. */
  c: Ramp;
  skin: Ramp;
  /** Separate bottom color, shoes color, outer layer color. */
  b: Ramp;
  s: Ramp;
  o: Ramp;
  /** Separate pieces (undefined = the top's own). */
  bottom?: BottomSpec;
  shoes?: ShoeSpec;
}

const skinAt = (k: Kit, x: number, shadeCol: number) =>
  dxOf(x) === shadeCol ? shade(k.skin.base, -0.15) : k.skin.base;

/** Fills body regions with a color function; arms end in hands (skin). */
function paintBody(
  cv: PixelCanvas,
  k: Kit,
  f: {
    torso: Px;
    sleeve?: PxOrSkin; // null = skin
    legs?: PxOrSkin;
    shoes?: PxOrSkin;
    /** Last torso row that belongs to the top (a bottom paints below it). */
    hem?: number;
  },
) {
  const hem = f.hem ?? 31;
  const shoes = k.bottom?.hidesShoes ? null : k.shoes;
  for (let y = 22; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (inTorso(x, y)) {
        const c =
          k.bottom && y > hem ? k.bottom.waist(x, y, k) : f.torso(x, y);
        cv.set(x, y, c, 'body');
      } else if (inArm(x, y)) {
        const handRow = y >= 29;
        const s = handRow ? null : f.sleeve ? f.sleeve(x, y) : f.torso(x, y);
        // shade the outer arm column slightly
        const skin = dxOf(x) === 6 ? k.skin.base : shade(k.skin.base, -0.12);
        cv.set(x, y, s ?? skin, 'arm');
      } else if (inShoe(x, y)) {
        const c = shoes
          ? shoes.shoe(x, y, k)
          : f.shoes
            ? f.shoes(x, y)
            : '#3b2f3a';
        cv.set(x, y, c ?? skinAt(k, x, 3), c ? 'body' : 'skin');
      } else if (inLeg(x, y)) {
        const c = k.bottom ? k.bottom.leg(x, y, k) : f.legs ? f.legs(x, y) : null;
        cv.set(x, y, c ?? skinAt(k, x, 3), c ? 'body' : 'skin');
      }
    }
  }
  // neck
  cv.symSpan(0, 1, 22, k.skin.dark, 'skin');
}

/** Pieces drawn after the top: bottom extras (skirts), then shoe extras. */
function paintPieceExtras(cv: PixelCanvas, k: Kit) {
  k.bottom?.extra?.(cv, k);
  if (!k.bottom?.hidesShoes) k.shoes?.extra?.(cv, k);
}

const denim = ramp('#4a6fa5');
const WHITE = '#f7f4ee';

/* ------------------------------------------------------------------ tops */

export type TopPainter = (cv: PixelCanvas, k: Kit) => void;

export interface TopMeta {
  /** Last torso row of the top when a separate bottom is worn (default 31). */
  hem?: number;
  /** Skin-tight: athletic/muscular builds show pecs and abs through it. */
  fitted?: boolean;
  /** What "auto" means for tops that don't draw their own legs/shoes. */
  bottom?: [key: string, color: string];
  shoes?: [key: string, color: string];
}

export const TOP_META: Record<string, TopMeta> = {
  wetsuit: { fitted: true },
  tee: { hem: 29 },
  sailor: { hem: 29 },
  tank: { hem: 29, fitted: true, bottom: ['shorts', '#4a6fa5'], shoes: ['sneakers', '#ffffff'] },
  stripes: { hem: 29, bottom: ['jeans', '#4a6fa5'], shoes: ['sneakers', '#e44d5f'] },
  rashguard: { fitted: true, bottom: ['boardshorts', '#2ed3c6'], shoes: ['sandals', '#7a4f30'] },
  polo: { hem: 29, bottom: ['cargo', '#c9a77c'], shoes: ['sneakers', '#ffffff'] },
  jersey: { hem: 29, bottom: ['shorts', '#f4efe6'], shoes: ['hightops', '#e44d5f'] },
  flannel: { bottom: ['jeans', '#4a6fa5'], shoes: ['boots', '#7a4f30'] },
  turtleneck: { bottom: ['jeans', '#2b2d42'], shoes: ['boots', '#2b2d42'] },
  lifeguard: { hem: 29, bottom: ['shorts', '#2b2d42'], shoes: ['sandals', '#ffd166'] },
  karate: {},
  chef: { bottom: ['joggers', '#2b2d42'], shoes: ['sneakers', '#2b2d42'] },
  pirate: { hem: 29, bottom: ['shorts', '#3d3849'], shoes: ['boots', '#2b2d42'] },
  tux: {},
  scales: { hem: 30, fitted: true, bottom: ['leggings', '#2ed3c6'], shoes: ['sandals', '#ffd166'] },
  hero: { fitted: true },
  knight: {},
};

export const TOPS: Record<string, TopPainter> = {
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
      legs: (x, y) => (y === 33 && dxOf(x) === 3 ? stripe : k.c.base),
      shoes: (_x, y) => (y === 36 ? '#1b8c86' : stripe),
    });
    // flippers (only with its own shoes)
    if (!k.shoes && !k.bottom?.hidesShoes)
      cv.symSpan(1, 5, 37, '#1b8c86', 'body');
    paintPieceExtras(cv, k);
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
    paintPieceExtras(cv, k);
  },
  tee(cv, k) {
    paintBody(cv, k, {
      hem: 29,
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23 && d <= 1) return k.skin.base;
        if (y >= 30) return denim.dark;
        if (d === 4) return shade(k.c.base, -0.25);
        return k.c.base;
      },
      sleeve: (_x, y) => (y <= 25 ? k.c.base : null),
      legs: (x) => (dxOf(x) === 3 ? denim.dark : denim.base),
      shoes: (_x, y) => (y === 36 ? '#e44d5f' : '#ffffff'),
    });
    paintPieceExtras(cv, k);
  },
  sailor(cv, k) {
    const red = '#e0384f';
    paintBody(cv, k, {
      hem: 29,
      torso: (x, y) => {
        const d = dxOf(x);
        if (y <= 25 && d >= 4 - (y - 23)) return k.c.base; // big collar
        if (y === 24 && d <= 1) return k.c.base;
        if ((y === 25 || y === 26) && d <= 1) return red; // bow
        if (y === 27 && d === 1) return shade(red, -0.4);
        if (y >= 30) return d % 2 === 0 ? k.c.base : k.c.dark; // pleated skirt
        return d === 4 ? '#dcd6cc' : WHITE;
      },
      sleeve: (_x, y) => (y === 28 ? k.c.base : WHITE),
      shoes: (_x, y) => (y === 36 ? '#2a2230' : '#3d3346'),
    });
    if (!k.bottom) {
      // skirt flare + socks (only with its own skirt)
      for (const y of [31, 32]) {
        cv.sym(5, y, k.c.dark, 'body');
        cv.sym(4, y, k.c.base, 'body');
      }
      cv.symSpan(1, 3, 34, WHITE, 'body');
    }
    paintPieceExtras(cv, k);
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
      legs: (x) => (dxOf(x) === 3 ? k.c.dark : k.c.base),
      shoes: (_x, y) => (y === 36 ? '#5a3a24' : '#7a4f30'),
    });
    paintPieceExtras(cv, k);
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
    paintPieceExtras(cv, k);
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
      shoes: (_x, y) => (y === 36 ? '#f2a7c3' : '#ffd0e1'),
    });
    paintPieceExtras(cv, k);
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
    paintPieceExtras(cv, k);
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
    });
    // fluffy fur collar
    cv.symSpan(0, 5, 23, fur, 'body');
    cv.symSpan(2, 5, 22, fur, 'body');
    cv.sym(5, 24, '#ece3d6', 'arm');
    cv.sym(3, 21, fur, 'body');
    paintPieceExtras(cv, k);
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
      cv.sym(7, y, y === 28 ? k.c.dark : k.c.base, 'arm');
    // robe closes between the legs
    cv.symSpan(0, 3, 32, k.c.base, 'body');
    cv.symSpan(0, 3, 33, k.c.base, 'body');
    cv.symSpan(0, 3, 34, k.c.dark, 'body');
    paintPieceExtras(cv, k);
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
      legs: (x) => (dxOf(x) === 3 ? suitD : suit),
      shoes: (_x, y) => (y === 36 ? '#6d7486' : '#9aa1b3'),
    });
    // gloves
    cv.symSpan(5, 6, 29, suitD, 'arm');
    cv.symSpan(5, 6, 30, suitD, 'arm');
    // collar ring
    cv.symSpan(0, 4, 23, '#9aa1b3', 'body');
    paintPieceExtras(cv, k);
  },
  box(cv, k) {
    // The box itself is drawn after reshaping (see drawBox) so it keeps a
    // clean rectangle on every build; underneath, a plain body.
    paintBody(cv, k, {
      torso: () => k.c.base,
      legs: () => k.c.base,
    });
  },

  /* ---------------- avatar-v2 tops ---------------- */

  tank(cv, k) {
    paintBody(cv, k, {
      hem: 29,
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23) return d <= 1 ? k.skin.base : k.c.base; // straps
        if (y === 24 && d === 4) return k.skin.base;
        if (y === 24 && d <= 1) return k.c.light; // scoop trim
        if (y >= 30) return denim.dark;
        if (y === 29) return k.c.dark;
        return d === 4 ? k.c.dark : k.c.base;
      },
      sleeve: () => null,
    });
    paintPieceExtras(cv, k);
  },
  stripes(cv, k) {
    paintBody(cv, k, {
      hem: 29,
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23) return d <= 1 ? k.skin.base : WHITE;
        if (y >= 30) return denim.dark;
        const c = y % 2 === 0 ? k.c.base : WHITE;
        return d === 4 ? shade(c, -0.18) : c;
      },
      sleeve: (_x, y) => (y <= 26 ? (y % 2 === 0 ? k.c.base : WHITE) : null),
    });
    paintPieceExtras(cv, k);
  },
  rashguard(cv, k) {
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23) return k.c.dark;
        if (d === 4) return k.c.light; // side panel
        if (y === 25 && x === 18) return k.c.light; // logo
        if (y === 31) return k.c.dark;
        return k.c.base;
      },
      sleeve: (x, y) =>
        y === 28 ? k.c.dark : dxOf(x) === 6 ? k.c.light : k.c.base,
    });
    paintPieceExtras(cv, k);
  },
  polo(cv, k) {
    paintBody(cv, k, {
      hem: 29,
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23) return d <= 1 ? k.skin.base : k.c.light; // collar
        if (d === 0 && y <= 26) return y % 2 ? '#ffffff' : k.c.dark; // placket
        if (y >= 30) return '#c9a77c';
        return d === 4 ? k.c.dark : k.c.base;
      },
      sleeve: (_x, y) => (y <= 25 ? (y === 25 ? k.c.dark : k.c.base) : null),
    });
    paintPieceExtras(cv, k);
  },
  jersey(cv, k) {
    paintBody(cv, k, {
      hem: 29,
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23 && d <= 1) return k.skin.base;
        if ((y === 23 && d === 2) || (y === 24 && d === 0)) return '#ffffff'; // v-neck
        if (d === 4) return '#ffffff'; // side stripe
        if (y >= 30) return '#f4efe6';
        return k.c.base;
      },
      sleeve: (_x, y) => (y <= 26 ? (y === 26 ? '#ffffff' : k.c.base) : null),
    });
    // number 10
    const n = { '#': '#ffffff' };
    cv.sprite(12, 25, ['.#', '##', '.#', '.#'], n, { tag: 'body' });
    cv.sprite(16, 25, ['###', '#.#', '#.#', '###'], n, { tag: 'body' });
    paintPieceExtras(cv, k);
  },
  flannel(cv, k) {
    const plaid = (x: number, y: number) => {
      const v = x % 4 === 0;
      const h = y % 4 === 1;
      if (v && h) return k.c.darker;
      if (v || h) return k.c.dark;
      return k.c.base;
    };
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23) return d <= 1 ? k.skin.base : k.c.dark; // collar
        if (x === 16 && y % 2 === 0) return '#f4ecdc'; // buttons
        return plaid(x, y);
      },
      sleeve: (x, y) => (y === 28 ? k.c.dark : plaid(x, y)),
    });
    paintPieceExtras(cv, k);
  },
  turtleneck(cv, k) {
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23) return k.c.light; // rolled neck
        if (y === 24 && d <= 2) return k.c.dark;
        if (y === 31) return k.c.dark;
        return d % 2 === 0 ? k.c.base : shade(k.c.base, -0.12); // ribs
      },
      sleeve: (_x, y) => (y === 28 ? k.c.dark : k.c.base),
    });
    cv.symSpan(0, 2, 22, k.c.light, 'body');
    paintPieceExtras(cv, k);
  },
  lifeguard(cv, k) {
    paintBody(cv, k, {
      hem: 29,
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23 && d <= 1) return k.skin.base;
        if (y >= 30) return '#2b2d42';
        // white cross on the chest
        if ((x === 15 || x === 16) && y >= 25 && y <= 27) return '#ffffff';
        if (y === 26 && (x === 14 || x === 17)) return '#ffffff';
        return d === 4 ? k.c.dark : k.c.base;
      },
      sleeve: (_x, y) => (y <= 25 ? k.c.base : null),
    });
    paintPieceExtras(cv, k);
  },
  karate(cv, k) {
    const gi = WHITE;
    const giD = '#dcd6cc';
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 29) return k.c.base; // belt (tinted)
        if (y <= 25 && d <= 25 - y) return k.skin.base; // open neck
        if (y <= 28 && d === (x >= 16 ? 27 - y : 28 - y)) return giD; // lapels
        return d === 4 ? giD : gi;
      },
      sleeve: (x, y) => (y === 28 ? giD : dxOf(x) === 6 ? gi : giD),
      legs: (x) => (dxOf(x) === 3 ? giD : gi),
      shoes: () => null, // barefoot
    });
    // belt knot tails
    cv.set(14, 30, k.c.base, 'body');
    cv.set(17, 30, k.c.dark, 'body');
    cv.set(14, 31, k.c.dark, 'body');
    paintPieceExtras(cv, k);
  },
  chef(cv, k) {
    const coat = '#fbfaf6';
    const coatD = '#e3ded4';
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23) return k.c.base; // neckerchief
        if (d === 2 && (y === 25 || y === 27 || y === 29)) return k.c.dark; // buttons
        if (y === 31) return coatD;
        return d === 4 ? coatD : coat;
      },
      sleeve: (_x, y) => (y === 28 ? coatD : coat),
    });
    cv.set(16, 24, k.c.base, 'body');
    paintPieceExtras(cv, k);
  },
  pirate(cv, k) {
    const shirt = '#fbf4e4';
    const shirtD = '#e2d6bd';
    paintBody(cv, k, {
      hem: 29,
      torso: (x, y) => {
        const d = dxOf(x);
        if (y <= 25 && d <= 25 - y) return k.skin.base; // open v-neck
        if (y === 26 && d === 0) return '#7a4f30'; // lace
        if (y === 28 || y === 29) return y === 28 ? k.c.base : k.c.dark; // sash
        if (y >= 30) return '#3d3849';
        return d === 4 ? shirtD : shirt;
      },
      sleeve: (x, y) => (y === 28 ? shirtD : dxOf(x) === 6 ? shirt : shirtD),
    });
    // puffy sleeves + sash tail
    cv.sym(7, 26, shirtD, 'arm');
    cv.sym(7, 27, shirtD, 'arm');
    cv.set(19, 30, k.c.base, 'body');
    cv.set(19, 31, k.c.dark, 'body');
    paintPieceExtras(cv, k);
  },
  tux(cv, k) {
    const shirt = '#ffffff';
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (d <= 1 && y <= 29) {
          if (y <= 24) return '#e0384f'; // bow tie
          if (y === 26 || y === 28) return '#2b2d42'; // studs
          return shirt;
        }
        if (d === 2 && y >= 24 && y <= 27) return k.c.dark; // lapel
        return d === 4 ? k.c.dark : k.c.base;
      },
      sleeve: (_x, y) => (y === 28 ? shirt : k.c.base),
      legs: (x) => (dxOf(x) === 3 ? '#1d1e2c' : '#2b2d42'),
      shoes: (_x, y) => (y === 36 ? '#0d0d14' : '#24252f'),
    });
    cv.set(14, 23, k.skin.base, 'body');
    cv.set(17, 23, k.skin.base, 'body');
    cv.set(14, 24, '#b52a3e', 'body');
    cv.set(17, 24, '#b52a3e', 'body');
    paintPieceExtras(cv, k);
  },
  scales(cv, k) {
    paintBody(cv, k, {
      hem: 30,
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23) return d <= 1 ? k.skin.base : k.c.light;
        if (y === 31) return '#2ed3c6';
        const scale = (x + (y % 2 ? 1 : 0)) % 2 === 0;
        if (y % 2 === 0 && scale) return k.c.light;
        return d === 4 ? k.c.dark : k.c.base;
      },
      sleeve: (_x, y) => (y <= 25 ? k.c.light : null),
    });
    paintPieceExtras(cv, k);
  },
  hero(cv, k) {
    const gold = '#ffd166';
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        // diamond emblem
        if (y === 25 && d === 0) return gold;
        if (y === 26 && d <= 1) return d === 0 ? '#e0384f' : gold;
        if (y === 27 && d === 0) return gold;
        if (y === 30) return gold; // belt
        if (y === 23) return k.c.dark;
        return d === 4 ? k.c.dark : k.c.base;
      },
      sleeve: (_x, y) => (y === 28 ? k.c.dark : k.c.base),
      legs: (x, y) =>
        y >= 34 ? '#e0384f' : dxOf(x) === 3 ? k.c.dark : k.c.base,
      shoes: (_x, y) => (y === 36 ? '#9e1f30' : '#e0384f'),
    });
    paintPieceExtras(cv, k);
  },
  knight(cv, k) {
    const steel = '#c9cfdc';
    const steelL = '#eef1f7';
    const steelD = '#8d95a8';
    paintBody(cv, k, {
      torso: (x, y) => {
        const d = dxOf(x);
        if (y === 23) return steelD;
        // tabard (tinted) with a little gold cross
        if (d <= 2 && y >= 25) {
          if ((d === 0 && y >= 26 && y <= 29) || (y === 27 && d === 1))
            return '#ffd166';
          return d === 2 ? k.c.dark : k.c.base;
        }
        if (y === 24) return steelL;
        return d === 4 ? steelD : steel;
      },
      sleeve: (x, y) =>
        y <= 25 ? steelL : y === 28 ? steelD : dxOf(x) === 6 ? steel : steelD,
      legs: (x, y) => (y === 33 ? steelL : dxOf(x) === 3 ? steelD : steel),
      shoes: (_x, y) => (y === 36 ? '#5e6577' : steelD),
    });
    // pauldrons
    cv.sym(5, 24, steelL, 'arm');
    cv.sym(6, 24, steel, 'arm');
    paintPieceExtras(cv, k);
  },
};

/* --------------------------------------------------------------- bottoms */

const legDark = (x: number, c: Ramp) => (dxOf(x) === 3 ? c.dark : c.base);

export const BOTTOM_SPECS: Record<string, BottomSpec> = {
  jeans: {
    waist: (x, y, k) => (y === 31 && dxOf(x) === 0 ? k.b.dark : k.b.base),
    leg: (x, y, k) => (y === 33 && dxOf(x) === 1 ? k.b.light : legDark(x, k.b)),
  },
  shorts: {
    waist: (_x, _y, k) => k.b.base,
    leg: (x, y, k) => (y === 32 ? legDark(x, k.b) : null),
  },
  skirt: {
    waist: (x, _y, k) => (dxOf(x) % 2 ? k.b.dark : k.b.base),
    leg: () => null,
    extra(cv, k) {
      for (let y = 31; y <= 33; y++) {
        const w = y === 31 ? 5 : 6;
        for (let d = 0; d <= w; d++)
          cv.sym(d, y, y === 33 || d % 2 ? k.b.dark : k.b.base, 'body');
      }
    },
  },
  leggings: {
    waist: (_x, _y, k) => k.b.dark,
    leg: (x, _y, k) => legDark(x, k.b),
  },
  wetlegs: {
    waist: (_x, _y, k) => k.b.dark,
    leg: (x, y, k) =>
      y === 33 && dxOf(x) === 3
        ? '#2ed3c6'
        : y === 33
          ? k.b.dark
          : legDark(x, k.b),
  },
  joggers: {
    waist: (x, y, k) => (y === 31 && dxOf(x) === 0 ? '#ffffff' : k.b.base),
    leg: (x, y, k) => (y === 34 ? k.b.dark : dxOf(x) === 3 ? k.b.light : k.b.base),
  },
  cargo: {
    waist: (x, y, k) => (y === 31 && dxOf(x) % 2 ? k.b.dark : k.b.base),
    leg: (x, y, k) =>
      dxOf(x) === 3 && (y === 32 || y === 33) ? k.b.darker : legDark(x, k.b),
  },
  boardshorts: {
    waist: (_x, _y, k) => k.b.base,
    leg: (x, y, k) =>
      y <= 33 ? ((x + y) % 3 === 0 ? '#ffffff' : legDark(x, k.b)) : null,
  },
  tutu: {
    waist: (_x, _y, k) => k.b.base,
    leg: () => null,
    extra(cv, k) {
      const rows: [number, number][] = [
        [31, 6],
        [32, 7],
        [33, 6],
      ];
      for (const [y, w] of rows)
        for (let d = 0; d <= w; d++)
          cv.sym(d, y, (d + y) % 2 ? k.b.light : k.b.base, 'body');
    },
  },
  mermaid: {
    hidesShoes: true,
    waist: (x, y, k) => ((x + y) % 2 ? k.b.base : k.b.dark),
    leg: (_x, _y, k) => k.b.base,
    extra(cv, k) {
      for (let y = 32; y <= 37; y++)
        for (let d = 0; d <= 6; d++) {
          cv.set(15 - d, y, null);
          cv.set(16 + d, y, null);
        }
      const hw = [4, 4, 3, 2];
      hw.forEach((w, i) => {
        const y = 32 + i;
        for (let d = 0; d < w; d++) {
          const scale = (d + y) % 2 === 0;
          cv.sym(d, y, d === w - 1 ? k.b.dark : scale ? k.b.light : k.b.base, 'body');
        }
      });
      // fin
      cv.symSpan(0, 2, 36, k.b.light, 'body');
      cv.symSpan(1, 4, 37, k.b.light, 'body');
      cv.sym(4, 37, k.b.dark, 'body');
      cv.sym(0, 37, k.b.dark, 'body');
    },
  },
};

/* ----------------------------------------------------------------- shoes */

export const SHOE_SPECS: Record<string, ShoeSpec> = {
  sneakers: {
    shoe: (x, y, k) => {
      const sole = mix(k.s.base, '#d7d2cc', 0.7);
      if (y === 36) return sole;
      return dxOf(x) === 2 ? k.s.light : k.s.base;
    },
  },
  sandals: {
    shoe: (x, y, k) => (y === 36 ? k.s.base : dxOf(x) === 2 ? k.s.dark : null),
  },
  boots: {
    shoe: (_x, y, k) => (y === 36 ? k.s.dark : k.s.base),
    extra: (cv, k) => cv.symSpan(1, 3, 34, k.s.base, 'body'),
  },
  flippers: {
    shoe: (_x, y, k) => (y === 36 ? k.s.dark : k.s.base),
    extra: (cv, k) => cv.symSpan(1, 5, 37, k.s.dark, 'body'),
  },
  rainboots: {
    shoe: (_x, y, k) => (y === 36 ? k.s.dark : k.s.base),
    extra(cv, k) {
      for (const y of [33, 34]) {
        cv.symSpan(1, 3, y, k.s.base, 'body');
        cv.sym(1, y, k.s.light, 'body');
      }
    },
  },
  ballet: {
    shoe: (x, y, k) => (y === 36 ? (dxOf(x) === 2 ? k.s.light : k.s.base) : null),
  },
  hightops: {
    shoe: (x, y, k) => (y === 36 ? '#f4f1ea' : dxOf(x) === 3 ? k.s.dark : k.s.base),
    extra(cv, k) {
      cv.symSpan(1, 3, 34, k.s.base, 'body');
      cv.sym(2, 34, '#ffffff', 'body');
    },
  },
  slippers: {
    shoe: (x, y, k) => (y === 36 ? k.s.base : dxOf(x) === 3 ? '#2b2d42' : k.s.light),
    extra(cv) {
      // floppy bunny ears
      cv.sym(4, 34, '#ffc2d6', 'body');
      cv.sym(4, 35, '#ffffff', 'body');
    },
  },
  skates: {
    shoe: (_x, y, k) => (y === 36 ? k.s.dark : k.s.base),
    extra(cv) {
      cv.sym(1, 37, '#ffd166', 'body');
      cv.sym(3, 37, '#ffd166', 'body');
      cv.sym(4, 37, '#9aa1b3', 'body');
    },
  },
  rocket: {
    shoe: (x, y, k) => (y === 36 ? k.s.dark : dxOf(x) === 1 ? k.s.light : k.s.base),
    extra(cv, k) {
      cv.symSpan(1, 3, 34, k.s.base, 'body');
      cv.sym(2, 37, '#ffb020', 'body');
      cv.sym(3, 37, '#ff5d3d', 'body');
      cv.sym(1, 37, '#ff5d3d', 'body');
    },
  },
};

/* ------------------------------------------------------------- outerwear */

/** Geometry of the reshaped body, for pieces drawn after reshaping. */
export interface BodyGeo {
  /** Outer dx of the torso at the chest. */
  torso: number;
  /** Outer dx of the arms. */
  arm: number;
}

export const GEO: Record<BodyBuild, BodyGeo> = {
  slim: { torso: 3, arm: 5 },
  regular: { torso: 4, arm: 6 },
  athletic: { torso: 5, arm: 8 },
  muscular: { torso: 6, arm: 9 },
  chubby: { torso: 6, arm: 8 },
};

export interface OuterSpec {
  /** Over the top, before reshaping (follows torso and sleeves). */
  front?: (cv: PixelCanvas, k: Kit) => void;
  /** Behind everything (cape, wings), after reshaping. */
  behind?: (cv: PixelCanvas, k: Kit, geo: BodyGeo) => void;
}

/** Recolor torso pixels with dx ≥ `from` on rows 23…`to`, and sleeves. */
function coat(
  cv: PixelCanvas,
  k: Kit,
  o: {
    from: number;
    to?: number;
    torso: (d: number, y: number, x: number) => string;
    sleeve?: (d: number, y: number) => string | null;
  },
) {
  const to = o.to ?? 30;
  for (let y = 23; y <= 31; y++) {
    for (let x = 0; x < W; x++) {
      const d = dxOf(x);
      const tag = cv.tagAt(x, y);
      if (tag === 'body' && inTorso(x, y) && d >= o.from && y <= to)
        cv.set(x, y, o.torso(d, y, x), 'body');
      else if (tag === 'arm' && o.sleeve && y <= 28) {
        const c = o.sleeve(d, y);
        if (c) cv.set(x, y, c, 'arm');
      }
    }
  }
}

/** Long cape shape behind the body; returns nothing, paints `cv`. */
function capeBehind(
  cv: PixelCanvas,
  geo: BodyGeo,
  color: (d: number, y: number, hw: number) => string,
  bottom: number,
  spread: number,
) {
  for (let y = 23; y <= bottom; y++) {
    const hw = Math.min(geo.arm + spread, geo.torso + 1 + Math.floor((y - 23) / 2));
    for (let d = 0; d <= hw; d++) cv.sym(d, y, color(d, y, hw), 'cape');
  }
}

export const OUTER_SPECS: Record<string, OuterSpec> = {
  ziphoodie: {
    front(cv, k) {
      coat(cv, k, {
        from: 2,
        to: 31,
        torso: (d, y) =>
          y === 31 ? k.o.dark : d === 2 ? k.o.light : d === 4 ? k.o.dark : k.o.base,
        sleeve: (_d, y) => (y === 28 ? k.o.dark : k.o.base),
      });
      cv.symSpan(2, 5, 22, k.o.dark, 'body'); // hood down
      cv.sym(1, 24, '#f6f1e8', 'body'); // strings
      cv.sym(1, 25, '#f6f1e8', 'body');
    },
  },
  cardigan: {
    front(cv, k) {
      coat(cv, k, {
        from: 2,
        to: 31,
        torso: (d, y, x) =>
          d === 2 && y % 2 === 1 && y > 23
            ? '#ffd166'
            : (x + y) % 3 === 0
              ? k.o.dark
              : k.o.base,
        sleeve: (d, y) => ((d + y) % 3 === 0 ? k.o.dark : k.o.base),
      });
    },
  },
  vest: {
    front(cv, k) {
      coat(cv, k, {
        from: 2,
        torso: (d, y) => (y % 2 === 1 ? k.o.dark : d === 2 ? k.o.light : k.o.base),
      });
    },
  },
  denim: {
    front(cv, k) {
      coat(cv, k, {
        from: 3,
        to: 31,
        torso: (d, y) =>
          y === 23 ? k.o.light : y === 25 && d === 3 ? k.o.dark : y === 31 ? k.o.dark : k.o.base,
        sleeve: (_d, y) => (y === 27 ? k.o.light : y === 28 ? null : k.o.base),
      });
    },
  },
  labcoat: {
    front(cv, k) {
      coat(cv, k, {
        from: 2,
        to: 31,
        torso: (d, y) =>
          y === 23 ? k.o.light : y === 27 && d === 3 ? k.o.dark : d === 4 ? k.o.dark : k.o.base,
        sleeve: (_d, y) => (y === 28 ? k.o.dark : k.o.base),
      });
      // coat tails beside the legs
      for (let y = 32; y <= 34; y++) {
        cv.sym(4, y, k.o.base, 'body');
        cv.sym(5, y, k.o.dark, 'body');
      }
    },
  },
  varsity: {
    front(cv, k) {
      const cream = '#f4ecdc';
      coat(cv, k, {
        from: 2,
        to: 31,
        torso: (d, y) =>
          y >= 30 ? (y === 30 ? cream : k.o.dark) : d === 2 ? cream : k.o.base,
        sleeve: (_d, y) => (y === 28 ? k.o.dark : cream),
      });
      // letter on the chest
      cv.sprite(11, 25, ['##', '#.', '##'], { '#': cream }, { tag: 'body' });
    },
  },
  cape: {
    front(cv) {
      cv.sym(2, 23, '#ffd166', 'body'); // clasp
    },
    behind(cv, k, geo) {
      capeBehind(
        cv,
        geo,
        (d, y, hw) =>
          d === hw || y === 36 ? k.o.dark : d % 3 === 2 ? shade(k.o.base, -0.2) : k.o.base,
        36,
        1,
      );
    },
  },
  cloak: {
    front(cv, k) {
      coat(cv, k, {
        from: 3,
        to: 31,
        torso: (d) => (d === 3 ? k.o.light : k.o.base),
      });
      for (let y = 32; y <= 35; y++) {
        cv.sym(4, y, k.o.base, 'body');
        cv.sym(5, y, k.o.dark, 'body');
      }
      cv.sym(2, 23, '#ffd166', 'body');
    },
    behind(cv, k, geo) {
      capeBehind(
        cv,
        geo,
        (d, y, hw) =>
          d === hw || y === 37
            ? k.o.dark
            : (d * 5 + y * 3) % 13 === 0
              ? '#ffe27a'
              : k.o.base,
        37,
        2,
      );
    },
  },
  wings: {
    behind(cv, k, geo) {
      const fill = mix(k.o.base, '#ffffff', 0.55);
      const len = [2, 4, 5, 6, 6, 6, 5, 4, 4, 5, 4, 3, 2];
      len.forEach((n, i) => {
        const y = 19 + i;
        for (let j = 0; j < n; j++) {
          const d = geo.arm - 1 + j;
          const edge = j === n - 1 || i === 7;
          cv.sym(d, y, edge ? k.o.base : (j + i) % 4 === 0 ? k.o.light : fill, 'cape');
        }
      });
    },
  },
};

/* --------------------------------------------------------- reshape builds */

interface RowOp {
  dup?: number[];
  drop?: number[];
  /** Insert `count` gap columns after source column `after`. */
  gap?: { after: number; count: number };
}

const BUILD_OPS: Record<BodyBuild, (y: number) => RowOp | null> = {
  regular: () => null,
  slim: (y) =>
    y >= 23 && y <= 31 ? { drop: [3] } : y >= 32 ? { drop: [2] } : null,
  chubby: (y) =>
    y >= 23 && y <= 31 ? { dup: [2, 3] } : y >= 32 ? { dup: [2] } : null,
  athletic: (y) => {
    if (y === 23) return { dup: [3] };
    if (y >= 24 && y <= 26) return { dup: [3, 5] };
    if (y === 27 || y === 28) return { dup: [5], gap: { after: 4, count: 1 } };
    if (y === 29 || y === 30) return { gap: { after: 4, count: 2 } };
    return null;
  },
  muscular: (y) => {
    if (y === 23) return { dup: [2, 3] };
    if (y >= 24 && y <= 26) return { dup: [2, 3, 5] };
    if (y === 27 || y === 28)
      return { dup: [3, 5], gap: { after: 4, count: 1 } };
    if (y === 29 || y === 30) return { dup: [3], gap: { after: 4, count: 2 } };
    if (y === 31) return { dup: [3] };
    if (y >= 32) return { dup: [2] };
    return null;
  },
};

/**
 * Re-maps the columns of a body layer drawn on the regular body to another
 * build. Gaps (waist between arm and torso) stay empty unless the pixel there
 * isn't an arm (a dress flare), so skirts don't get holes.
 */
export function reshape(src: PixelCanvas, build: BodyBuild, out: PixelCanvas) {
  const opFor = BUILD_OPS[build] ?? BUILD_OPS.regular;
  for (let y = 0; y < H; y++) {
    const op = opFor(y);
    const cols: (number | { gap: number })[] = [];
    for (let s = 0; s < 16; s++) {
      if (op?.drop?.includes(s)) continue;
      cols.push(s);
      if (op?.dup?.includes(s)) cols.push(s);
      if (op?.gap && op.gap.after === s)
        for (let n = 0; n < op.gap.count; n++) cols.push({ gap: s + 1 });
    }
    for (let dst = 0; dst < 16; dst++) {
      const e = cols[dst];
      for (const side of [-1, 1]) {
        const xd = side < 0 ? 15 - dst : 16 + dst;
        if (e === undefined) {
          out.set(xd, y, null);
          continue;
        }
        const s = typeof e === 'number' ? e : e.gap;
        const xs = side < 0 ? 15 - s : 16 + s;
        const c = src.get(xs, y);
        const tag = src.tagAt(xs, y);
        if (typeof e !== 'number' && (tag === 'arm' || !c)) out.set(xd, y, null);
        else out.set(xd, y, c, tag);
      }
    }
  }
}

/** Muscle / belly shading on the reshaped body layer. */
export function buildDetails(
  cv: PixelCanvas,
  build: BodyBuild,
  fitted: boolean,
) {
  const geo = GEO[build];
  const tint = (d: number, y: number, t: number, tags: string[]) => {
    for (const x of [15 - d, 16 + d]) {
      const tag = cv.tagAt(x, y);
      const c = cv.get(x, y);
      if (!c || !tag || !tags.includes(tag)) continue;
      cv.set(x, y, shade(c, t), tag);
    }
  };
  if (build === 'athletic' || build === 'muscular') {
    // biceps: highlight on top, shadow under
    for (const y of [25, 26]) tint(geo.arm - 1, y, 0.22, ['arm']);
    tint(geo.arm - 2, 27, -0.18, ['arm']);
    tint(geo.arm, 24, 0.15, ['arm']);
    if (fitted) {
      // pecs + abs
      for (let d = 1; d < geo.torso; d++) tint(d, 26, -0.2, ['body']);
      for (let y = 27; y <= 30; y++) tint(0, y, -0.1, ['body']);
      for (const y of [28, 30]) tint(1, y, -0.14, ['body']);
      if (build === 'muscular') tint(2, 28, -0.12, ['body']);
    }
  }
  if (build === 'chubby') {
    // round belly: soft highlight and a fold under it
    for (let y = 27; y <= 29; y++)
      for (let d = 0; d <= 2; d++) tint(d, y, 0.1, ['body']);
    for (let d = 0; d <= 4; d++) tint(d, 31, -0.12, ['body']);
  }
}

/** Valko's cardboard box, sized to the build (drawn after reshaping). */
export function drawBox(cv: PixelCanvas, k: Kit, geo: BodyGeo) {
  const card = k.c;
  const half = Math.min(geo.arm + 2, 10);
  for (let y = 26; y <= 37; y++) {
    for (let d = 0; d <= half; d++) {
      let c = d === half ? card.dark : card.base;
      if (y === 26) c = card.darker; // inner rim shadow
      if (y === 27) c = card.light;
      if (d >= half - 2 && d <= half - 1 && y > 27) c = shade(card.base, -0.18);
      if (y === 37) c = card.dark;
      if (d === 0 && y >= 28 && y <= 31) c = '#e8d3a6'; // tape
      cv.sym(d, y, c, 'box');
    }
  }
  // open flaps
  const l = 15 - (half + 4);
  cv.sprite(l, 23, ['..##', '.##.', '##..'], { '#': card.light }, { tag: 'box' });
  cv.sprite(16 + half + 1, 23, ['##..', '.##.', '..##'], { '#': card.light }, {
    tag: 'box',
  });
  cv.sym(half, 26, card.dark, 'box');
  // little paws on the rim
  for (const x of [11, 12, 19, 20]) cv.set(x, 27, k.skin.base, 'skin');
  for (const x of [11, 12, 19, 20]) cv.set(x, 26, k.skin.light, 'skin');
  // a printed fragile heart (above the shin row the height stretch touches)
  cv.sprite(18, 29, ['#.#', '###', '.#.'], { '#': '#e0566e' }, { tag: 'box' });
}
