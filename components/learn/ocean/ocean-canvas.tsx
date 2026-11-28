'use client';

import { useEffect, useRef } from 'react';
import { onOcean } from '@/lib/learn/ocean-events';
import type { OceanEvent } from '@/lib/learn/types';

/**
 * Full-screen animated sea rendered with a single 2D canvas.
 *
 * Layers (back → front): depth gradient, god rays, surface waves seen from
 * below, parallax sea-floor silhouettes with swaying kelp and coral, animated
 * caustics, marine snow, bubbles, ripples and event effects (swell, murk,
 * light burst), vignette.
 *
 * Reacts to the ocean event bus: correct / wrong / complete / idle.
 */

type Bubble = {
  x: number;
  y: number;
  r: number;
  vy: number;
  phase: number;
  wobble: number;
};

type Ripple = {
  x: number;
  y: number;
  r: number;
  max: number;
  age: number;
  life: number;
  kind: 'light' | 'murky' | 'pop';
};

type Speck = { x: number; y: number; z: number; vx: number; tw: number };

type Silt = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  age: number;
  life: number;
};

type Kelp = {
  x: number;
  layer: number;
  height: number;
  segs: number;
  width: number;
  color: string;
  phase: number;
};

type CoralBranch = {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  w: number;
  level: number;
};

type Coral = {
  x: number;
  color: string;
  tip: string;
  branches: CoralBranch[];
  phase: number;
};

const FLOOR_LAYERS = [
  { depth: 0.25, base: 0.8, amp: 0.07, color: '#0b3d5c', seed: 1.3 },
  { depth: 0.55, base: 0.87, amp: 0.06, color: '#072c45', seed: 2.7 },
  { depth: 1, base: 0.94, amp: 0.05, color: '#03192b', seed: 4.1 },
] as const;

const rand = (a: number, b: number) => a + Math.random() * (b - a);

function floorY(x: number, layer: number, W: number, H: number) {
  const L = FLOOR_LAYERS[layer];
  const s = L.seed;
  const n =
    Math.sin(x * 0.0042 + s) * 0.55 +
    Math.sin(x * 0.011 + s * 2.3) * 0.3 +
    Math.sin(x * 0.029 + s * 5.1) * 0.15;
  // Keep the floor a bit lower on narrow (phone) screens.
  const narrow = W < 640 ? 0.03 : 0;
  return H * (L.base + narrow) - H * L.amp * (0.5 + 0.5 * n);
}

function buildCoral(x: number, scale: number): Coral {
  const branches: CoralBranch[] = [];
  const grow = (
    x1: number,
    y1: number,
    angle: number,
    len: number,
    w: number,
    level: number,
  ) => {
    const x2 = x1 + Math.cos(angle) * len;
    const y2 = y1 + Math.sin(angle) * len;
    branches.push({ x1, y1, x2, y2, w, level });
    if (level >= 3) return;
    const kids = level === 0 ? 3 : 2;
    for (let k = 0; k < kids; k++) {
      const spread = (k - (kids - 1) / 2) * rand(0.35, 0.6);
      grow(x2, y2, angle + spread, len * rand(0.6, 0.8), w * 0.68, level + 1);
    }
  };
  grow(0, 0, -Math.PI / 2 + rand(-0.15, 0.15), 26 * scale, 7 * scale, 0);
  const warm = Math.random() < 0.6;
  return {
    x,
    color: warm ? '#c4553f' : '#b8475f',
    tip: warm ? '#ff9a5a' : '#ff7a8a',
    branches,
    phase: rand(0, Math.PI * 2),
  };
}

