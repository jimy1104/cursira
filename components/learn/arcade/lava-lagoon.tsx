'use client';

import { useCallback } from 'react';
import { type ChoiceRound, toSingleChoice } from '@/lib/learn/games/adapters';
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
import { DuoArt } from './thumbs';

/* ------------------------------------------------------------------ */
/* Lava & Lagoon: an elemental puzzle-platformer for one player who     */
/* switches between two heroes:                                         */
/*   Cinder, a lava crab — walks on lava, fizzles in water.             */
/*   Misty, a water sprite — swims over water, evaporates in lava.      */
/* Doors A–D hold the answers; each door sits behind a different pool,  */
/* and one behind a gate that only opens while someone holds the plate. */
/* ------------------------------------------------------------------ */

// Legend: # rock · L lava · W water · G gate column · P plate · C/S spawns
// 1–4 doors · * pearl. Original layout.
const LEVEL = [
  '################################',
  '#..............................#',
  '#..............................#',
  '#...######...........######....#',
  '#..............................#',
  '#.3.........*......*........G.4#',
  '#####WWWW####......####LLLL#####',
  '#..............................#',
  '#............######............#',
  '#..............................#',
  '#..................###.........#',
  '#...######...........######....#',
  '#..............###.............#',
  '#.1........P.C.S.............2.#',
  '#####LLLL##############WWWW#####',
  '################################',
];

function variant(n: number): string[] {
  let rows = [...LEVEL];
  if (n % 2 === 1) rows = rows.map((r) => Array.from(r).reverse().join(''));
  if (Math.floor(n / 2) % 2 === 1)
    rows = rows.map((r) => r.replace(/[LW]/g, (c) => (c === 'L' ? 'W' : 'L')));
  return rows;
}

type Element = 'lava' | 'water';

interface Hero {
  name: string;
  element: Element;
  x: number; // tile units, centre-bottom
  y: number;
  vx: number;
  vy: number;
  onGround: boolean;
  face: number;
  spawn: { x: number; y: number };
  dead: number;
  walk: number;
  squash: number;
}

interface Door {
  x: number;
  y: number; // bottom tile
  slot: number; // 0..3
  option: number; // -1 when unused
  locked: boolean;
  open: number;
}

const HW = 0.36; // half width (tiles)
const HH = 0.9; // height (tiles)
const GRAV = 40;
const JUMP = Math.sqrt(2 * GRAV * 2.75);
const SPEED = 6.2;

class LavaLagoonGame implements GameHandle {
  w: number;
  h: number;
  t = 0;
  fx: Fx;
  map: string[][] = [];
  cols = 0;
  rows = 0;
  ts = 24;
  hud = 70;
  cam = 0;
  heroes: Hero[] = [];
  active = 0;
  doors: Door[] = [];
  plate = { x: 0, y: 0 };
  pressed = false;
  gateOpen = 0;
  roundIdx = 0;
  missed = false;
  score = 0;
  deaths = 0;
  done = false;
  clear = 0;
  banner = { text: '', sub: '', t: 0 };
  tip = 0;

  constructor(
    w: number,
    h: number,
    private rounds: ChoiceRound[],
    private api: StageApi,
    private report: (r: ChoiceRound, ok: boolean) => void,
    private settle: () => { correct: number; total: number },
  ) {
    this.w = w;
    this.h = h;
    this.fx = new Fx(api.reduced);
    this.load();
  }

  get round() {
    return this.rounds[this.roundIdx];
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.layout();
  }

  layout() {
    this.hud = this.w < 520 ? 92 : 74;
    this.ts = Math.max(12, Math.min((this.h - this.hud - 6) / this.rows, this.w / 13.5));
  }

