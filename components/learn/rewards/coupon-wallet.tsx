'use client';

import type { Coupon, CouponId, Progress } from '@/lib/learn/types';
import { CouponTicket } from './coupon-ticket';
import { glass } from './styles';

export function CouponWallet({
  coupons,
  progress,
  available,
  onRedeem,
}: {
  coupons: Coupon[];
  progress: Progress;
  available: number;
  onRedeem: (id: CouponId) => Promise<boolean>;
}) {
  const history = [...progress.coupons]
    .filter((c) => c.redeemedAt)
    .sort((a, b) => (b.redeemedAt ?? '').localeCompare(a.redeemedAt ?? ''));
  const titleOf = (id: CouponId) => coupons.find((c) => c.id === id)?.title ?? id;

  return (
    <section className={`${glass} p-5`} aria-label="Coupon wallet">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-bold tracking-tight">Coupon wallet</h2>
        <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
          🎟️ {available} skill credit{available === 1 ? '' : 's'}
        </span>
      </div>
      <p className="mb-4 text-xs text-white/75">
        Every completed skill is a credit. Spend credits on real-life coupons —
        show the redeemed ticket to your person to collect.
      </p>

      <div className="flex flex-col gap-5">
        {coupons.map((coupon) => (
          <CouponTicket
            key={coupon.id}
            coupon={coupon}
            available={available}
            redeemedCount={progress.coupons.filter((c) => c.id === coupon.id).length}
            onRedeem={onRedeem}
          />
        ))}
      </div>

      {history.length > 0 && (
        <div className="mt-5">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-widest text-white/70">
            Redeemed tickets
          </h3>
          <ul className="flex flex-col gap-2">
            {history.slice(0, 8).map((c) => (
              <li
                key={`${c.id}-${c.redeemedAt}`}
                className="flex items-center justify-between rounded-xl border border-dashed border-white/30 bg-black/10 px-3 py-2 text-sm"
              >
                <span className="font-semibold">{titleOf(c.id)}</span>
                <span className="text-xs text-white/70">
                  {c.redeemedAt ? new Date(c.redeemedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
