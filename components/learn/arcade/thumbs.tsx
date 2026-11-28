// Hand-drawn SVG illustrations for the game picker cards and intro screens.
// All original art, drawn in code.

const svgProps = {
  viewBox: '0 0 120 80',
  className: 'h-full w-full',
  'aria-hidden': true,
} as const;

export function SubArt() {
  return (
    <svg {...svgProps}>
      <circle cx="30" cy="22" r="9" fill="#ff7ad9" />
      <path d="M22 24 q2 10 0 16 M27 26 q2 8 0 14 M33 26 q-2 8 0 14 M38 24 q-2 10 0 16" stroke="#ff7ad9" strokeWidth="2" fill="none" />
      <rect x="12" y="32" width="36" height="10" rx="5" fill="#fff" />
      <circle cx="90" cy="16" r="8" fill="#5ad7ff" />
      <path d="M84 18 q2 8 0 12 M90 19 q0 8 0 12 M96 18 q-2 8 0 12" stroke="#5ad7ff" strokeWidth="2" fill="none" />
      <rect x="74" y="25" width="34" height="9" rx="4.5" fill="#fff" />
      <rect x="57" y="38" width="4" height="14" rx="2" fill="#bff3ff" />
      <ellipse cx="59" cy="66" rx="20" ry="10" fill="#ffd43b" stroke="#a35f00" strokeWidth="1.5" />
      <rect x="53" y="52" width="12" height="8" rx="3" fill="#ffd43b" stroke="#a35f00" strokeWidth="1.5" />
      <circle cx="66" cy="66" r="5" fill="#bff3ff" stroke="#a35f00" />
      <path d="M38 66 l-6 -6 v12z" fill="#ff7a59" />
    </svg>
  );
}

export function MazeArt() {
  return (
    <svg {...svgProps}>
      <rect x="6" y="6" width="108" height="68" rx="8" fill="#e9d8a6" />
      <path d="M6 26h40M60 26h54M30 26v22M80 26v30M6 56h50M70 56h20M100 40v34" stroke="#ff7a8a" strokeWidth="7" strokeLinecap="round" />
      <rect x="10" y="9" width="16" height="14" rx="3" fill="#4de3a5" />
      <rect x="94" y="9" width="16" height="14" rx="3" fill="#ffc94d" />
      <circle cx="48" cy="42" r="6" fill="#ff5fa2" />
      <rect x="51" y="39" width="7" height="5" rx="2" fill="#5ad7ff" />
      <path d="M72 66 q8 -8 16 0 q-8 6 -16 0z" fill="#6d8fa8" />
      <path d="M86 60 l3 -6 l2 6z" fill="#6d8fa8" />
      <circle cx="84" cy="64" r="1.2" fill="#05182e" />
      <circle cx="40" cy="66" r="2" fill="#fff" />
      <circle cx="56" cy="16" r="2" fill="#fff" />
    </svg>
  );
}

export function DuoArt() {
  return (
    <svg {...svgProps}>
      <rect x="0" y="60" width="120" height="20" fill="#285567" />
      <rect x="18" y="58" width="30" height="8" rx="2" fill="#ff7a1a" />
      <rect x="72" y="58" width="30" height="8" rx="2" fill="#3aa8ff" />
      <ellipse cx="34" cy="48" rx="13" ry="8" fill="#ff6b35" />
      <circle cx="20" cy="42" r="5" fill="#ff6b35" />
      <circle cx="48" cy="42" r="5" fill="#ff6b35" />
      <circle cx="30" cy="34" r="3.5" fill="#fff" />
      <circle cx="38" cy="34" r="3.5" fill="#fff" />
      <circle cx="31" cy="34" r="1.6" fill="#1b0f0a" />
      <circle cx="39" cy="34" r="1.6" fill="#1b0f0a" />
      <path d="M86 24 C96 36 99 48 86 54 C73 48 76 36 86 24z" fill="#5ad7ff" />
      <circle cx="83" cy="42" r="2" fill="#05264a" />
      <circle cx="90" cy="42" r="2" fill="#05264a" />
      <path d="M83 47 q3 3 6 0" stroke="#05264a" strokeWidth="1.5" fill="none" />
      <path d="M56 8 h10 a5 5 0 0 1 5 5 v18 h-20 v-18 a5 5 0 0 1 5 -5z" fill="#4de3a5" />
      <text x="61" y="25" fontSize="10" fontWeight="900" textAnchor="middle" fill="#05182e">A</text>
    </svg>
  );
}

