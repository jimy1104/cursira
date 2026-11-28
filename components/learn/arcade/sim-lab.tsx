'use client';

import { motion } from 'framer-motion';
import { useState } from 'react';
import { type PhetSim, phetUrl, type SimulatorSpec } from '@/lib/learn/games/simulators';
import { ChoicePanel } from './choice-panel';
import { CprSim } from './cpr-sim';
import { GameShow } from './game-show';
import type { PlayProps } from './play';
import type { Summary } from './stage';

/**
 * Simulator flow: hands-on simulation first, then a debrief quiz built from
 * the lesson's own questions (which is what records progress).
 */
export function SimLab({ spec, ...props }: PlayProps & { spec: SimulatorSpec }) {
  const [stage, setStage] = useState<'sim' | 'quiz'>('sim');
  const [simSummary, setSimSummary] = useState<Summary | null>(null);
  if (stage === 'quiz') {
    return (
      <GameShow
        {...props}
        title="Debrief Showdown"
        tagline="Great hands-on work! Now lock in what you learned from the lesson."
        onDone={(s) =>
          props.onDone({
            ...s,
            score: s.score + (simSummary?.score ?? 0),
            lines: [...(simSummary?.lines ?? []), ...(s.lines ?? [])],
          })
        }
      />
    );
  }
  const next = (s: Summary) => {
    setSimSummary(s);
    if (props.questions.length === 0) props.onDone(s);
    else setStage('quiz');
  };
  return spec.kind === 'cpr' ? <CprSim onDone={next} /> : <PhetLab sim={spec} onDone={next} />;
}

function PhetLab({ sim, onDone }: { sim: PhetSim; onDone: (s: Summary) => void }) {
  const [step, setStep] = useState<'explore' | 'check'>('explore');
  const [result, setResult] = useState<boolean | null>(null);
  const url = phetUrl(sim.sim);
  const round = {
    qid: `phet-${sim.sim}`,
    id: `phet-${sim.sim}:check`,
    prompt: sim.check.prompt,
    options: sim.check.options,
    answerIndex: sim.check.answerIndex,
  };
  return (
    <div className="relative flex min-h-[30rem] flex-col gap-3 overflow-hidden rounded-2xl bg-gradient-to-b from-[#0b4f7a] to-[#041a33] p-3 text-white ring-1 ring-white/15 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-200">Science lab · simulator</p>
          <h3 className="text-xl font-extrabold">{sim.title}</h3>
        </div>
        <a href={url} target="_blank" rel="noreferrer" className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">
          Open full screen ↗
        </a>
      </div>
      <motion.div initial={{ y: -8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="flex items-start gap-3 rounded-2xl bg-amber-300/95 px-4 py-3 text-slate-900">
        <span className="text-2xl" aria-hidden>
          🧪
        </span>
        <div>
          <p className="text-xs font-black uppercase tracking-widest">Your mission</p>
          <p className="text-sm font-semibold leading-snug">{sim.task}</p>
        </div>
      </motion.div>
      <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl bg-white">
        <iframe
          src={url}
          title={`PhET simulation: ${sim.title}`}
          className="absolute inset-0 h-full w-full"
          allow="fullscreen"
          allowFullScreen
          loading="lazy"
        />
      </div>
      <p className="text-[11px] text-white/60">
        Simulation: <a className="underline" href="https://phet.colorado.edu" target="_blank" rel="noreferrer">PhET Interactive Simulations</a>, University of Colorado Boulder, licensed{' '}
        <a className="underline" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC-BY 4.0</a>.
      </p>
      {step === 'explore' ? (
        <button
          type="button"
          onClick={() => setStep('check')}
          className="min-h-12 self-end rounded-full bg-gradient-to-r from-emerald-300 to-cyan-400 px-6 font-black text-slate-950 shadow-lg"
        >
          I tried it → check my result
        </button>
      ) : (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-slate-950/60 p-3">
          <ChoicePanel
            round={round}
            badge="What did you observe?"
            onResult={(ok) => setResult(ok)}
            onNext={() =>
              onDone({
                score: result ? 300 : 50,
                correct: result ? 1 : 0,
                total: 1,
                lines: [`Lab check: ${result ? 'spot on' : 'review the simulation again later'}.`],
              })
            }
          />
        </div>
      )}
    </div>
  );
}