  load() {
    const rows = variant(this.roundIdx);
    this.map = rows.map((r) => Array.from(r));
    this.rows = this.map.length;
    this.cols = this.map[0].length;
    this.layout();
    const r = this.round;
    const slots: Door[] = [];
    let crab = { x: 2, y: 13 };
    let sprite = { x: 3, y: 13 };
    this.map.forEach((row, y) =>
      row.forEach((c, x) => {
        if (/[1-4]/.test(c)) {
          slots.push({ x, y, slot: Number(c) - 1, option: -1, locked: false, open: 0 });
          row[x] = '.';
        } else if (c === 'C') {
          crab = { x: x + 0.5, y: y + 1 };
          row[x] = '.';
        } else if (c === 'S') {
          sprite = { x: x + 0.5, y: y + 1 };
          row[x] = '.';
        } else if (c === 'P') {
          this.plate = { x, y };
          row[x] = '.';
        }
      }),
    );
    // Shuffle answers across door slots; unused slots become rock.
    const order = slots.map((_, i) => i).sort(() => Math.random() - 0.5);
    r?.options.forEach((_, i) => {
      const d = slots[order[i]];
      if (d) d.option = i;
    });
    this.doors = slots.filter((d) => d.option >= 0);
    for (const d of slots) if (d.option < 0) this.map[d.y][d.x] = '#';
    const hero = (name: string, element: Element, s: { x: number; y: number }): Hero => ({
      name,
      element,
      x: s.x,
      y: s.y,
      vx: 0,
      vy: 0,
      onGround: false,
      face: 1,
      spawn: { ...s },
      dead: 0,
      walk: 0,
      squash: 0,
    });
    this.heroes = [hero('Cinder', 'lava', crab), hero('Misty', 'water', sprite)];
    this.active = 0;
    this.missed = false;
    this.clear = 0;
    this.gateOpen = 0;
    this.cam = this.heroes[0].x;
    this.banner = { text: `Level ${this.roundIdx + 1}`, sub: 'Bring a hero to the right door', t: 1.8 };
    this.tip = this.roundIdx === 0 ? 7 : 0;
  }

  tile(x: number, y: number): string {
    if (y < 0 || x < 0 || y >= this.rows || x >= this.cols) return '#';
    return this.map[y][x];
  }

  solid(x: number, y: number): boolean {
    const c = this.tile(x, y);
    if (c === '#' || c === 'L' || c === 'W') return true;
    if (c === 'G') return this.gateOpen < 0.95;
    return false;
  }

  update(dt: number, input: Input) {
    this.fx.update(dt);
    this.t += dt;
    this.banner.t = Math.max(0, this.banner.t - dt);
    this.tip = Math.max(0, this.tip - dt);
    if (this.done) return;
    if (this.clear > 0) {
      this.clear -= dt;
      if (this.clear <= 0) {
        this.roundIdx++;
        if (!this.round) this.finish();
        else this.load();
      }
      return;
    }
    if (input.hit('switch')) this.switchHero();
    for (const tap of input.taps) {
      // Tap a portrait to switch.
      if (tap.y > this.h - 54 && tap.x < 96) this.switchHero();
    }
    // Plate & gate.
    this.pressed = this.heroes.some(
      (hh) => !hh.dead && Math.floor(hh.x) === this.plate.x && Math.abs(hh.y - (this.plate.y + 1)) < 0.05,
    );
    this.gateOpen = clamp(this.gateOpen + (this.pressed ? dt * 3 : -dt * 3), 0, 1);
    // Doors first, so ↑ at a door enters instead of jumping.
    const hero = this.heroes[this.active];
    const r = this.round;
    let entered = false;
    for (const d of this.doors) {
      d.open = Math.max(0, d.open - dt);
      if (
        !entered &&
        r &&
        !d.locked &&
        this.atDoor(hero, d) &&
        (input.hit('up') || input.hit('action') || input.hit('down'))
      ) {
        entered = true;
        this.tryDoor(d, r);
      }
    }
    this.heroes.forEach((hh, i) => {
      const ax = i === this.active ? input.axisX() : 0;
      const wantJump = !entered && i === this.active && (input.hit('jump') || input.hit('up'));
      this.stepHero(hh, dt, ax, wantJump);
    });
    // Camera follows the active hero.
    const viewTiles = this.w / this.ts;
    const target = clamp(hero.x, viewTiles / 2, this.cols - viewTiles / 2);
    this.cam += (target - this.cam) * Math.min(1, dt * 6);
    if (viewTiles >= this.cols) this.cam = this.cols / 2;
  }

