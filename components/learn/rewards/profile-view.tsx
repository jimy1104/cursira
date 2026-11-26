'use client';

import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { MAX_EQUIPPED, type ProgressSnapshot } from '@/lib/learn/progress/catalog';
import { emitOcean } from '@/lib/learn/ocean-events';
import type { CouponId, Medal } from '@/lib/learn/types';
import { CouponWallet } from './coupon-wallet';
import { MedalShelf } from './medal-shelf';
import { btnCoral, glass, glassSoft } from './styles';
import { ValkoAvatar } from './valko-avatar';

type Snapshot = ProgressSnapshot & {
  duel?: { wins: number; winStreak: number };
  anonymous?: boolean;
};

function Stat({ label, value, icon }: { label: string; value: number | string; icon: string }) {
  return (
    <div className={`${glassSoft} flex flex-col items-center px-3 py-2`}>
      <span className="text-xl" aria-hidden>
        {icon}
      </span>
      <span className="text-xl font-black leading-none">{value}</span>
      <span className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-white/70">
        {label}
      </span>
    </div>
  );
}

export function ProfileView() {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((t) => (t === msg ? null : t)), 2600);
  }, []);

  useEffect(() => {
    fetch('/api/progress', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setData)
      .catch(() => setError('Could not load your progress. Try again in a moment.'));
  }, []);

  const medalsById = useMemo(
    () => new Map((data?.progress.medals ?? []).map((m) => [m.id, m])),
    [data],
  );
  const equippedIds = data?.progress.avatar.equippedMedalIds ?? [];
  const equipped = equippedIds
    .map((id) => medalsById.get(id))
    .filter((m): m is Medal => Boolean(m));

  async function saveEquipped(next: string[]) {
    if (!data) return;
    const previous = data;
    setData({
      ...data,
      progress: { ...data.progress, avatar: { base: 'valko', equippedMedalIds: next } },
    });
    const res = await fetch('/api/progress/equip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ equippedMedalIds: next }),
    });
    if (!res.ok) {
      setData(previous);
      const body = await res.json().catch(() => ({}));
      flash(body.error ?? 'Could not equip that medal.');
      return;
    }
    setData({ ...(await res.json()), anonymous: previous.anonymous });
  }

  function placeAt(medalId: string, slotIndex: number) {
    const rest = equippedIds.filter((id) => id !== medalId);
    if (rest.length >= MAX_EQUIPPED) {
      // Full: swap with whatever sits in that slot.
      rest.splice(Math.min(slotIndex, rest.length - 1), 1);
    }
    rest.splice(Math.min(slotIndex, rest.length), 0, medalId);
    setSelected(null);
    emitOcean('correct');
    void saveEquipped(rest);
  }

  function unequip(medalId: string) {
    setSelected(null);
    void saveEquipped(equippedIds.filter((id) => id !== medalId));
  }

  function onShelfTap(medalId: string) {
    if (equippedIds.includes(medalId)) {
      unequip(medalId);
      return;
    }
    if (equippedIds.length < MAX_EQUIPPED) {
      placeAt(medalId, equippedIds.length);
      return;
    }
    // All slots full: arm the medal, the next slot tap swaps it in.
    setSelected((s) => (s === medalId ? null : medalId));
    flash('All slots are full — tap a medal on Valko to swap it.');
  }

  function onSlotTap(slotIndex: number) {
    if (selected) placeAt(selected, slotIndex);
    else if (!equippedIds[slotIndex]) flash('Pick a medal from the shelf first.');
  }

  async function redeem(id: CouponId): Promise<boolean> {
    const res = await fetch('/api/progress/redeem', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ couponId: id }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      flash(body.error ?? 'Could not redeem this coupon.');
      emitOcean('wrong');
      return false;
    }
    emitOcean('complete');
    setData((d) => ({ ...body, anonymous: d?.anonymous }));
    return true;
  }

  if (error) {
    return <div className={`${glass} mx-auto max-w-md p-6 text-center`}>{error}</div>;
  }

  if (!data) {
    return (
      <div className={`${glass} mx-auto flex max-w-md items-center justify-center gap-3 p-8`}>
        <motion.span
          className="text-3xl"
          animate={{ y: [0, -8, 0] }}
          transition={{ repeat: Number.POSITIVE_INFINITY, duration: 1.2 }}
        >
          🫧
        </motion.span>
        Surfacing your treasures…
      </div>
    );
  }

  const { progress, credits, coupons } = data;

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex flex-col gap-5">
        <section className={`${glass} relative overflow-hidden p-5`} aria-label="Your character">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="dd-display text-2xl font-bold tracking-tight">Valko&apos;s locker</h1>
              <p className="text-sm text-white/75">
                Pin up to {MAX_EQUIPPED} medals on your diving buddy.
              </p>
            </div>
            {data.anonymous && (
              <span className="rounded-full bg-amber-300/25 px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-50">
                Guest
              </span>
            )}
          </div>

          <div className="my-4">
            <ValkoAvatar
              equipped={equipped}
              armed={Boolean(selected)}
              onDropMedal={placeAt}
              onSlotTap={onSlotTap}
              onUnequip={unequip}
            />
          </div>

          <div className="grid grid-cols-4 gap-2">
            <Stat icon="📚" label="Skills" value={progress.completedSkills.length} />
            <Stat icon="🔥" label="Day streak" value={progress.streakDays} />
            <Stat icon="🏅" label="Medals" value={progress.medals.length} />
            <Stat icon="⚔️" label="Duel streak" value={data.duel?.winStreak ?? 0} />
          </div>

          <Link
            href="/duel"
            className={`${btnCoral} mt-5 flex w-full gap-2 text-sm uppercase tracking-wider`}
          >
            ⚔️ Challenge a friend
          </Link>
        </section>
      </div>

      <div className="flex flex-col gap-5">
        <MedalShelf
          medals={progress.medals}
          equippedIds={equippedIds}
          selectedId={selected}
          onSelect={onShelfTap}
          onDropBack={unequip}
        />
        <CouponWallet
          coupons={coupons}
          progress={progress}
          available={credits.available}
          onRedeem={redeem}
        />
      </div>

      <AnimatePresence>
        {toast && (
          <motion.div
            role="status"
            className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900/85 px-4 py-2 text-sm font-semibold text-white shadow-xl backdrop-blur"
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 30, opacity: 0 }}
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
