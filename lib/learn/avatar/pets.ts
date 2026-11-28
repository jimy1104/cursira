// avatar-v2: companion pets. Tiny ASCII pixel sprites with two idle frames
// (wiggle) and a blink, outlined like the character. Pure data, no DOM.
//
// Sprite chars: b body · d body shadow · l light · a accent · A accent 2 ·
// h highlight/horn · p cheek · m mouth · w eye shine · e eye · '.' empty.
import { mix, shade } from '../color';

export type PetIdle = 'bob' | 'float' | 'sway' | 'hop';

export interface PetSprite {
  rows: string[];
  /** Frame B: rows replaced by index (wiggle, flap, tail). */
  wiggle: Record<number, string>;
  colors: { b: string; l?: string; a?: string; A?: string; h?: string };
  idle: PetIdle;
}

export const PET_SPRITES: Record<string, PetSprite> = {
  crab: {
    rows: [
      '.aa..........aa.',
      'a.a..........a.a',
      '.aa...w..w...aa.',
      '..b...e..e...b..',
      '..b.bbbbbbbb.b..',
      '...bbllbbbbbb...',
      '..bbllbbbbbbbb..',
      '.bbbpbbmmbbpbbb.',
      '..bbbbbbbbbbbb..',
      '..d.dbbbbbbd.d..',
      '.d..d......d..d.',
    ],
    wiggle: {
      0: '................',
      1: '.aa..........aa.',
      10: 'd...d......d...d',
    },
    colors: { b: '#ff6b5a', l: '#ffb29e', a: '#e84a3a' },
    idle: 'sway',
  },
  puffer: {
    rows: [
      '...d..dd..d...',
      '....bbbbbb....',
      '..dbllbbbbbd..',
      '..bllbbbbbbb..',
      '.dbwebbbbwebd.',
      '.bbeebbbbeebb.',
      'abbpbbbbbbpbba',
      '.dbbbbmmbbbbd.',
      '..bllllllllb..',
      '..dbllllllbd..',
      '....bbbbbb....',
      '...d..dd..d...',
    ],
    wiggle: {
      0: '..d..d..d..d..',
      6: '.abpbbbbbbpba.',
      11: '..d..d..d..d..',
    },
    colors: { b: '#ffd34d', l: '#fff3c4', a: '#ff9f43' },
    idle: 'bob',
  },
  octopus: {
    rows: [
      '.....bbbb.....',
      '...bblllbbb...',
      '..bblllbbbbb..',
      '..bllbbbbbbb..',
      '.bbbbbbbbbbbb.',
      '.bbwebbbbwebb.',
      '.bbeebbbbeebb.',
      '.bpbbbmmbbbpb.',
      '..bbbbbbbbbb..',
      '.bbdbbddbbdbb.',
      '.bb.bb..bb.bb.',
      'b...b....b...b',
    ],
    wiggle: {
      10: '.bb.bb..bb.bb.',
      11: '..b..b..b..b..',
    },
    colors: { b: '#ff8fbf', l: '#ffd1e3' },
    idle: 'bob',
  },
  jelly: {
    rows: [
      '....bbbbbb....',
      '..bbllbbbbbb..',
      '.bbllbbbbbbbb.',
      '.blbbbbbbbbbb.',
      'bbbwebbbbwebbb',
      'bbbeebbbbeebbb',
      'bbpbbbmmbbbpbb',
      'dbdbdbdbdbdbdb',
      '.a..a..a..a...',
      '..a..a..a..a..',
      '.a..a..a..a...',
      '..a.....a.....',
    ],
    wiggle: {
      8: '..a..a..a..a..',
      9: '.a..a..a..a...',
      10: '..a..a..a..a..',
      11: '.....a.....a..',
    },
    colors: { b: '#b99cff', l: '#e9dcff', a: '#8fd8ff' },
    idle: 'float',
  },
  axolotl: {
    rows: [
      '.a............a.',
      'aAa..bbbbbb..aAa',
      '.aAbbllbbbbbbAa.',
      'aAbbllbbbbbbbbAa',
      '.abbbbbbbbbbbba.',
      '..bwebbbbbbweb..',
      '..beebbbbbbeeb..',
      '..bpbbbmmbbbpb..',
      '...bbbbbbbbbb...',
      '....bbllllbb....',
      '...bb.bbbb.bb...',
      '...d...bb...d...',
    ],
    wiggle: {
      0: 'a..............a',
      1: '.Aa..bbbbbb..aA.',
      3: '.aAbllbbbbbbbAa.',
    },
    colors: { b: '#ffb3c8', l: '#ffe1ea', a: '#ff5d8f', A: '#d63a6e' },
    idle: 'sway',
  },
  turtle: {
    rows: [
      '.....bbbb.....',
      '....bwbbwb....',
      '....bebbeb....',
      '....bpmmpb....',
      '...lAAAAAAl...',
      'bb.AaaAAaaA.bb',
      'bbbAaaAAaaAbbb',
      '.bbAAAaaAAAbb.',
      '...AaaAAaaA...',
      '...lAAAAAAl...',
      '..bb......bb..',
    ],
    wiggle: {
      5: '.b.AaaAAaaA.b.',
      6: 'bbbAaaAAaaAbbb',
      7: 'bb.AAAaaAAA.bb',
    },
    colors: { b: '#9be08a', l: '#d9f2b4', a: '#a8d26b', A: '#4e8a3a' },
    idle: 'bob',
  },
  cat: {
    rows: [
      '.bb........bb.',
      '.bpb......bpb.',
      '.bbbbbbbbbbbb.',
      '.bbwebbbbwebb.',
      '.bbeebbbbeebb.',
      '.bpbbbmmbbbpb.',
      '..bbbbbbbbbb..',
      '...bbllllbb...',
      '..bbbllllbbb..',
      '..bbbllllbbb.a',
      '..bbbbbbbbbbaa',
      '..ll.bbbb.ll..',
    ],
    wiggle: {
      8: '..bbbllllbbb.a',
      9: '..bbbllllbbba.',
      10: '..bbbbbbbbbbb.',
    },
    colors: { b: '#f2a65a', l: '#fff1dc', a: '#d97f2e' },
    idle: 'hop',
  },
  seahorse: {
    rows: [
      '...aa.......',
      '..bbbb......',
      '.bbwebbbb...',
      '.bbeebbbbb..',
      '..bbbb......',
      '..abbbl.....',
      '..abbbll....',
      '.aabbbl.....',
      '..abbbl.....',
      '...bbbl.....',
      '....bbb.....',
      '...bb.b.....',
      '...b.bb.....',
      '....bb......',
    ],
    wiggle: {
      6: '.aabbbll....',
      7: '..abbbl.....',
    },
    colors: { b: '#ffb84d', l: '#ffe2a8', a: '#ff7a59' },
    idle: 'float',
  },
  narwhal: {
    rows: [
      '..............h.',
      '.............h..',
      '......bbbbbbh...',
      '....bbllbbbbbb..',
      '...bbllbbbbwebb.',
      'a.bbbbbbbbbeebb.',
      'aabbbbbbbbbbbpm.',
      '.abllllllllllbb.',
      '...lllllllllll..',
      '....l..b..b.....',
    ],
    wiggle: {
      4: 'a..bbllbbbbwebb.',
      5: 'aabbbbbbbbbeebb.',
      6: '..bbbbbbbbbbbpm.',
    },
    colors: { b: '#6fa8dc', l: '#dcebf7', a: '#4a7fb3', h: '#fff3c4' },
    idle: 'sway',
  },
  dragon: {
    rows: [
      '...h........h...',
      '...hb......bh...',
      '...bbbbbbbbbb...',
      'a..bbwebbwebb..a',
      'aa.bbeebbeebb.aa',
      'aaabpbbmmbbpbaaa',
      '.aabbbbbbbbbbaa.',
      '..abbbllllbbba..',
      '...bbbllllbbb...',
      '...bbbllllbbbb.d',
      '...bb.bbbb.bbbd.',
      '...ll......ll...',
    ],
    wiggle: {
      2: 'a..bbbbbbbbbb..a',
      3: 'aa.bbwebbwebb.aa',
      4: 'aaabbeebbeebbaaa',
      5: '.aabpbbmmbbpbaa.',
      6: '...bbbbbbbbbb...',
      7: '...bbbllllbbb...',
    },
    colors: { b: '#7ed37a', l: '#d8f5c8', a: '#b28cff', h: '#fff3c4' },
    idle: 'hop',
  },
};

