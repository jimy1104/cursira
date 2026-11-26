'use client';

import { AnimatePresence, motion, useAnimationControls } from 'framer-motion';
import { useState } from 'react';
import type { Coupon, CouponId } from '@/lib/learn/types';

const THEMES: Record<CouponId, { bg: string; stub: string; emoji: string; ink: string }> = {
  'tell-me-a-secret': {
    bg: 'from-fuchsia-500 via-pink-500 to-rose-400',
    stub: 'from-rose-300 to-pink-400',
    emoji: '🤫',
    ink: 'text-rose-950',
  },
  'infernal-punishment': {
    bg: 'from-orange-600 via-red-600 to-rose-900',
    stub: 'from-amber-300 to-orange-500',
    emoji: '😈',
    ink: 'text-red-950',
  },
};

const CONFETTI = ['✨', '🎉', '💥', '⭐', '🫧', '🔥', '💖'];

function Confetti({ burstKey }: { burstKey: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-visible" aria-hidden>
      {Array.from({ length: 18 }, (_, i) => {
        const angle = (i / 18) * Math.PI * 2;
        const dist = 90 + (i % 4) * 30;
        return (
          <motion.span
            key={`${burstKey}-${CONFETTI[i % CONFETTI.length]}-${angle.toFixed(3)}`}
            className="absolute left-1/2 top-1/2 text-xl"
            initial={{ x: 0, y: 0, opacity: 1, scale: 0.4 }}
            animate={{
              x: Math.cos(angle) * dist,
              y: Math.sin(angle) * dist,
              opacity: 0,
              scale: 1.2,
              rotate: (i % 2 ? 1 : -1) * 180,
            }}
            transition={{ duration: 1.1, ease: 'easeOut' }}
          >
            {CONFETTI[i % CONFETTI.length]}
          </motion.span>
        );
      })}
    </div>
  );
}

/**
 * A tear-off ticket. When affordable, "Redeem" shakes the ticket, rips the
 * stub off, slams a REDEEMED stamp and throws confetti.
 */
export function CouponTicket({
  coupon,
  available,
  redeemedCount,
  onRedeem,
}: {
  coupon: Coupon;
  available: number;
  redeemedCount: number;
  onRedeem: (id: CouponId) => Promise<boolean>;
}) {
  const theme = THEMES[coupon.id];
  const controls = useAnimationControls();
  const [phase, setPhase] = useState<'idle' | 'busy' | 'torn'>('idle');
  const [burst, setBurst] = useState(0);
  const affordable = available >= coupon.costSkills;
  const pct = Math.min(100, Math.round((available / coupon.costSkills) * 100));

  async function redeem() {
    if (!affordable || phase === 'busy') return;
    setPhase('busy');
    await controls.start({
      rotate: [0, -3, 3, -2, 2, 0],
      transition: { duration: 0.45 },
    });
    const ok = await onRedeem(coupon.id);
    if (!ok) {
      setPhase('idle');
      return;
    }
    setPhase('torn');
    setBurst((b) => b + 1);
    setTimeout(() => setPhase('idle'), 2600);
  }

  return (
    <div className="relative">
      <motion.div
        animate={controls}
        className={`relative flex overflow-visible rounded-2xl bg-gradient-to-br ${theme.bg} text-white shadow-[0_10px_30px_rgba(0,0,0,0.35)] ${
          affordable ? '' : 'saturate-[0.55]'
        }`}
      >
        {/* body */}
        <div className="relative flex-1 p-4 pr-6">
          <div className="text-[10px] font-black uppercase tracking-[0.25em] text-white/80">
            Coupon · admit one
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="text-3xl" aria-hidden>
              {theme.emoji}
            </span>
            <h3 className="text-xl font-black leading-tight drop-shadow">{coupon.title}</h3>
          </div>
          <p className="mt-1 text-sm text-white/90">{coupon.description}</p>

          <div className="mt-3">
            <div className="flex justify-between text-[11px] font-semibold text-white/85">
              <span>
                {Math.min(available, coupon.costSkills)}/{coupon.costSkills} skills
              </span>
              {redeemedCount > 0 && <span>Redeemed ×{redeemedCount}</span>}
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-black/25">
              <motion.div
                className="h-full rounded-full bg-white"
                initial={{ width: 0 }}
                animate={{ width: `${pct}%` }}
                transition={{ type: 'spring', stiffness: 80, damping: 20 }}
              />
            </div>
          </div>

          <AnimatePresence>
            {phase === 'torn' && (
              <motion.div
                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                initial={{ scale: 3, opacity: 0, rotate: -25 }}
                animate={{ scale: 1, opacity: 1, rotate: -12 }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', stiffness: 600, damping: 18 }}
              >
                <span className="rounded-lg border-4 border-white/90 px-3 py-1 text-2xl font-black uppercase tracking-widest text-white/95 mix-blend-screen">
                  Redeemed!
                </span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* perforation */}
        <div className="relative w-0 border-l-2 border-dashed border-white/60">
          <span className="absolute -left-3 -top-3 size-6 rounded-full bg-sky-950/80" />
          <span className="absolute -bottom-3 -left-3 size-6 rounded-full bg-sky-950/80" />
        </div>

        {/* stub */}
        <motion.button
          type="button"
          onClick={redeem}
          disabled={!affordable || phase === 'busy'}
          animate={
            phase === 'torn'
              ? { x: 60, y: 40, rotate: 28, opacity: 0 }
              : { x: 0, y: 0, rotate: 0, opacity: 1 }
          }
          transition={
            phase === 'torn'
              ? { duration: 0.7, ease: 'easeIn' }
              : { type: 'spring', stiffness: 300, damping: 20 }
          }
          whileHover={affordable ? { scale: 1.04 } : undefined}
          whileTap={affordable ? { scale: 0.95 } : undefined}
          className={`flex w-24 flex-col items-center justify-center rounded-r-2xl bg-gradient-to-b ${theme.stub} px-2 ${theme.ink} disabled:cursor-not-allowed`}
          aria-label={affordable ? `Redeem ${coupon.title}` : `${coupon.title} is locked`}
        >
          <span className="text-[10px] font-black uppercase tracking-widest">
            {affordable ? 'Tear to' : 'Locked'}
          </span>
          <span className="text-lg font-black">{affordable ? 'Redeem' : '🔒'}</span>
          <span className="text-[10px] font-bold">{coupon.costSkills} skills</span>
        </motion.button>
      </motion.div>

      {burst > 0 && phase === 'torn' && <Confetti burstKey={burst} />}

      {affordable && phase === 'idle' && (
        <motion.div
          className="pointer-events-none absolute -inset-1 rounded-3xl border-2 border-white/60"
          animate={{ opacity: [0.2, 0.8, 0.2] }}
          transition={{ duration: 1.6, repeat: Number.POSITIVE_INFINITY }}
          aria-hidden
        />
      )}
    </div>
  );
}
