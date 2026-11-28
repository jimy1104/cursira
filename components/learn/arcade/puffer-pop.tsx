'use client';

import { useCallback } from 'react';
import { type ChoiceRound, toChoiceRounds } from '@/lib/learn/games/adapters';
import {
  ANSWER_COLORS,
  clamp,
  drawFitted,
  drawOcean,
  drawTextBlock,
  FONT,
  Fx,
  type Input,
  LETTERS,
  roundRect,
} from './engine';
import { type PlayProps, useRounds } from './play';
import { ArcadeStage, type GameHandle, type StageApi } from './stage';
import { PufferArt } from './thumbs';

/* ------------------------------------------------------------------ */
/* Puffer Pop: balloon-pop with pufferfish. Each puffer carries an      */
/* answer and floats up; pop the right one with your pin launcher.      */
/* ------------------------------------------------------------------ */

interface Puffer {
  idx: number;
  lane: number;
  x: number;
  y: number;
  vy: number;
  phase: number;
  r: number;
  puff: number; // inflation 0..1
  popped: number; // >0 while popping
  angry: number;
}

interface Pin {
  x: number;
  y: number;
  vx: number;
  vy: number;
  dead: boolean;
}

const ROUND_TIME = 16;

class PufferPopGame implements GameHandle {
  w: number;
  h: number;
  t = 0;
  fx: Fx;
  idx = 0;
  puffers: Puffer[] = [];
  pins: Pin[] = [];
  aim = 0;
  cool = 0;
  missed = false;
  timeLeft = ROUND_TIME;
  score = 0;
  streak = 0;
  next = 0;
  done = false;
  banner = { text: '', t: 0 };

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
    this.aim = w / 2;
    this.setup();
  }

  get round() {
    return this.rounds[this.idx];
  }

  get u() {
    return clamp(Math.min(this.w, this.h) / 520, 0.7, 1.2);
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.aim = clamp(this.aim, 20, w - 20);
  }

  laneX(lane: number, n: number) {
    return ((lane + 0.5) / n) * this.w;
  }

  setup() {
    const r = this.round;
    if (!r) return;
    const n = r.options.length;
    const order = r.options.map((_, i) => i).sort(() => Math.random() - 0.5);
    this.puffers = order.map((idx, lane) => ({
      idx,
      lane,
      x: this.laneX(lane, n),
      y: this.h + 60 + Math.random() * this.h * 0.5,
      vy: (45 + Math.random() * 25) * this.u,
      phase: Math.random() * 6,
      r: Math.min(56 * this.u, this.w / n / 2 - 6),
      puff: 0,
      popped: 0,
      angry: 0,
    }));
    this.missed = false;
    this.timeLeft = ROUND_TIME;
    this.banner = { text: `Round ${this.idx + 1}/${this.rounds.length}`, t: 1.2 };
  }

  update(dt: number, input: Input) {
    this.fx.update(dt);
    this.t += dt;
    this.banner.t = Math.max(0, this.banner.t - dt);
    if (this.done) return;
    if (this.next > 0) {
      this.next -= dt;
      for (const p of this.puffers) p.y -= 260 * dt;
      if (this.next <= 0) {
        this.idx++;
        if (!this.round) this.finish();
        else this.setup();
      }
      return;
    }
    const r = this.round;
    if (!r) return;
    this.timeLeft -= dt;
    if (this.timeLeft <= 0) {
      this.report(r, false);
      this.streak = 0;
      this.fx.float(this.w / 2, this.h / 2, 'Too slow!', '#ff9aae', 26);
      const good = this.puffers.find((p) => p.idx === r.answerIndex);
      if (good) this.fx.ring(good.x, good.y, '#ffffff', good.r);
      this.next = 1.4;
      return;
    }
    // Aim + fire.
    const ax = input.axisX();
    this.aim = clamp(this.aim + ax * 420 * dt, 20, this.w - 20);
    this.cool -= dt;
    const fire = (tx: number, ty: number) => {
      if (this.cool > 0) return;
      this.cool = 0.25;
      const sx = this.aim;
      const sy = this.h - 40;
      const d = Math.hypot(tx - sx, ty - sy) || 1;
      this.pins.push({ x: sx, y: sy, vx: ((tx - sx) / d) * 900, vy: ((ty - sy) / d) * 900, dead: false });
    };
    if (input.hit('fire')) fire(this.aim, 0);
    for (const tap of input.taps) {
      this.aim = clamp(tap.x, 20, this.w - 20);
      fire(tap.x, tap.y);
    }
    for (const d of input.digits) {
      const p = this.puffers.find((pp) => pp.idx === d - 1 && !pp.popped);
      if (p) {
        this.aim = p.x;
        fire(p.x, p.y);
      }
    }
    // Puffers float up and loop around.
    for (const p of this.puffers) {
      p.phase += dt;
      p.angry = Math.max(0, p.angry - dt);
      if (p.popped > 0) {
        p.popped += dt;
        continue;
      }
      p.y -= p.vy * dt * (p.angry > 0 ? 0.3 : 1);
      p.x = this.laneX(p.lane, r.options.length) + Math.sin(p.phase * 1.4) * 14 * this.u;
      if (p.y < -p.r * 2) p.y = this.h + p.r * 2;
    }
    // Pins.
    for (const pin of this.pins) {
      pin.x += pin.vx * dt;
      pin.y += pin.vy * dt;
      if (pin.y < -20 || pin.x < -20 || pin.x > this.w + 20) pin.dead = true;
      for (const p of this.puffers) {
        if (pin.dead || p.popped) continue;
        if (Math.hypot(pin.x - p.x, pin.y - p.y) < p.r) {
          pin.dead = true;
          this.hit(p, r);
        }
      }
    }
    this.pins = this.pins.filter((p) => !p.dead);
  }

  hit(p: Puffer, r: ChoiceRound) {
    const col = ANSWER_COLORS[p.idx % ANSWER_COLORS.length];
    if (p.idx === r.answerIndex) {
      p.popped = 0.01;
      this.report(r, !this.missed);
      this.streak = this.missed ? 0 : this.streak + 1;
      const pts = Math.round((this.missed ? 50 : 200 + this.timeLeft * 20) * (1 + Math.min(this.streak, 5) * 0.2));
      this.score += pts;
      this.fx.burst(p.x, p.y, col, 36, 320);
      this.fx.burst(p.x, p.y, '#ffffff', 14, 240, 'star');
      this.fx.ring(p.x, p.y, '#ffffff', p.r);
      this.fx.float(p.x, p.y - p.r, `POP! +${pts}`, '#ffe27a', 24);
      if (this.streak >= 2) this.fx.float(p.x, p.y - p.r - 30, `${this.streak} in a row!`, '#7ff7d4', 16);
      this.fx.shake(6, 0.15);
      this.next = 1.1;
    } else {
      this.missed = true;
      p.angry = 1.2;
      this.streak = 0;
      this.score = Math.max(0, this.score - 50);
      this.fx.shake(12, 0.3);
      this.fx.flash('rgba(255,70,100,0.25)');
      for (let i = 0; i < 10; i++) this.fx.burst(p.x, p.y, '#ffffff', 1, 260);
      this.fx.float(p.x, p.y - p.r, 'OUCH! Wrong one', '#ff9aae', 18);
    }
  }

  finish() {
    if (this.done) return;
    this.done = true;
    const { correct, total } = this.settle();
    window.setTimeout(() => this.api.finish({ score: this.score, correct, total }), 400);
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.save();
    this.fx.applyShake(ctx);
    drawOcean(ctx, w, h, this.t, '#1279a8', '#06305a');
    // Coral silhouettes.
    ctx.fillStyle = 'rgba(255,122,138,0.25)';
    for (let i = 0; i < 6; i++) {
      const x = (i / 5) * w;
      ctx.beginPath();
      ctx.ellipse(x, h, 50, 40 + (i % 3) * 14, 0, Math.PI, 0);
      ctx.fill();
    }
    const r = this.round;
    for (const p of this.puffers) this.drawPuffer(ctx, p, r);
    for (const pin of this.pins) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(pin.x, pin.y);
      ctx.lineTo(pin.x - pin.vx * 0.03, pin.y - pin.vy * 0.03);
      ctx.stroke();
    }
    this.drawLauncher(ctx);
    this.fx.drawParticles(ctx);
    this.fx.drawFloaters(ctx);
    ctx.restore();
    // HUD.
    if (r) {
      ctx.fillStyle = 'rgba(3,20,45,0.8)';
      roundRect(ctx, 8, 8, w - 16 - 84, 56, 12);
      ctx.fill();
      drawTextBlock(ctx, r.prompt, 18, 14, w - 120, { size: 14, align: 'left', maxLines: 2 });
      // Timer bar.
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      roundRect(ctx, 8, 68, w - 16, 6, 3);
      ctx.fill();
      ctx.fillStyle = this.timeLeft < 5 ? '#ff5577' : '#ffe27a';
      roundRect(ctx, 8, 68, ((w - 16) * Math.max(0, this.timeLeft)) / ROUND_TIME, 6, 3);
      ctx.fill();
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = `900 16px ${FONT()}`;
    ctx.fillStyle = '#ffe27a';
    ctx.fillText(this.score.toLocaleString(), w - 12, 46);
    if (this.banner.t > 0) {
      ctx.globalAlpha = Math.min(1, this.banner.t * 2);
      drawTextBlock(ctx, this.banner.text, w / 2, h * 0.42, w - 20, { size: 28, weight: 900, color: '#ffe27a', stroke: '#05182e' });
      ctx.globalAlpha = 1;
    }
    this.fx.drawFlash(ctx, w, h);
  }

  drawPuffer(ctx: CanvasRenderingContext2D, p: Puffer, r?: ChoiceRound) {
    if (p.popped > 0.15) return;
    const col = ANSWER_COLORS[p.idx % ANSWER_COLORS.length];
    const inflate = p.popped > 0 ? 1 + p.popped * 4 : p.angry > 0 ? 1.25 : 1 + Math.sin(p.phase * 2) * 0.03;
    const R = p.r * 0.62 * inflate;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.angry > 0) ctx.translate(Math.sin(p.angry * 60) * 3, 0);
    // Spikes.
    ctx.strokeStyle = col;
    ctx.lineWidth = 3;
    const spikes = 14;
    for (let i = 0; i < spikes; i++) {
      const a = (i / spikes) * Math.PI * 2 + p.phase * 0.2;
      const len = p.angry > 0 ? 14 : 7;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * R, Math.sin(a) * R);
      ctx.lineTo(Math.cos(a) * (R + len), Math.sin(a) * (R + len));
      ctx.stroke();
    }
    // Body.
    const g = ctx.createRadialGradient(-R * 0.3, -R * 0.4, 2, 0, 0, R);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.3, col);
    g.addColorStop(1, col);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();
    // Fins + tail.
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(R * 0.9, 0);
    ctx.lineTo(R * 1.35, -R * 0.35 + Math.sin(p.phase * 8) * 4);
    ctx.lineTo(R * 1.35, R * 0.35 - Math.sin(p.phase * 8) * 4);
    ctx.fill();
    // Face.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-R * 0.35, -R * 0.35, R * 0.2, 0, Math.PI * 2);
    ctx.arc(R * 0.05, -R * 0.4, R * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#05182e';
    ctx.beginPath();
    ctx.arc(-R * 0.38, -R * 0.33, R * 0.09, 0, Math.PI * 2);
    ctx.arc(R * 0.02, -R * 0.38, R * 0.09, 0, Math.PI * 2);
    ctx.fill();
    if (p.angry > 0) {
      ctx.strokeStyle = '#05182e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-R * 0.55, -R * 0.6);
      ctx.lineTo(-R * 0.2, -R * 0.5);
      ctx.moveTo(R * 0.25, -R * 0.62);
      ctx.lineTo(-R * 0.08, -R * 0.52);
      ctx.stroke();
    }
    ctx.fillStyle = '#05182e';
    ctx.beginPath();
    ctx.ellipse(-R * 0.15, R * 0.05, R * 0.12, R * 0.08, 0, 0, Math.PI * 2);
    ctx.fill();
    // Letter badge.
    ctx.fillStyle = '#05182e';
    ctx.beginPath();
    ctx.arc(-R * 0.8, -R * 0.8, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 12px ${FONT()}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(LETTERS[p.idx], -R * 0.8, -R * 0.8 + 0.5);
    ctx.restore();
    // Answer tag hanging below.
    if (r) {
      const tw = Math.min(p.r * 2.1, this.w / r.options.length - 8);
      const th = 40 * this.u;
      const ty = p.y + R + 10;
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + R);
      ctx.lineTo(p.x, ty);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      roundRect(ctx, p.x - tw / 2, ty, tw, th, 10);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 3;
      ctx.stroke();
      drawFitted(ctx, r.options[p.idx], p.x, ty + th / 2, tw - 10, th - 4, '#05182e', 15 * this.u, 800);
    }
  }

  drawLauncher(ctx: CanvasRenderingContext2D) {
    const x = this.aim;
    const y = this.h - 30;
    // Aim line.
    ctx.setLineDash([4, 8]);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y - 20);
    ctx.lineTo(x, 80);
    ctx.stroke();
    ctx.setLineDash([]);
    // A friendly hermit crab holding a pin launcher.
    ctx.fillStyle = '#ff9d5c';
    ctx.beginPath();
    ctx.arc(x, y + 6, 22, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ffd84d';
    ctx.beginPath();
    ctx.arc(x, y - 4, 16, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    roundRect(ctx, x - 3, y - 34, 6, 24, 3);
    ctx.fill();
    ctx.fillStyle = '#05182e';
    ctx.beginPath();
    ctx.arc(x - 7, y - 6, 2.5, 0, Math.PI * 2);
    ctx.arc(x + 7, y - 6, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function PufferPop(props: PlayProps) {
  const { rounds, report, settle } = useRounds(props, (q, pool, rng) => toChoiceRounds(q, pool, rng));
  const create = useCallback(
    (w: number, h: number, api: StageApi) => new PufferPopGame(w, h, rounds, api, report, settle),
    [rounds, report, settle],
  );
  return (
    <ArcadeStage
      title="Puffer Pop"
      tagline="Pufferfish float up carrying answers. Pop the right one with your pin — but don't annoy the others!"
      art={<PufferArt />}
      accent="from-yellow-200 to-pink-300"
      aspect={{ wide: 16 / 10, tall: 3 / 4 }}
      controls={{ stick: 'none', buttons: [] }}
      help={[
        { keys: 'Click', touch: 'Tap', what: 'Fire a pin at a pufferfish' },
        { keys: '1–4', touch: 'Tap', what: 'Pop puffer A, B, C or D' },
        { keys: '← → Space', touch: '—', what: 'Aim and fire straight up' },
      ]}
      create={create}
      onDone={props.onDone}
    />
  );
}
