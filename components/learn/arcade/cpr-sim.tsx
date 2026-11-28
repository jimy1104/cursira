'use client';

import { useCallback } from 'react';
import {
  clamp,
  drawTextBlock,
  FONT,
  Fx,
  type Input,
  roundRect,
} from './engine';
import { ArcadeStage, type GameHandle, type StageApi, type Summary } from './stage';
import { CprArt } from './thumbs';

/* ------------------------------------------------------------------ */
/* Pulse Rescue: an original CPR rhythm simulator.                      */
/* Scene check → 2 × (30 compressions + 2 breaths) → AED → 10 more.     */
/* Hold Space / press the screen to push; hold time = depth.            */
/* Targets: 100–120 per minute, 5–6 cm deep, full recoil.               */
/* ------------------------------------------------------------------ */

type Phase =
  | { kind: 'scene'; step: number }
  | { kind: 'compress'; cycle: number; count: number; target: number }
  | { kind: 'breath'; cycle: number; count: number }
  | { kind: 'aed'; step: number }
  | { kind: 'end' };

const SCENE = ['Check for danger', 'Tap & shout: “Are you OK?”', 'Call emergency + ask for an AED'];
const SCENE_DECOYS = ['Give them water', 'Lift their legs'];
const AED_STEPS = ['Switch the AED on', 'Place the pads', 'Stand clear — analysing', 'Press SHOCK'];
const PAD_SPOTS = [
  { label: 'Upper right chest', ok: true, x: -0.28, y: -0.32 },
  { label: 'Lower left side', ok: true, x: 0.3, y: 0.22 },
  { label: 'On the belly', ok: false, x: 0, y: 0.6 },
  { label: 'On the neck', ok: false, x: -0.05, y: -0.75 },
];

const PUSH_SPEED = 24; // cm per second while held
const RECOIL_SPEED = 30;
const MAX_DEPTH = 8;

interface Comp {
  depth: number;
  rate: number;
  recoil: boolean;
  good: boolean;
}

class CprGame implements GameHandle {
  w: number;
  h: number;
  t = 0;
  fx: Fx;
  phase: Phase = { kind: 'scene', step: 0 };
  sceneOrder: string[];
  depth = 0;
  pressing = false;
  pressStart = 0;
  maxDepth = 0;
  lastPress = -1;
  startDepth = 0;
  breathStart = 0;
  releaseAt = 0;
  releaseDepth = 0;
  recoiled = true;
  comps: Comp[] = [];
  rates: number[] = [];
  feedback = { text: 'Hold SPACE (or press the chest) to push', color: '#ffffff', t: 99 };
  breathHold = 0;
  breathsGood = 0;
  chestRise = 0;
  pads: boolean[] = [false, false];
  padErrors = 0;
  sceneErrors = 0;
  analyse = 0;
  shockT = 0;
  touchedDuringAnalysis = false;
  score = 0;
  combo = 0;
  ecg: number[] = [];
  done = false;

  constructor(
    w: number,
    h: number,
    private api: StageApi,
  ) {
    this.w = w;
    this.h = h;
    this.fx = new Fx(api.reduced);
    this.sceneOrder = [...SCENE, ...SCENE_DECOYS].sort(() => Math.random() - 0.5);
  }

  resize(w: number, h: number) {
    this.w = w;
    this.h = h;
  }

  get u() {
    return clamp(Math.min(this.w, this.h * 1.2) / 600, 0.6, 1.2);
  }

  say(text: string, color = '#ffffff', t = 1.2) {
    this.feedback = { text, color, t };
  }

  /** Buttons drawn on the canvas for the scene/AED steps. */
  choiceButtons(labels: string[]) {
    const narrow = this.w < 520;
    const bw = narrow ? this.w - 32 : Math.min(300, (this.w - 48) / 2);
    const bh = 40;
    const cols = narrow ? 1 : 2;
    const top = this.h - (Math.ceil(labels.length / cols) * (bh + 8)) - 12;
    return labels.map((label, i) => ({
      label,
      x: narrow ? 16 : this.w / 2 - bw - 8 + (i % 2) * (bw + 16),
      y: top + Math.floor(i / cols) * (bh + 8),
      w: bw,
      h: bh,
      i,
    }));
  }

