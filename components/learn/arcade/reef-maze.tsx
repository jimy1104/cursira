'use client';

import { useCallback } from 'react';
import { type ChoiceRound, type Rng, seededRng, shuffleWith, toSingleChoice } from '@/lib/learn/games/adapters';
import {
  ANSWER_COLORS,
  clamp,
  drawFitted,
  drawTextBlock,
  FONT,
  Fx,
  type Input,
  LETTERS,
  roundRect,
} from './engine';
import { type PlayProps, useRounds } from './play';
import { ArcadeStage, type GameHandle, type StageApi } from './stage';
import { MazeArt } from './thumbs';

/* ------------------------------------------------------------------ */
/* Reef Run: maze chase. Swim the diver into the room with the right    */
/* answer while sharks hunt you. Pearls for points, ink bombs scare     */
/* the sharks.                                                          */
/* ------------------------------------------------------------------ */

type Dir = { x: number; y: number };
const DIRS: Dir[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
];

interface Mover {
  tx: number; // current tile
  ty: number;
  nx: number; // next tile
  ny: number;
  p: number; // progress 0..1 towards next
  dir: Dir;
  want: Dir;
  speed: number; // tiles / s
  face: number; // -1 left, 1 right
}

interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
  option: number; // index into round.options, -1 if unused
  locked: boolean;
}

interface Shark extends Mover {
  home: { x: number; y: number };
  stun: number;
}

function carveMaze(mw: number, mh: number, rng: Rng): boolean[][] {
  const W = mw * 2 + 1;
  const H = mh * 2 + 1;
  const wall: boolean[][] = Array.from({ length: H }, () => Array(W).fill(true));
  const seen = Array.from({ length: mh }, () => Array(mw).fill(false));
  const stack: [number, number][] = [[Math.floor(mw / 2), Math.floor(mh / 2)]];
  seen[stack[0][1]][stack[0][0]] = true;
  wall[stack[0][1] * 2 + 1][stack[0][0] * 2 + 1] = false;
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const opts = shuffleWith(DIRS, rng).filter((d) => {
      const nx = cx + d.x;
      const ny = cy + d.y;
      return nx >= 0 && ny >= 0 && nx < mw && ny < mh && !seen[ny][nx];
    });
    if (!opts.length) {
      stack.pop();
      continue;
    }
    const d = opts[0];
    const nx = cx + d.x;
    const ny = cy + d.y;
    seen[ny][nx] = true;
    wall[cy * 2 + 1 + d.y][cx * 2 + 1 + d.x] = false;
    wall[ny * 2 + 1][nx * 2 + 1] = false;
    stack.push([nx, ny]);
  }
  // Knock out extra walls so there are loops to escape sharks.
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      if (!wall[y][x]) continue;
      const horiz = !wall[y][x - 1] && !wall[y][x + 1] && wall[y - 1][x] && wall[y + 1][x];
      const vert = !wall[y - 1][x] && !wall[y + 1][x] && wall[y][x - 1] && wall[y][x + 1];
      if ((horiz || vert) && rng() < 0.22) wall[y][x] = false;
    }
  }
  return wall;
}

class ReefMazeGame implements GameHandle {
  w: number;
  h: number;
  t = 0;
  fx: Fx;
  rng: Rng;
  wall: boolean[][] = [];
  pearls: (0 | 1 | 2)[][] = [];
  cols = 0;
  rows = 0;
  ts = 24;
  ox = 0;
  oy = 0;
  hud = 76;
  zones: Zone[] = [];
  diver!: Mover;
  sharks: Shark[] = [];
  roundIdx = 0;
  missed = false;
  lives = 3;
  inv = 0;
  scared = 0;
  score = 0;
  done = false;
  right = 0;
  celebrate = 0;
  banner = { text: '', t: 0 };

  constructor(
    w: number,
    h: number,
    private rounds: ChoiceRound[],
    private api: StageApi,
    private report: (r: ChoiceRound, ok: boolean) => void,
    private settle: () => { correct: number; total: number },
    seed: number,
  ) {
    this.w = w;
    this.h = h;
    this.fx = new Fx(api.reduced);
    this.rng = seededRng(seed);
    this.build();
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.layout();
  }

