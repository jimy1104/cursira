'use client';

import { OceanCanvas } from './ocean-canvas';
import { ValkoDiver } from './valko-diver';

/** Animated sea + Valko the diver. Fixed behind all page content. */
export function OceanBackdrop() {
  return (
    <>
      {/* Static gradient fallback shown before the canvas paints. */}
      <div aria-hidden="true" className="dd-ocean-fallback" />
      <OceanCanvas />
      <ValkoDiver />
    </>
  );
}