  pickedButton(input: Input, labels: string[]): number {
    if (input.digits.length) {
      const d = input.digits[0] - 1;
      if (d >= 0 && d < labels.length) return d;
    }
    for (const tap of input.taps) {
      for (const b of this.choiceButtons(labels)) {
        if (tap.x >= b.x && tap.x <= b.x + b.w && tap.y >= b.y && tap.y <= b.y + b.h) return b.i;
      }
    }
    return -1;
  }

  update(dt: number, input: Input) {
    this.fx.update(dt);
    this.t += dt;
    this.feedback.t -= dt;
    // ECG trace: flat-ish until compressions, then follows them.
    const beat = this.pressing ? this.depth / 6 : 0;
    this.ecg.push(beat + (Math.random() - 0.5) * 0.04);
    if (this.ecg.length > 240) this.ecg.shift();
    const p = this.phase;
    if (p.kind === 'scene') {
      const k = this.pickedButton(input, this.sceneOrder);
      if (k >= 0) {
        const want = SCENE[p.step];
        if (this.sceneOrder[k] === want) {
          this.score += 100;
          this.say(`✓ ${want}`, '#7ff7d4');
          this.fx.burst(this.w / 2, this.h * 0.4, '#7ff7d4', 14, 160);
          if (p.step + 1 >= SCENE.length) {
            this.phase = { kind: 'compress', cycle: 1, count: 0, target: 30 };
            this.say('Hands in the centre of the chest. Push to the beat!', '#ffe27a', 2.5);
          } else this.phase = { kind: 'scene', step: p.step + 1 };
        } else {
          this.sceneErrors++;
          this.fx.shake(8, 0.2);
          this.say(
            SCENE_DECOYS.includes(this.sceneOrder[k]) ? 'Not now — that wastes precious seconds.' : 'Right idea, wrong order!',
            '#ff9aae',
            1.6,
          );
        }
      }
      return;
    }
    if (p.kind === 'compress') {
      this.updateCompress(dt, input, p);
      return;
    }
    if (p.kind === 'breath') {
      const held = input.isDown('fire') || input.pointerDown;
      if (held) {
        if (!this.breathStart) this.breathStart = performance.now() / 1000;
        this.breathHold = performance.now() / 1000 - this.breathStart;
        this.chestRise = Math.min(1, this.breathHold / 1);
      } else if (this.breathHold > 0) {
        this.breathHold = performance.now() / 1000 - this.breathStart;
        this.breathStart = 0;
        const ok = this.breathHold >= 0.6 && this.breathHold <= 1.8;
        if (ok) {
          this.breathsGood++;
          this.score += 100;
          this.say('Good breath — chest rises', '#7ff7d4');
        } else {
          this.say(this.breathHold < 0.6 ? 'Too short — about 1 second' : 'Too long — about 1 second', '#ffd27a');
        }
        this.breathHold = 0;
        p.count++;
        if (p.count >= 2) {
          if (p.cycle >= 2) {
            this.phase = { kind: 'aed', step: 0 };
            this.say('The AED has arrived!', '#ffe27a', 2);
          } else {
            this.phase = { kind: 'compress', cycle: p.cycle + 1, count: 0, target: 30 };
            this.say('Back to compressions!', '#ffe27a', 1.5);
          }
        }
      }
      if (!held) this.chestRise = Math.max(0, this.chestRise - dt * 1.5);
      return;
    }
    if (p.kind === 'aed') {
      this.updateAed(dt, input, p);
    }
  }

