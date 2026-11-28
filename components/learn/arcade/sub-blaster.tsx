'use client';

import { useCallback } from 'react';
import {
  type ChoiceRound,
  type SequenceRound,
  seededRng,
  shuffleWith,
  toChoiceRounds,
  toSequenceRound,
} from '@/lib/learn/games/adapters';
import {
  ANSWER_COLORS,
  clamp,
  drawFitted,
  drawOcean,
  drawTextBlock,
  FONT,
  Fx,
  type Input,
  roundRect,
} from './engine';
import { type PlayProps, useRounds } from './play';
import { ArcadeStage, type GameHandle, type StageApi } from './stage';
import { SubArt } from './thumbs';

/* ------------------------------------------------------------------ */
/* Sub Blaster: a vertical shooter. Each jellyfish carries a word; blast */
/* them in the right order. The last question is a boss fight.          */
/* ------------------------------------------------------------------ */

type Wave = { kind: 'seq'; round: SequenceRound } | { kind: 'boss'; rounds: ChoiceRound[] };

interface Jelly {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  label: string;
  hue: number;
  w: number;
  h: number;
  hitT: number;
  dead: boolean;
  zapT: number;
  born: number;
}

interface Shot {
  x: number;
  y: number;
  vy: number;
  vx: number;
  enemy: boolean;
  dead: boolean;
}

interface Orb {
  label: string;
  idx: number;
  angle: number;
  x: number;
  y: number;
  r: number;
  dead: boolean;
  hitT: number;
}

const JELLY_HUES = [320, 280, 190, 30, 150, 350];
const HUD_H = 84;

class SubBlasterGame implements GameHandle {
  w: number;
  h: number;
  t = 0;
  fx: Fx;
  sub = { x: 0, y: 0, vx: 0, hp: 3, inv: 0, cool: 0, tilt: 0, down: 0 };
  jellies: Jelly[] = [];
  shots: Shot[] = [];
  orbs: Orb[] = [];
  waveIdx = 0;
  targetIdx = 0;
  chain: string[] = [];
  roundMistakes = new Set<number>();
  spawnT = 0.4;
  banner = { text: '', sub: '', t: 0 };
  score = 0;
  combo = 0;
  done = false;
  boss = { x: 0, y: 0, hp: 0, max: 0, phase: 0, hitT: 0, atkT: 3, mouth: 0, dying: 0, missed: false };
  hintGlow = false;
  results = { right: 0 };

  constructor(
    w: number,
    h: number,
    private waves: Wave[],
    private api: StageApi,
    private report: (r: { qid: string; id: string }, ok: boolean) => void,
    private settle: () => { correct: number; total: number },
  ) {
    this.w = w;
    this.h = h;
    this.fx = new Fx(api.reduced);
    this.sub.x = w / 2;
    this.sub.y = h - 70;
    this.startWave();
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.sub.y = h - 70;
    this.sub.x = clamp(this.sub.x, 30, w - 30);
  }

  get wave(): Wave | undefined {
    return this.waves[this.waveIdx];
  }

  get unit() {
    return clamp(Math.min(this.w, this.h) / 520, 0.7, 1.25);
  }

  startWave() {
    const wave = this.wave;
    this.jellies = [];
    this.orbs = [];
    this.targetIdx = 0;
    this.chain = [];
    this.roundMistakes.clear();
    this.hintGlow = false;
    if (!wave) return;
    if (wave.kind === 'seq') {
      const n = wave.round.targets.length;
      this.banner = {
        text: `Wave ${this.waveIdx + 1}`,
        sub: n > 1 ? `Blast the ${n} answers in order!` : 'Blast the right answer!',
        t: 2,
      };
      this.spawnT = 1.2;
    } else {
      this.banner = { text: 'BOSS!', sub: 'Hit the lantern with the right answer', t: 2.2 };
      this.boss = {
        x: this.w / 2,
        y: -120,
        hp: wave.rounds.length,
        max: wave.rounds.length,
        phase: 0,
        hitT: 0,
        atkT: 4,
        mouth: 0,
        dying: 0,
        missed: false,
      };
      this.makeOrbs();
    }
  }

  makeOrbs() {
    const wave = this.wave;
    if (!wave || wave.kind !== 'boss') return;
    const r = wave.rounds[this.boss.phase];
    if (!r) return;
    this.boss.missed = false;
    this.orbs = r.options.map((label, idx) => ({
      label,
      idx,
      angle: (idx / r.options.length) * Math.PI * 2,
      x: this.w / 2,
      y: 0,
      r: 34 * this.unit,
      dead: false,
      hitT: 0,
    }));
  }

