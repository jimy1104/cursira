// Tiny canvas game toolkit shared by the arcade games: input mapping,
// particles, screen shake, floating text and text/shape helpers.
// No dependencies — plain Canvas 2D.

export type Action =
  | 'left'
  | 'right'
  | 'up'
  | 'down'
  | 'fire'
  | 'jump'
  | 'switch'
  | 'action'
  | 'pause';

const KEYMAP: Record<string, Action[]> = {
  ArrowLeft: ['left'],
  KeyA: ['left'],
  ArrowRight: ['right'],
  KeyD: ['right'],
  ArrowUp: ['up', 'jump'],
  KeyW: ['up', 'jump'],
  ArrowDown: ['down'],
  KeyS: ['down'],
  Space: ['fire', 'jump', 'action'],
  Enter: ['action'],
  KeyE: ['action'],
  KeyQ: ['switch'],
  Tab: ['switch'],
  ShiftLeft: ['switch'],
  KeyP: ['pause'],
  Escape: ['pause'],
};

export class Input {
  private held = new Map<Action, number>();
  private edges = new Set<Action>();
  /** Analog stick from the touch joystick (-1..1). */
  stick = { x: 0, y: 0 };
  /** Taps/clicks in canvas CSS pixels since last frame. */
  taps: { x: number; y: number }[] = [];
  /** Pointer position (for aiming), null when not over the canvas. */
  pointer: { x: number; y: number } | null = null;
  pointerDown = false;
  /** Digits pressed this frame (1–9), handy for picking answers. */
  digits: number[] = [];

  keyDown(code: string): boolean {
    const acts = KEYMAP[code];
    const digit = /^(Digit|Numpad)([1-9])$/.exec(code);
    if (digit) this.digits.push(Number(digit[2]));
    if (!acts) return !!digit;
    for (const a of acts) this.press(a);
    return true;
  }

  keyUp(code: string) {
    const acts = KEYMAP[code];
    if (!acts) return;
    for (const a of acts) this.release(a);
  }

  press(a: Action) {
    const n = this.held.get(a) ?? 0;
    if (n === 0) this.edges.add(a);
    this.held.set(a, n + 1);
  }

  release(a: Action) {
    const n = this.held.get(a) ?? 0;
    this.held.set(a, Math.max(0, n - 1));
  }

  isDown(a: Action): boolean {
    // A tap shorter than one frame still counts as held for that frame.
    if ((this.held.get(a) ?? 0) > 0 || this.edges.has(a)) return true;
    if (a === 'left') return this.stick.x < -0.35;
    if (a === 'right') return this.stick.x > 0.35;
    if (a === 'up') return this.stick.y < -0.35;
    if (a === 'down') return this.stick.y > 0.35;
    return false;
  }

  hit(a: Action): boolean {
    return this.edges.has(a);
  }

  /** Horizontal axis combining keys and stick. */
  axisX(): number {
    if (Math.abs(this.stick.x) > 0.15) return this.stick.x;
    return (this.isDown('right') ? 1 : 0) - (this.isDown('left') ? 1 : 0);
  }

  axisY(): number {
    if (Math.abs(this.stick.y) > 0.15) return this.stick.y;
    return (this.isDown('down') ? 1 : 0) - (this.isDown('up') ? 1 : 0);
  }

  endFrame() {
    this.edges.clear();
    this.taps = [];
    this.digits = [];
  }

  reset() {
    this.held.clear();
    this.edges.clear();
    this.stick = { x: 0, y: 0 };
    this.taps = [];
    this.digits = [];
  }
}

/* ------------------------------------------------------------------ */
/* Effects                                                              */
/* ------------------------------------------------------------------ */

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 'dot' | 'ring' | 'bubble' | 'star';
  g: number;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  size: number;
}

export class Fx {
  particles: Particle[] = [];
  floaters: Floater[] = [];
  shakeT = 0;
  shakeAmp = 0;
  flashT = 0;
  flashColor = '#fff';
  /** Freeze frames after a big hit ("hit stop"). */
  hitStop = 0;
  constructor(public reduced = false) {}

