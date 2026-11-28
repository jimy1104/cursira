// Tiny pixel canvas used to compose the chibi character in code.
// Pure data (no DOM): the React component turns the grid into <rect>s.
import { mix, shade } from '../color';

export const W = 32;
/**
 * 42 rows: the character is drawn in "design rows" (head top = 5, feet ≈ 36)
 * and then shifted down so the feet of short/regular/tall bodies all land on
 * the same row, leaving head-room for hats on tall characters.
 */
export const H = 42;
/** The character is symmetric around the line between columns 15 and 16. */
export const dxOf = (x: number) => (x < 16 ? 15 - x : x - 16);

export class PixelCanvas {
  readonly px: (string | null)[] = new Array(W * H).fill(null);
  /** Optional tag per pixel (e.g. 'hair', 'skin') so later layers can query. */
  readonly tag: (string | null)[] = new Array(W * H).fill(null);

  inside(x: number, y: number) {
    return x >= 0 && y >= 0 && x < W && y < H;
  }

  get(x: number, y: number): string | null {
    return this.inside(x, y) ? this.px[y * W + x] : null;
  }

  tagAt(x: number, y: number): string | null {
    return this.inside(x, y) ? this.tag[y * W + x] : null;
  }

  set(x: number, y: number, color: string | null, tag: string | null = null) {
    if (!this.inside(x, y)) return;
    this.px[y * W + x] = color;
    this.tag[y * W + x] = color ? tag : null;
  }

  /** Paint symmetric pair: dx = 0 → columns 15 & 16. */
  sym(dx: number, y: number, color: string, tag: string | null = null) {
    this.set(15 - dx, y, color, tag);
    this.set(16 + dx, y, color, tag);
  }

  /** Horizontal symmetric span covering dx ∈ [from, to]. */
  symSpan(
    from: number,
    to: number,
    y: number,
    color: string,
    tag: string | null = null,
  ) {
    for (let dx = from; dx <= to; dx++) this.sym(dx, y, color, tag);
  }

  rect(
    x0: number,
    y0: number,
    w: number,
    h: number,
    color: string,
    tag: string | null = null,
  ) {
    for (let y = y0; y < y0 + h; y++)
      for (let x = x0; x < x0 + w; x++) this.set(x, y, color, tag);
  }

  /** Blend a color over whatever is painted (glass, blush). */
  tint(x: number, y: number, color: string, t: number) {
    const under = this.get(x, y);
    if (!under) return;
    this.set(x, y, mix(under, color, t), this.tagAt(x, y));
  }

  /**
   * Stamp an ASCII sprite. Each char maps through `palette`; '.' or ' ' is
   * transparent. `mirror` flips horizontally around the sprite's own width.
   */
  sprite(
    x0: number,
    y0: number,
    rows: readonly string[],
    palette: Record<string, string>,
    opts: { mirror?: boolean; tag?: string } = {},
  ) {
    rows.forEach((row, j) => {
      const chars = Array.from(row);
      chars.forEach((ch, i) => {
        const color = palette[ch];
        if (!color) return;
        const x = opts.mirror ? x0 + chars.length - 1 - i : x0 + i;
        this.set(x, y0 + j, color, opts.tag ?? null);
      });
    });
  }

  /** Stamp a left-side sprite and its mirror image on the right side. */
  spritePair(
    xLeft: number,
    y0: number,
    rows: readonly string[],
    palette: Record<string, string>,
    tag?: string,
  ) {
    const width = Math.max(...rows.map((r) => Array.from(r).length));
    this.sprite(xLeft, y0, rows, palette, { tag });
    // mirror: column c ↦ 31 − c
    this.sprite(31 - (xLeft + width - 1), y0, rows, palette, {
      mirror: true,
      tag,
    });
  }

  /**
   * Sel-out outline: every empty pixel touching the silhouette becomes a
   * darkened, hue-shifted version of its neighbour – softer than flat black,
   * the way hand-made chibi sprites (like Valko) are outlined.
   */
  outline(ink = '#24142c') {
    const add: [number, number, string][] = [];
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (this.get(x, y)) continue;
        const n =
          this.get(x, y + 1) ??
          this.get(x, y - 1) ??
          this.get(x - 1, y) ??
          this.get(x + 1, y);
        if (n) add.push([x, y, mix(shade(n, -1), ink, 0.62)]);
      }
    }
    for (const [x, y, c] of add) this.set(x, y, c, 'outline');
  }

  /** Duplicate row `y` `count` times (rows below move down; bottom drops). */
  insertRows(y: number, count: number) {
    for (let n = 0; n < count; n++) {
      for (let row = H - 1; row > y; row--) {
        for (let x = 0; x < W; x++) {
          this.px[row * W + x] = this.px[(row - 1) * W + x];
          this.tag[row * W + x] = this.tag[(row - 1) * W + x];
        }
      }
    }
  }

  /** Remove row `y` (rows below move up; an empty row enters at the bottom). */
  deleteRow(y: number) {
    for (let row = y; row < H; row++) {
      for (let x = 0; x < W; x++) {
        const below = row + 1 < H;
        this.px[row * W + x] = below ? this.px[(row + 1) * W + x] : null;
        this.tag[row * W + x] = below ? this.tag[(row + 1) * W + x] : null;
      }
    }
  }

  /** Move the whole picture down by `n` rows. */
  shiftDown(n: number) {
    if (n <= 0) return;
    for (let row = H - 1; row >= 0; row--) {
      for (let x = 0; x < W; x++) {
        const src = row - n;
        this.px[row * W + x] = src >= 0 ? this.px[src * W + x] : null;
        this.tag[row * W + x] = src >= 0 ? this.tag[src * W + x] : null;
      }
    }
  }

  /** Paint every non-empty pixel of `layer` over this canvas. */
  over(layer: PixelCanvas) {
    for (let i = 0; i < layer.px.length; i++) {
      if (layer.px[i]) {
        this.px[i] = layer.px[i];
        this.tag[i] = layer.tag[i];
      }
    }
  }

  clone(): PixelCanvas {
    const c = new PixelCanvas();
    for (let i = 0; i < this.px.length; i++) {
      c.px[i] = this.px[i];
      c.tag[i] = this.tag[i];
    }
    return c;
  }
}

export interface Run {
  x: number;
  y: number;
  w: number;
  c: string;
}

/** Merge horizontal runs of equal color → far fewer SVG rects. */
export function toRuns(
  px: readonly (string | null)[],
  width = W,
  height = H,
): Run[] {
  const runs: Run[] = [];
  for (let y = 0; y < height; y++) {
    let x = 0;
    while (x < width) {
      const c = px[y * width + x];
      if (!c) {
        x++;
        continue;
      }
      let w = 1;
      while (x + w < width && px[y * width + x + w] === c) w++;
      runs.push({ x, y, w, c });
      x += w;
    }
  }
  return runs;
}

/** Pixels of `b` that differ from `a` (used for blink / happy-eye overlays). */
export function diffRuns(
  a: readonly (string | null)[],
  b: readonly (string | null)[],
  width = W,
  height = H,
): Run[] {
  const only: (string | null)[] = b.map((c, i) => (c && c !== a[i] ? c : null));
  return toRuns(only, width, height);
}
