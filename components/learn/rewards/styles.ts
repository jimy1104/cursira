// Glass card look shared by rewards + duel UIs (ocean renders behind).
// Builds on the .dd-* design tokens from app/(learn)/learn.css.
export const glass = 'dd-glass rounded-3xl text-[var(--dd-text)]';

export const glassSoft =
  'rounded-2xl border border-white/15 bg-white/5 text-[var(--dd-text)] backdrop-blur-md';

export const btnCoral = 'dd-btn dd-btn-coral rounded-2xl px-5 py-3';
export const btnSea = 'dd-btn dd-btn-sea rounded-2xl px-5 py-3';
export const btnGhost = 'dd-btn dd-btn-ghost rounded-2xl px-4 py-2';

export const pixelated = { imageRendering: 'pixelated' } as const;