  burst(
    x: number,
    y: number,
    color: string,
    n = 16,
    speed = 220,
    kind: Particle['kind'] = 'dot',
  ) {
    const count = this.reduced ? Math.ceil(n / 3) : n;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random() * 0.7);
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: 0,
        max: 0.5 + Math.random() * 0.5,
        size: 2 + Math.random() * 4,
        color,
        kind,
        g: kind === 'bubble' ? -120 : 260,
      });
    }
  }

  ring(x: number, y: number, color: string, size = 30) {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0,
      max: 0.45,
      size,
      color,
      kind: 'ring',
      g: 0,
    });
  }

  bubbles(x: number, y: number, n = 3) {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 8,
        y,
        vx: (Math.random() - 0.5) * 30,
        vy: -40 - Math.random() * 60,
        life: 0,
        max: 0.8 + Math.random() * 0.8,
        size: 2 + Math.random() * 3,
        color: 'rgba(200,240,255,0.8)',
        kind: 'bubble',
        g: -30,
      });
    }
  }

  float(x: number, y: number, text: string, color = '#fff', size = 22) {
    this.floaters.push({ x, y, text, color, life: 0, size });
  }

  shake(amp = 8, t = 0.3) {
    if (this.reduced) return;
    this.shakeAmp = Math.max(this.shakeAmp, amp);
    this.shakeT = Math.max(this.shakeT, t);
  }

  flash(color = 'rgba(255,80,80,0.35)', t = 0.18) {
    this.flashColor = color;
    this.flashT = this.reduced ? Math.min(t, 0.08) : t;
  }

  update(dt: number) {
    this.shakeT = Math.max(0, this.shakeT - dt);
    if (this.shakeT === 0) this.shakeAmp = 0;
    this.flashT = Math.max(0, this.flashT - dt);
    for (const p of this.particles) {
      p.life += dt;
      p.vy += p.g * dt;
      p.vx *= 0.98;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.life < p.max);
    for (const f of this.floaters) {
      f.life += dt;
      f.y -= 40 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life < 1);
  }

  /** Call before drawing the world. Returns true if a transform was pushed. */
  applyShake(ctx: CanvasRenderingContext2D) {
    if (this.shakeT <= 0) return;
    const k = this.shakeAmp * (this.shakeT / 0.3);
    ctx.translate((Math.random() - 0.5) * k, (Math.random() - 0.5) * k);
  }

  drawParticles(ctx: CanvasRenderingContext2D) {
    for (const p of this.particles) {
      const a = 1 - p.life / p.max;
      ctx.globalAlpha = Math.max(0, a);
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4 * a;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 + (p.life / p.max) * 1.6), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'bubble') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'star') {
        ctx.fillStyle = p.color;
        star(ctx, p.x, p.y, p.size * 1.6, p.life * 8);
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawFloaters(ctx: CanvasRenderingContext2D) {
    for (const f of this.floaters) {
      const a = 1 - f.life;
      const s = f.life < 0.15 ? 0.6 + (f.life / 0.15) * 0.6 : 1.2 - f.life * 0.2;
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = `800 ${Math.round(f.size * s)}px ${FONT()}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const half = ctx.measureText(f.text).width / 2 + 6;
      const cw = ctx.canvas.clientWidth || ctx.canvas.width;
      const x = half * 2 > cw ? cw / 2 : clamp(f.x, half, cw - half);
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(4,20,40,0.85)';
      ctx.strokeText(f.text, x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, x, f.y);
    }
    ctx.globalAlpha = 1;
  }

  drawFlash(ctx: CanvasRenderingContext2D, w: number, h: number) {
    if (this.flashT <= 0) return;
    ctx.globalAlpha = Math.min(1, this.flashT / 0.18);
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
  }
}

/* ------------------------------------------------------------------ */
/* Drawing helpers                                                      */
/* ------------------------------------------------------------------ */

let fontFamily = 'system-ui, sans-serif';
export const FONT = () => fontFamily;
export function setFont(f: string) {
  if (f) fontFamily = f;
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function star(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rot = 0,
) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
    const rad = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();
}

/** Greedy word wrap; long words are hard-split. Adds "…" past maxLines. */
export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 3,
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  const pushWord = (w: string) => {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width <= maxWidth || !line) {
      line = test;
    } else {
      lines.push(line);
      line = w;
    }
  };
  for (const w of words) {
    if (ctx.measureText(w).width > maxWidth) {
      let chunk = '';
      for (const ch of w) {
        if (ctx.measureText(chunk + ch).width > maxWidth) {
          pushWord(chunk);
          chunk = ch;
        } else chunk += ch;
      }
      pushWord(chunk);
    } else pushWord(w);
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth)
      last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

/** Draw wrapped, centred text. Returns the block height. */
export function drawTextBlock(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  opts: {
    size?: number;
    weight?: number;
    color?: string;
    maxLines?: number;
    align?: CanvasTextAlign;
    stroke?: string;
    lineHeight?: number;
  } = {},
): number {
  const size = opts.size ?? 16;
  ctx.font = `${opts.weight ?? 700} ${size}px ${FONT()}`;
  ctx.textAlign = opts.align ?? 'center';
  ctx.textBaseline = 'top';
  const lines = wrapText(ctx, text, maxWidth, opts.maxLines ?? 3);
  const lh = opts.lineHeight ?? size * 1.2;
  lines.forEach((l, i) => {
    if (opts.stroke) {
      ctx.lineWidth = Math.max(3, size / 4);
      ctx.strokeStyle = opts.stroke;
      ctx.lineJoin = 'round';
      ctx.strokeText(l, x, y + i * lh);
    }
    ctx.fillStyle = opts.color ?? '#fff';
    ctx.fillText(l, x, y + i * lh);
  });
  return lines.length * lh;
}

/** Fit text into a box by shrinking the font. Returns chosen size + lines. */
export function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxHeight: number,
  maxSize = 18,
  minSize = 9,
  weight = 700,
): { size: number; lines: string[] } {
  for (let size = maxSize; size >= minSize; size--) {
    ctx.font = `${weight} ${size}px ${FONT()}`;
    const maxLines = Math.max(1, Math.floor(maxHeight / (size * 1.15)));
    // Prefer a smaller font over breaking a word in the middle.
    const splitsWord = text
      .split(/\s+/)
      .some((w) => ctx.measureText(w).width > maxWidth);
    if (splitsWord && size > minSize) continue;
    const lines = wrapText(ctx, text, maxWidth, 99);
    if (lines.length <= maxLines) return { size, lines };
  }
  ctx.font = `${weight} ${minSize}px ${FONT()}`;
  const maxLines = Math.max(1, Math.floor(maxHeight / (minSize * 1.15)));
  return { size: minSize, lines: wrapText(ctx, text, maxWidth, maxLines) };
}

export function drawFitted(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  cy: number,
  maxWidth: number,
  maxHeight: number,
  color = '#fff',
  maxSize = 18,
  weight = 700,
) {
  const { size, lines } = fitText(ctx, text, maxWidth, maxHeight, maxSize, 9, weight);
  ctx.font = `${weight} ${size}px ${FONT()}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  const lh = size * 1.15;
  const top = cy - ((lines.length - 1) * lh) / 2;
  lines.forEach((l, i) => ctx.fillText(l, cx, top + i * lh));
}

/** Ocean backdrop: deep gradient, light shafts and drifting motes. */
export function drawOcean(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  t: number,
  top = '#0b4f7a',
  bottom = '#031a33',
) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    const x = ((i * 0.31 + 0.1) * w + Math.sin(t * 0.3 + i) * 30) % w;
    const grad = ctx.createLinearGradient(x, 0, x + 60, h);
    grad.addColorStop(0, 'rgba(120,220,255,0.10)');
    grad.addColorStop(1, 'rgba(120,220,255,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - 20, 0);
    ctx.lineTo(x + 40, 0);
    ctx.lineTo(x + 140, h);
    ctx.lineTo(x + 40, h);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(200,240,255,0.25)';
  for (let i = 0; i < 24; i++) {
    const x = (i * 97.3 + Math.sin(t * 0.5 + i) * 12) % w;
    const y = (h - ((t * (8 + (i % 5) * 4) + i * 53) % (h + 20))) % h;
    ctx.beginPath();
    ctx.arc(x, y, 1 + (i % 3), 0, Math.PI * 2);
    ctx.fill();
  }
}

export const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const PALETTE = {
  coral: '#ff7a59',
  pink: '#ff5fa2',
  yellow: '#ffd84d',
  mint: '#5ef2c2',
  cyan: '#5ad7ff',
  violet: '#a98bff',
  ink: '#05182e',
  white: '#ffffff',
};

/** Answer colours shared by every game (A, B, C, D…). */
export const ANSWER_COLORS = ['#ff6b8b', '#ffc94d', '#4de3a5', '#5ab8ff', '#b78cff', '#ff9d5c'];
export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
