'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DEFAULT_ROOM,
  randomLook,
  VALKO_LOOK,
} from '@/lib/learn/avatar/catalog';
import type { AvatarLook } from '@/lib/learn/types';
import { CharacterStage } from './character-stage';
import { type CreatorTab, CreatorPanel } from './creator';
import { PixelAvatar } from './pixel-avatar';

const STEPS: { tab: CreatorTab; title: string; hint: string }[] = [
  {
    tab: 'face',
    title: 'Pick a face',
    hint: 'Round, mochi, heart… and a mouth to match.',
  },
  { tab: 'skin', title: 'Skin tone', hint: 'Any tone – or a merfolk blue.' },
  {
    tab: 'body',
    title: 'Body type',
    hint: 'Slim, athletic, muscular or cuddly – short or tall.',
  },
  { tab: 'eyes', title: 'Those eyes', hint: 'Sparkly, sleepy, starry?' },
  { tab: 'hair', title: 'Hair day', hint: 'Every style works with any color.' },
  { tab: 'outfit', title: 'Dress up', hint: 'More outfits unlock with coins.' },
];

const serif = { fontFamily: 'ui-serif, Georgia, "Times New Roman", serif' };

/**
 * First-visit flow, Focus Town style: "Create your little dive buddy",
 * then one creator tab per step, then a name.
 */
