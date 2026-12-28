interface ManiPlantVineProps {
  side: 'left' | 'right';
  variant: number;
  anchorY: number;
}

interface LeafSpec {
  x: number;
  y: number;
  scale: number;
  rotate: number;
  tone: 'deep' | 'mid' | 'bright' | 'variegated';
}

const TONE_FILLS: Record<LeafSpec['tone'], { base: string; vein: string; highlight: string }> = {
  deep: { base: '#21422f', vein: '#356347', highlight: '#2d573e' },
  mid: { base: '#2d5a3f', vein: '#467e5b', highlight: '#3b7050' },
  bright: { base: '#3d7350', vein: '#5d9970', highlight: '#4f8a62' },
  variegated: { base: '#356848', vein: '#6fa077', highlight: '#89b478' },
};

const LEFT_CLUSTERS: LeafSpec[][] = [
  [
    { x: 14, y: 12, scale: 1.05, rotate: -28, tone: 'deep' },
    { x: 26, y: 4, scale: 0.92, rotate: 18, tone: 'mid' },
    { x: 6, y: 26, scale: 1.15, rotate: -55, tone: 'bright' },
    { x: 32, y: 28, scale: 0.88, rotate: 38, tone: 'variegated' },
    { x: 16, y: 48, scale: 0.96, rotate: -18, tone: 'mid' },
    { x: 28, y: 74, scale: 0.82, rotate: 24, tone: 'deep' },
    { x: 10, y: 96, scale: 0.78, rotate: -34, tone: 'variegated' },
    { x: 20, y: 122, scale: 0.66, rotate: 14, tone: 'bright' },
  ],
  [
    { x: 10, y: 8, scale: 1.1, rotate: -16, tone: 'mid' },
    { x: 28, y: 16, scale: 0.96, rotate: 34, tone: 'deep' },
    { x: 8, y: 34, scale: 0.9, rotate: -48, tone: 'variegated' },
    { x: 24, y: 46, scale: 1.05, rotate: 20, tone: 'bright' },
    { x: 12, y: 68, scale: 0.86, rotate: -26, tone: 'deep' },
    { x: 26, y: 92, scale: 0.74, rotate: 32, tone: 'mid' },
    { x: 14, y: 116, scale: 0.64, rotate: -12, tone: 'variegated' },
  ],
];

function HeartLeaf({ x, y, scale, rotate, tone }: LeafSpec) {
  const palette = TONE_FILLS[tone];
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${scale})`}>
      <path
        d="M 0,-11 C -9,-11 -13,-1 -10,8 C -7,16 -2,21 0,24 C 2,21 7,16 10,8 C 13,-1 9,-11 0,-11 Z"
        fill={palette.base}
      />
      <path
        d="M 0,-10 C -6,-8 -9,0 -7,8 C -5,14 -2,18 0,21 Z"
        fill={palette.highlight}
        opacity="0.55"
      />
      <path
        d="M 0,-8 Q 0.5,6 0,21 M 0,1 L -5,-2 M 0,6 L 5,2 M 0,11 L -4,8"
        stroke={palette.vein}
        strokeWidth="0.9"
        strokeLinecap="round"
        fill="none"
        opacity="0.85"
      />
    </g>
  );
}

export default function ManiPlantVine({ side, variant, anchorY }: ManiPlantVineProps) {
  const leaves = LEFT_CLUSTERS[variant % LEFT_CLUSTERS.length];
  const isRight = side === 'right';

  return (
    <svg
      className={`mani-vine mani-vine-${side}`}
      style={{ top: `${Math.max(0, anchorY - 22)}px` }}
      viewBox="0 0 64 148"
      fill="none"
      aria-hidden="true"
    >
      <g transform={isRight ? 'translate(64 0) scale(-1 1)' : undefined} filter="url(#vine-shadow)">
        <path
          d="M 10,4 C 18,24 8,44 20,66 C 28,82 12,102 18,132"
          stroke="#244834"
          strokeWidth="2.3"
          strokeLinecap="round"
        />
        <path
          d="M 18,12 C 30,24 34,38 26,56"
          stroke="#2d5a3f"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        {leaves.map((leaf, index) => (
          <HeartLeaf key={index} {...leaf} />
        ))}
      </g>
      <defs>
        <filter id="vine-shadow" x="-15%" y="-10%" width="140%" height="130%">
          <feDropShadow dx="1" dy="3" stdDeviation="2.5" floodColor="#040812" floodOpacity="0.55" />
        </filter>
      </defs>
    </svg>
  );
}
