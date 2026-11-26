'use client';

import { motion } from 'framer-motion';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Lesson } from '@/lib/learn/types';
import { cx, GhostButton, GlassCard, PrimaryButton } from './glass';
import { splitSentences } from './utils';

const RATES = [0.85, 1, 1.2];

function pickVoice(): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  const en = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
  return (
    en.find((v) => /natural|neural|google|samantha|daniel/i.test(v.name)) ??
    en.find((v) => v.default) ??
    en[0]
  );
}

export function PodcastStep({
  lesson,
  onContinue,
}: {
  lesson: Lesson;
  onContinue: () => void;
}) {
  const script = useMemo(
    () =>
      lesson.podcastScript?.trim() ||
      `Here is your quick recap. ${lesson.keyPoints.join(' ')} Great work today.`,
    [lesson],
  );
  const sentences = useMemo(() => splitSentences(script), [script]);

  const [supported, setSupported] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(-1);
  const [finished, setFinished] = useState(false);
  const [rateIdx, setRateIdx] = useState(1);
  const session = useRef(0);
  const position = useRef(0);

  useEffect(() => {
    if (!('speechSynthesis' in window)) {
      setSupported(false);
      return;
    }
    // Voices load asynchronously in some browsers.
    window.speechSynthesis.getVoices();
    const onVoices = () => window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
    return () => {
      session.current++;
      window.speechSynthesis.cancel();
      window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
    };
  }, []);

  const speakFrom = (start: number, rate = RATES[rateIdx]) => {
    const synth = window.speechSynthesis;
    const mySession = ++session.current;
    synth.cancel();
    if (start >= sentences.length) {
      setPlaying(false);
      setFinished(true);
      setCurrent(-1);
      position.current = 0;
      return;
    }
    const voice = pickVoice();
    const speakOne = (i: number) => {
      if (mySession !== session.current) return;
      if (i >= sentences.length) {
        setPlaying(false);
        setFinished(true);
        setCurrent(-1);
        position.current = 0;
        return;
      }
      position.current = i;
      setCurrent(i);
      const u = new SpeechSynthesisUtterance(sentences[i]);
      u.lang = 'en-US';
      if (voice) u.voice = voice;
      u.rate = rate;
      u.onend = () => speakOne(i + 1);
      u.onerror = (e) => {
        if (e.error === 'interrupted' || e.error === 'canceled') return;
        speakOne(i + 1);
      };
      synth.speak(u);
    };
    setPlaying(true);
    speakOne(start);
  };

  const pause = () => {
    // Cancel + remember position is more reliable than synth.pause() across browsers.
    session.current++;
    window.speechSynthesis.cancel();
    setPlaying(false);
  };

  const toggle = () => {
    if (playing) pause();
    else speakFrom(finished ? 0 : position.current);
    if (finished) setFinished(false);
  };

  const changeRate = () => {
    const next = (rateIdx + 1) % RATES.length;
    setRateIdx(next);
    if (playing) speakFrom(position.current, RATES[next]);
  };

  return (
    <div className="flex flex-col gap-4">
      <GlassCard>
        <div className="flex items-center gap-4">
          <motion.button
            type="button"
            onClick={toggle}
            disabled={!supported}
            whileTap={{ scale: 0.9 }}
            aria-label={playing ? 'Pause recap' : 'Play recap'}
            className="relative flex size-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyan-300 to-sky-500 text-slate-950 shadow-lg shadow-cyan-500/40 disabled:opacity-40"
          >
            {playing && (
              <motion.span
                className="absolute inset-0 rounded-full border-2 border-cyan-200"
                animate={{ scale: [1, 1.35], opacity: [0.8, 0] }}
                transition={{
                  duration: 1.4,
                  repeat: Number.POSITIVE_INFINITY,
                }}
              />
            )}
            {playing ? (
              <svg viewBox="0 0 24 24" className="size-7" fill="currentColor">
                <rect x="6" y="5" width="4" height="14" rx="1" />
                <rect x="14" y="5" width="4" height="14" rx="1" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" className="ml-1 size-7" fill="currentColor">
                <path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5Z" />
              </svg>
            )}
          </motion.button>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-widest text-cyan-200">
              Listen recap
            </p>
            <h2 className="text-lg font-semibold">
              {sentences.length} bite-sized lines · about{' '}
              {Math.max(1, Math.round(script.split(/\s+/).length / 150))} min
            </h2>
            <Equalizer active={playing} />
          </div>
          <GhostButton onClick={changeRate} className="shrink-0 px-3">
            {RATES[rateIdx]}x
          </GhostButton>
        </div>
        {!supported && (
          <p className="mt-3 text-sm text-amber-100">
            Your browser can’t read aloud — you can still read the recap below.
          </p>
        )}
      </GlassCard>

      <GlassCard className="max-h-[50vh] overflow-y-auto">
        <p className="leading-relaxed">
          {sentences.map((s, i) => (
            <button
              type="button"
              key={`${i}-${s.slice(0, 12)}`}
              onClick={() => supported && speakFrom(i)}
              className={cx(
                'mr-1 rounded-md px-0.5 text-left transition-colors',
                i === current
                  ? 'bg-cyan-300/30 text-white shadow-[0_0_0_2px_rgba(103,232,249,0.4)]'
                  : current >= 0 && i < current
                    ? 'text-white/55'
                    : 'text-white/85 hover:bg-white/10',
              )}
            >
              {s}
            </button>
          ))}
        </p>
        <p className="mt-3 text-xs text-white/50">
          Tip: tap any sentence to jump there.
        </p>
      </GlassCard>

      <div className="flex justify-end">
        <PrimaryButton
          onClick={() => {
            pause();
            onContinue();
          }}
        >
          {finished ? 'Finish lesson →' : 'Skip to finish →'}
        </PrimaryButton>
      </div>
    </div>
  );
}

function Equalizer({ active }: { active: boolean }) {
  const bars = [0.5, 0.9, 0.6, 1, 0.7, 0.4, 0.8];
  return (
    <div className="mt-1 flex h-5 items-end gap-0.5" aria-hidden>
      {bars.map((h, i) => (
        <motion.span
          key={`bar-${h}-${i * 7}`}
          className="w-1 rounded-full bg-cyan-200/80"
          animate={
            active
              ? { height: ['20%', `${h * 100}%`, '30%'] }
              : { height: '20%' }
          }
          transition={
            active
              ? {
                  duration: 0.6 + i * 0.07,
                  repeat: Number.POSITIVE_INFINITY,
                  repeatType: 'mirror',
                }
              : { duration: 0.3 }
          }
        />
      ))}
    </div>
  );
}