export function Onboarding({
  ownedIds,
  recent,
  onRecent,
  onFinish,
}: {
  ownedIds: string[];
  recent: string[];
  onRecent: (hex: string) => void;
  onFinish: (look: AvatarLook, name: string) => Promise<void>;
}) {
  const [step, setStep] = useState(-1); // -1 intro, STEPS.length = name
  const [look, setLook] = useState<AvatarLook>(VALKO_LOOK);
  const [name, setName] = useState('');
  const [jump, setJump] = useState(0);
  const [saving, setSaving] = useState(false);
  const [teaser, setTeaser] = useState<AvatarLook[]>([]);
  const [wide, setWide] = useState(false);

  useEffect(() => {
    const fit = () => setWide(window.innerWidth >= 768);
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  useEffect(() => {
    setTeaser(Array.from({ length: 4 }, () => randomLook()));
    const id = setInterval(() => {
      setTeaser((t) =>
        t.map((l, i) => (Math.random() < 0.35 || i === 0 ? randomLook() : l)),
      );
    }, 1600);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  const last = step === STEPS.length;
  const progress = Math.max(0, (step + 1) / (STEPS.length + 1));

  async function finish(withLook = look) {
    setSaving(true);
    setJump((j) => j + 1);
    await onFinish(withLook, name);
    setSaving(false);
  }

  if (typeof document === 'undefined') return null;
  return createPortal(
    <motion.div
      className="fixed inset-0 z-[1000] overflow-y-auto bg-[#f6efe6] text-[#3b2f2a]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.3 } }}
      role="dialog"
      aria-modal="true"
      aria-label="Create your little dive buddy"
    >
      <AnimatePresence mode="wait">
        {step === -1 ? (
          <motion.div
            key="intro"
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="mx-auto flex min-h-full max-w-5xl flex-col items-center justify-center gap-8 px-6 py-10 md:flex-row md:gap-14"
          >
            <div className="max-w-md">
              <p className="mb-3 text-xs font-black uppercase tracking-[0.25em] text-[#b07b5a]">
                Welcome to Cursito
              </p>
              <h1
                className="text-[2.3rem] leading-[1.08] text-[#2c211c] sm:text-5xl"
                style={serif}
              >
                First: create your own little dive buddy{' '}
                <span className="inline-block">🫧</span>
              </h1>
              <p className="mt-4 text-[15px] leading-relaxed text-[#6b5a4f]">
                Pick a face, a hairdo and an outfit, choose the colors of your
                own little corner of the reef – then every skill you learn earns
                coins for new clothes, hats and medals to pin on.
              </p>
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setStep(0)}
                  className="rounded-full bg-[#4f8cff] px-7 py-3.5 text-[15px] font-extrabold text-white shadow-[0_5px_0_#2f62c9] active:translate-y-[3px] active:shadow-[0_2px_0_#2f62c9]"
                >
                  Let&apos;s create ✨
                </motion.button>
                <button
                  type="button"
                  onClick={() => finish(VALKO_LOOK)}
                  disabled={saving}
                  className="rounded-full px-4 py-3 text-sm font-bold text-[#8a6f5e] underline-offset-4 hover:underline"
                >
                  Keep Valko for now
                </button>
              </div>
            </div>
            <div className="relative w-full max-w-sm">
              <CharacterStage
                look={look}
                room={{ ...DEFAULT_ROOM, color: '#cfe8d8', color2: '#f2a7c3' }}
                size={wide ? 170 : 150}
                jumpKey={jump}
                onCharacterTap={() => setJump((j) => j + 1)}
                className="h-[300px] rounded-[28px] shadow-[0_20px_50px_rgba(90,60,40,0.25)] ring-4 ring-white"
              />
              <div className="absolute -bottom-6 left-1/2 flex -translate-x-1/2 gap-2 rounded-full bg-white px-3 py-2 shadow-lg">
                {teaser.map((l, i) => (
                  <motion.div
                    // biome-ignore lint/suspicious/noArrayIndexKey: fixed 4 teaser slots
                    key={i}
                    className="flex size-11 items-center justify-center overflow-hidden rounded-full bg-[#f4ecdf]"
                    animate={{ y: [0, -3, 0] }}
                    transition={{
                      duration: 1.4,
                      delay: i * 0.2,
                      repeat: Number.POSITIVE_INFINITY,
                    }}
                  >
                    <PixelAvatar
                      look={l}
                      size={46}
                      crop="head"
                      animate={false}
                    />
                  </motion.div>
                ))}
              </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="wizard"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="mx-auto flex min-h-full max-w-5xl flex-col md:flex-row md:items-start md:gap-6 md:p-8"
          >
            <div className="sticky top-0 z-10 bg-[#f6efe6] px-4 pb-3 pt-4 md:static md:w-[44%] md:bg-transparent md:p-0">
              <div className="mb-3 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setStep((s) => s - 1)}
                  className="flex size-9 items-center justify-center rounded-full bg-white text-lg font-black shadow ring-1 ring-black/5"
                  aria-label="Back"
                >
                  ←
                </button>
                <div className="h-3 flex-1 overflow-hidden rounded-full bg-[#e8dccd]">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-[#ffb36b] to-[#ff8f5a]"
                    animate={{ width: `${progress * 100}%` }}
                    transition={{ type: 'spring', stiffness: 120, damping: 20 }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLook(randomLook(ownedIds));
                    setJump((j) => j + 1);
                  }}
                  className="flex size-9 items-center justify-center rounded-full bg-white text-lg shadow ring-1 ring-black/5"
                  aria-label="Randomize"
                  title="Surprise me"
                >
                  🎲
                </button>
              </div>
              <CharacterStage
                look={look}
                room={{ ...DEFAULT_ROOM, color: '#cfe8d8', color2: '#f2a7c3' }}
                size={wide ? 190 : 128}
                jumpKey={jump}
                onCharacterTap={() => setJump((j) => j + 1)}
                className="h-[clamp(190px,30vh,330px)] rounded-[24px] shadow-[0_12px_30px_rgba(90,60,40,0.2)] ring-4 ring-white md:h-[440px]"
              />
            </div>

            <div className="flex flex-1 flex-col px-3 pb-28 md:px-0 md:pb-0">
              <div className="rounded-[26px] bg-[#151826] p-4 text-white shadow-[0_18px_40px_rgba(20,20,40,0.35)] sm:p-5">
                <div className="mb-4">
                  <h2 className="text-2xl text-[#fdf6ec]" style={serif}>
                    {last ? 'Last thing: your name' : STEPS[step].title}
                  </h2>
                  <p className="text-sm text-white/55">
                    {last
                      ? 'This is how your buddy will greet you.'
                      : STEPS[step].hint}
                  </p>
                </div>
                {last ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void finish();
                    }}
                    className="flex flex-col gap-3"
                  >
                    <input
                      autoFocus
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value.slice(0, 24));
                        if (Math.random() < 0.3) setJump((j) => j + 1);
                      }}
                      placeholder="Your name"
                      maxLength={24}
                      className="rounded-2xl border-2 border-white/10 bg-black/30 px-4 py-3.5 text-lg font-bold text-white outline-none placeholder:text-white/30 focus:border-[#4f8cff]"
                    />
                    <p className="text-xs text-white/45">
                      You can change everything later on your profile.
                    </p>
                  </form>
                ) : (
                  <CreatorPanel
                    look={look}
                    onLook={setLook}
                    ownedIds={ownedIds}
                    coins={0}
                    recent={recent}
                    onRecent={onRecent}
                    onBuy={async () => false}
                    tab={STEPS[step].tab}
                    onTab={() => undefined}
                    hideTabs
                  />
                )}
              </div>
              <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#f6efe6] via-[#f6efe6] to-transparent px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-6 md:static md:mt-5 md:bg-none md:p-0">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  disabled={saving}
                  onClick={() => {
                    if (last) void finish();
                    else {
                      setStep((s) => s + 1);
                      setJump((j) => j + 1);
                    }
                  }}
                  className="mx-auto block w-full max-w-md rounded-full bg-[#4f8cff] py-4 text-base font-extrabold text-white shadow-[0_5px_0_#2f62c9] active:translate-y-[3px] active:shadow-[0_2px_0_#2f62c9] disabled:opacity-60"
                >
                  {last ? (saving ? 'Saving…' : 'Dive in! 🤿') : 'Continue'}
                </motion.button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>,
    document.body,
  );
}