  layout() {
    this.hud = this.w < 520 ? 104 : 82;
    const availH = this.h - this.hud - 8;
    this.ts = Math.floor(Math.min((this.w - 8) / this.cols, availH / this.rows));
    this.ox = Math.floor((this.w - this.ts * this.cols) / 2);
    this.oy = this.hud + Math.floor((availH - this.ts * this.rows) / 2);
  }

  build() {
    const narrow = this.w < 520;
    const tsGuess = narrow ? 22 : 28;
    const mw = clamp(Math.floor((this.w - 8) / tsGuess / 2), 5, 14);
    const mh = clamp(Math.floor((this.h - (narrow ? 104 : 82)) / tsGuess / 2), 4, 10);
    this.wall = carveMaze(mw, mh, this.rng);
    this.cols = mw * 2 + 1;
    this.rows = mh * 2 + 1;
    this.layout();
    // Answer rooms: 3x3 tiles carved in the four corners.
    const rs = 3;
    const spots = [
      { x: 1, y: 1 },
      { x: this.cols - 1 - rs, y: 1 },
      { x: 1, y: this.rows - 1 - rs },
      { x: this.cols - 1 - rs, y: this.rows - 1 - rs },
    ];
    this.zones = spots.map((s) => {
      for (let y = s.y; y < s.y + rs; y++) for (let x = s.x; x < s.x + rs; x++) this.wall[y][x] = false;
      return { ...s, w: rs, h: rs, option: -1, locked: false };
    });
    this.pearls = this.wall.map((row, y) =>
      row.map((isWall, x) => {
        if (isWall || this.zoneAt(x, y)) return 0;
        return 1;
      }),
    );
    // Four ink bombs.
    const free: [number, number][] = [];
    this.pearls.forEach((row, y) => row.forEach((p, x) => p && free.push([x, y])));
    for (const [x, y] of shuffleWith(free, this.rng).slice(0, 3)) this.pearls[y][x] = 2;
    const c = this.center();
    this.diver = this.mover(c.x, c.y, 5.2);
    this.pearls[c.y][c.x] = 0;
    this.sharks = [];
    this.assignRound();
  }

  center() {
    const x = Math.floor(this.cols / 2) | 1;
    const y = Math.floor(this.rows / 2) | 1;
    return { x: this.wall[y][x] ? 1 : x, y: this.wall[y][x] ? 1 : y };
  }

  mover(x: number, y: number, speed: number): Mover {
    return { tx: x, ty: y, nx: x, ny: y, p: 0, dir: { x: 0, y: 0 }, want: { x: 0, y: 0 }, speed, face: 1 };
  }

  zoneAt(x: number, y: number): Zone | undefined {
    return this.zones.find((z) => x >= z.x && x < z.x + z.w && y >= z.y && y < z.y + z.h);
  }

  get round(): ChoiceRound | undefined {
    return this.rounds[this.roundIdx];
  }

  assignRound() {
    const r = this.round;
    if (!r) return;
    const order = shuffleWith(this.zones, this.rng);
    for (const z of this.zones) {
      z.option = -1;
      z.locked = false;
    }
    r.options.forEach((_, i) => {
      if (order[i]) order[i].option = i;
    });
    this.missed = false;
    // Sharks: 2, plus one more from round 3.
    const n = Math.min(2 + Math.floor(this.roundIdx / 2), 4);
    const homes = [
      { x: Math.floor(this.cols / 2) | 1, y: 1 },
      { x: Math.floor(this.cols / 2) | 1, y: this.rows - 2 },
      { x: 1, y: Math.floor(this.rows / 2) | 1 },
      { x: this.cols - 2, y: Math.floor(this.rows / 2) | 1 },
    ].map((p) => (this.wall[p.y]?.[p.x] === false ? p : this.nearestFree(p.x, p.y)));
    this.sharks = homes.slice(0, n).map((home) => ({
      ...this.mover(home.x, home.y, 3.4 + this.roundIdx * 0.25),
      home,
      stun: 1.5,
    }));
    const c = this.center();
    this.diver = this.mover(c.x, c.y, 5.2);
    this.inv = 1.5;
    this.banner = { text: `Room hunt ${this.roundIdx + 1}/${this.rounds.length}`, t: 1.6 };
  }

