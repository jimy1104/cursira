// 10×10 pixel coin (shell-stamped), matches the character's pixel style.
const ROWS = [
  '...oooo...',
  '..oyyyyo..',
  '.oyYYyyyo.',
  'oyYyyyyydo',
  'oyYyssyydo',
  'oyyysssydo',
  'oyyyyyyydo',
  '.oyyyyydo.',
  '..oddddo..',
  '...oooo...',
];
const PAL: Record<string, string> = {
  o: '#7a4a12',
  y: '#ffc83d',
  Y: '#fff1a8',
  d: '#e09a1c',
  s: '#c97a12',
};

const PIXELS = ROWS.flatMap((row, y) =>
  Array.from(row).flatMap((ch, x) =>
    PAL[ch] ? [{ id: `${x}-${y}`, x, y, fill: PAL[ch] }] : [],
  ),
);

export function PixelCoin({
  size = 16,
  className,
}: { size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 10 10"
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={className}
      aria-hidden
      style={{ imageRendering: 'pixelated' }}
    >
      {PIXELS.map((p) => (
        <rect key={p.id} x={p.x} y={p.y} width={1} height={1} fill={p.fill} />
      ))}
    </svg>
  );
}