  /** Labels currently allowed to float by: the next answer + decoys. */
  labelPool(): { next: string; others: string[] } | null {
    const wave = this.wave;
    if (!wave || wave.kind !== 'seq') return null;
    const { targets, decoys } = wave.round;
    const next = targets[this.targetIdx]?.answer;
    if (next === undefined) return null;
    const later = targets.slice(this.targetIdx + 1).map((t) => t.answer);
    return { next, others: [...later, ...decoys].filter((x) => x !== next) };
  }

  spawnJelly() {
    const pool = this.labelPool();
    if (!pool) return;
    const alive = this.jellies.filter((j) => !j.dead);
    if (alive.length >= (this.w < 500 ? 4 : 5)) return;
    const hasNext = alive.some((j) => j.label === pool.next);
    const choices = shuffleWith(pool.others, Math.random).filter(
      (l) => !alive.some((j) => j.label === l),
    );
    const label = !hasNext && (Math.random() < 0.55 || !choices.length) ? pool.next : choices[0] ?? pool.next;
    if (alive.some((j) => j.label === label)) return;
    const u = this.unit;
    const w = Math.min(190 * u, this.w * 0.42);
    const h = 120 * u;
    // Avoid spawning on top of another jelly.
    let x = w / 2 + 8 + Math.random() * (this.w - w - 16);
    for (let k = 0; k < 6; k++) {
      if (alive.every((j) => Math.abs(j.x - x) > w * 0.9 || j.y > HUD_H + h * 1.6)) break;
      x = w / 2 + 8 + Math.random() * (this.w - w - 16);
    }
    this.jellies.push({
      born: 0,
      x,
      y: HUD_H + h * 0.45,
      vx: (Math.random() - 0.5) * 20,
      vy: (26 + Math.random() * 16 + this.waveIdx * 3) * u,
      phase: Math.random() * 6,
      label,
      hue: JELLY_HUES[Math.floor(Math.random() * JELLY_HUES.length)],
      w,
      h,
      hitT: 0,
      dead: false,
      zapT: 2 + Math.random() * 4,
    });
  }

  update(dt: number, input: Input) {
    this.fx.update(dt);
    if (this.fx.hitStop > 0) {
      this.fx.hitStop -= dt;
      return;
    }
    this.t += dt;
    this.banner.t = Math.max(0, this.banner.t - dt);
    const u = this.unit;
    const s = this.sub;

    // Movement: keys / stick, or drag on the canvas.
    let ax = input.axisX();
    const ay = input.axisY();
    if (input.pointerDown && input.pointer) {
      const dx = input.pointer.x - s.x;
      ax = clamp(dx / 40, -1, 1);
    }
    s.vx = s.vx * 0.82 + ax * 520 * u * 0.18;
    s.x = clamp(s.x + s.vx * dt, 28 * u, this.w - 28 * u);
    s.y = clamp(s.y + ay * 260 * u * dt, this.h * 0.55, this.h - 46 * u);
    s.tilt = s.vx / (520 * u);
    s.inv = Math.max(0, s.inv - dt);
    s.cool -= dt;
    s.down = Math.max(0, s.down - dt);
    const firing = input.isDown('fire') || input.pointerDown;
    if (firing && s.cool <= 0 && s.down <= 0 && !this.done) {
      s.cool = 0.24;
      this.shots.push({ x: s.x, y: s.y - 26 * u, vy: -620 * u, vx: 0, enemy: false, dead: false });
      this.fx.bubbles(s.x, s.y - 20 * u, 2);
    }
    if (Math.random() < dt * 12) this.fx.bubbles(s.x - 34 * u, s.y + 4, 1);

    // Shots.
    for (const b of this.shots) {
      b.y += b.vy * dt;
      b.x += b.vx * dt;
      if (b.y < -20 || b.y > this.h + 20) b.dead = true;
    }

    const wave = this.wave;
    if (wave?.kind === 'seq') this.updateSeq(dt, wave.round);
    if (wave?.kind === 'boss') this.updateBoss(dt, wave.rounds);

    // Enemy shots hit the sub.
    for (const b of this.shots) {
      if (!b.enemy || b.dead) continue;
      if (Math.abs(b.x - s.x) < 30 * u && Math.abs(b.y - s.y) < 18 * u) {
        b.dead = true;
        this.hurt();
      }
    }
    this.shots = this.shots.filter((b) => !b.dead);
  }

