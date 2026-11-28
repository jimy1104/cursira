'use client';

import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'framer-motion';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { PixelAvatar } from '@/components/learn/avatar/pixel-avatar';
import { PixelCoin } from '@/components/learn/avatar/pixel-coin';
import { PixelPet } from '@/components/learn/avatar/pixel-pet';
import { onReward, postLearner, useLearner } from '@/components/learn/avatar/use-learner';
import { VALKO_LOOK } from '@/lib/learn/avatar/catalog';
import { onOcean } from '@/lib/learn/ocean-events';
import type { RewardGrant } from '@/lib/learn/types';
import { cn } from './cn';

/** Lesson pages report answers/completions → coins + XP (server-capped). */
function useLessonRewards(pathname: string | null) {
  const path = useRef(pathname);
  path.current = pathname;
  useEffect(
    () =>
      onOcean((event) => {
        const m = /^\/learn\/([a-z0-9][a-z0-9-]*)/.exec(path.current ?? '');
        if (!m) return;
        if (event === 'correct') {
          void postLearner('/api/progress/reward', { kind: 'answer', skillSlug: m[1] });
        } else if (event === 'complete') {
          void postLearner('/api/progress/reward', { kind: 'complete', skillSlug: m[1] });
        }
      }),
    [],
  );
}

interface Pop {
  id: number;
  text: string;
  big: boolean;
}

/** Character head + coin counter, top-right. Pops "+5" when coins arrive. */
function WalletChip() {
  const { data } = useLearner();
  const coins = data?.progress.coins ?? 0;
  const look = data?.progress.avatar.look ?? VALKO_LOOK;
  const level = data?.level?.level ?? 1;
  const [pops, setPops] = useState<Pop[]>([]);
  const [jump, setJump] = useState(0);
  const coin = useAnimationControls();

  useEffect(
    () =>
      onReward((g: RewardGrant) => {
        if (g.coins <= 0 && g.xp <= 0) return;
        const id = Date.now() + Math.random();
        const levelUp = g.levelAfter > g.levelBefore;
        const text = levelUp
          ? `Level ${g.levelAfter}! 🎉`
          : g.streakBonus
            ? `+${g.coins} (streak +${g.streakBonus})`
            : `+${g.coins}`;
        setPops((p) => [...p, { id, text, big: levelUp || g.coins >= 50 }]);
        setTimeout(() => setPops((p) => p.filter((x) => x.id !== id)), 1700);
        void coin.start({ rotateY: [0, 360], scale: [1, 1.35, 1], transition: { duration: 0.6 } });
        if (levelUp || g.coins >= 50) setJump((j) => j + 1);
      }),
    [coin],
  );

  return (
    <Link
      href="/profile"
      className="relative flex items-center gap-1.5 rounded-full border border-white/15 bg-[rgba(8,32,60,0.6)] py-1 pl-1 pr-3 shadow-[0_6px_20px_rgba(0,10,25,0.35)] backdrop-blur-md transition hover:border-white/30"
      aria-label={`Your profile: level ${level}, ${coins} coins`}
    >
      <span className="relative flex size-9 items-end justify-center overflow-hidden rounded-full bg-gradient-to-b from-[#bfe9ff] to-[#7cc4ef] ring-2 ring-white/70">
        <PixelAvatar look={look} size={38} crop="head" animate jumpKey={jump} />
      </span>
      {look.pet && look.pet !== 'none' && (
        <span className="pointer-events-none absolute -bottom-1.5 -left-2.5 drop-shadow" aria-hidden>
          <PixelPet pet={look.pet} size={20} />
        </span>
      )}
      <span className="absolute -bottom-1 left-6 rounded-full bg-gradient-to-br from-[#ffd25a] to-[#ff9f43] px-1 text-[9px] font-black leading-[14px] text-amber-950 ring-2 ring-[#08203c]">
        {level}
      </span>
      <motion.span animate={coin} className="ml-1 flex" style={{ transformStyle: 'preserve-3d' }}>
        <PixelCoin size={18} />
      </motion.span>
      <span className="min-w-[1.5ch] text-[15px] font-black tabular-nums text-amber-100">{data ? coins : '·'}</span>
      <AnimatePresence>
        {pops.map((p) => (
          <motion.span
            key={p.id}
            className={cn(
              'pointer-events-none absolute right-1 top-full whitespace-nowrap rounded-full px-2 py-0.5 font-black shadow-lg',
              p.big ? 'bg-[#ffd25a] text-sm text-amber-950' : 'bg-[#151826] text-xs text-amber-200',
            )}
            initial={{ opacity: 0, y: -4, scale: 0.6 }}
            animate={{ opacity: 1, y: 8, scale: 1 }}
            exit={{ opacity: 0, y: 22 }}
            transition={{ type: 'spring', stiffness: 400, damping: 20 }}
          >
            {p.text}
          </motion.span>
        ))}
      </AnimatePresence>
    </Link>
  );
}

const LINKS = [
  { href: '/deep-dive', label: 'Skills', icon: '🧭' },
  { href: '/review', label: 'Cards', icon: '🗂️' },
  { href: '/duel', label: 'Duel', icon: '⚔️' },
  { href: '/profile', label: 'Profile', icon: '🐚' },
];

export function TopBar() {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  useLessonRewards(pathname);
  return (
    <header className="dd-topbar">
      <Link
        href="/deep-dive"
        className="dd-logo group"
        aria-label="Cursito home"
      >
        <motion.span
          aria-hidden="true"
          className="dd-logo-mark"
          animate={reduce ? undefined : { y: [0, -3, 0], rotate: [0, -6, 0] }}
          transition={{
            duration: 3.2,
            repeat: Number.POSITIVE_INFINITY,
            ease: 'easeInOut',
          }}
        >
          🤿
        </motion.span>
        <span className="dd-logo-text">
          Curs<span className="text-[var(--dd-coral)]">ito</span>
        </span>
      </Link>
      <nav aria-label="Main" className="flex items-center gap-1 sm:gap-1.5">
        {LINKS.map((l) => {
          const active =
            pathname === l.href ||
            (l.href !== '/deep-dive' && pathname?.startsWith(l.href)) ||
            (l.href === '/deep-dive' && pathname?.startsWith('/learn'));
          return (
            <Link
              key={l.href}
              href={l.href}
              aria-label={l.label}
              aria-current={active ? 'page' : undefined}
              className={cn('dd-nav-link', active && 'dd-nav-link-active')}
            >
              {active && (
                <motion.span
                  layoutId="dd-nav-pill"
                  className="dd-nav-pill"
                  transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                />
              )}
              <span aria-hidden="true" className="relative">
                {l.icon}
              </span>
              <span className="relative hidden sm:inline">{l.label}</span>
            </Link>
          );
        })}
      </nav>
      <WalletChip />
    </header>
  );
}