  atDoor(hh: Hero, d: Door) {
    return !hh.dead && Math.abs(hh.x - (d.x + 0.5)) < 0.7 && Math.abs(hh.y - (d.y + 1)) < 0.25;
  }

  switchHero() {
    this.active = 1 - this.active;
    const hh = this.heroes[this.active];
    this.fx.ring(...this.toScreen(hh.x, hh.y - 0.5), hh.element === 'lava' ? '#ffb347' : '#5ad7ff', this.ts * 0.6);
  }

  toScreen(x: number, y: number): [number, number] {
    const ox = this.w / 2 - this.cam * this.ts;
    const oy = this.hud + (this.h - this.hud - this.rows * this.ts) / 2;
    return [ox + x * this.ts, oy + y * this.ts];
  }

  stepHero(hh: Hero, dt: number, ax: number, jump: boolean) {
    if (hh.dead > 0) {
      hh.dead -= dt;
      if (hh.dead <= 0) {
        hh.x = hh.spawn.x;
        hh.y = hh.spawn.y;
        hh.vx = hh.vy = 0;
      }
      return;
    }
    hh.squash = Math.max(0, hh.squash - dt * 4);
    const target = ax * SPEED;
    hh.vx += (target - hh.vx) * Math.min(1, dt * (hh.onGround ? 18 : 8));
    if (Math.abs(ax) > 0.1) hh.face = Math.sign(ax);
    if (jump && hh.onGround) {
      hh.vy = -JUMP;
      hh.onGround = false;
      hh.squash = 1;
      this.fx.burst(...this.toScreen(hh.x, hh.y), 'rgba(255,255,255,0.6)', 5, 60);
    }
    hh.vy = Math.min(hh.vy + GRAV * dt, 22);
    hh.walk += Math.abs(hh.vx) * dt;
    // Move X.
    hh.x += hh.vx * dt;
    const top = hh.y - HH;
    for (let ty = Math.floor(top + 0.01); ty <= Math.floor(hh.y - 0.01); ty++) {
      if (hh.vx > 0 && this.solid(Math.floor(hh.x + HW), ty)) {
        hh.x = Math.floor(hh.x + HW) - HW - 0.001;
        hh.vx = 0;
      } else if (hh.vx < 0 && this.solid(Math.floor(hh.x - HW), ty)) {
        hh.x = Math.floor(hh.x - HW) + 1 + HW + 0.001;
        hh.vx = 0;
      }
    }
    // Move Y.
    const wasGround = hh.onGround;
    hh.onGround = false;
    hh.y += hh.vy * dt;
    const left = Math.floor(hh.x - HW + 0.01);
    const right = Math.floor(hh.x + HW - 0.01);
    if (hh.vy >= 0) {
      const ty = Math.floor(hh.y);
      for (let tx = left; tx <= right; tx++) {
        if (this.solid(tx, ty)) {
          hh.y = ty;
          hh.vy = 0;
          hh.onGround = true;
          if (!wasGround) hh.squash = 0.8;
          break;
        }
      }
    } else {
      const ty = Math.floor(hh.y - HH);
      for (let tx = left; tx <= right; tx++) {
        if (this.solid(tx, ty)) {
          hh.y = ty + 1 + HH;
          hh.vy = 0;
          break;
        }
      }
    }
    // Pools.
    if (hh.onGround) {
      const ty = Math.floor(hh.y);
      for (let tx = left; tx <= right; tx++) {
        const c = this.tile(tx, ty);
        if ((c === 'L' && hh.element === 'water') || (c === 'W' && hh.element === 'lava')) {
          this.kill(hh, c === 'L' ? 'Misty evaporated! Only Cinder can cross lava.' : 'Cinder fizzled! Only Misty can cross water.');
          return;
        }
      }
    }
    // Pearls.
    const tx = Math.floor(hh.x);
    const ty = Math.floor(hh.y - 0.5);
    if (this.tile(tx, ty) === '*') {
      this.map[ty][tx] = '.';
      this.score += 50;
      const [sx, sy] = this.toScreen(tx + 0.5, ty + 0.5);
      this.fx.burst(sx, sy, '#fff6c2', 14, 160, 'star');
      this.fx.float(sx, sy - 10, '+50', '#ffe27a', 16);
    }
    // Lava crab drips embers, the sprite drips bubbles.
    if (Math.random() < dt * 5) {
      const [sx, sy] = this.toScreen(hh.x, hh.y - 0.2);
      if (hh.element === 'lava') this.fx.burst(sx, sy, '#ffb347', 1, 30);
      else this.fx.bubbles(sx, sy, 1);
    }
  }