export function OceanCanvas({ className }: { className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const maybeCtx = canvas.getContext('2d', { alpha: false });
    if (!maybeCtx) return;
    const ctx: CanvasRenderingContext2D = maybeCtx;

    const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reduced = reducedQuery.matches;

    // ---- scene state -------------------------------------------------------
    let W = 0;
    let H = 0;
    let dpr = 1;
    let t = 20;
    let last = performance.now();
    let raf = 0;
    let running = false;

    let swell = 0; // surface swell energy (correct / complete)
    let murk = 0; // murky tint (wrong)
    let chop = 0; // choppy high frequency surface (wrong)
    let flash = 0; // light burst (complete)
    let calm = 0; // idle calm-down
    let pulseY = -1; // light pressure wave travelling down
    let pulseStrength = 0;
    let bubbleTimer = 0;

    const parallax = { x: 0, y: 0, tx: 0, ty: 0 };

    const bubbles: Bubble[] = [];
    const ripples: Ripple[] = [];
    const silt: Silt[] = [];
    let specks: Speck[] = [];
    let kelps: Kelp[] = [];
    let corals: Coral[] = [];
    let vents: number[] = [];

    // ---- caustics (low-res procedural texture, upscaled) -----------------
    const caustic = document.createElement('canvas');
    const cctx = caustic.getContext('2d');
    let cImg: ImageData | null = null;
    let cw = 96;
    let ch = 60;
    let causticFrame = 0;

    const surfaceBase = () => Math.max(44, H * 0.085);

    function setupScene() {
      const rect = canvas?.getBoundingClientRect();
      W = Math.max(1, Math.round(rect?.width ?? window.innerWidth));
      H = Math.max(1, Math.round(rect?.height ?? window.innerHeight));
      const maxDpr = W * H > 1_600_000 ? 1 : 1.5;
      dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
      if (!canvas) return;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);

      // ~6000 caustic cells regardless of aspect ratio.
      cw = Math.max(40, Math.round(Math.sqrt((6000 * W) / H)));
      ch = Math.max(40, Math.round(6000 / cw));
      caustic.width = cw;
      caustic.height = ch;
      cImg = cctx ? cctx.createImageData(cw, ch) : null;

      const count = Math.round((W * H) / 14000);
      specks = Array.from({ length: Math.min(140, count) }, () => ({
        x: Math.random() * W,
        y: rand(surfaceBase(), H),
        z: rand(0.25, 1),
        vx: rand(-4, 4),
        tw: rand(0, Math.PI * 2),
      }));

      kelps = [];
      const kelpCount = Math.max(6, Math.round(W / 85));
      for (let i = 0; i < kelpCount; i++) {
        const layer = Math.random() < 0.55 ? 1 : 2;
        kelps.push({
          x: rand(-60, W + 60),
          layer,
          height: H * rand(0.1, layer === 2 ? 0.3 : 0.22),
          segs: 12,
          width: layer === 2 ? rand(5, 8) : rand(3, 5),
          color: layer === 2 ? '#0f4f45' : '#0c4250',
          phase: rand(0, Math.PI * 2),
        });
      }

      corals = [];
      const coralCount = Math.max(3, Math.round(W / 260));
      for (let i = 0; i < coralCount; i++) {
        corals.push(
          buildCoral(rand(0, W), W < 640 ? rand(0.7, 0.95) : rand(0.9, 1.4)),
        );
      }

      vents = [rand(0.1, 0.3), rand(0.45, 0.6), rand(0.7, 0.92)].map(
        (f) => f * W,
      );
    }

    // ---- effects -----------------------------------------------------------
    function spawnBubble(x: number, y: number, fast = 1) {
      if (bubbles.length > 220) bubbles.shift();
      const r = rand(1.4, 5.5);
      bubbles.push({
        x,
        y,
        r,
        vy: -(18 + r * 11) * fast * rand(0.85, 1.2),
        phase: rand(0, Math.PI * 2),
        wobble: rand(0.4, 1.1),
      });
    }

    function burst(n: number, x0: number, x1: number, y0: number, y1: number) {
      for (let i = 0; i < n; i++)
        spawnBubble(rand(x0, x1), rand(y0, y1), rand(1.2, 2));
    }

    function handle(event: OceanEvent) {
      calm = event === 'idle' ? 1 : 0;
      if (reduced) {
        // No motion: just a brief colour cue.
        if (event === 'wrong') murk = 0.6;
        if (event === 'complete') flash = 0.6;
        if (event === 'correct') flash = 0.25;
        kick();
        return;
      }
      switch (event) {
        case 'correct': {
          swell = Math.min(swell + 2.6, 5);
          pulseY = surfaceBase();
          pulseStrength = 1;
          flash = Math.max(flash, 0.18);
          ripples.push({
            x: W / 2,
            y: surfaceBase() + 6,
            r: 6,
            max: W * 0.65,
            age: 0,
            life: 1.6,
            kind: 'light',
          });
          burst(38, W * 0.15, W * 0.85, H * 0.65, H * 0.98);
          break;
        }
        case 'wrong': {
          murk = 1;
          chop = 1;
          swell *= 0.5;
          ripples.push({
            x: W / 2,
            y: H * 0.45,
            r: 10,
            max: Math.min(W, H) * 0.55,
            age: 0,
            life: 0.9,
            kind: 'murky',
          });
          for (let i = 0; i < 46; i++) {
            const x = rand(0, W);
            silt.push({
              x,
              y: floorY(x, 2, W, H) + rand(-6, 10),
              vx: rand(-14, 14),
              vy: rand(-28, -6),
              r: rand(10, 34),
              age: 0,
              life: rand(1.2, 2.2),
            });
          }
          break;
        }
        case 'complete': {
          swell = 6;
          flash = 1;
          pulseY = surfaceBase();
          pulseStrength = 1.6;
          for (let k = 0; k < 3; k++) {
            ripples.push({
              x: W / 2,
              y: surfaceBase() + 6,
              r: 4 + k * 50,
              max: W * (0.8 + k * 0.15),
              age: -k * 0.22,
              life: 2,
              kind: 'light',
            });
          }
          burst(110, 0, W, H * 0.4, H);
          break;
        }
        case 'idle': {
          swell *= 0.3;
          murk = 0;
          chop = 0;
          break;
        }
      }
      kick();
    }

    // ---- drawing -------------------------------------------------------------
    function wave(x: number, layer: number) {
      const baseAmp = (4 + layer * 2.5) * (1 - 0.45 * calm);
      const w =
        Math.sin(x * 0.011 + t * 1.05 + layer * 1.7) * 0.55 +
        Math.sin(x * 0.026 - t * 1.6 + layer * 2.9) * 0.3 +
        Math.sin(x * 0.057 + t * 2.4 + layer) * 0.15;
      const sw = Math.sin(x * 0.0055 - t * 2.3 + layer * 0.6) * swell * 7;
      const cp = Math.sin(x * 0.09 + t * 11 + layer) * chop * 3.5;
      return w * baseAmp + sw + cp;
    }

    function drawBackground() {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#3fb8d0');
      g.addColorStop(0.12, '#1a87a8');
      g.addColorStop(0.42, '#0b4d75');
      g.addColorStop(0.75, '#062a4b');
      g.addColorStop(1, '#020f20');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    function drawRays() {
      const c = ctx;
      c.save();
      c.globalCompositeOperation = 'lighter';
      const n = W < 640 ? 5 : 8;
      const boost = (1 + flash * 3 + swell * 0.12) * (1 - murk * 0.7);
      for (let i = 0; i < n; i++) {
        const sway = Math.sin(t * 0.13 + i * 1.9) * 50;
        const x =
          ((i + 0.5) / n) * W * 1.25 - W * 0.12 + sway + parallax.x * 18;
        const topW = 26 + ((i * 37) % 60);
        const len = H * (0.7 + ((i * 13) % 20) / 100);
        const slant = len * 0.22;
        const a =
          (0.05 + 0.04 * Math.sin(t * 0.7 + i * 1.7) ** 2) * boost * 1.1;
        const g = c.createLinearGradient(0, 0, 0, len);
        g.addColorStop(0, `rgba(190,245,255,${a})`);
        g.addColorStop(0.5, `rgba(120,210,240,${a * 0.45})`);
        g.addColorStop(1, 'rgba(80,180,230,0)');
        c.fillStyle = g;
        c.beginPath();
        c.moveTo(x - topW / 2, 0);
        c.lineTo(x + topW / 2, 0);
        c.lineTo(x + slant + topW * 1.8, len);
        c.lineTo(x + slant - topW * 1.2, len);
        c.closePath();
        c.fill();
      }
      c.restore();
    }

    function drawSurface() {
      const c = ctx;
      const sy = surfaceBase();
      const step = W < 640 ? 10 : 8;
      for (let layer = 2; layer >= 0; layer--) {
        const off = parallax.x * (6 - layer * 2);
        c.beginPath();
        c.moveTo(0, 0);
        for (let x = 0; x <= W + step; x += step) {
          c.lineTo(x, sy + layer * 9 + wave(x + off, layer));
        }
        c.lineTo(W, 0);
        c.closePath();
        c.fillStyle = `rgba(150,230,248,${0.11 + (2 - layer) * 0.05})`;
        c.fill();
      }
      // Bright, wobbling waterline highlight with glints.
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.lineWidth = 2;
      c.strokeStyle = `rgba(225,252,255,${0.45 + swell * 0.06})`;
      c.beginPath();
      for (let x = 0; x <= W + step; x += step) {
        const y = sy + wave(x + parallax.x * 6, 0);
        if (x === 0) c.moveTo(x, y);
        else c.lineTo(x, y);
      }
      c.stroke();
      // Glints sliding along the surface.
      for (let i = 0; i < 18; i++) {
        const gx =
          ((((i * 97.3 + t * (14 + (i % 5) * 6)) % (W + 80)) + W + 80) %
            (W + 80)) -
          40;
        const gy = sy + wave(gx + parallax.x * 6, 0) + 2;
        const a = 0.25 + 0.25 * Math.sin(t * 3 + i * 2.1);
        c.fillStyle = `rgba(255,255,255,${Math.max(0, a)})`;
        c.fillRect(gx - 6, gy - 1, 12 + (i % 3) * 6, 2);
      }
      c.restore();
      // Soft glow under the surface.
      const g = c.createLinearGradient(0, sy - 10, 0, sy + 90);
      g.addColorStop(0, 'rgba(180,240,255,0.18)');
      g.addColorStop(1, 'rgba(180,240,255,0)');
      c.fillStyle = g;
      c.fillRect(0, sy - 10, W, 100);
    }

    function heave() {
      return Math.sin(t * 1.4) * swell * 2.5 + Math.sin(t * 0.35) * 2;
    }

    function drawFloor(layer: number) {
      const c = ctx;
      const L = FLOOR_LAYERS[layer];
      const ox = parallax.x * 40 * L.depth + Math.sin(t * 0.05) * 12 * L.depth;
      const oy = parallax.y * 10 * L.depth + heave() * L.depth;
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W + 12; x += 12) {
        c.lineTo(x, floorY(x - ox, layer, W, H) + oy);
      }
      c.lineTo(W, H);
      c.closePath();
      c.fillStyle = L.color;
      c.fill();
      if (layer === 2) {
        // Sandy top edge catching light.
        c.strokeStyle = 'rgba(120,190,200,0.12)';
        c.lineWidth = 2;
        c.stroke();
      }
    }

    function drawKelp(layer: number) {
      const c = ctx;
      const L = FLOOR_LAYERS[layer];
      const ox = parallax.x * 40 * L.depth + Math.sin(t * 0.05) * 12 * L.depth;
      const oy = parallax.y * 10 * L.depth + heave() * L.depth;
      c.lineCap = 'round';
      for (const k of kelps) {
        if (k.layer !== layer) continue;
        const bx = k.x + ox;
        let x = bx;
        let y = floorY(k.x, layer, W, H) + oy + 4;
        const segLen = k.height / k.segs;
        for (let s = 0; s < k.segs; s++) {
          const f = s / k.segs;
          const bend =
            Math.sin(t * 0.9 + k.phase + s * 0.35) * (0.18 + f * 0.5) +
            Math.sin(t * 2.2 + k.phase) * swell * 0.04 * f;
          const nx = x + Math.sin(bend) * segLen;
          const ny = y - Math.cos(bend) * segLen;
          c.strokeStyle = k.color;
          c.lineWidth = k.width * (1 - f * 0.7);
          c.beginPath();
          c.moveTo(x, y);
          c.lineTo(nx, ny);
          c.stroke();
          // Leaves
          if (s % 3 === 1) {
            c.fillStyle = k.color;
            c.beginPath();
            c.ellipse(
              nx + 4,
              ny,
              k.width * 1.4,
              k.width * 0.55,
              bend + 0.6,
              0,
              Math.PI * 2,
            );
            c.fill();
          }
          x = nx;
          y = ny;
        }
      }
    }

    function drawCoral() {
      const c = ctx;
      const L = FLOOR_LAYERS[2];
      const ox = parallax.x * 40 * L.depth + Math.sin(t * 0.05) * 12 * L.depth;
      const oy = parallax.y * 10 * L.depth + heave() * L.depth;
      c.lineCap = 'round';
      for (const cr of corals) {
        const bx = cr.x + ox;
        const by = floorY(cr.x, 2, W, H) + oy + 6;
        const sway = Math.sin(t * 0.8 + cr.phase) * 0.6;
        for (const b of cr.branches) {
          const k = b.level * sway;
          c.strokeStyle = cr.color;
          c.lineWidth = b.w;
          c.beginPath();
          c.moveTo(bx + b.x1 + k * 0.6, by + b.y1);
          c.lineTo(bx + b.x2 + k, by + b.y2);
          c.stroke();
          if (b.level === 3) {
            c.fillStyle = cr.tip;
            c.beginPath();
            c.arc(bx + b.x2 + k, by + b.y2, b.w * 0.9 + 1, 0, Math.PI * 2);
            c.fill();
          }
        }
      }
    }

    function updateCaustics() {
      if (!cctx || !cImg) return;
      const data = cImg.data;
      const time = t * 0.5 + 23;
      const TAU = 6.28318;
      const scaleX = (W / H) * 2.2;
      const scaleY = 2.2;
      const inten = 0.005;
      const pxOff = parallax.x * 0.15;
      for (let j = 0; j < ch; j++) {
        const v = j / ch;
        // Strong under the surface, fades in mid water, returns on the floor.
        const fadeTop = Math.max(0, 1 - v / 0.5) ** 1.4;
        const fadeFloor = v > 0.72 ? Math.min(1, (v - 0.72) / 0.12) * 0.55 : 0;
        const fade = fadeTop * 0.95 + fadeFloor;
        for (let k = 0; k < cw; k++) {
          const idx = (j * cw + k) * 4;
          if (fade <= 0.01) {
            data[idx] = 0;
            data[idx + 1] = 0;
            data[idx + 2] = 0;
            data[idx + 3] = 255;
            continue;
          }
          const px = (k / cw) * TAU * scaleX - 250 + pxOff;
          const py = v * TAU * scaleY - 250;
          let ix = px;
          let iy = py;
          let cc = 1;
          for (let n = 0; n < 4; n++) {
            const tt = time * (1 - 3.5 / (n + 1));
            const nx = px + Math.cos(tt - ix) + Math.sin(tt + iy);
            const ny = py + Math.sin(tt - iy) + Math.cos(tt + ix);
            ix = nx;
            iy = ny;
            const a = px / (Math.sin(ix + tt) / inten);
            const b = py / (Math.cos(iy + tt) / inten);
            cc += 1 / Math.sqrt(a * a + b * b);
          }
          cc /= 4;
          cc = 1.17 - cc ** 1.4;
          let I = Math.abs(cc) ** 8 * fade;
          if (I > 1) I = 1;
          data[idx] = I * 150;
          data[idx + 1] = I * 225;
          data[idx + 2] = I * 245;
          data[idx + 3] = 255;
        }
      }
      cctx.putImageData(cImg, 0, 0);
    }

    function drawCaustics() {
      const c = ctx;
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.globalAlpha = (0.55 + flash * 0.4) * (1 - murk * 0.6);
      c.imageSmoothingEnabled = true;
      c.drawImage(caustic, 0, 0, W, H);
      c.restore();
    }

    function drawSpecks(dt: number, near: boolean) {
      const c = ctx;
      for (const s of specks) {
        if (near !== s.z > 0.7) continue;
        s.x += (s.vx + Math.sin(t * 0.3 + s.tw) * 3) * dt * s.z;
        s.y += (Math.sin(t * 0.5 + s.tw) * 2 + 3) * dt * s.z;
        if (s.x < -10) s.x = W + 10;
        if (s.x > W + 10) s.x = -10;
        if (s.y > H + 10) s.y = surfaceBase();
        const x = s.x + parallax.x * 30 * s.z;
        const y = s.y + parallax.y * 12 * s.z + heave() * s.z;
        const a = (0.12 + 0.35 * s.z) * (0.7 + 0.3 * Math.sin(t * 2 + s.tw));
        c.fillStyle = `rgba(200,235,245,${a})`;
        const r = 0.6 + s.z * 1.3;
        c.fillRect(x - r / 2, y - r / 2, r, r);
      }
    }

    function drawBubbles(dt: number) {
      const c = ctx;
      const sy = surfaceBase();
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y += b.vy * dt;
        b.phase += dt * (2 + b.wobble * 2);
        const x = b.x + Math.sin(b.phase) * b.r * b.wobble + parallax.x * 22;
        const surface = sy + wave(x, 0);
        if (b.y < surface + b.r) {
          bubbles.splice(i, 1);
          if (b.r > 3.2 && ripples.length < 40) {
            ripples.push({
              x,
              y: surface + 2,
              r: 2,
              max: 18 + b.r * 4,
              age: 0,
              life: 0.7,
              kind: 'pop',
            });
          }
          continue;
        }
        // Bubbles grow slightly as they rise (less pressure).
        const r = b.r * (1 + (1 - b.y / H) * 0.35);
        // Guard: after a big resize (e.g. full-page screenshots) r can go negative.
        if (!(r > 0)) continue;
        c.beginPath();
        c.ellipse(x, b.y, r * 1.05, r * 0.95, 0, 0, Math.PI * 2);
        c.fillStyle = 'rgba(170,230,255,0.10)';
        c.fill();
        c.lineWidth = 1;
        c.strokeStyle = 'rgba(210,248,255,0.55)';
        c.stroke();
        c.beginPath();
        c.arc(x - r * 0.35, b.y - r * 0.35, r * 0.3, 0, Math.PI * 2);
        c.fillStyle = 'rgba(255,255,255,0.75)';
        c.fill();
      }
    }

    function drawRipples(dt: number) {
      const c = ctx;
      c.save();
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i];
        rp.age += dt;
        if (rp.age < 0) continue;
        const p = rp.age / rp.life;
        if (p >= 1) {
          ripples.splice(i, 1);
          continue;
        }
        const ease = 1 - (1 - p) ** 3;
        const r = rp.r + (rp.max - rp.r) * ease;
        const alpha = (1 - p) ** 1.5;
        const flat = rp.kind === 'murky' ? 0.55 : 0.22;
        if (rp.kind === 'murky') {
          c.globalCompositeOperation = 'source-over';
          c.strokeStyle = `rgba(40,45,25,${alpha * 0.55})`;
          c.lineWidth = 14 * (1 - p) + 2;
        } else {
          c.globalCompositeOperation = 'lighter';
          c.strokeStyle = `rgba(210,250,255,${alpha * (rp.kind === 'pop' ? 0.35 : 0.6)})`;
          c.lineWidth = rp.kind === 'pop' ? 1 : 3 * (1 - p) + 1;
        }
        for (let ring = 0; ring < (rp.kind === 'pop' ? 1 : 3); ring++) {
          const rr = r - ring * (rp.kind === 'murky' ? 26 : 18);
          if (rr <= 0) continue;
          c.beginPath();
          c.ellipse(rp.x, rp.y, rr, rr * flat, 0, 0, Math.PI * 2);
          c.stroke();
        }
      }
      c.restore();
    }

    function drawPulse(dt: number) {
      if (pulseY < 0) return;
      const c = ctx;
      pulseY += dt * H * 0.7;
      if (pulseY > H + 120) {
        pulseY = -1;
        return;
      }
      const band = 140;
      const g = c.createLinearGradient(0, pulseY - band, 0, pulseY + band);
      const a = 0.16 * pulseStrength * (1 - pulseY / (H + 120));
      g.addColorStop(0, 'rgba(160,240,255,0)');
      g.addColorStop(0.5, `rgba(160,240,255,${a})`);
      g.addColorStop(1, 'rgba(160,240,255,0)');
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = g;
      c.fillRect(0, pulseY - band, W, band * 2);
      c.restore();
    }

    function drawSilt(dt: number) {
      const c = ctx;
      for (let i = silt.length - 1; i >= 0; i--) {
        const s = silt[i];
        s.age += dt;
        if (s.age > s.life) {
          silt.splice(i, 1);
          continue;
        }
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vy *= 0.98;
        const p = s.age / s.life;
        const r = s.r * (0.6 + p);
        const a = Math.sin(p * Math.PI) * 0.22;
        const g = c.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
        g.addColorStop(0, `rgba(90,85,55,${a})`);
        g.addColorStop(1, 'rgba(90,85,55,0)');
        c.fillStyle = g;
        c.fillRect(s.x - r, s.y - r, r * 2, r * 2);
      }
    }

    function drawOverlays() {
      const c = ctx;
      if (murk > 0.01) {
        c.fillStyle = `rgba(48,58,34,${murk * 0.42})`;
        c.fillRect(0, 0, W, H);
      }
      if (flash > 0.01) {
        c.save();
        c.globalCompositeOperation = 'lighter';
        const g = c.createRadialGradient(
          W / 2,
          -H * 0.05,
          0,
          W / 2,
          -H * 0.05,
          Math.max(W, H) * 1.05,
        );
        g.addColorStop(0, `rgba(255,236,190,${flash * 0.6})`);
        g.addColorStop(0.35, `rgba(255,190,130,${flash * 0.22})`);
        g.addColorStop(1, 'rgba(255,190,130,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, W, H);
        c.restore();
      }
      // Vignette for depth.
      const v = c.createRadialGradient(
        W / 2,
        H * 0.42,
        Math.min(W, H) * 0.35,
        W / 2,
        H * 0.5,
        Math.max(W, H) * 0.85,
      );
      v.addColorStop(0, 'rgba(0,8,20,0)');
      v.addColorStop(1, 'rgba(0,8,20,0.55)');
      c.fillStyle = v;
      c.fillRect(0, 0, W, H);
    }

    function render(dt: number) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      parallax.x += (parallax.tx - parallax.x) * Math.min(1, dt * 2);
      parallax.y += (parallax.ty - parallax.y) * Math.min(1, dt * 2);

      if (causticFrame++ % 3 === 0 || dt === 0) updateCaustics();

      drawBackground();
      drawRays();
      drawSurface();
      drawFloor(0);
      drawKelp(0);
      drawSpecks(dt, false);
      drawFloor(1);
      drawKelp(1);
      drawCaustics();
      drawBubbles(dt);
      drawFloor(2);
      drawCoral();
      drawKelp(2);
      drawSilt(dt);
      drawSpecks(dt, true);
      drawRipples(dt);
      drawPulse(dt);
      drawOverlays();
    }

    function decay(dt: number) {
      swell *= Math.exp(-dt * 0.9);
      murk *= Math.exp(-dt * 1.5);
      chop *= Math.exp(-dt * 2.2);
      flash *= Math.exp(-dt * (reduced ? 3 : 1.3));
      calm *= Math.exp(-dt * 0.25);
      pulseStrength *= Math.exp(-dt * 0.4);
    }

    function frame(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reduced) {
        t += dt;
        bubbleTimer -= dt;
        if (bubbleTimer <= 0) {
          // Ambient bubbles from vents in the sea floor, sometimes in clusters.
          const vx = vents[Math.floor(Math.random() * vents.length)] ?? W / 2;
          const cluster = Math.random() < 0.25 ? 5 : 1;
          for (let i = 0; i < cluster; i++)
            spawnBubble(vx + rand(-8, 8), H * 0.95 + rand(0, 20));
          bubbleTimer = rand(0.25, 0.9) * (W < 640 ? 1.5 : 1);
        }
      }
      decay(dt);
      render(reduced ? 0 : dt);

      const effectsActive = murk > 0.01 || flash > 0.01;
      if (reduced && !effectsActive) {
        running = false;
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    function kick() {
      if (running || document.hidden) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    function stop() {
      running = false;
      cancelAnimationFrame(raf);
    }

    // ---- wiring --------------------------------------------------------------
    setupScene();
    render(0);
    if (!reduced) kick();

    const onResize = () => {
      setupScene();
      render(0);
    };
    const onPointer = (e: PointerEvent) => {
      if (reduced) return;
      parallax.tx = (e.clientX / W - 0.5) * 2;
      parallax.ty = (e.clientY / H - 0.5) * 2;
    };
    const onVisibility = () => {
      if (document.hidden) stop();
      else if (!reduced) kick();
    };
    const onReducedChange = () => {
      reduced = reducedQuery.matches;
      if (reduced) {
        parallax.tx = 0;
        parallax.ty = 0;
      } else kick();
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onPointer, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    reducedQuery.addEventListener('change', onReducedChange);
    const off = onOcean(handle);

    return () => {
      stop();
      off();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onPointer);
      document.removeEventListener('visibilitychange', onVisibility);
      reducedQuery.removeEventListener('change', onReducedChange);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className={className}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        display: 'block',
        zIndex: 0,
        pointerEvents: 'none',
      }}
    />
  );
}