  updateCompress(dt: number, input: Input, p: Extract<Phase, { kind: 'compress' }>) {
    const held = input.isDown('fire') || input.pointerDown;
    if (held && !this.pressing) {
      // New compression starts.
      this.pressing = true;
      // Wall-clock time: the rhythm must be real even if frames drop.
      const now = performance.now() / 1000;
      this.pressStart = now;
      this.maxDepth = 0;
      if (this.lastPress >= 0) {
        const rate = 60 / (now - this.lastPress);
        if (rate < 300) this.rates.push(rate);
      }
      this.recoiled = this.depth < 0.6;
      this.lastPress = now;
      this.startDepth = this.depth;
    }
    if (held) {
      const heldFor = performance.now() / 1000 - this.pressStart;
      this.depth = Math.min(MAX_DEPTH, this.startDepth + PUSH_SPEED * heldFor);
      this.maxDepth = Math.max(this.maxDepth, this.depth);
    } else {
      const since = performance.now() / 1000 - this.releaseAt;
      this.depth = Math.max(0, this.releaseDepth - RECOIL_SPEED * since);
    }
    if (!held && this.pressing) {
      this.pressing = false;
      this.releaseAt = performance.now() / 1000;
      // Count the full hold even if the last frames were dropped.
      this.depth = Math.min(MAX_DEPTH, this.startDepth + PUSH_SPEED * (this.releaseAt - this.pressStart));
      this.maxDepth = Math.max(this.maxDepth, this.depth);
      this.releaseDepth = this.depth;
      const rate = this.rates.length ? this.rates[this.rates.length - 1] : 110;
      const firstOfCycle = p.count === 0;
      const depthOk = this.maxDepth >= 4.8 && this.maxDepth <= 6.6;
      const rateOk = firstOfCycle || (rate >= 95 && rate <= 128);
      const good = depthOk && rateOk && this.recoiled;
      this.comps.push({ depth: this.maxDepth, rate, recoil: this.recoiled, good });
      p.count++;
      const cx = this.w * 0.38;
      const cy = this.h * 0.55;
      if (good) {
        this.combo++;
        const pts = 10 * Math.min(this.combo, 10);
        this.score += pts;
        this.fx.burst(cx, cy, '#7ff7d4', 6, 120);
        if (this.combo % 10 === 0) this.fx.float(cx, cy - 60, `${this.combo} perfect in a row!`, '#7ff7d4', 18);
        this.say('Perfect!', '#7ff7d4', 0.5);
      } else {
        this.combo = 0;
        const why = !this.recoiled
          ? 'Let the chest come all the way up'
          : this.maxDepth < 4.8
            ? 'Push harder — 5 to 6 cm'
            : this.maxDepth > 6.6
              ? 'Too deep — ease off a little'
              : rate < 95
                ? 'Faster! 100–120 a minute'
                : 'Slower — stay under 120';
        this.say(why, '#ffd27a', 0.9);
        this.fx.shake(3, 0.1);
      }
      if (p.count >= p.target) {
        if (p.cycle >= 3) {
          this.finish();
        } else if (p.cycle >= 2 && p.target === 10) {
          this.finish();
        } else {
          this.phase = { kind: 'breath', cycle: p.cycle, count: 0 };
          this.say('2 rescue breaths: tilt the head, lift the chin, hold ~1 s each', '#9adfff', 3);
          this.lastPress = -1;
        }
      }
    }
  }