  nearestFree(x: number, y: number) {
    let best = { x: 1, y: 1 };
    let bd = 1e9;
    for (let yy = 0; yy < this.rows; yy++)
      for (let xx = 0; xx < this.cols; xx++)
        if (!this.wall[yy][xx] && !this.zoneAt(xx, yy)) {
          const d = Math.abs(xx - x) + Math.abs(yy - y);
          if (d < bd) {
            bd = d;
            best = { x: xx, y: yy };
          }
        }
    return best;
  }

  open(x: number, y: number) {
    return y >= 0 && y < this.rows && x >= 0 && x < this.cols && !this.wall[y][x];
  }

  step(m: Mover, dt: number, choose: (m: Mover) => Dir) {
    if (m.tx === m.nx && m.ty === m.ny) {
      const d = choose(m);
      if (this.open(m.tx + d.x, m.ty + d.y) && (d.x || d.y)) {
        m.dir = d;
        m.nx = m.tx + d.x;
        m.ny = m.ty + d.y;
        if (d.x) m.face = d.x;
      } else {
        m.dir = { x: 0, y: 0 };
        return;
      }
    }
    m.p += m.speed * dt;
    if (m.p >= 1) {
      m.p = 0;
      m.tx = m.nx;
      m.ty = m.ny;
    }
  }

  pos(m: Mover) {
    const x = m.tx + (m.nx - m.tx) * m.p;
    const y = m.ty + (m.ny - m.ty) * m.p;
    return { x: this.ox + (x + 0.5) * this.ts, y: this.oy + (y + 0.5) * this.ts };
  }