export function CprArt() {
  return (
    <svg {...svgProps}>
      <rect x="10" y="56" width="100" height="8" rx="4" fill="#1d6b8f" />
      <rect x="22" y="40" width="54" height="16" rx="8" fill="#ff8fab" />
      <circle cx="16" cy="50" r="8" fill="#ffd1a8" />
      <rect x="76" y="46" width="34" height="10" rx="5" fill="#3d5a80" />
      <rect x="42" y="12" width="7" height="28" rx="3.5" fill="#5ad7ff" />
      <circle cx="45" cy="8" r="6" fill="#ffd1a8" />
      <path d="M92 14 c-4 -6 -12 -2 -8 4 l8 8 l8 -8 c4 -6 -4 -10 -8 -4z" fill="#ff3b6b" />
      <path d="M60 28 h8 l3 -6 l4 12 l3 -6 h8" stroke="#4de3a5" strokeWidth="2" fill="none" />
    </svg>
  );
}

export function ShowArt() {
  return (
    <svg {...svgProps}>
      <path d="M20 0 L40 80 H0z" fill="rgba(255,240,180,0.18)" />
      <path d="M100 0 L120 80 H80z" fill="rgba(255,240,180,0.18)" />
      <circle cx="60" cy="30" r="16" fill="#a98bff" />
      <circle cx="54" cy="27" r="3" fill="#fff" />
      <circle cx="66" cy="27" r="3" fill="#fff" />
      <circle cx="54" cy="27" r="1.4" fill="#05182e" />
      <circle cx="66" cy="27" r="1.4" fill="#05182e" />
      <path d="M54 35 q6 5 12 0" stroke="#05182e" strokeWidth="1.8" fill="none" />
      <path d="M46 42 q-8 10 -2 18 M52 45 q-2 10 2 16 M68 45 q2 10 -2 16 M74 42 q8 10 2 18" stroke="#a98bff" strokeWidth="4" fill="none" strokeLinecap="round" />
      <rect x="8" y="60" width="24" height="12" rx="6" fill="#ff6b8b" />
      <rect x="36" y="60" width="24" height="12" rx="6" fill="#ffc94d" />
      <rect x="64" y="60" width="24" height="12" rx="6" fill="#4de3a5" />
      <rect x="92" y="60" width="24" height="12" rx="6" fill="#5ab8ff" />
      <circle cx="98" cy="18" r="10" fill="none" stroke="#ffe27a" strokeWidth="3" strokeDasharray="44 20" />
    </svg>
  );
}

export function HangArt() {
  return (
    <svg {...svgProps}>
      <path d="M60 0 V22" stroke="#d9c49a" strokeWidth="2" />
      <rect x="46" y="22" width="28" height="30" rx="4" fill="none" stroke="#c0d0e0" strokeWidth="2.5" />
      <path d="M53 22 v30 M60 22 v30 M67 22 v30" stroke="#c0d0e0" strokeWidth="1.5" />
      <circle cx="60" cy="34" r="5" fill="#ffd1a8" />
      <rect x="57" y="31" width="7" height="4" rx="1.5" fill="#5ad7ff" />
      <path d="M20 66 q14 -12 30 0 q-14 8 -30 0z" fill="#6d8fa8" />
      <path d="M36 58 l4 -8 l3 8z" fill="#6d8fa8" />
      <path d="M22 66 l-8 -6 v12z" fill="#6d8fa8" />
      <rect x="70" y="62" width="9" height="11" rx="2" fill="#fff" />
      <rect x="82" y="62" width="9" height="11" rx="2" fill="#fff" />
      <rect x="94" y="62" width="9" height="11" rx="2" fill="#fff" />
      <text x="74.5" y="71" fontSize="8" fontWeight="900" textAnchor="middle" fill="#05182e">A</text>
    </svg>
  );
}