  hurt() {
    const s = this.sub;
    if (s.inv > 0 || s.down > 0) return;
    s.hp--;
    s.inv = 1.4;
    this.fx.shake(12, 0.35);
    this.fx.flash('rgba(255,60,90,0.35)');
    this.fx.burst(s.x, s.y, '#ffb347', 18, 200);
    this.combo = 0;
    if (s.hp <= 0) {
      s.down = 1.6;
      s.hp = 3;
      this.score = Math.max(0, this.score - 300);
      this.fx.float(s.x, s.y - 40, 'Rebooting… −300', '#ffb3b3', 20);
    }
  }

  updateSeq(dt: number, round: SequenceRound) {
    const u = this.unit;
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.banner.t < 1.2) {
      this.spawnJelly();
      this.spawnT = 1.1 + Math.random() * 0.7;
    }
    const next = round.targets[this.targetIdx]?.answer;
    for (const j of this.jellies) {
      if (j.dead) continue;
      j.phase += dt;
      j.born = Math.min(1, j.born + dt * 2.5);
      j.hitT = Math.max(0, j.hitT - dt);
      // Pulsing swim: speed peaks when the bell contracts.
      const pulse = 0.55 + Math.max(0, Math.sin(j.phase * 3)) * 0.9;
      j.y += j.vy * pulse * dt;
      j.x += (j.vx + Math.sin(j.phase * 1.3) * 18) * dt;
      j.x = clamp(j.x, j.w / 2, this.w - j.w / 2);
      if (j.y - j.h > this.h) j.dead = true;
      // Decoys sting back sometimes.
      j.zapT -= dt;
      if (j.zapT <= 0 && j.label !== next && j.y > 40 && j.y < this.h * 0.6) {
        j.zapT = 3 + Math.random() * 3;
        const dx = this.sub.x - j.x;
        const dy = this.sub.y - j.y;
        const d = Math.hypot(dx, dy) || 1;
        this.shots.push({ x: j.x, y: j.y + 20 * u, vx: (dx / d) * 160 * u, vy: (dy / d) * 160 * u, enemy: true, dead: false });
      }
      // Body collision with the sub.
      if (Math.abs(j.x - this.sub.x) < j.w * 0.35 && Math.abs(j.y + j.h * 0.2 - this.sub.y) < 30 * u) {
        this.hurt();
      }
    }
    for (const b of this.shots) {
      if (b.enemy || b.dead) continue;
      for (const j of this.jellies) {
        if (j.dead) continue;
        const top = j.y - j.h * 0.45;
        const bottom = j.y + j.h * 0.55;
        if (b.x > j.x - j.w / 2 && b.x < j.x + j.w / 2 && b.y > top && b.y < bottom) {
          b.dead = true;
          this.hitJelly(j, round);
          break;
        }
      }
    }
    this.jellies = this.jellies.filter((j) => !j.dead || j.hitT > 0);
  }

  hitJelly(j: Jelly, round: SequenceRound) {
    const target = round.targets[this.targetIdx];
    if (!target) return;
    if (j.label === target.answer) {
      j.dead = true;
      this.combo++;
      const pts = 100 * Math.min(this.combo, 8);
      this.score += pts;
      this.chain.push(j.label);
      this.fx.burst(j.x, j.y, `hsl(${j.hue} 95% 70%)`, 26, 260);
      this.fx.burst(j.x, j.y, '#ffffff', 10, 140, 'star');
      this.fx.ring(j.x, j.y, '#ffffff', 26);
      this.fx.float(j.x, j.y - 30, `+${pts}`, '#ffe27a', 24);
      if (this.combo >= 3) this.fx.float(j.x, j.y - 60, `${this.combo}× COMBO`, '#7ff7d4', 18);
      this.fx.shake(4, 0.12);
      this.fx.hitStop = 0.05;
      this.targetIdx++;
      this.hintGlow = false;
      if (this.targetIdx >= round.targets.length) {
        const misses = this.roundMistakes.size;
        const ok = (round.targets.length - misses) / round.targets.length >= 0.75;
        this.report(round, ok);
        if (ok) this.results.right++;
        for (const other of this.jellies) {
          if (!other.dead) {
            other.dead = true;
            this.fx.burst(other.x, other.y, `hsl(${other.hue} 80% 70%)`, 10, 160);
          }
        }
        this.score += 250;
        this.fx.float(this.w / 2, this.h * 0.4, ok ? 'WAVE CLEAR!' : 'Wave survived', ok ? '#7ff7d4' : '#ffd27a', 32);
        this.waveIdx++;
        this.startWave();
        if (!this.wave) this.finish();
      }
    } else {
      j.hitT = 0.35;
      j.vy *= 0.6;
      j.y -= 18;
      this.roundMistakes.add(this.targetIdx);
      this.hintGlow = true;
      this.combo = 0;
      this.score = Math.max(0, this.score - 50);
      this.fx.shake(10, 0.25);
      this.fx.flash('rgba(255,70,100,0.25)');
      this.fx.burst(j.x, j.y, '#ff5577', 8, 120);
      this.fx.float(j.x, j.y - 30, 'Not that one!', '#ff9aae', 18);
    }
  }

  updateBoss(dt: number, rounds: ChoiceRound[]) {
    const u = this.unit;
    const B = this.boss;
    const targetY = HUD_H + 70 * u;
    if (B.dying > 0) {
      B.dying -= dt;
      if (Math.random() < 0.5) {
        this.fx.burst(B.x + (Math.random() - 0.5) * 140 * u, B.y + (Math.random() - 0.5) * 80 * u, Math.random() < 0.5 ? '#ffb347' : '#ff5fa2', 12, 240);
      }
      if (B.dying <= 0) this.finish();
      return;
    }
    B.y += (targetY - B.y) * Math.min(1, dt * 1.5);
    B.x = this.w / 2 + Math.sin(this.t * 0.7) * this.w * 0.18;
    B.hitT = Math.max(0, B.hitT - dt);
    B.mouth = Math.max(0, B.mouth - dt);
    // Answer lanterns hang in a row under the boss, bobbing gently.
    const alive = this.orbs.filter((o) => !o.dead);
    const n = this.orbs.length;
    for (const o of this.orbs) {
      o.angle += dt;
      const slot = (o.idx + 0.5) / n;
      o.r = Math.min(75 * u, this.w / n / 2 - 5);
      o.x = slot * this.w + Math.sin(o.angle * 1.3 + o.idx) * 8;
      o.y = B.y + 120 * u + Math.sin(o.angle * 2 + o.idx * 1.7) * 10 * u;
      o.hitT = Math.max(0, o.hitT - dt);
    }
    // Attacks.
    if (this.banner.t <= 0) B.atkT -= dt;
    if (B.atkT <= 0) {
      B.atkT = Math.max(1.6, 3.2 - B.phase * 0.4);
      B.mouth = 0.4;
      const n = 5;
      for (let i = 0; i < n; i++) {
        const a = Math.PI / 2 + (i - (n - 1) / 2) * 0.28;
        this.shots.push({ x: B.x, y: B.y + 30 * u, vx: Math.cos(a) * 170 * u, vy: Math.sin(a) * 170 * u, enemy: true, dead: false });
      }
    }
    // Player shots vs lanterns (the boss body itself is armoured).
    const round = rounds[B.phase];
    for (const b of this.shots) {
      if (b.enemy || b.dead) continue;
      // The boss body is armoured: torpedoes spark off it.
      if (((b.x - B.x) / (105 * u)) ** 2 + ((b.y - B.y) / (72 * u)) ** 2 < 1) {
        b.dead = true;
        this.fx.burst(b.x, b.y, '#bfa8ff', 4, 90);
        continue;
      }
      for (const o of alive) {
        if (o.dead) continue;
        if (Math.abs(b.x - o.x) < o.r && Math.abs(b.y - o.y) < 30 * u) {
          b.dead = true;
          if (!round) break;
          if (o.idx === round.answerIndex) {
            this.report(round, !B.missed);
            if (!B.missed) this.results.right++;
            B.hp--;
            B.hitT = 0.5;
            this.combo++;
            const pts = 500 * Math.min(this.combo, 5);
            this.score += pts;
            this.fx.hitStop = 0.12;
            this.fx.shake(16, 0.45);
            this.fx.flash('rgba(255,255,255,0.45)');
            this.fx.burst(o.x, o.y, ANSWER_COLORS[o.idx % ANSWER_COLORS.length], 30, 300);
            this.fx.burst(B.x, B.y, '#ffd84d', 20, 260, 'star');
            this.fx.float(B.x, B.y - 60 * u, `CRITICAL! +${pts}`, '#ffe27a', 26);
            B.phase++;
            if (B.hp <= 0) {
              B.dying = 1.6;
              this.orbs = [];
              this.fx.float(this.w / 2, this.h * 0.5, 'BOSS DEFEATED!', '#7ff7d4', 34);
            } else {
              this.makeOrbs();
              this.banner = { text: `Phase ${B.phase + 1}`, sub: 'New question!', t: 1.4 };
            }
          } else {
            o.dead = true;
            B.missed = true;
            this.combo = 0;
            this.fx.burst(o.x, o.y, '#ff5577', 18, 200);
            this.fx.shake(10, 0.3);
            this.fx.float(o.x, o.y - 30, 'Boss absorbs it!', '#ff9aae', 18);
            B.atkT = 0.2;
          }
          break;
        }
      }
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
          headline: correct === total ? 'Ocean saved!' : undefined,
        }),
      900,
    );
  }

  /* --------------------------- drawing --------------------------- */

  draw(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const u = this.unit;
    ctx.save();
    this.fx.applyShake(ctx);
    drawOcean(ctx, w, h, this.t, '#0d5c8a', '#04142b');
    this.drawSeabed(ctx, w, h);
    const wave = this.wave;
    if (wave?.kind === 'seq') {
      const next = wave.round.targets[this.targetIdx]?.answer;
      for (const j of this.jellies) this.drawJelly(ctx, j, this.hintGlow && j.label === next);
    }
    if (wave?.kind === 'boss' || this.boss.dying > 0) this.drawBoss(ctx);
    for (const b of this.shots) {
      if (b.enemy) {
        ctx.fillStyle = '#ff5fa2';
        ctx.shadowColor = '#ff5fa2';
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 5 * u, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + 26 * u);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(1, 'rgba(90,215,255,0)');
        ctx.fillStyle = g;
        roundRect(ctx, b.x - 3.5 * u, b.y, 7 * u, 26 * u, 4 * u);
        ctx.fill();
      }
    }
    this.drawSub(ctx);
    this.fx.drawParticles(ctx);
    this.fx.drawFloaters(ctx);
    ctx.restore();
    this.drawHud(ctx, w, h);
    this.fx.drawFlash(ctx, w, h);
  }

  drawSeabed(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.fillStyle = '#062646';
    ctx.beginPath();
    ctx.moveTo(0, h);
    for (let x = 0; x <= w; x += 20) ctx.lineTo(x, h - 18 - Math.sin(x * 0.03) * 8);
    ctx.lineTo(w, h);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,180,140,0.55)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const x = ((i * 137) % w) + 10;
      ctx.beginPath();
      ctx.moveTo(x, h);
      for (let k = 1; k <= 5; k++) {
        ctx.lineTo(x + Math.sin(this.t * 1.5 + i + k * 0.7) * 6 * k * 0.4, h - k * 14);
      }
      ctx.stroke();
    }
  }

  drawJelly(ctx: CanvasRenderingContext2D, j: Jelly, glow: boolean) {
    const u = this.unit;
    const pulse = Math.sin(j.phase * 3);
    const bw = 46 * u * (1 + pulse * 0.08);
    const bh = 34 * u * (1 - pulse * 0.08);
    const bx = j.x;
    const by = j.y - j.h * 0.18;
    const col = `hsl(${j.hue} 90% 68%)`;
    const dark = `hsl(${j.hue} 70% 40%)`;
    ctx.save();
    if (j.born < 1) {
      // Pop in from a bubble.
      const k = 1 - (1 - j.born) ** 3;
      ctx.globalAlpha = k;
      ctx.translate(j.x, j.y);
      ctx.scale(0.4 + k * 0.6, 0.4 + k * 0.6);
      ctx.translate(-j.x, -j.y);
    }
    if (j.hitT > 0) ctx.translate(Math.sin(j.hitT * 60) * 4, 0);
    if (glow) {
      ctx.shadowColor = '#fff6a0';
      ctx.shadowBlur = 25 + Math.sin(this.t * 8) * 10;
    }
    // Tentacles.
    ctx.strokeStyle = col;
    ctx.lineWidth = 3 * u;
    ctx.lineCap = 'round';
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(bx + k * 9 * u, by + bh * 0.3);
      for (let s = 1; s <= 4; s++) {
        ctx.lineTo(bx + k * 9 * u + Math.sin(j.phase * 4 + s + k) * 5 * u, by + bh * 0.3 + s * 8 * u);
      }
      ctx.stroke();
    }
    // Bell.
    const g = ctx.createRadialGradient(bx - bw * 0.3, by - bh * 0.4, 4, bx, by, bw);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, col);
    g.addColorStop(1, dark);
    ctx.fillStyle = j.hitT > 0 ? '#ff5577' : g;
    ctx.beginPath();
    ctx.ellipse(bx, by, bw, bh, 0, Math.PI, 0);
    ctx.quadraticCurveTo(bx + bw * 0.6, by + bh * 0.45, bx, by + bh * 0.3);
    ctx.quadraticCurveTo(bx - bw * 0.6, by + bh * 0.45, bx - bw, by);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Face.
    ctx.fillStyle = '#10233f';
    const blink = Math.sin(j.phase * 0.9) > 0.97;
    for (const ex of [-12, 12]) {
      ctx.beginPath();
      if (blink) ctx.fillRect(bx + ex * u - 4 * u, by - 6 * u, 8 * u, 2 * u);
      else ctx.arc(bx + ex * u, by - 6 * u, 4 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (const ex of [-11, 13]) {
      ctx.beginPath();
      ctx.arc(bx + ex * u, by - 7.5 * u, 1.4 * u, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#10233f';
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    if (j.hitT > 0) ctx.arc(bx, by + 6 * u, 4 * u, Math.PI, 0);
    else ctx.arc(bx, by + 1 * u, 4 * u, 0.2, Math.PI - 0.2);
    ctx.stroke();
    // Word sign.
    const lw = j.w;
    const lh = 44 * u;
    const ly = by + bh * 0.3 + 26 * u;
    ctx.fillStyle = glow ? '#fff7c2' : 'rgba(255,255,255,0.95)';
    roundRect(ctx, bx - lw / 2, ly, lw, lh, 12 * u);
    ctx.fill();
    ctx.strokeStyle = dark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    drawFitted(ctx, j.label, bx, ly + lh / 2, lw - 14, lh - 6, '#0b2440', 16 * u, 800);
    ctx.restore();
  }

  drawSub(ctx: CanvasRenderingContext2D) {
    const s = this.sub;
    const u = this.unit;
    if (s.inv > 0 && Math.floor(s.inv * 12) % 2 === 0) return;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(-Math.PI / 2 + s.tilt * 0.25);
    ctx.scale(u, u);
    // Sub drawn pointing right, then rotated to point up.
    if (s.down > 0) ctx.globalAlpha = 0.5;
    // Propeller.
    ctx.fillStyle = '#ffb347';
    const p = Math.sin(this.t * 40) * 10;
    ctx.beginPath();
    ctx.ellipse(-40, 0, 4, Math.abs(p) + 2, 0, 0, Math.PI * 2);
    ctx.fill();
    // Hull.
    const g = ctx.createLinearGradient(0, -20, 0, 20);
    g.addColorStop(0, '#ffe066');
    g.addColorStop(1, '#f59f00');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 36, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a35f00';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Fins.
    ctx.fillStyle = '#ff7a59';
    ctx.beginPath();
    ctx.moveTo(-28, -8);
    ctx.lineTo(-42, -20);
    ctx.lineTo(-36, 0);
    ctx.lineTo(-42, 20);
    ctx.lineTo(-28, 8);
    ctx.fill();
    // Tower.
    ctx.fillStyle = '#ffd43b';
    roundRect(ctx, -10, -30, 20, 14, 5);
    ctx.fill();
    ctx.stroke();
    // Porthole with pilot.
    ctx.fillStyle = '#bff3ff';
    ctx.beginPath();
    ctx.arc(10, 0, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a35f00';
    ctx.stroke();
    ctx.fillStyle = '#10233f';
    ctx.beginPath();
    ctx.arc(13, -2, 2, 0, Math.PI * 2);
    ctx.arc(8, -2, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.strokeStyle = '#10233f';
    ctx.lineWidth = 1.5;
    ctx.arc(10, 2, 3, 0.2, Math.PI - 0.2);
    ctx.stroke();
    // Cannon glint.
    ctx.fillStyle = '#5ad7ff';
    ctx.shadowColor = '#5ad7ff';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(36, 0, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.restore();
  }

  drawBoss(ctx: CanvasRenderingContext2D) {
    const B = this.boss;
    const u = this.unit;
    // Lanterns first (behind the boss).
    const wave = this.wave;
    const round = wave?.kind === 'boss' ? wave.rounds[B.phase] : undefined;
    ctx.save();
    ctx.translate(B.x, B.y);
    ctx.scale(u, u);
    if (B.hitT > 0) ctx.translate(Math.sin(B.hitT * 70) * 6, 0);
    // Body: an abyssal anglerfish.
    const body = ctx.createRadialGradient(-20, -30, 10, 0, 0, 110);
    body.addColorStop(0, B.hitT > 0 ? '#ffffff' : '#7b5cff');
    body.addColorStop(1, '#2a145c');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.ellipse(0, 0, 105, 72, 0, 0, Math.PI * 2);
    ctx.fill();
    // Tail.
    ctx.fillStyle = '#3d1f85';
    ctx.beginPath();
    ctx.moveTo(95, -10);
    ctx.lineTo(150, -50 + Math.sin(this.t * 3) * 10);
    ctx.lineTo(140, 0);
    ctx.lineTo(150, 50 + Math.sin(this.t * 3) * 10);
    ctx.lineTo(95, 10);
    ctx.fill();
    // Lure stalk.
    ctx.strokeStyle = '#3d1f85';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-20, -65);
    ctx.quadraticCurveTo(-40, -130, -80, -110 + Math.sin(this.t * 2) * 6);
    ctx.stroke();
    ctx.fillStyle = '#fff3a0';
    ctx.shadowColor = '#ffe066';
    ctx.shadowBlur = 30;
    ctx.beginPath();
    ctx.arc(-80, -110 + Math.sin(this.t * 2) * 6, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    // Jaw with teeth.
    const open = 10 + B.mouth * 60 + Math.sin(this.t * 2) * 4;
    ctx.fillStyle = '#16072f';
    ctx.beginPath();
    ctx.ellipse(-55, 18, 42, open * 0.5 + 8, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (let i = 0; i < 6; i++) {
      const tx = -88 + i * 12;
      ctx.beginPath();
      ctx.moveTo(tx, 8);
      ctx.lineTo(tx + 5, 20);
      ctx.lineTo(tx + 10, 8);
      ctx.fill();
    }
    // Eye.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-30, -20, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ff3b6b';
    const look = Math.atan2(this.sub.y - B.y, this.sub.x - B.x);
    ctx.beginPath();
    ctx.arc(-30 + Math.cos(look) * 7, -20 + Math.sin(look) * 7, 9, 0, Math.PI * 2);
    ctx.fill();
    // Angry brow.
    ctx.strokeStyle = '#16072f';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-55, -45);
    ctx.lineTo(-8, -34);
    ctx.stroke();
    ctx.restore();
    // HP bar.
    if (B.dying <= 0 && B.max > 0) {
      const bw = Math.min(this.w * 0.6, 260);
      const x = this.w / 2 - bw / 2;
      const y = this.h - 22;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      roundRect(ctx, x, y, bw, 12, 6);
      ctx.fill();
      ctx.fillStyle = '#ff3b6b';
      roundRect(ctx, x, y, (bw * B.hp) / B.max, 12, 6);
      ctx.fill();
      ctx.font = `800 11px ${FONT()}`;
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('ABYSS ANGLER', this.w / 2, y - 2);
    }
    // Lanterns.
    for (const o of this.orbs) {
      if (o.dead) continue;
      const col = ANSWER_COLORS[o.idx % ANSWER_COLORS.length];
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(o.x, o.y - o.r);
      ctx.quadraticCurveTo(o.x, B.y + 40 * u, B.x - 80 * u, B.y - 110 * u + Math.sin(this.t * 2) * 6);
      ctx.stroke();
      const lh = 30 * u;
      ctx.shadowColor = col;
      ctx.shadowBlur = 18 + Math.sin(this.t * 4 + o.idx) * 6;
      ctx.fillStyle = col;
      roundRect(ctx, o.x - o.r, o.y - lh, o.r * 2, lh * 2, 16 * u);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      roundRect(ctx, o.x - o.r + 4, o.y - lh + 4, o.r * 2 - 8, lh * 2 - 8, 12 * u);
      ctx.fill();
      // Lantern cap.
      ctx.fillStyle = col;
      roundRect(ctx, o.x - 10, o.y - lh - 7, 20, 9, 3);
      ctx.fill();
      drawFitted(ctx, o.label, o.x, o.y, o.r * 2 - 14, lh * 2 - 10, '#0b2440', 15 * u, 800);
    }
    void round;
  }

  drawHud(ctx: CanvasRenderingContext2D, w: number, _h: number) {
    const u = this.unit;
    const wave = this.wave;
    // Prompt panel.
    let prompt = '';
    let cue = '';
    if (wave?.kind === 'seq') {
      prompt = wave.round.prompt;
      const t = wave.round.targets[this.targetIdx];
      if (wave.round.targets.length > 1 && t) cue = t.cue;
    } else if (wave?.kind === 'boss') {
      prompt = wave.rounds[this.boss.phase]?.prompt ?? '';
      cue = `Boss phase ${this.boss.phase + 1}/${this.boss.max}`;
    }
    const panelW = w - 100;
    ctx.fillStyle = 'rgba(3,20,45,0.72)';
    roundRect(ctx, 8, 8, panelW, cue ? 70 : 52, 14);
    ctx.fill();
    drawTextBlock(ctx, prompt, 18, 14, panelW - 20, {
      size: Math.round(14 * clamp(u, 0.85, 1.1)),
      align: 'left',
      maxLines: 2,
    });
    if (cue) {
      ctx.font = `800 12px ${FONT()}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe27a';
      ctx.fillText(`🎯 ${cue}`, 18, 62);
      // Chain of collected answers.
      let x = 18 + ctx.measureText(`🎯 ${cue}`).width + 10;
      for (const c of this.chain) {
        const label = c.length > 14 ? `${c.slice(0, 13)}…` : c;
        ctx.font = `700 11px ${FONT()}`;
        const cw = ctx.measureText(label).width + 12;
        if (x + cw > panelW) break;
        ctx.fillStyle = '#4de3a5';
        roundRect(ctx, x, 54, cw, 16, 8);
        ctx.fill();
        ctx.fillStyle = '#05261a';
        ctx.fillText(label, x + 6, 62.5);
        x += cw + 4;
      }
    }
    // Score + hearts (under the pause button).
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = `900 18px ${FONT()}`;
    ctx.fillStyle = '#ffe27a';
    ctx.fillText(this.score.toLocaleString(), w - 10, 52);
    ctx.font = `16px ${FONT()}`;
    ctx.fillStyle = '#ff5f7a';
    ctx.fillText('❤'.repeat(this.sub.hp), w - 10, 74);
    // Banner.
    if (this.banner.t > 0) {
      const a = Math.min(1, this.banner.t * 2, (2.2 - this.banner.t) * 4);
      ctx.globalAlpha = clamp(a, 0, 1);
      const y = this.wave?.kind === 'boss' ? this.h * 0.68 : this.h * 0.42;
      ctx.fillStyle = 'rgba(3,20,45,0.6)';
      ctx.fillRect(0, y - 34, w, 74);
      drawTextBlock(ctx, this.banner.text, w / 2, y - 28, w - 20, { size: 34, weight: 900, color: '#ffe27a', stroke: '#05182e' });
      drawTextBlock(ctx, this.banner.sub, w / 2, y + 12, w - 20, { size: 15, color: '#ffffff' });
      ctx.globalAlpha = 1;
    }
  }
}

export function SubBlaster(props: PlayProps) {
  const { rounds, report, settle } = useRounds(props, (q, pool, rng) => {
    return [toSequenceRound(q, pool, rng)];
  });
  const { questions, pool, seed } = props;
  const create = useCallback(
    (w: number, h: number, api: StageApi) => {
      const rng = seededRng(seed + 7);
      const waves: Wave[] = [];
      const last = questions[questions.length - 1];
      for (const r of rounds) {
        if (r.qid !== last?.id) waves.push({ kind: 'seq', round: r });
      }
      if (last) {
        waves.push({ kind: 'boss', rounds: toChoiceRounds(last, pool, rng).slice(0, 3) });
      }
      // The boss's rounds replace the last question's sequence round in the tally.
      const bossRounds = waves.find((wv) => wv.kind === 'boss');
      const bossIds = new Set(bossRounds?.kind === 'boss' ? bossRounds.rounds.map((r) => r.id) : []);
      const seqLast = rounds.find((r) => r.qid === last?.id);
      // Bridge: report boss rounds; when all boss rounds are done, report the
      // last question's sequence round with the boss outcome.
      let bossHits = 0;
      let bossOk = 0;
      const bridge = (r: { qid: string; id: string }, ok: boolean) => {
        if (bossIds.has(r.id) && seqLast) {
          bossHits++;
          if (ok) bossOk++;
          if (bossHits >= bossIds.size) report(seqLast, bossOk / bossIds.size >= 0.75);
          return;
        }
        report(r, ok);
      };
      return new SubBlasterGame(w, h, waves, api, bridge, settle);
    },
    [questions, pool, seed, rounds, report, settle],
  );
  return (
    <ArcadeStage
      title="Sub Blaster"
      tagline="Jellyfish carry the answers. Torpedo them in the right order — then beat the Abyss Angler."
      art={<SubArt />}
      accent="from-amber-300 to-orange-400"
      aspect={{ wide: 16 / 10, tall: 3 / 4 }}
      controls={{ stick: 'horizontal', buttons: [{ action: 'fire', label: 'FIRE' }] }}
      help={[
        { keys: '← →', touch: 'Drag', what: 'Steer the submarine (or drag on the screen)' },
        { keys: 'Space', touch: 'FIRE', what: 'Hold to fire torpedoes' },
        { keys: 'P', touch: '❚❚', what: 'Pause' },
      ]}
      create={create}
      onDone={props.onDone}
    />
  );
}