export interface PetFrame {
  w: number;
  h: number;
  px: (string | null)[];
}

const INK = '#24142c';

/**
 * Renders a pet frame (0 = rest, 1 = wiggle) with 1px sel-out outline.
 * `closed` swaps the eyes for a blink line.
 */
export function renderPet(
  key: string,
  frame: 0 | 1 = 0,
  closed = false,
): PetFrame | null {
  const spec = PET_SPRITES[key];
  if (!spec) return null;
  const rows = spec.rows.map((r, i) => (frame === 1 ? (spec.wiggle[i] ?? r) : r));
  const sw = Math.max(...rows.map((r) => r.length));
  const w = sw + 2;
  const h = rows.length + 2;
  const b = spec.colors.b;
  const pal: Record<string, string> = {
    b,
    d: shade(b, -0.4),
    l: spec.colors.l ?? shade(b, 0.5),
    a: spec.colors.a ?? shade(b, -0.25),
    A: spec.colors.A ?? shade(b, -0.6),
    h: spec.colors.h ?? '#ffffff',
    p: mix(b, '#ff4f7a', 0.45),
    m: mix(shade(b, -1), '#8a2a4a', 0.6),
    w: '#ffffff',
    e: '#2a1830',
    k: mix(shade(b, -1), INK, 0.5),
  };
  const px: (string | null)[] = new Array(w * h).fill(null);
  rows.forEach((row, y) => {
    Array.from(row).forEach((ch, x) => {
      let c = ch;
      if (closed && (c === 'w' || c === 'e')) {
        const above = rows[y - 1]?.[x];
        c = c === 'e' && (above === 'w' || above === 'e') ? 'k' : 'b';
      }
      const color = pal[c];
      if (color) px[(y + 1) * w + x + 1] = color;
    });
  });
  // sel-out outline
  const out = px.slice();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (px[y * w + x]) continue;
      const at = (xx: number, yy: number) =>
        xx >= 0 && yy >= 0 && xx < w && yy < h ? px[yy * w + xx] : null;
      const n = at(x, y + 1) ?? at(x, y - 1) ?? at(x - 1, y) ?? at(x + 1, y);
      if (n) out[y * w + x] = mix(shade(n, -1), INK, 0.62);
    }
  }
  return { w, h, px: out };
}