export function BoxArt() {
  return (
    <svg {...svgProps}>
      {[0, 1, 2].map((i) => (
        <g key={i} transform={`translate(${10 + i * 36} ${i === 1 ? 22 : 34})`}>
          <rect y="12" width="30" height="20" rx="3" fill="#b5651d" stroke="#ffd84d" strokeWidth="2" />
          <path d={i === 1 ? 'M0 12 L4 -4 H34 L30 12z' : 'M0 12 q15 -10 30 0z'} fill="#d4843a" stroke="#ffd84d" strokeWidth="2" />
          <rect x="12" y="16" width="6" height="7" rx="1.5" fill="#ffd84d" />
        </g>
      ))}
      <circle cx="60" cy="22" r="14" fill="rgba(255,230,120,0.35)" />
      <circle cx="56" cy="20" r="3" fill="#ffd84d" />
      <circle cx="64" cy="16" r="2.5" fill="#ffd84d" />
    </svg>
  );
}

export function WheelArt() {
  const colors = ['#ff6b8b', '#ffc94d', '#4de3a5', '#5ab8ff', '#b78cff', '#ff9d5c'];
  return (
    <svg {...svgProps}>
      <g transform="translate(60 42)">
        {colors.map((c, i) => {
          const a0 = (i / 6) * Math.PI * 2;
          const a1 = ((i + 1) / 6) * Math.PI * 2;
          const r = 32;
          return (
            <path
              key={c}
              d={`M0 0 L${Math.cos(a0) * r} ${Math.sin(a0) * r} A${r} ${r} 0 0 1 ${Math.cos(a1) * r} ${Math.sin(a1) * r}z`}
              fill={c}
              stroke="#fff"
              strokeWidth="1.5"
            />
          );
        })}
        <circle r="7" fill="#fff" />
      </g>
      <path d="M60 4 l-6 -4 h12z" fill="#fff" transform="translate(0 6) rotate(180 60 4)" />
    </svg>
  );
}

export function TfArt() {
  return (
    <svg {...svgProps}>
      <rect x="30" y="10" width="60" height="44" rx="8" fill="#fff" transform="rotate(-6 60 32)" />
      <rect x="40" y="24" width="40" height="4" rx="2" fill="#a0b4c8" transform="rotate(-6 60 32)" />
      <rect x="40" y="32" width="30" height="4" rx="2" fill="#a0b4c8" transform="rotate(-6 60 32)" />
      <circle cx="18" cy="62" r="13" fill="#ff5577" />
      <text x="18" y="67" fontSize="14" fontWeight="900" textAnchor="middle" fill="#fff">✗</text>
      <circle cx="102" cy="62" r="13" fill="#4de3a5" />
      <text x="102" y="67" fontSize="14" fontWeight="900" textAnchor="middle" fill="#05182e">✓</text>
      <path d="M40 70 q20 -8 40 0" stroke="#5ad7ff" strokeWidth="3" fill="none" />
    </svg>
  );
}

const SPIKES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];