  kill(hh: Hero, msg: string) {
    hh.dead = 0.9;
    this.deaths++;
    this.score = Math.max(0, this.score - 25);
    const [sx, sy] = this.toScreen(hh.x, hh.y - 0.4);
    this.fx.burst(sx, sy, hh.element === 'lava' ? '#9adfff' : '#ffffff', 26, 200, 'bubble');
    this.fx.burst(sx, sy, hh.element === 'lava' ? '#ff7a3d' : '#5ad7ff', 18, 180);
    this.fx.shake(8, 0.25);
    this.fx.float(this.w / 2, this.hud + 30, msg, '#ffffff', 14);
  }

  tryDoor(d: Door, r: ChoiceRound) {
    const [sx, sy] = this.toScreen(d.x + 0.5, d.y);
    if (d.option === r.answerIndex) {
      d.open = 2;
      this.report(r, !this.missed);
      const pts = this.missed ? 150 : 600 - Math.min(300, this.deaths * 25);
      this.score += pts;
      this.fx.burst(sx, sy, ANSWER_COLORS[d.option], 40, 280);
      this.fx.burst(sx, sy, '#ffffff', 18, 220, 'star');
      this.fx.ring(sx, sy, '#ffffff', this.ts);
      this.fx.float(sx, sy - this.ts * 2, `Correct! +${pts}`, '#7ff7d4', 22);
      this.fx.shake(6, 0.2);
      this.banner = { text: 'LEVEL CLEAR!', sub: '', t: 1.4 };
      this.clear = 1.5;
    } else {
      d.locked = true;
      this.missed = true;
      this.fx.shake(12, 0.3);
      this.fx.flash('rgba(255,60,90,0.3)');
      this.fx.float(sx, sy - this.ts * 2, 'Locked! Wrong answer', '#ff9aae', 18);
    }
  }

  finish() {
    if (this.done) return;
    this.done = true;
    const { correct, total } = this.settle();
    window.setTimeout(
      () =>
        this.api.finish({
          score: this.score,
          correct,
          total,
          lines: [`Pools survived with ${this.deaths} splash${this.deaths === 1 ? '' : 'es'}.`],
        }),
      500,
    );
  }

  /* --------------------------- drawing --------------------------- */

