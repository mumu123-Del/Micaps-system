import { useMemo, useState } from 'react';
import type { SoundingLevel } from '@/lib/types';
import { extractIsolines } from './utils/contour';
import { WindBarb } from './components/WindBarb';

export function Section({
  series,
  times,
  index,
  select,
}: {
  series: SoundingLevel[][];
  times: string[];
  index: number;
  select: (i: number) => void;
}) {
  const [barbs, setBarbs] = useState(true);
  const [rh, setRh] = useState(true);
  const [hover, setHover] = useState<number | null>(null);
  const levels = useMemo(
    () => Array.from(new Set(series.flatMap((rows) => rows.map((l) => l.pressure)))).sort((a, b) => b - a),
    [series],
  );
  const grid = useMemo(
    () => series.map((rows) => levels.map((p) => rows.find((l) => l.pressure === p))),
    [levels, series],
  );
  const curves = useMemo(() => {
    const temp = grid.map((row) => row.map((l) => l?.temp ?? NaN));
    const humidity = grid.map((row) => row.map((l) => l?.rh ?? NaN));
    return levels.length < 2
      ? []
      : [
          ...[-60, -50, -40, -30, -20, -10, 0, 10, 20, 30, 40].flatMap((t) => extractIsolines(temp, t)),
          ...extractIsolines(humidity, 90),
        ];
  }, [grid, levels]);
  const x = (i: number) => 55 + i * 19,
    y = (j: number) => 22 + (levels.length - 1 - j) * 23;
  const h = levels.length * 23 + 48;
  return (
    <>
      <div className="flex flex-wrap gap-4 p-2">
        <label>
          <input type="checkbox" checked={barbs} onChange={() => setBarbs(!barbs)} /> Wind
        </label>
        <label>
          <input type="checkbox" checked={rh} onChange={() => setRh(!rh)} /> RH ≥ 90%
        </label>
        <span>
          T °C · 10°C / <b style={{ color: '#b91c1c' }}>0°C</b> · hPa · UTC
        </span>
        <b>{times[hover ?? index]}</b>
      </div>
      <div style={{ overflowX: 'auto', background: '#eff6fb', color: '#193552' }}>
        <svg
          width={x(times.length) + 8}
          height={h}
          style={{ maxWidth: 'none', display: 'block' }}
          onMouseLeave={() => setHover(null)}
        >
          {levels.map((p, j) => (
            <text key={p} x={8} y={y(j) + 4} fill="currentColor">
              {p}
            </text>
          ))}
          {grid.map((row, i) =>
            row.map((l, j) => (
              <rect
                key={`${i}-${j}`}
                x={x(i) - 9.5}
                y={y(j) - 11.5}
                width={19}
                height={23}
                fill={l ? `hsl(199 58% ${98 - l.rh * 0.36}%)` : '#c2c6cc'}
              >
                <title>{l ? `${l.pressure} hPa · ${l.temp}°C · ${l.rh}% · ${l.windSpeed} m/s` : '—'}</title>
              </rect>
            )),
          )}
          {curves
            .filter((c) => c.value !== 90 || rh)
            .map((c, i) => (
              <polyline
                key={i}
                points={c.points.map((p) => `${x(p.x)},${y(p.y)}`).join(' ')}
                fill="none"
                stroke={c.value === 90 ? '#047857' : c.value < 0 ? '#2563eb' : '#b91c1c'}
                strokeWidth={c.value === 0 ? 2.8 : 1.2}
                strokeDasharray={c.value < 0 ? '4 3' : undefined}
              />
            ))}
          {grid.map((row, i) => (
            <g key={i}>
              {i % 3 === 0 && (
                <>
                  <text x={x(i) - 6} y={h - 21} fill="currentColor">
                    {times[i].slice(11, 16)}
                  </text>
                  <text x={x(i) - 6} y={h - 6} fill="currentColor">
                    {times[i].slice(5, 10)}
                  </text>
                  {barbs &&
                    row.map(
                      (l, j) =>
                        l && (
                          <WindBarb
                            key={j}
                            speedMs={l.windSpeed}
                            dirDeg={l.windDir}
                            x={x(i)}
                            y={y(j)}
                            category="normal"
                            scale={0.55}
                          />
                        ),
                    )}
                </>
              )}
              <rect
                x={x(i) - 9}
                y={8}
                height={h - 43}
                width={18}
                fill="transparent"
                stroke={index === i ? '#db2777' : hover === i ? '#334155' : 'none'}
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => setHover(i)}
                onClick={() => select(i)}
              />
            </g>
          ))}
        </svg>
      </div>
    </>
  );
}