export function PufferArt() {
  return (
    <svg {...svgProps}>
      {[
        { x: 28, y: 30, c: '#ffc94d' },
        { x: 64, y: 46, c: '#ff6b8b' },
        { x: 96, y: 24, c: '#4de3a5' },
      ].map((p) => (
        <g key={p.x} transform={`translate(${p.x} ${p.y})`}>
          {SPIKES.map((i) => {
            const a = (i / 10) * Math.PI * 2;
            return <path key={`s${i}`} d={`M${Math.cos(a) * 12} ${Math.sin(a) * 12} L${Math.cos(a) * 17} ${Math.sin(a) * 17}`} stroke={p.c} strokeWidth="2" />;
          })}
          <circle r="13" fill={p.c} />
          <circle cx="-4" cy="-3" r="2.5" fill="#fff" />
          <circle cx="4" cy="-3" r="2.5" fill="#fff" />
          <circle cx="-4" cy="-3" r="1.2" fill="#05182e" />
          <circle cx="4" cy="-3" r="1.2" fill="#05182e" />
          <ellipse cy="5" rx="3" ry="2" fill="#05182e" />
        </g>
      ))}
      <path d="M60 80 v-14" stroke="#fff" strokeWidth="2" />
      <path d="M56 68 l4 -6 l4 6z" fill="#fff" />
    </svg>
  );
}

export function PhetArt() {
  return (
    <svg {...svgProps}>
      <rect x="14" y="10" width="92" height="56" rx="8" fill="#e8f4ff" />
      <path d="M30 50 h20 v-24 h30 v24 h14" stroke="#ff9d5c" strokeWidth="3" fill="none" />
      <circle cx="65" cy="26" r="8" fill="#ffe066" />
      <rect x="22" y="44" width="10" height="14" rx="2" fill="#4de3a5" />
      <path d="M86 46 l4 8 l-8 0z" fill="#5ab8ff" />
      <text x="60" y="76" fontSize="8" fontWeight="800" textAnchor="middle" fill="#bff3ff">PhET</text>
    </svg>
  );
}

export function QuickArt() {
  return (
    <svg {...svgProps}>
      <circle cx="40" cy="40" r="16" fill="rgba(90,215,255,0.35)" stroke="#bff3ff" strokeWidth="2" />
      <circle cx="74" cy="30" r="12" fill="rgba(77,227,165,0.35)" stroke="#bff3ff" strokeWidth="2" />
      <circle cx="84" cy="58" r="9" fill="rgba(255,201,77,0.35)" stroke="#bff3ff" strokeWidth="2" />
      <path d="M58 54 l8 -14 h-6 l4 -12" stroke="#ffe27a" strokeWidth="3" fill="none" />
    </svg>
  );
}

export function RandomArt() {
  return (
    <svg {...svgProps}>
      <rect x="28" y="16" width="34" height="34" rx="7" fill="#fff" transform="rotate(-12 45 33)" />
      <rect x="60" y="28" width="34" height="34" rx="7" fill="#ffe27a" transform="rotate(10 77 45)" />
      {[
        [38, 26],
        [52, 40],
        [45, 33],
      ].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="3" fill="#05182e" />
      ))}
      {[
        [70, 38],
        [84, 52],
        [70, 52],
        [84, 38],
      ].map(([x, y]) => (
        <circle key={`${x}${y}`} cx={x} cy={y} r="3" fill="#05182e" />
      ))}
    </svg>
  );
}

export function MixArt() {
  return (
    <svg {...svgProps}>
      <g transform="translate(6 10) scale(0.45)">
        <SubArtInner />
      </g>
      <g transform="translate(60 30) scale(0.45)">
        <rect x="6" y="6" width="108" height="68" rx="8" fill="#e9d8a6" />
        <path d="M6 26h40M60 26h54M30 26v22M80 26v30" stroke="#ff7a8a" strokeWidth="7" />
      </g>
      <path d="M50 60 q10 10 20 0" stroke="#fff" strokeWidth="3" fill="none" />
      <path d="M68 56 l4 4 l-5 3" stroke="#fff" strokeWidth="3" fill="none" />
    </svg>
  );
}

function SubArtInner() {
  return (
    <>
      <ellipse cx="59" cy="50" rx="34" ry="18" fill="#ffd43b" stroke="#a35f00" strokeWidth="3" />
      <circle cx="72" cy="50" r="9" fill="#bff3ff" stroke="#a35f00" strokeWidth="2" />
      <rect x="48" y="24" width="18" height="12" rx="4" fill="#ffd43b" stroke="#a35f00" strokeWidth="3" />
    </>
  );
}
