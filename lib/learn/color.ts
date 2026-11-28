// Color math shared by the pixel avatar, the room background and the pickers.
// Pure functions, no DOM – unit tested in lib/learn/avatar/__tests__.

export interface Rgb {
  r: number;
  g: number;
  b: number;
}
export interface Hsv {
  h: number; // 0–360
  s: number; // 0–1
  v: number; // 0–1
}

const HEX_RE = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function isHex(value: unknown): value is string {
  return typeof value === 'string' && HEX_RE.test(value.trim());
}

/** "#ABC" / "abc" / "#aabbcc" → "#aabbcc"; null when invalid. */
export function normalizeHex(value: string): string | null {
  const m = HEX_RE.exec(value.trim());
  if (!m) return null;
  let h = m[1].toLowerCase();
  if (h.length === 3) h = h.replace(/./g, (c) => c + c);
  return `#${h}`;
}

const clamp = (n: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, n));
const byte = (n: number) => clamp(Math.round(n), 0, 255);

export function hexToRgb(hex: string): Rgb {
  const h = normalizeHex(hex) ?? '#000000';
  const n = Number.parseInt(h.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export function rgbToHex({ r, g, b }: Rgb): string {
  return `#${[r, g, b].map((c) => byte(c).toString(16).padStart(2, '0')).join('')}`;
}

export function rgbToHsv({ r, g, b }: Rgb): Hsv {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d !== 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max === 0 ? 0 : d / max, v: max };
}

export function hsvToRgb({ h, s, v }: Hsv): Rgb {
  const hh = (((h % 360) + 360) % 360) / 60;
  const c = v * s;
  const x = c * (1 - Math.abs((hh % 2) - 1));
  const m = v - c;
  const [r, g, b] =
    hh < 1
      ? [c, x, 0]
      : hh < 2
        ? [x, c, 0]
        : hh < 3
          ? [0, c, x]
          : hh < 4
            ? [0, x, c]
            : hh < 5
              ? [x, 0, c]
              : [c, 0, x];
  return {
    r: byte((r + m) * 255),
    g: byte((g + m) * 255),
    b: byte((b + m) * 255),
  };
}

/** h 0–360, s/l 0–1. */
export function hslToHex(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return rgbToHex({ r: f(0) * 255, g: f(8) * 255, b: f(4) * 255 });
}

export const hexToHsv = (hex: string) => rgbToHsv(hexToRgb(hex));
export const hsvToHex = (hsv: Hsv) => rgbToHex(hsvToRgb(hsv));

/** Linear mix of two colors, t=0 → a, t=1 → b. */
export function mix(a: string, b: string, t: number): string {
  const x = hexToRgb(a);
  const y = hexToRgb(b);
  return rgbToHex({
    r: x.r + (y.r - x.r) * t,
    g: x.g + (y.g - x.g) * t,
    b: x.b + (y.b - x.b) * t,
  });
}

/**
 * Pixel-art shading: amount < 0 darkens and shifts hue toward purple/blue,
 * amount > 0 lightens and shifts toward warm yellow (hue-shifted ramps look
 * hand-painted instead of "grey multiply").
 */
export function shade(hex: string, amount: number): string {
  const { h, s, v } = hexToHsv(hex);
  if (amount < 0) {
    const t = -amount;
    const target = 250; // cool shadows
    const dh = ((target - h + 540) % 360) - 180;
    return hsvToHex({
      h: h + dh * 0.12 * t,
      s: clamp(s + 0.12 * t * (s > 0.05 ? 1 : 0), 0, 1),
      v: clamp(v * (1 - 0.42 * t), 0, 1),
    });
  }
  const t = amount;
  const target = 50; // warm lights
  const dh = ((target - h + 540) % 360) - 180;
  return hsvToHex({
    h: h + dh * 0.08 * t,
    s: clamp(s * (1 - 0.28 * t), 0, 1),
    v: clamp(v + (1 - v) * 0.55 * t + 0.06 * t, 0, 1),
  });
}

/** Relative luminance (WCAG), 0–1. */
export function luminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const lin = (c: number) => {
    const n = c / 255;
    return n <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Black or white ink, whichever reads better on `hex`. */
export function readableInk(hex: string): '#0b1b2b' | '#ffffff' {
  return luminance(hex) > 0.42 ? '#0b1b2b' : '#ffffff';
}

/** Tiny deterministic PRNG (mulberry32) for seeds → looks. */
export function seededRandom(seed: string | number): () => number {
  let a =
    typeof seed === 'number'
      ? seed >>> 0
      : Array.from(seed).reduce(
          (h, ch) => Math.imul(h ^ ch.charCodeAt(0), 2654435761) >>> 0,
          2166136261,
        );
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