  draw(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const ts = this.ts;
    ctx.save();
    this.fx.applyShake(ctx);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#123a5c');
    bg.addColorStop(1, '#0a1a33');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Distant temple arches (parallax).
    ctx.fillStyle = 'rgba(120,200,255,0.06)';
    for (let i = 0; i < 6; i++) {
      const x = ((i * 220 - this.cam * ts * 0.3) % (w + 220)) - 60;
      roundRect(ctx, x, h * 0.25, 90, h * 0.8, 45);
      ctx.fill();
    }
    const [ox, oy] = this.toScreen(0, 0);
    const x0 = Math.max(0, Math.floor(-ox / ts) - 1);
    const x1 = Math.min(this.cols, Math.ceil((w - ox) / ts) + 1);
    for (let y = 0; y < this.rows; y++) {
      for (let x = x0; x < x1; x++) {
        const c = this.map[y][x];
        const px = ox + x * ts;
        const py = oy + y * ts;
        if (c === '#') this.drawRock(ctx, px, py, x, y);
        else if (c === 'L' || c === 'W') this.drawPool(ctx, px, py, c === 'L');
        else if (c === 'G') this.drawGate(ctx, px, py);
        else if (c === '*') {
          ctx.fillStyle = '#fff6c2';
          ctx.shadowColor = '#fff6c2';
          ctx.shadowBlur = 10;
          ctx.beginPath();
          ctx.arc(px + ts / 2, py + ts / 2 + Math.sin(this.t * 3 + x) * 3, ts * 0.18, 0, Math.PI * 2);
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    }
    // Plate.
    {
      const px = ox + this.plate.x * ts;
      const py = oy + (this.plate.y + 1) * ts;
      ctx.fillStyle = this.pressed ? '#4de3a5' : '#ffd84d';
      roundRect(ctx, px + ts * 0.1, py - ts * (this.pressed ? 0.1 : 0.22), ts * 0.8, ts * 0.22, 4);
      ctx.fill();
    }
    const r = this.round;
    for (const d of this.doors) this.drawDoor(ctx, d, r);
    this.heroes.forEach((hh, i) => {
      if (i !== this.active) this.drawHero(ctx, hh, false);
    });
    this.drawHero(ctx, this.heroes[this.active], true);
    this.fx.drawParticles(ctx);
    this.fx.drawFloaters(ctx);
    ctx.restore();
    this.drawHud(ctx, w, h);
    this.fx.drawFlash(ctx, w, h);
  }

  drawRock(ctx: CanvasRenderingContext2D, px: number, py: number, x: number, y: number) {
    const ts = this.ts;
    const air = this.tile(x, y - 1) !== '#' && y > 0;
    ctx.fillStyle = (x + y) % 2 ? '#2b5d73' : '#285567';
    ctx.fillRect(px, py, ts + 0.5, ts + 0.5);
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 0.5, py + 0.5, ts - 1, ts - 1);
    if (air) {
      // Mossy top with little sea grass.
      ctx.fillStyle = '#3fbf8f';
      ctx.fillRect(px, py, ts + 0.5, ts * 0.18);
      ctx.strokeStyle = '#3fbf8f';
      ctx.lineWidth = 2;
      if ((x * 7 + y) % 3 === 0) {
        ctx.beginPath();
        ctx.moveTo(px + ts * 0.3, py);
        ctx.quadraticCurveTo(px + ts * 0.2 + Math.sin(this.t * 2 + x) * 3, py - ts * 0.3, px + ts * 0.35, py - ts * 0.5);
        ctx.stroke();
      }
    }
  }

  drawPool(ctx: CanvasRenderingContext2D, px: number, py: number, lava: boolean) {
    const ts = this.ts;
    ctx.fillStyle = '#285567';
    ctx.fillRect(px, py + ts * 0.45, ts + 0.5, ts * 0.55 + 0.5);
    const g = ctx.createLinearGradient(0, py, 0, py + ts);
    if (lava) {
      g.addColorStop(0, '#ffe066');
      g.addColorStop(0.4, '#ff7a1a');
      g.addColorStop(1, '#c2290a');
    } else {
      g.addColorStop(0, '#bff3ff');
      g.addColorStop(0.4, '#3aa8ff');
      g.addColorStop(1, '#1a4fd6');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(px, py + ts);
    for (let i = 0; i <= 6; i++) {
      const xx = px + (i / 6) * ts;
      ctx.lineTo(xx, py + ts * 0.12 + Math.sin(this.t * (lava ? 2 : 3) + xx * 0.15) * ts * 0.06);
    }
    ctx.lineTo(px + ts, py + ts);
    ctx.fill();
    if (lava && Math.random() < 0.02) {
      this.fx.burst(px + Math.random() * ts, py + ts * 0.1, '#ffb347', 2, 50);
    }
    if (lava) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = ctx.createRadialGradient(px + ts / 2, py, 2, px + ts / 2, py, ts * 1.2);
      glow.addColorStop(0, 'rgba(255,140,40,0.25)');
      glow.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(px - ts, py - ts, ts * 3, ts * 2);
      ctx.restore();
    }
  }

  drawGate(ctx: CanvasRenderingContext2D, px: number, py: number) {
    const ts = this.ts;
    const lift = this.gateOpen * ts * 0.95;
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, ts, ts);
    ctx.clip();
    ctx.fillStyle = '#ffd84d';
    for (let i = 0; i < 3; i++) {
      roundRect(ctx, px + ts * (0.15 + i * 0.27), py - lift, ts * 0.16, ts, 3);
      ctx.fill();
    }
    ctx.restore();
  }