  updateAed(dt: number, input: Input, p: Extract<Phase, { kind: 'aed' }>) {
    if (p.step === 0) {
      if (input.hit('action') || input.hit('fire') || input.taps.length) {
        p.step = 1;
        this.say('“Apply pads to patient’s bare chest.”', '#ffe27a', 3);
      }
      return;
    }
    if (p.step === 1) {
      const k = this.pickedButton(input, PAD_SPOTS.map((s) => s.label));
      if (k >= 0) {
        const s = PAD_SPOTS[k];
        if (s.ok) {
          const slot = k;
          if (!this.pads[slot]) {
            this.pads[slot] = true;
            this.score += 100;
            this.say('Pad placed ✓', '#7ff7d4');
          }
          if (this.pads.every(Boolean)) {
            p.step = 2;
            this.analyse = 2.5;
            this.say('“Analysing heart rhythm. Do not touch the patient.”', '#ffe27a', 3);
          }
        } else {
          this.padErrors++;
          this.fx.shake(6, 0.2);
          this.say('Not there — follow the picture on the pads', '#ff9aae', 1.6);
        }
      }
      return;
    }
    if (p.step === 2) {
      this.analyse -= dt;
      if (input.isDown('fire') || input.pointerDown) {
        if (!this.touchedDuringAnalysis) this.say('Hands off! The AED is analysing.', '#ff9aae', 1.5);
        this.touchedDuringAnalysis = true;
      }
      if (this.analyse <= 0) {
        p.step = 3;
        this.say('“Shock advised. Stand clear. Press the orange button.”', '#ffb347', 4);
      }
      return;
    }
    if (p.step === 3) {
      if (input.hit('action') || input.hit('fire') || input.taps.length) {
        this.shockT = 0.6;
        this.score += 300;
        this.fx.flash('rgba(255,255,255,0.8)', 0.3);
        this.fx.shake(14, 0.4);
        this.fx.burst(this.w * 0.38, this.h * 0.5, '#ffe066', 40, 320, 'star');
        this.phase = { kind: 'compress', cycle: 3, count: 0, target: 10 };
        this.say('Shock delivered. Resume compressions right away!', '#ffe27a', 2.5);
      }
    }
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.phase = { kind: 'end' };
    const good = this.comps.filter((c) => c.good).length;
    const avgRate = this.rates.length ? Math.round(this.rates.reduce((a, b) => a + b, 0) / this.rates.length) : 0;
    const avgDepth = this.comps.length ? this.comps.reduce((a, c) => a + c.depth, 0) / this.comps.length : 0;
    const recoil = this.comps.length ? Math.round((this.comps.filter((c) => c.recoil).length / this.comps.length) * 100) : 0;
    const acc = this.comps.length ? Math.round((good / this.comps.length) * 100) : 0;
    const s: Summary = {
      score: this.score,
      correct: good,
      total: this.comps.length,
      headline: acc >= 80 ? 'Life saver!' : acc >= 50 ? 'Getting there!' : 'Keep practising',
      lines: [
        `Accuracy ${acc}% · average rate ${avgRate}/min · depth ${avgDepth.toFixed(1)} cm · full recoil ${recoil}%`,
        `Breaths ${this.breathsGood}/4 · scene errors ${this.sceneErrors} · pad errors ${this.padErrors}${this.touchedDuringAnalysis ? ' · touched during analysis!' : ''}`,
      ],
    };
    window.setTimeout(() => this.api.finish(s), 700);
  }

  /* --------------------------- drawing --------------------------- */

