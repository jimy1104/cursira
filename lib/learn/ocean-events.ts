'use client';

import type { OceanEvent } from './types';

// Tiny event bus: lesson/game components call emitOcean('correct');
// the ocean background subscribes and animates the water.
const EVENT = 'learn:ocean';

export function emitOcean(event: OceanEvent) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<OceanEvent>(EVENT, { detail: event }));
}

export function onOcean(handler: (event: OceanEvent) => void) {
  const listener = (e: Event) => handler((e as CustomEvent<OceanEvent>).detail);
  window.addEventListener(EVENT, listener);
  return () => window.removeEventListener(EVENT, listener);
}