  drawDoor(ctx: CanvasRenderingContext2D, d: Door, r?: ChoiceRound) {
    const ts = this.ts;
    const [cx, by] = this.toScreen(d.x + 0.5, d.y + 1);
    const col = d.locked ? '#5b6b7a' : ANSWER_COLORS[d.option];
    const dw = ts * 1.1;
    const dh = ts * 1.7;
    // Shell-arch door.
    ctx.fillStyle = col;
    roundRect(ctx, cx - dw / 2 - 3, by - dh - 3, dw + 6, dh + 3, dw / 2);
    ctx.fill();
    ctx.fillStyle = d.open > 0 ? '#fff9d6' : '#0b1d33';
    roundRect(ctx, cx - dw / 2 + 2, by - dh + 2, dw - 4, dh - 2, dw / 2 - 2);
    ctx.fill();
    ctx.font = `900 ${Math.round(ts * 0.7)}px ${FONT()}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = d.locked ? '#ff5577' : col;
    ctx.fillText(d.locked ? '✗' : LETTERS[d.option], cx, by - dh * 0.45);
    // Sign with the answer.
    if (r) {
      const sw = Math.min(ts * 4.4, 170);
      const sh = ts * 1.25;
      const sx = clamp(cx - sw / 2, 2, this.w - sw - 2);
      const sy = by - dh - sh - 6;
      ctx.fillStyle = d.locked ? 'rgba(60,70,80,0.9)' : 'rgba(255,255,255,0.95)';
      roundRect(ctx, sx, sy, sw, sh, 8);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.stroke();
      drawFitted(ctx, r.options[d.option], sx + sw / 2, sy + sh / 2, sw - 10, sh - 4, d.locked ? '#c0c8d0' : '#05182e', 14, 800);
    }
    // "Press ↑" hint when the active hero stands at the door.
    const hero = this.heroes[this.active];
    if (!d.locked && this.atDoor(hero, d)) {
      ctx.font = `800 12px ${FONT()}`;
      ctx.fillStyle = '#ffe27a';
      ctx.fillText('▲ enter', cx, by + 10 + Math.sin(this.t * 6) * 2);
    }
  }

  drawHero(ctx: CanvasRenderingContext2D, hh: Hero, active: boolean) {
    if (hh.dead > 0) return;
    const ts = this.ts;
    const [x, y] = this.toScreen(hh.x, hh.y);
    const s = ts / 30;
    const sq = hh.squash;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(hh.face * s * (1 + sq * 0.15), s * (1 - sq * 0.15));
    if (!active) ctx.globalAlpha = 0.75;
    if (active) {
      ctx.fillStyle = 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.ellipse(0, 0, 16, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const step = Math.sin(hh.walk * 3) * (Math.abs(hh.vx) > 0.5 ? 1 : 0);
    if (hh.element === 'lava') {
      // Cinder the lava crab.
      ctx.strokeStyle = '#b3260f';
      ctx.lineWidth = 3;
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 7, -6);
        ctx.lineTo(i * 9 - 4, 0 + (i % 2 ? step : -step) * 2);
        ctx.stroke();
      }
      const g = ctx.createRadialGradient(-4, -16, 2, 0, -10, 16);
      g.addColorStop(0, '#ffd166');
      g.addColorStop(0.5, '#ff6b35');
      g.addColorStop(1, '#c2290a');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(0, -11, 14, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      // Lava cracks.
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-8, -14);
      ctx.lineTo(-3, -10);
      ctx.lineTo(2, -15);
      ctx.stroke();
      // Claws.
      ctx.fillStyle = '#ff6b35';
      const snap = Math.sin(this.t * 6) * 0.2;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(side * 15, -16);
        ctx.rotate(side * (0.3 + snap));
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0.4, Math.PI * 2 - 0.4);
        ctx.lineTo(0, 0);
        ctx.fill();
        ctx.restore();
      }
      // Eye stalks.
      for (const ex of [-4, 5]) {
        ctx.strokeStyle = '#c2290a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ex, -18);
        ctx.lineTo(ex, -25);
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(ex, -27, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1b0f0a';
        ctx.beginPath();
        ctx.arc(ex + 1.5, -27, 2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      // Misty the water sprite.
      const bob = Math.sin(this.t * 4) * 1.5;
      const g = ctx.createRadialGradient(-4, -20 + bob, 2, 0, -14 + bob, 16);
      g.addColorStop(0, '#e8fbff');
      g.addColorStop(0.5, '#5ad7ff');
      g.addColorStop(1, '#1a6fd6');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, -30 + bob);
      ctx.bezierCurveTo(10, -18 + bob, 13, -6, 0, -2);
      ctx.bezierCurveTo(-13, -6, -10, -18 + bob, 0, -30 + bob);
      ctx.fill();
      // Little feet.
      ctx.fillStyle = '#1a6fd6';
      ctx.beginPath();
      ctx.ellipse(-5 + step * 2, -1, 4, 2, 0, 0, Math.PI * 2);
      ctx.ellipse(5 - step * 2, -1, 4, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Face.
      ctx.fillStyle = '#05264a';
      ctx.beginPath();
      ctx.arc(-3, -14 + bob, 2.2, 0, Math.PI * 2);
      ctx.arc(4, -14 + bob, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#05264a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0.5, -10 + bob, 3, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.beginPath();
      ctx.arc(-5, -22 + bob, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    if (active) {
      ctx.fillStyle = hh.element === 'lava' ? '#ffb347' : '#9adfff';
      ctx.beginPath();
      const ay = y - ts * 1.35 + Math.sin(this.t * 5) * 2;
      ctx.moveTo(x - 5, ay);
      ctx.lineTo(x + 5, ay);
      ctx.lineTo(x, ay + 6);
      ctx.fill();
    }
  }

  drawHud(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const r = this.round;
    ctx.fillStyle = 'rgba(3,20,45,0.82)';
    roundRect(ctx, 6, 6, w - 12, this.hud - 12, 12);
    ctx.fill();
    if (r) {
      drawTextBlock(ctx, r.prompt, 16, 12, w < 520 ? w - 116 : w - 200, { size: 14, align: 'left', maxLines: 2 });
      const narrow = w < 520;
      const cols = narrow ? 2 : 4;
      const cw = (w - 32) / cols;
      r.options.forEach((o, i) => {
        const d = this.doors.find((dd) => dd.option === i);
        const x = 16 + (i % cols) * cw;
        const y = this.hud - (narrow ? 46 : 28) + Math.floor(i / cols) * 18;
        ctx.fillStyle = d?.locked ? '#5b6b7a' : ANSWER_COLORS[i];
        roundRect(ctx, x, y, 16, 14, 4);
        ctx.fill();
        ctx.font = `900 10px ${FONT()}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#05182e';
        ctx.fillText(LETTERS[i], x + 8, y + 7.5);
        ctx.textAlign = 'left';
        ctx.font = `600 11px ${FONT()}`;
        ctx.fillStyle = d?.locked ? 'rgba(255,255,255,0.4)' : '#fff';
        let label = o;
        while (label.length > 3 && ctx.measureText(label).width > cw - 24) label = `${label.slice(0, -2)}…`;
        ctx.fillText(label, x + 20, y + 7.5);
      });
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = `900 16px ${FONT()}`;
    ctx.fillStyle = '#ffe27a';
    if (w < 520) {
      ctx.fillStyle = 'rgba(3,20,45,0.75)';
      roundRect(ctx, w - 86, h - 30, 80, 24, 12);
      ctx.fill();
      ctx.fillStyle = '#ffe27a';
      ctx.fillText(this.score.toLocaleString(), w - 14, h - 26);
    } else ctx.fillText(this.score.toLocaleString(), w - 98, 12);
    // Portraits.
    this.heroes.forEach((hh, i) => {
      const x = 8 + i * 46;
      const y = h - 50;
      const act = i === this.active;
      ctx.fillStyle = act ? (hh.element === 'lava' ? '#ff8a3d' : '#3aa8ff') : 'rgba(3,20,45,0.7)';
      ctx.globalAlpha = act ? 0.95 : 0.6;
      roundRect(ctx, x, y, 40, 42, 10);
      ctx.fill();
      ctx.strokeStyle = act ? '#ffffff' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = act ? 2.5 : 1.5;
      ctx.stroke();
      ctx.font = `18px ${FONT()}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(hh.element === 'lava' ? '🦀' : '💧', x + 20, y + 16);
      ctx.font = `800 8px ${FONT()}`;
      ctx.fillText(hh.name, x + 20, y + 34);
      ctx.globalAlpha = 1;
    });
    if (this.tip > 0) {
      ctx.globalAlpha = Math.min(1, this.tip);
      ctx.fillStyle = 'rgba(3,20,45,0.85)';
      const tw = Math.min(w - 20, 420);
      roundRect(ctx, w / 2 - tw / 2, this.hud + 6, tw, 40, 10);
      ctx.fill();
      drawTextBlock(
        ctx,
        '🦀 Cinder walks on lava · 💧 Misty walks on water. One gate opens only while a hero stands on the yellow plate.',
        w / 2,
        this.hud + 10,
        tw - 16,
        { size: 11, maxLines: 2 },
      );
      ctx.globalAlpha = 1;
    }
    if (this.banner.t > 0) {
      ctx.globalAlpha = Math.min(1, this.banner.t * 2);
      drawTextBlock(ctx, this.banner.text, w / 2, h / 2 - 30, w - 20, { size: 30, weight: 900, color: '#ffe27a', stroke: '#05182e' });
      if (this.banner.sub)
        drawTextBlock(ctx, this.banner.sub, w / 2, h / 2 + 6, w - 20, { size: 14, stroke: '#05182e' });
      ctx.globalAlpha = 1;
    }
  }
}

export function LavaLagoon(props: PlayProps) {
  const { rounds, report, settle } = useRounds(props, (q, pool, rng) => [toSingleChoice(q, pool, rng)]);
  const create = useCallback(
    (w: number, h: number, api: StageApi) => new LavaLagoonGame(w, h, rounds, api, report, settle),
    [rounds, report, settle],
  );
  return (
    <ArcadeStage
      title="Lava & Lagoon"
      tagline="Two heroes, one brain. Cinder the lava crab and Misty the water sprite must reach the door with the right answer."
      art={<DuoArt />}
      accent="from-orange-300 to-sky-400"
      aspect={{ wide: 16 / 9, tall: 4 / 5 }}
      controls={{
        stick: 'horizontal',
        buttons: [
          { action: 'switch', label: 'SWAP', tone: 'calm' },
          { action: 'up', label: 'ENTER', tone: 'cool' },
          { action: 'jump', label: 'JUMP' },
        ],
      }}
      help={[
        { keys: '← →', touch: 'Stick', what: 'Walk' },
        { keys: '↑ / Space', touch: 'JUMP', what: 'Jump (↑ at a door enters it)' },
        { keys: 'Q / Tab', touch: 'SWAP', what: 'Switch between Cinder 🦀 and Misty 💧' },
        { keys: 'Lava / Water', touch: 'Pools', what: 'Each hero survives only their own element' },
      ]}
      create={create}
      onDone={props.onDone}
    />
  );
}
