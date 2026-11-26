'use client';

import { motion, useReducedMotion } from 'framer-motion';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from './cn';

const LINKS = [
  { href: '/deep-dive', label: 'Skills', icon: '🧭' },
  { href: '/duel', label: 'Duel', icon: '⚔️' },
  { href: '/profile', label: 'Profile', icon: '🐚' },
];

export function TopBar() {
  const pathname = usePathname();
  const reduce = useReducedMotion();
  return (
    <header className="dd-topbar">
      <Link
        href="/deep-dive"
        className="dd-logo group"
        aria-label="Deep Dive home"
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
          Deep <span className="text-[var(--dd-coral)]">Dive</span>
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
    </header>
  );
}
