'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '@/components/learn/lesson/glass';
import { emitOcean } from '@/lib/learn/ocean-events';
import { type Action, Input, setFont } from './engine';

export interface GameHandle {
  update(dt: number, input: Input): void;
  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void;
  resize?(w: number, h: number): void;
}

export interface Summary {
  score: number;
  correct: number;
  total: number;
  headline?: string;
  lines?: string[];
}

export interface StageApi {
  reduced: boolean;
  finish: (s: Summary) => void;
}

export interface ControlsSpec {
  stick: 'joystick' | 'horizontal' | 'none';
  buttons: { action: Action; label: string; tone?: 'hot' | 'cool' | 'calm' }[];
}

export function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return reduced;
}

export function useCoarsePointer() {
  const [coarse, setCoarse] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    setCoarse(mq.matches || window.innerWidth < 640);
  }, []);
  return coarse;
}

type Phase = 'intro' | 'playing' | 'paused' | 'over';

/**
 * Hosts a canvas game: sizing, 60fps loop, keyboard + touch input, pause,
 * pseudo-fullscreen and the intro / pause / results overlays.
 */
export function ArcadeStage({
  title,
  tagline,
  help,
  controls,
  aspect,
  create,
  onDone,
  art,
  accent = 'from-cyan-400 to-sky-500',
}: {
  title: string;
  tagline: string;
  help: { keys: string; touch: string; what: string }[];
  controls: ControlsSpec;
  /** width / height for wide screens and for phones. */
  aspect: { wide: number; tall: number };
  create: (w: number, h: number, api: StageApi) => GameHandle;
  onDone: (s: Summary) => void;
  art?: ReactNode;
  accent?: string;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<GameHandle | null>(null);
  const inputRef = useRef(new Input());
  const phaseRef = useRef<Phase>('intro');
  const sizeRef = useRef({ w: 0, h: 0 });
  const [phase, setPhaseState] = useState<Phase>('intro');
  const [summary, setSummary] = useState<Summary | null>(null);
  const [full, setFull] = useState(false);
  const reduced = usePrefersReducedMotion();
  const coarse = useCoarsePointer();
  const [size, setSize] = useState({ w: 0, h: 0 });

  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
    inputRef.current.reset();
  }, []);

  // Size the canvas to its box (and the device pixel ratio).
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    if (!full) setFont(getComputedStyle(wrap).fontFamily);
    const fit = () => {
      const box = wrap.getBoundingClientRect();
      const w = Math.floor(box.width);
      const portrait = window.innerWidth < 640;
      let h: number;
      if (full) {
        h = Math.floor(box.height);
      } else {
        const a = portrait ? aspect.tall : aspect.wide;
        const maxH = window.innerHeight * (portrait ? 0.62 : 0.72);
        h = Math.floor(Math.min(w / a, maxH));
      }
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      sizeRef.current = { w, h };
      setSize({ w, h });
      gameRef.current?.resize?.(w, h);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    window.addEventListener('resize', fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [aspect.tall, aspect.wide, full]);

  // Main loop.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(1 / 30, (now - last) / 1000);
      last = now;
      const game = gameRef.current;
      const { w, h } = sizeRef.current;
      if (!game || !w) return;
      const input = inputRef.current;
      if (phaseRef.current === 'playing') {
        if (input.hit('pause')) {
          setPhase('paused');
        } else {
          game.update(dt, input);
        }
      }
      input.endFrame();
      const dpr = canvas.width / w;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      game.draw(ctx, w, h);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // The canvas element changes when entering/leaving full screen.
  }, [setPhase, full]);

  // Keyboard.
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      const p = phaseRef.current;
      if (p === 'intro' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        start();
        return;
      }
      if (p === 'paused' && ['Space', 'Enter', 'KeyP', 'Escape'].includes(e.code)) {
        e.preventDefault();
        setPhase('playing');
        return;
      }
      if (p !== 'playing') return;
      if (e.repeat) {
        if (/^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault();
        return;
      }
      if (inputRef.current.keyDown(e.code)) e.preventDefault();
    };
    const up = (e: KeyboardEvent) => inputRef.current.keyUp(e.code);
    const blur = () => {
      if (phaseRef.current === 'playing') setPhase('paused');
    };
    const vis = () => {
      if (document.hidden) blur();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', vis);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', vis);
    };
  });

  const start = () => {
    const { w, h } = sizeRef.current;
    gameRef.current = create(w, h, {
      reduced,
      finish: (s) => {
        setSummary(s);
        setPhase('over');
        setFull(false);
        emitOcean('complete');
      },
    });
    if (process.env.NODE_ENV !== 'production') {
      // Dev-only handle so automated play-tests can inspect the game state.
      (window as unknown as { __arcade?: GameHandle }).__arcade = gameRef.current;
    }
    setPhase('playing');
    // Phones: go full screen so the game and its touch controls own the view.
    if (coarse) setFull(true);
    wrapRef.current?.focus({ preventScroll: true });
    wrapRef.current?.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  };

  // Draw a still preview behind the intro card.
  useEffect(() => {
    if (phase !== 'intro' || gameRef.current || !size.w) return;
    gameRef.current = create(size.w, size.h, {
      reduced: true,
      finish: () => {},
    });
  }, [phase, size.w, size.h, create]);

  const onCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const p = { x: e.clientX - r.left, y: e.clientY - r.top };
    const input = inputRef.current;
    input.pointer = p;
    if (e.type === 'pointerdown') {
      input.pointerDown = true;
      if (phaseRef.current === 'playing') input.taps.push(p);
    }
    if (e.type === 'pointerup' || e.type === 'pointercancel') input.pointerDown = false;
  };

  const body = (
    <div
      className={cx(
        'relative flex flex-col gap-2 outline-none',
        full &&
          'fixed inset-0 z-[200] bg-[#031a33] p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-white',
      )}
    >
      <div
        ref={wrapRef}
        tabIndex={-1}
        className={cx(
          'relative w-full overflow-hidden rounded-2xl bg-[#031a33] shadow-[0_10px_40px_rgba(0,10,30,0.5)] outline-none ring-1 ring-white/15',
          full && 'min-h-0 flex-1',
        )}
        style={full ? undefined : { height: size.h || undefined }}
      >
        <canvas
          ref={canvasRef}
          className="block touch-none select-none"
          onPointerDown={onCanvasPointer}
          onPointerMove={onCanvasPointer}
          onPointerUp={onCanvasPointer}
          onPointerCancel={onCanvasPointer}
          onPointerLeave={() => {
            inputRef.current.pointer = null;
          }}
        />
        {/* Top-right buttons */}
        {phase === 'playing' && (
          <div className="absolute right-2 top-2 flex gap-1.5">
            <IconButton label="Pause (P)" onClick={() => setPhase('paused')}>
              ❚❚
            </IconButton>
            <IconButton
              label={full ? 'Exit full screen' : 'Full screen'}
              onClick={() => setFull((f) => !f)}
            >
              {full ? '⤡' : '⤢'}
            </IconButton>
          </div>
        )}
        <AnimatePresence>
          {phase === 'intro' && (
            <Overlay key="intro">
              <div className="flex max-h-full w-full max-w-md flex-col items-center gap-2 overflow-y-auto text-center sm:gap-3">
                {art && <div className="hidden h-20 w-28 shrink-0 sm:block sm:h-24 sm:w-36">{art}</div>}
                <h3 className="text-2xl font-extrabold tracking-tight drop-shadow sm:text-3xl">
                  {title}
                </h3>
                <p className="text-xs text-white/80 sm:text-sm">{tagline}</p>
                <button
                  type="button"
                  onClick={start}
                  className={cx(
                    'min-h-12 shrink-0 rounded-full bg-gradient-to-r px-8 text-lg font-extrabold text-slate-950 shadow-lg shadow-cyan-500/30 transition hover:brightness-110 active:scale-95',
                    accent,
                  )}
                >
                  ▶ Play
                </button>
                {!coarse && (
                  <p className="text-[11px] text-white/60">
                    or press Space · P pauses
                  </p>
                )}
                <ul className="grid w-full gap-1 text-left text-[11px] sm:gap-1.5 sm:text-sm">
                  {help.map((hItem) => (
                    <li
                      key={hItem.what}
                      className="flex items-center gap-2 rounded-xl bg-white/10 px-2.5 py-1 sm:px-3 sm:py-1.5"
                    >
                      <kbd className="shrink-0 rounded-md bg-white/90 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-900 sm:text-[11px]">
                        {coarse ? hItem.touch : hItem.keys}
                      </kbd>
                      <span className="text-white/90">{hItem.what}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </Overlay>
          )}
          {phase === 'paused' && (
            <Overlay key="pause">
              <p className="text-3xl font-extrabold">Paused</p>
              <button
                type="button"
                onClick={() => setPhase('playing')}
                className="min-h-12 rounded-full bg-white px-8 text-lg font-bold text-slate-900 active:scale-95"
              >
                Resume
              </button>
            </Overlay>
          )}
          {phase === 'over' && summary && (
            <Overlay key="over">
              <Results summary={summary} onContinue={() => onDone(summary)} />
            </Overlay>
          )}
        </AnimatePresence>
      </div>
      {coarse && phase === 'playing' && (
        <TouchControls input={inputRef.current} spec={controls} />
      )}
    </div>
  );
  if (full && typeof document !== 'undefined') {
    // Escape the glass panel (its backdrop-filter traps position: fixed).
    return createPortal(body, document.querySelector('.dd-root') ?? document.body);
  }
  return body;
}

function IconButton({
  children,
  label,
  onClick,
}: {
  children: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex size-9 items-center justify-center rounded-full bg-slate-950/50 text-sm font-bold text-white ring-1 ring-white/20 backdrop-blur hover:bg-slate-950/70"
    >
      {children}
    </button>
  );
}

function Overlay({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950/60 p-4 text-white backdrop-blur-sm"
    >
      {children}
    </motion.div>
  );
}

export function starsFor(s: Summary): number {
  if (s.total === 0) return 3;
  const r = s.correct / s.total;
  return r >= 0.95 ? 3 : r >= 0.6 ? 2 : r > 0 ? 1 : 0;
}

export function Results({
  summary,
  onContinue,
}: {
  summary: Summary;
  onContinue: () => void;
}) {
  const stars = starsFor(summary);
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <div className="flex gap-2 text-4xl sm:text-5xl">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            initial={{ scale: 0, rotate: -40 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ delay: 0.2 + i * 0.18, type: 'spring', stiffness: 300, damping: 12 }}
            className={i < stars ? 'drop-shadow-[0_0_12px_rgba(255,210,80,0.8)]' : 'opacity-25 grayscale'}
          >
            ⭐
          </motion.span>
        ))}
      </div>
      <p className="text-2xl font-extrabold">
        {summary.headline ?? (stars === 3 ? 'Flawless!' : stars === 2 ? 'Great run!' : 'Good try!')}
      </p>
      <div className="flex gap-3 text-sm">
        <span className="rounded-full bg-white/15 px-3 py-1 font-semibold">
          🎯 {summary.correct}/{summary.total} right
        </span>
        <span className="rounded-full bg-amber-300/90 px-3 py-1 font-bold text-slate-900">
          {summary.score.toLocaleString()} pts
        </span>
      </div>
      {summary.lines?.map((l) => (
        <p key={l} className="max-w-sm text-xs text-white/80">
          {l}
        </p>
      ))}
      <button
        type="button"
        onClick={onContinue}
        className="mt-1 min-h-12 rounded-full bg-gradient-to-r from-emerald-300 to-cyan-400 px-8 text-lg font-extrabold text-slate-950 shadow-lg active:scale-95"
      >
        Continue →
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Touch controls                                                       */
/* ------------------------------------------------------------------ */