  /** BFS distance field from the diver, for the sharks to follow. */
  distField(): number[][] {
    const d = this.wall.map((r) => r.map(() => 1e9));
    const q: [number, number][] = [[this.diver.tx, this.diver.ty]];
    d[this.diver.ty][this.diver.tx] = 0;
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      for (const k of DIRS) {
        const nx = x + k.x;
        const ny = y + k.y;
        if (this.open(nx, ny) && d[ny][nx] > d[y][x] + 1) {
          d[ny][nx] = d[y][x] + 1;
          q.push([nx, ny]);
        }
      }
    }
    return d;
  }

  update(dt: number, input: Input) {
    this.fx.update(dt);
    this.t += dt;
    this.banner.t = Math.max(0, this.banner.t - dt);
    if (this.done) return;
    if (this.celebrate > 0) {
      this.celebrate -= dt;
      if (this.celebrate <= 0) {
        this.roundIdx++;
        if (!this.round) this.finish();
        else this.assignRound();
      }
      return;
    }
    this.inv = Math.max(0, this.inv - dt);
    this.scared = Math.max(0, this.scared - dt);
    // Input → wanted direction (buffered, like classic maze games).
    const ax = input.axisX();
    const ay = input.axisY();
    if (Math.abs(ax) > 0.3 || Math.abs(ay) > 0.3) {
      this.diver.want = Math.abs(ax) > Math.abs(ay) ? { x: Math.sign(ax), y: 0 } : { x: 0, y: Math.sign(ay) };
    }
    for (const tap of input.taps) {
      const p = this.pos(this.diver);
      const dx = tap.x - p.x;
      const dy = tap.y - p.y;
      this.diver.want = Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) };
    }
    const d = this.diver;
    // Allow instant reversal mid-tile.
    if (d.want.x === -d.dir.x && d.want.y === -d.dir.y && (d.dir.x || d.dir.y)) {
      [d.tx, d.nx] = [d.nx, d.tx];
      [d.ty, d.ny] = [d.ny, d.ty];
      d.p = 1 - d.p;
      d.dir = d.want;
      if (d.want.x) d.face = d.want.x;
    }
    this.step(d, dt, (m) => (this.open(m.tx + m.want.x, m.ty + m.want.y) ? m.want : m.dir));
    if (d.dir.x || d.dir.y) {
      if (Math.random() < dt * 6) {
        const p = this.pos(d);
        this.fx.bubbles(p.x - d.face * this.ts * 0.3, p.y - this.ts * 0.2, 1);
      }
    }
    // Pearls.
    const pv = this.pearls[d.ty]?.[d.tx];
    if (pv) {
      this.pearls[d.ty][d.tx] = 0;
      const p = this.pos(d);
      if (pv === 2) {
        this.scared = 6;
        this.score += 50;
        this.fx.burst(p.x, p.y, '#1a1a2e', 26, 180);
        this.fx.float(p.x, p.y - 20, 'INK BOMB! Sharks flee', '#c9b6ff', 16);
        this.fx.shake(6, 0.2);
      } else {
        this.score += 10;
        if (Math.random() < 0.3) this.fx.burst(p.x, p.y, '#fdf6e3', 3, 60);
      }
    }
    // Rooms.
    const z = this.zoneAt(d.tx, d.ty);
    const r = this.round;
    if (z && r && z.option >= 0 && !z.locked) {
      const zc = { x: this.ox + (z.x + z.w / 2) * this.ts, y: this.oy + (z.y + z.h / 2) * this.ts };
      if (z.option === r.answerIndex) {
        this.report(r, !this.missed);
        if (!this.missed) this.right++;
        const pts = this.missed ? 200 : 500 + this.lives * 50;
        this.score += pts;
        this.fx.burst(zc.x, zc.y, ANSWER_COLORS[z.option], 40, 280);
        this.fx.burst(zc.x, zc.y, '#fff', 16, 200, 'star');
        this.fx.ring(zc.x, zc.y, '#fff', 30);
        this.fx.float(zc.x, zc.y - 30, `Correct! +${pts}`, '#7ff7d4', 22);
        this.fx.hitStop = 0.1;
        this.celebrate = 1.2;
      } else {
        z.locked = true;
        this.missed = true;
        this.score = Math.max(0, this.score - 100);
        this.fx.shake(10, 0.3);
        this.fx.flash('rgba(255,60,90,0.3)');
        this.fx.float(zc.x, zc.y - 20, 'Wrong room!', '#ff9aae', 20);
        // Bounce the diver back out.
        d.nx = d.tx - d.dir.x;
        d.ny = d.ty - d.dir.y;
        if (!this.open(d.nx, d.ny)) {
          d.nx = d.tx;
          d.ny = d.ty;
        }
        d.want = { x: -d.dir.x, y: -d.dir.y };
      }
    }
    // Sharks.
    const field = this.distField();
    for (const s of this.sharks) {
      s.stun = Math.max(0, s.stun - dt);
      if (s.stun > 0) continue;
      s.speed = (this.scared > 0 ? 2.4 : 3.1 + this.roundIdx * 0.2) * (this.inv > 0 ? 0.7 : 1);
      this.step(s, dt, (m) => {
        const options = DIRS.filter(
          (k) => this.open(m.tx + k.x, m.ty + k.y) && !(k.x === -m.dir.x && k.y === -m.dir.y && (m.dir.x || m.dir.y)),
        );
        const opts = options.length ? options : DIRS.filter((k) => this.open(m.tx + k.x, m.ty + k.y));
        if (!opts.length) return { x: 0, y: 0 };
        // Sharks only hunt when they're close-ish, and even then they wobble.
        const near = field[m.ty][m.tx] < 12;
        if (!near || Math.random() < 0.3) return opts[Math.floor(Math.random() * opts.length)];
        const sign = this.scared > 0 ? -1 : 1;
        return opts.sort(
          (a, b) => sign * (field[m.ty + a.y][m.tx + a.x] - field[m.ty + b.y][m.tx + b.x]),
        )[0];
      });
      const sp = this.pos(s);
      const dp = this.pos(d);
      if (Math.hypot(sp.x - dp.x, sp.y - dp.y) < this.ts * 0.7) {
        if (this.scared > 0) {
          // Bonk!
          this.score += 200;
          this.fx.burst(sp.x, sp.y, '#c9b6ff', 20, 220, 'star');
          this.fx.float(sp.x, sp.y - 20, 'BONK! +200', '#ffe27a', 18);
          s.tx = s.nx = s.home.x;
          s.ty = s.ny = s.home.y;
          s.p = 0;
          s.stun = 3;
        } else if (this.inv <= 0) {
          this.caught(dp);
        }
      }
    }
  }

  caught(at: { x: number; y: number }) {
    this.lives--;
    this.fx.shake(14, 0.4);
    this.fx.flash('rgba(255,40,70,0.4)', 0.25);
    this.fx.burst(at.x, at.y, '#ff5577', 24, 240);
    if (this.lives <= 0) {
      this.lives = 3;
      this.score = Math.max(0, this.score - 400);
      this.fx.float(this.w / 2, this.h / 2, 'Out of air! Tanks refilled −400', '#ffb3b3', 20);
    } else {
      this.fx.float(at.x, at.y - 20, 'CHOMP!', '#ff9aae', 24);
    }
    const c = this.center();
    this.diver = this.mover(c.x, c.y, 5.2);
    this.inv = 2;
    for (const s of this.sharks) {
      s.tx = s.nx = s.home.x;
      s.ty = s.ny = s.home.y;
      s.p = 0;
      s.stun = 1;
    }
  }

  finish() {
    if (this.done) return;
    this.done = true;
    const { correct, total } = this.settle();
    window.setTimeout(() => this.api.finish({ score: this.score, correct, total }), 600);
  }

  /* --------------------------- drawing --------------------------- */

  draw(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const ts = this.ts;
    ctx.save();
    this.fx.applyShake(ctx);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0a4a6e');
    bg.addColorStop(1, '#052440');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Sand floor.
    ctx.fillStyle = '#e9d8a6';
    roundRect(ctx, this.ox, this.oy, ts * this.cols, ts * this.rows, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(200,170,110,0.5)';
    for (let i = 0; i < 80; i++) {
      const x = this.ox + ((i * 73.7) % (ts * this.cols));
      const y = this.oy + ((i * 41.3) % (ts * this.rows));
      ctx.fillRect(x, y, 2, 2);
    }
    // Caustics shimmer.
    ctx.save();
    ctx.globalAlpha = 0.12;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      const y = this.oy + ((i * 61 + this.t * 12) % (ts * this.rows));
      ctx.moveTo(this.ox, y);
      for (let x = 0; x <= ts * this.cols; x += 20) ctx.lineTo(this.ox + x, y + Math.sin(x * 0.05 + this.t + i) * 6);
      ctx.stroke();
    }
    ctx.restore();
    // Zones.
    const r = this.round;
    for (const z of this.zones) {
      if (z.option < 0) continue;
      const x = this.ox + z.x * ts;
      const y = this.oy + z.y * ts;
      const col = z.locked ? '#5b6b7a' : ANSWER_COLORS[z.option];
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.85;
      roundRect(ctx, x + 2, y + 2, z.w * ts - 4, z.h * ts - 4, 10);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = `900 ${Math.round(ts * 0.8)}px ${FONT()}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillStyle = 'rgba(5,24,46,0.8)';
      ctx.fillText(LETTERS[z.option], x + 6, y + 4);
      if (r) {
        drawFitted(ctx, z.locked ? '✗' : r.options[z.option], x + (z.w * ts) / 2, y + (z.h * ts) / 2 + ts * 0.3, z.w * ts - 10, z.h * ts - ts * 0.9, '#05182e', 14, 800);
      }
    }
    // Walls: one connected coral reef (shadow, body, sunlit top, polyps).
    const isWall = (x: number, y: number) => y < 0 || x < 0 || y >= this.rows || x >= this.cols || this.wall[y][x];
    ctx.fillStyle = 'rgba(80,40,20,0.18)';
    for (let y = 0; y < this.rows; y++)
      for (let x = 0; x < this.cols; x++)
        if (this.wall[y][x] && !isWall(x, y + 1)) ctx.fillRect(this.ox + x * ts, this.oy + (y + 1) * ts, ts, ts * 0.22);
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (!this.wall[y][x]) continue;
        const px = this.ox + x * ts;
        const py = this.oy + y * ts;
        const border = x === 0 || y === 0 || x === this.cols - 1 || y === this.rows - 1;
        ctx.fillStyle = border ? '#2a6f8f' : '#e8577e';
        const r = ts * 0.4;
        // Round only the corners that face open water.
        const tl = !isWall(x - 1, y) && !isWall(x, y - 1) ? r : 0;
        const tr = !isWall(x + 1, y) && !isWall(x, y - 1) ? r : 0;
        const br = !isWall(x + 1, y) && !isWall(x, y + 1) ? r : 0;
        const bl = !isWall(x - 1, y) && !isWall(x, y + 1) ? r : 0;
        ctx.beginPath();
        ctx.roundRect(px - 0.5, py - 0.5, ts + 1, ts + 1, [tl, tr, br, bl]);
        ctx.fill();
        if (border) continue;
        if (!isWall(x, y - 1)) {
          ctx.fillStyle = '#ff8fab';
          ctx.beginPath();
          ctx.roundRect(px + 1, py + 1, ts - 2, ts * 0.28, [tl, tr, 3, 3]);
          ctx.fill();
        }
        const hsh = (x * 73856093) ^ (y * 19349663);
        if ((hsh & 7) === 0) {
          ctx.fillStyle = '#ffd1dc';
          ctx.beginPath();
          ctx.arc(px + ts * 0.5, py + ts * 0.55, ts * 0.13, 0, Math.PI * 2);
          ctx.arc(px + ts * 0.3, py + ts * 0.7, ts * 0.08, 0, Math.PI * 2);
          ctx.fill();
        } else if ((hsh & 7) === 3) {
          ctx.fillStyle = '#ffb347';
          ctx.beginPath();
          ctx.arc(px + ts * 0.62, py + ts * 0.6, ts * 0.11, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    // Pearls.
    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        const p = this.pearls[y][x];
        if (!p) continue;
        const cx = this.ox + (x + 0.5) * ts;
        const cy = this.oy + (y + 0.5) * ts;
        if (p === 2) {
          const s = 1 + Math.sin(this.t * 6) * 0.15;
          ctx.fillStyle = '#1a1033';
          ctx.beginPath();
          ctx.arc(cx, cy, ts * 0.3 * s, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#c9b6ff';
          ctx.beginPath();
          ctx.arc(cx - ts * 0.08, cy - ts * 0.08, ts * 0.08, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#fffaf0';
          ctx.beginPath();
          ctx.arc(cx, cy, ts * 0.1, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    for (const s of this.sharks) this.drawShark(ctx, s);
    this.drawDiver(ctx);
    this.fx.drawParticles(ctx);
    this.fx.drawFloaters(ctx);
    ctx.restore();
    this.drawHud(ctx, w);
    this.fx.drawFlash(ctx, w, h);
  }

  drawDiver(ctx: CanvasRenderingContext2D) {
    if (this.inv > 0 && Math.floor(this.inv * 10) % 2 === 0) return;
    const p = this.pos(this.diver);
    const s = this.ts / 28;
    const kick = Math.sin(this.t * 14) * (this.diver.dir.x || this.diver.dir.y ? 1 : 0.2);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(this.diver.face * s, s);
    // Flippers.
    ctx.fillStyle = '#ffd84d';
    ctx.beginPath();
    ctx.ellipse(-16, 4 + kick * 3, 7, 3, 0.4, 0, Math.PI * 2);
    ctx.ellipse(-16, -2 - kick * 3, 7, 3, -0.4, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    ctx.fillStyle = '#ff5fa2';
    roundRect(ctx, -12, -7, 22, 14, 7);
    ctx.fill();
    // Tank.
    ctx.fillStyle = '#9aa9b8';
    roundRect(ctx, -10, -12, 14, 6, 3);
    ctx.fill();
    // Head + mask.
    ctx.fillStyle = '#ffd1a8';
    ctx.beginPath();
    ctx.arc(12, -1, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5ad7ff';
    roundRect(ctx, 12, -6, 8, 7, 3);
    ctx.fill();
    ctx.fillStyle = '#05182e';
    ctx.beginPath();
    ctx.arc(16, -2.5, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  drawShark(ctx: CanvasRenderingContext2D, sh: Shark) {
    const p = this.pos(sh);
    const s = this.ts / 26;
    const scared = this.scared > 0;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(sh.face * s, s);
    if (sh.stun > 0) ctx.globalAlpha = 0.5;
    const tail = Math.sin(this.t * 10 + sh.home.x) * 4;
    ctx.fillStyle = scared ? '#9a8cff' : '#6d8fa8';
    // Tail.
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(-24, -9 + tail);
    ctx.lineTo(-22, 0);
    ctx.lineTo(-24, 9 + tail);
    ctx.fill();
    // Body.
    ctx.beginPath();
    ctx.ellipse(0, 0, 18, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    // Fin.
    ctx.beginPath();
    ctx.moveTo(-4, -8);
    ctx.lineTo(2, -18);
    ctx.lineTo(6, -8);
    ctx.fill();
    // Belly.
    ctx.fillStyle = '#e8f1f7';
    ctx.beginPath();
    ctx.ellipse(3, 4, 12, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eye + teeth.
    ctx.fillStyle = scared ? '#ffffff' : '#05182e';
    ctx.beginPath();
    ctx.arc(9, -3, scared ? 3 : 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(8 + i * 3, 3);
      ctx.lineTo(9.5 + i * 3, 6);
      ctx.lineTo(11 + i * 3, 3);
      ctx.fill();
    }
    ctx.restore();
  }

  drawHud(ctx: CanvasRenderingContext2D, w: number) {
    const r = this.round;
    ctx.fillStyle = 'rgba(3,20,45,0.8)';
    roundRect(ctx, 6, 6, w - 12, this.hud - 12, 12);
    ctx.fill();
    if (r) {
      drawTextBlock(ctx, r.prompt, 16, 12, w < 520 ? w - 116 : w - 210, { size: 14, align: 'left', maxLines: 2 });
      const narrow = w < 520;
      const cols = narrow ? 2 : 4;
      const cw = (w - 32) / cols;
      r.options.forEach((o, i) => {
        const z = this.zones.find((zz) => zz.option === i);
        const x = 16 + (i % cols) * cw;
        const y = this.hud - (narrow ? 50 : 30) + Math.floor(i / cols) * 20;
        ctx.fillStyle = z?.locked ? '#5b6b7a' : ANSWER_COLORS[i];
        roundRect(ctx, x, y, 18, 16, 5);
        ctx.fill();
        ctx.font = `900 11px ${FONT()}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#05182e';
        ctx.fillText(LETTERS[i], x + 9, y + 8.5);
        ctx.textAlign = 'left';
        ctx.font = `600 12px ${FONT()}`;
        ctx.fillStyle = z?.locked ? 'rgba(255,255,255,0.4)' : '#fff';
        let label = o;
        while (label.length > 3 && ctx.measureText(label).width > cw - 28) label = `${label.slice(0, -2)}…`;
        ctx.fillText(label, x + 23, y + 8.5);
      });
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = `900 16px ${FONT()}`;
    ctx.fillStyle = '#ffe27a';
    const narrow = w < 520;
    const sx = narrow ? w - 14 : w - 98;
    const sy = narrow ? this.h - 26 : 12;
    if (narrow) {
      ctx.fillStyle = 'rgba(3,20,45,0.75)';
      roundRect(ctx, w - 130, this.h - 30, 124, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#ffe27a';
    }
    ctx.fillText(this.score.toLocaleString(), sx, narrow ? sy : sy);
    ctx.font = `12px ${FONT()}`;
    if (narrow) {
      ctx.textAlign = 'left';
      ctx.fillText('🤿'.repeat(this.lives), w - 124, sy + 2);
    } else ctx.fillText('🤿'.repeat(this.lives), sx, 32);
    if (this.scared > 0) {
      ctx.fillStyle = '#c9b6ff';
      ctx.font = `800 12px ${FONT()}`;
      ctx.textAlign = 'center';
      ctx.fillText(`Sharks scared ${this.scared.toFixed(1)}s`, w / 2, this.hud - 4);
    }
    if (this.banner.t > 0) {
      ctx.globalAlpha = Math.min(1, this.banner.t * 2);
      drawTextBlock(ctx, this.banner.text, w / 2, this.h / 2 - 20, w - 20, { size: 28, weight: 900, color: '#ffe27a', stroke: '#05182e' });
      ctx.globalAlpha = 1;
    }
  }
}

export function ReefMaze(props: PlayProps) {
  const { rounds, report, settle } = useRounds(props, (q, pool, rng) => [toSingleChoice(q, pool, rng)]);
  const create = useCallback(
    (w: number, h: number, api: StageApi) => new ReefMazeGame(w, h, rounds, api, report, settle, props.seed),
    [rounds, report, settle, props.seed],
  );
  return (
    <ArcadeStage
      title="Reef Run"
      tagline="Swim into the room with the right answer. Sharks are hunting you — grab an ink bomb to turn the tables!"
      art={<MazeArt />}
      accent="from-emerald-300 to-cyan-400"
      aspect={{ wide: 16 / 10, tall: 3 / 4 }}
      controls={{ stick: 'joystick', buttons: [] }}
      help={[
        { keys: '← ↑ → ↓', touch: 'Stick', what: 'Swim through the reef (or tap where to go)' },
        { keys: 'A B C D', touch: 'Rooms', what: 'Enter the coloured room with the right answer' },
        { keys: '●', touch: '●', what: 'Ink bombs scare the sharks — bonk them!' },
      ]}
      create={create}
      onDone={props.onDone}
    />
  );
}
