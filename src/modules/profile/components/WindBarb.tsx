import React from 'react';

interface WindBarbProps {
  x: number;
  y: number;
  speedMs: number;
  dirDeg: number;
  category: 'normal' | 'mid_strong' | 'low_strong';
  scale?: number;
}

const COLOR_MAP: Record<WindBarbProps['category'], string> = {
  normal: '#111827',
  mid_strong: '#f59e0b',
  low_strong: '#9333ea',
};

export const WindBarb: React.FC<WindBarbProps> = ({
  x,
  y,
  speedMs,
  dirDeg,
  category,
  scale = 1,
}) => {
  const color = COLOR_MAP[category];
  const knots = speedMs * 1.94384;
  const roundedKt = Math.round(knots / 5) * 5;
  const strokeWidth = category === 'normal' ? 1.15 : 1.45;

  if (roundedKt < 5) {
    return (
      <g transform={`translate(${x}, ${y}) scale(${scale})`}>
        <circle
          cx={0}
          cy={0}
          r={2.5}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
        />
      </g>
    );
  }

  let rem = roundedKt;
  const pennants = Math.floor(rem / 50);
  rem -= pennants * 50;
  const fullBarbs = Math.floor(rem / 10);
  rem -= fullBarbs * 10;
  const halfBarbs = Math.floor(rem / 5);

  const shaftLen = 17;
  const barbLen = 6.2;
  const elements: React.ReactNode[] = [];
  let cursorY = -shaftLen;

  // Draw 50 kt pennants
  for (let p = 0; p < pennants; p++) {
    elements.push(
      <polygon
        key={`p-${p}`}
        points={`0,${cursorY} ${barbLen},${cursorY + 2.2} 0,${cursorY + 4.4}`}
        fill={color}
      />
    );
    cursorY += 5.4;
  }

  // Draw 10 kt full barbs
  for (let f = 0; f < fullBarbs; f++) {
    elements.push(
      <line
        key={`f-${f}`}
        x1={0}
        y1={cursorY}
        x2={barbLen}
        y2={cursorY - 2.3}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    );
    cursorY += 3.1;
  }

  // Draw 5 kt half barbs
  if (halfBarbs > 0) {
    // If no full barbs or pennants, place slightly inboard from tip so it's clearly a half barb
    const yPos =
      pennants === 0 && fullBarbs === 0 ? -shaftLen + 3.2 : cursorY;
    elements.push(
      <line
        key="h-0"
        x1={0}
        y1={yPos}
        x2={barbLen * 0.56}
        y2={yPos - 1.3}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
    );
  }

  return (
    <g transform={`translate(${x}, ${y}) rotate(${dirDeg}) scale(${scale})`}>
      <circle cx={0} cy={0} r={1.4} fill={color} />
      <line
        x1={0}
        y1={0}
        x2={0}
        y2={-shaftLen}
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
      />
      {elements}
    </g>
  );
};