function TouchControls({ input, spec }: { input: Input; spec: ControlsSpec }) {
  return (
    <div className="flex select-none items-center justify-between gap-3 px-1 pb-1">
      {spec.stick !== 'none' ? (
        <Joystick input={input} horizontal={spec.stick === 'horizontal'} />
      ) : (
        <span />
      )}
      <div className="flex flex-wrap-reverse items-end justify-end gap-2">
        {spec.buttons.map((b) => (
          <HoldButton key={b.action + b.label} input={input} {...b} />
        ))}
      </div>
    </div>
  );
}

function Joystick({ input, horizontal }: { input: Input; horizontal: boolean }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const baseRef = useRef<HTMLDivElement>(null);
  const R = 44;
  const move = (e: React.PointerEvent) => {
    const b = baseRef.current?.getBoundingClientRect();
    if (!b) return;
    let dx = e.clientX - (b.left + b.width / 2);
    let dy = horizontal ? 0 : e.clientY - (b.top + b.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    setKnob({ x: dx, y: dy });
    input.stick = { x: dx / R, y: dy / R };
  };
  const end = () => {
    setKnob({ x: 0, y: 0 });
    input.stick = { x: 0, y: 0 };
  };
  return (
    <div
      ref={baseRef}
      role="application"
      aria-label="Joystick"
      className={cx(
        'relative touch-none rounded-full bg-white/10 ring-2 ring-white/25 backdrop-blur',
        horizontal ? 'h-20 w-36 rounded-[2.5rem]' : 'size-32',
      )}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={(e) => {
        if (e.buttons || e.pointerType === 'touch') move(e);
      }}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <span
        className="absolute left-1/2 top-1/2 size-14 -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-br from-white/90 to-cyan-200/80 shadow-lg"
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}

function HoldButton({
  input,
  action,
  label,
  tone = 'hot',
}: {
  input: Input;
  action: Action;
  label: string;
  tone?: 'hot' | 'cool' | 'calm';
}) {
  const [down, setDown] = useState(false);
  return (
    <button
      type="button"
      className={cx(
        'flex size-[4.5rem] touch-none items-center justify-center rounded-full text-sm font-extrabold text-slate-950 shadow-lg ring-2 ring-white/40 transition-transform',
        tone === 'hot' && 'bg-gradient-to-br from-amber-300 to-rose-400',
        tone === 'cool' && 'bg-gradient-to-br from-cyan-200 to-sky-400',
        tone === 'calm' && 'bg-gradient-to-br from-emerald-200 to-teal-400',
        down && 'scale-90 brightness-110',
      )}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        setDown(true);
        input.press(action);
      }}
      onPointerUp={() => {
        setDown(false);
        input.release(action);
      }}
      onPointerCancel={() => {
        setDown(false);
        input.release(action);
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      {label}
    </button>
  );
}
