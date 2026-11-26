'use client';

import { useEffect, useState } from 'react';
import { emitOcean, onOcean } from '@/lib/learn/ocean-events';
import type { OceanEvent } from '@/lib/learn/types';
import { DiveButton } from '@/components/learn/ui/dive-button';
import { DepthProgress } from '@/components/learn/ui/depth-progress';

const EVENTS: {
  event: OceanEvent;
  label: string;
  variant: 'sea' | 'danger' | 'coral' | 'ghost';
}[] = [
  { event: 'correct', label: '✓ Correct', variant: 'sea' },
  { event: 'wrong', label: '✗ Wrong', variant: 'danger' },
  { event: 'complete', label: '★ Complete', variant: 'coral' },
  { event: 'idle', label: '~ Idle', variant: 'ghost' },
];

/**
 * Developer test strip that fires every OceanEvent so the reactions can be
 * demoed. Visible in development, or anywhere with `?learn-dev` in the URL.
 */
export function OceanDevStrip({ force = false }: { force?: boolean }) {
  const [visible, setVisible] = useState(force);
  const [progress, setProgress] = useState(0.2);

  useEffect(
    () =>
      onOcean((e) => {
        if (e === 'correct') setProgress((p) => Math.min(1, p + 0.15));
        if (e === 'complete') setProgress(1);
        if (e === 'idle') setProgress(0.2);
      }),
    [],
  );

  useEffect(() => {
    if (force) return;
    const params = new URLSearchParams(window.location.search);
    setVisible(
      process.env.NODE_ENV !== 'production' || params.has('learn-dev'),
    );
  }, [force]);

  if (!visible) return null;

  return (
    <div className="dd-dev-strip" role="group" aria-label="Ocean event tester">
      <span className="text-xs font-semibold uppercase tracking-wider text-[var(--dd-muted)]">
        Ocean test
      </span>
      <div className="flex flex-wrap gap-2">
        {EVENTS.map(({ event, label, variant }) => (
          <DiveButton
            key={event}
            size="sm"
            variant={variant}
            onClick={() => emitOcean(event)}
          >
            {label}
          </DiveButton>
        ))}
      </div>
      <DepthProgress
        size="sm"
        value={progress}
        className="min-w-[140px] flex-1"
        label="Demo progress"
      />
    </div>
  );
}