  draw(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const u = this.u;
    ctx.save();
    this.fx.applyShake(ctx);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#0f4c6e');
    bg.addColorStop(1, '#06223d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // Floor.
    ctx.fillStyle = '#0a3350';
    ctx.fillRect(0, h * 0.72, w, h * 0.28);
    this.drawEcg(ctx, w);
    const narrow = w < 520;
    const px = narrow ? w * 0.5 : w * 0.38;
    const py = narrow ? h * 0.5 : h * 0.6;
    this.drawPatient(ctx, px, py, u);
    if (!narrow || this.phase.kind === 'compress' || this.phase.kind === 'breath') this.drawGauges(ctx, w, h, u);
    this.fx.drawParticles(ctx);
    this.fx.drawFloaters(ctx);
    ctx.restore();
    this.drawPanel(ctx, w, h);
    this.fx.drawFlash(ctx, w, h);
  }

  drawEcg(ctx: CanvasRenderingContext2D, w: number) {
    ctx.strokeStyle = '#4de3a5';
    ctx.lineWidth = 2;
    ctx.shadowColor = '#4de3a5';
    ctx.shadowBlur = 6;
    ctx.beginPath();
    const n = this.ecg.length;
    for (let i = 0; i < n; i++) {
      const x = 12 + (i / 240) * (w * 0.5);
      const y = 70 - this.ecg[i] * 26;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  drawPatient(ctx: CanvasRenderingContext2D, x: number, y: number, u: number) {
    const comp = this.depth / MAX_DEPTH;
    const rise = this.chestRise;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(u * 1.25, u * 1.25);
    // Mat.
    ctx.fillStyle = '#1d6b8f';
    roundRect(ctx, -190, 30, 380, 26, 13);
    ctx.fill();
    // Legs.
    ctx.fillStyle = '#3d5a80';
    roundRect(ctx, 40, 4, 150, 30, 14);
    ctx.fill();
    // Torso (side view) — compresses with depth, rises with breaths.
    const chestH = 46 - comp * 16 + rise * 6;
    // Rescuer's arms + hands (only while doing compressions).
    if (this.phase.kind === 'compress' || this.phase.kind === 'scene' || this.phase.kind === 'end') {
      // Rescuer kneeling beside the patient, arms locked straight.
      const handY = 34 - chestH - 8;
      const sh = { x: -40, y: handY - 78 };
      // Legs (kneeling on the mat, behind the patient).
      ctx.fillStyle = '#2b6cb0';
      roundRect(ctx, -118, 6, 64, 22, 11);
      ctx.fill();
      ctx.fillStyle = '#1f4f85';
      roundRect(ctx, -128, 14, 26, 16, 6);
      ctx.fill();
      // Torso from hips to shoulders.
      ctx.strokeStyle = '#38bdf8';
      ctx.lineCap = 'round';
      ctx.lineWidth = 30;
      ctx.beginPath();
      ctx.moveTo(-74, 6);
      ctx.lineTo(sh.x - 6, sh.y + 10);
      ctx.stroke();
      // Arms: straight from shoulders to the hands on the chest.
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 11;
      ctx.beginPath();
      ctx.moveTo(sh.x, sh.y);
      ctx.lineTo(-36, handY - 4);
      ctx.stroke();
      ctx.fillStyle = '#ffd1a8';
      roundRect(ctx, -54, handY - 8, 36, 14, 7);
      ctx.fill();
      // Head.
      ctx.fillStyle = '#ffd1a8';
      ctx.beginPath();
      ctx.arc(sh.x - 14, sh.y - 20, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3b2314';
      ctx.beginPath();
      ctx.arc(sh.x - 17, sh.y - 26, 16, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      ctx.fillStyle = '#05182e';
      ctx.beginPath();
      ctx.arc(sh.x - 4, sh.y - 20, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#05182e';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(sh.x - 6, sh.y - 13, 4, 0.1, Math.PI * 0.8);
      ctx.stroke();
    }
    ctx.fillStyle = '#ff8fab';
    roundRect(ctx, -110, 34 - chestH, 160, chestH, 20);
    ctx.fill();
    // Shirt stripe.
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    roundRect(ctx, -90, 38 - chestH, 120, 6, 3);
    ctx.fill();
    // Head (tilted in the breath phase).
    const tilt = this.phase.kind === 'breath' ? -0.35 : 0;
    ctx.save();
    ctx.translate(-130, 14);
    ctx.rotate(tilt);
    ctx.fillStyle = '#ffd1a8';
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#6b3e26';
    ctx.beginPath();
    ctx.arc(4, -6, 20, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.strokeStyle = '#05182e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-12, -2);
    ctx.lineTo(-6, -2);
    ctx.stroke();
    ctx.restore();
    if (this.phase.kind === 'compress' || this.phase.kind === 'scene' || this.phase.kind === 'end') {
      const handY = 34 - chestH - 8;
      ctx.fillStyle = '#ffd1a8';
      roundRect(ctx, -54, handY - 8, 36, 14, 7);
      ctx.fill();
    }
    // AED pads.
    if (this.pads[0]) this.drawPad(ctx, -70, 30 - chestH);
    if (this.pads[1]) this.drawPad(ctx, 10, 30 - chestH);
    // AED box.
    if (this.phase.kind === 'aed' || this.pads.some(Boolean)) {
      ctx.fillStyle = '#ffb347';
      roundRect(ctx, 80, -30, 70, 50, 10);
      ctx.fill();
      ctx.fillStyle = '#05182e';
      ctx.font = `900 14px ${FONT()}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('AED', 115, -16);
      ctx.fillStyle = this.phase.kind === 'aed' && this.phase.step === 3 && Math.sin(this.t * 10) > 0 ? '#ff3b3b' : '#a33';
      ctx.beginPath();
      ctx.arc(115, 6, 9, 0, Math.PI * 2);
      ctx.fill();
    }
    if (this.shockT > 0) {
      this.shockT -= 1 / 60;
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-70, 0);
      for (let i = 0; i < 8; i++) ctx.lineTo(-70 + i * 12, (i % 2 ? -12 : 12) - 20);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawPad(ctx: CanvasRenderingContext2D, x: number, y: number) {
    ctx.fillStyle = '#f8f9fa';
    roundRect(ctx, x, y - 4, 34, 12, 4);
    ctx.fill();
    ctx.strokeStyle = '#ff3b3b';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  drawGauges(ctx: CanvasRenderingContext2D, w: number, h: number, u: number) {
    const narrow = w < 520;
    // Depth bar.
    const bx = narrow ? w - 54 : w * 0.72;
    const by = narrow ? 96 : h * 0.18;
    const bh = narrow ? h * 0.38 : h * 0.5;
    const bw = 28;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    roundRect(ctx, bx, by, bw, bh, 10);
    ctx.fill();
    const cmToY = (cm: number) => by + (cm / MAX_DEPTH) * bh;
    ctx.fillStyle = 'rgba(77,227,165,0.45)';
    ctx.fillRect(bx, cmToY(5), bw, cmToY(6) - cmToY(5));
    ctx.fillStyle = this.depth > 6.6 ? '#ff5577' : this.depth >= 4.8 ? '#4de3a5' : '#ffd84d';
    roundRect(ctx, bx + 4, by + 4, bw - 8, Math.max(4, cmToY(this.depth) - by - 4), 6);
    ctx.fill();
    ctx.font = `800 11px ${FONT()}`;
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('DEPTH', bx + bw / 2, by - 4);
    ctx.textBaseline = 'top';
    ctx.fillText(`${this.depth.toFixed(1)} cm`, bx + bw / 2, by + bh + 4);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7ff7d4';
    if (!narrow) ctx.fillText('5–6 cm', bx + bw + 6, (cmToY(5) + cmToY(6)) / 2);
    // Rate dial.
    const rate = this.rates.length ? this.rates[this.rates.length - 1] : 0;
    const dx = narrow ? 64 : w * 0.88;
    const dy = narrow ? h * 0.72 : h * 0.34;
    const R = 44 * Math.min(1, u * 1.2);
    const toA = (bpm: number) => Math.PI * (0.8 + (clamp(bpm, 60, 160) - 60) / 100 * 1.4);
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.arc(dx, dy, R, Math.PI * 0.8, Math.PI * 2.2);
    ctx.stroke();
    ctx.strokeStyle = '#4de3a5';
    ctx.beginPath();
    ctx.arc(dx, dy, R, toA(100), toA(120));
    ctx.stroke();
    if (rate) {
      const a = toA(rate);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx + Math.cos(a) * (R - 4), dy + Math.sin(a) * (R - 4));
      ctx.stroke();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 16px ${FONT()}`;
    ctx.fillStyle = '#fff';
    ctx.fillText(rate ? `${Math.round(rate)}` : '—', dx, dy + R * 0.45);
    ctx.font = `700 10px ${FONT()}`;
    ctx.fillText('per min', dx, dy + R * 0.45 + 14);
    // Metronome heart: beats at 110/min to pace you.
    const beat = (this.t * 110) / 60;
    const pulse = 1 + Math.max(0, Math.cos((beat % 1) * Math.PI * 2)) ** 8 * 0.35;
    ctx.font = `${Math.round(26 * pulse)}px ${FONT()}`;
    ctx.fillText('❤️', dx, dy - R * 0.15);
  }

  drawPanel(ctx: CanvasRenderingContext2D, w: number, h: number) {
    const p = this.phase;
    let title = '';
    let sub = '';
    if (p.kind === 'scene') {
      title = `Step ${p.step + 1}: What do you do first?`;
      sub = 'Pick the right action (keys 1–5 or tap)';
    } else if (p.kind === 'compress') {
      title = p.cycle === 3 ? `Resume compressions ${p.count}/${p.target}` : `Cycle ${p.cycle}/2 · Compressions ${p.count}/${p.target}`;
      sub = 'Hold SPACE / press the screen to push, release to let the chest rise';
    } else if (p.kind === 'breath') {
      title = `Rescue breath ${p.count + 1}/2`;
      sub = 'Hold SPACE / press for about 1 second, then release';
    } else if (p.kind === 'aed') {
      title = `AED: ${AED_STEPS[p.step]}`;
      sub =
        p.step === 0
          ? 'Press SPACE / tap to switch it on'
          : p.step === 1
            ? 'Where do the two pads go? (keys 1–4 or tap)'
            : p.step === 2
              ? 'Do NOT touch the patient…'
              : 'Press SPACE / tap to deliver the shock';
    } else {
      title = 'Help has arrived. Well done!';
    }
    ctx.fillStyle = 'rgba(3,20,45,0.8)';
    roundRect(ctx, 8, 8, w - 110, 46, 12);
    ctx.fill();
    drawTextBlock(ctx, title, 18, 13, w - 130, { size: 15, weight: 800, align: 'left', maxLines: 1 });
    drawTextBlock(ctx, sub, 18, 33, w - 130, { size: 11, weight: 600, align: 'left', maxLines: 1, color: 'rgba(255,255,255,0.75)' });
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.font = `900 16px ${FONT()}`;
    ctx.fillStyle = '#ffe27a';
    ctx.fillText(this.score.toLocaleString(), w - 12, 52);
    // Feedback bubble.
    if (this.feedback.t > 0) {
      ctx.globalAlpha = clamp(this.feedback.t * 3, 0, 1);
      ctx.font = `800 16px ${FONT()}`;
      const tw = Math.min(w - 24, ctx.measureText(this.feedback.text).width + 28);
      const fy = w < 520 ? h * 0.66 : h * 0.8;
      ctx.fillStyle = 'rgba(3,20,45,0.85)';
      roundRect(ctx, w / 2 - tw / 2, fy - 18, tw, 36, 18);
      ctx.fill();
      drawTextBlock(ctx, this.feedback.text, w / 2, fy - 10, tw - 16, { size: 15, weight: 800, color: this.feedback.color, maxLines: 1 });
      ctx.globalAlpha = 1;
    }
    // Choice buttons.
    let labels: string[] | null = null;
    if (p.kind === 'scene') labels = this.sceneOrder;
    if (p.kind === 'aed' && p.step === 1) labels = PAD_SPOTS.map((s) => s.label);
    if (labels) {
      for (const b of this.choiceButtons(labels)) {
        const placed = p.kind === 'aed' && b.i < 2 && this.pads[b.i];
        ctx.fillStyle = placed ? '#4de3a5' : 'rgba(255,255,255,0.95)';
        roundRect(ctx, b.x, b.y, b.w, b.h, 12);
        ctx.fill();
        ctx.fillStyle = '#05182e';
        ctx.font = `900 13px ${FONT()}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${b.i + 1}`, b.x + 12, b.y + b.h / 2);
        drawTextBlock(ctx, b.label, b.x + 30, b.y + b.h / 2 - 8, b.w - 40, { size: 13, weight: 700, color: '#05182e', align: 'left', maxLines: 1 });
      }
    }
    if (p.kind === 'aed' && (p.step === 0 || p.step === 3)) {
      const r = 34 + Math.sin(this.t * 8) * 3;
      const cx = w / 2;
      const cy = h - 60;
      ctx.fillStyle = p.step === 3 ? '#ff7a1a' : '#4de3a5';
      ctx.shadowColor = ctx.fillStyle;
      ctx.shadowBlur = 20;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#05182e';
      ctx.font = `900 13px ${FONT()}`;
      ctx.textAlign = 'center';
      ctx.fillText(p.step === 3 ? '⚡ SHOCK' : 'ON', cx, cy);
    }
  }
}

export function CprSim({ onDone }: { onDone: (s: Summary) => void }) {
  const create = useCallback((w: number, h: number, api: StageApi) => new CprGame(w, h, api), []);
  return (
    <ArcadeStage
      title="Pulse Rescue"
      tagline="A CPR rhythm simulator. Keep 100–120 pushes a minute, 5–6 cm deep, and let the chest come all the way back up."
      art={<CprArt />}
      accent="from-rose-300 to-amber-300"
      aspect={{ wide: 16 / 10, tall: 3 / 4 }}
      controls={{ stick: 'none', buttons: [] }}
      help={[
        { keys: 'Hold Space', touch: 'Press & hold', what: 'Push the chest — hold longer = deeper' },
        { keys: 'Release', touch: 'Let go', what: 'Let the chest recoil fully' },
        { keys: '1–5', touch: 'Tap', what: 'Choose actions and AED pad spots' },
        { keys: '❤️', touch: '❤️', what: 'The pulsing heart beats at 110/min — push with it' },
      ]}
      create={create}
      onDone={onDone}
    />
  );
}
