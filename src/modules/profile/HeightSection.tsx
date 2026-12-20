import { useId, useMemo, useState } from 'react';
import type { LiveSoundingPayload } from '@/lib/types';
import { extractIsolines } from './utils/contour';
import { WindBarb } from './components/WindBarb';
import { atHeight, heightProfile, phasePotential, phases, snowLine, wetBulb } from './winter';

const features = [
  '0℃ 层',
  '湿球 0℃ 层',
  '估算雪线',
  '负温（℃）',
  '正温（℃）',
  '90% RH',
  '冰晶增长潜势',
  '逆温暖层',
  '近地冷层',
  '风羽',
  '中层强风',
  '低层强风',
] as const;
export function HeightSection({
  data,
  index,
  select,
}: {
  data: Pick<
    LiveSoundingPayload,
    'times' | 'levelsByTime' | 'surfaceByTime' | 'elevation' | 'initializationTime'
  > & { fetchedAt?: string; forecastStart?: string };
  index: number;
  select: (i: number) => void;
}) {
  const [visible, setVisible] = useState<string[]>([...features]);
  const [hover, setHover] = useState<number | null>(null);
  const id = useId().replace(/:/g, '');
  const elevation = data.elevation ?? null;
  const heights = useMemo(() => Array.from({ length: 39 }, (_, i) => 200 + i * 200), []);
  const rows = useMemo(
    () => data.levelsByTime.map((r, i) => heightProfile(r, elevation, data.surfaceByTime?.[i])),
    [data, elevation],
  );
  const grid = useMemo(() => rows.map((r) => heights.map((h) => atHeight(r, h))), [rows, heights]);
  const contours = useMemo(() => {
    const lines = (key: 'temp' | 'wet' | 'rh', values: number[]) =>
      values.flatMap((value) =>
        extractIsolines(
          grid.map((r) => r.map((l) => l?.[key] ?? NaN)),
          value,
        ).map((line) => ({ ...line, key })),
      );
    return [
      ...lines('temp', [-40, -35, -30, -25, -20, -15, -10, -5, 0, 5, 10, 15, 20, 25, 30, 35]),
      ...lines('wet', [0]),
      ...lines('rh', [90]),
    ];
  }, [grid]);
  const enabled = (s: string) => visible.includes(s);
  const x = (i: number) => 64 + i * 20;
  const y = (h: number) => 340 - ((h - 200) / 7600) * 310;
  const width = x(data.times.length) + 30;
  const surface = data.surfaceByTime ?? [];
  const wet = surface.map((s) => wetBulb(s.temp, s.rh, s.pressure));
  const snow = rows.map((r, i) => snowLine(r, surface[i], elevation));
  const minimum = (values: (number | null)[], lowest = true) =>
    values.reduce<{ value: number; index: number } | null>(
      (best, v, i) =>
        v === null
          ? best
          : !best || (lowest ? v < best.value : v > best.value)
            ? { value: v, index: i }
            : best,
      null,
    );
  const label = (p: { value: number; index: number } | null, unit: string) =>
    p ? `${p.value.toFixed(1)} ${unit} · ${data.times[p.index]} UTC` : '缺测';
  const future = (i: number) =>
    !data.forecastStart ||
    Date.parse(data.times[i].endsWith('Z') ? data.times[i] : data.times[i] + 'Z') >=
      Date.parse(data.forecastStart.endsWith('Z') ? data.forecastStart : data.forecastStart + 'Z');
  const snowMin = minimum(snow.map((v, i) => (future(i) ? v : null))),
    tempMin = minimum(surface.map((s, i) => (future(i) ? s.temp : null))),
    wetMin = minimum(wet.map((v, i) => (future(i) ? v : null))),
    peak = minimum(
      surface.map((s, i) => (future(i) ? s.snowDepth : null)),
      false,
    );
  const depthMax = Math.max(2, ...surface.map((s) => s.snowDepth ?? 0));
  const tMin = Math.min(-5, ...surface.flatMap((s, i) => [s.temp ?? 0, wet[i] ?? 0]));
  const tMax = Math.max(5, ...surface.flatMap((s, i) => [s.temp ?? 0, wet[i] ?? 0]));
  const ty = (t: number) => 600 - ((t - tMin) / (tMax - tMin)) * 100;
  const line = (values: (number | null)[], yy: (v: number) => number) =>
    values
      .map((v, i) => (v === null ? '' : `${i === 0 || values[i - 1] === null ? 'M' : 'L'}${x(i)},${yy(v)}`))
      .join(' ');
  return (
    <section aria-label="冬季时间—高度探高">
      <div className="profile-strip">
        <b>时间—海拔高度 · 未来 7 天（模式覆盖不足时保留缺测）</b>
        <span>海拔 {elevation === null ? '缺测' : `${elevation} m`}</span>
        <span>起报时间：{data.initializationTime ?? '上游未提供，不能用抓取时间代替'}</span>
        <span>抓取 {data.fetchedAt ?? '演练'}</span>
      </div>
      <div className="profile-strip">
        <b>降水期最低估算雪线：{label(snowMin, 'm')}</b>
        <b>2 m 气温最低：{label(tempMin, '℃')}</b>
        <b>2 m 湿球最低：{label(wetMin, '℃')}</b>
      </div>
      <div className="profile-strip">
        {features.map((s) => (
          <label key={s}>
            <input
              type="checkbox"
              checked={enabled(s)}
              onChange={() => setVisible((v) => (v.includes(s) ? v.filter((a) => a !== s) : [...v, s]))}
            />
            {s}
          </label>
        ))}
      </div>
      <p>
        模式剖面，非实测。湿球按液态水心理温度方程近似；雪线取降水期湿球 +0.5℃ 高度，近地湿球 ≤0.5℃
        时取地面。相态/结冰仅为热力潜势，不是业务预警。灰色为缺测，曲线仅层间插值且不外推。最低有效层以上不足覆盖不补资料。
      </p>
      <div style={{ overflowX: 'auto', background: '#f5f7fa', color: '#253444' }}>
        <svg
          width={width}
          height={655}
          style={{ maxWidth: 'none', display: 'block' }}
          aria-label="时间—高度、雪深和近地面温度"
          onMouseLeave={() => setHover(null)}
        >
          <defs>
            <pattern id={id} width={6} height={6} patternUnits="userSpaceOnUse">
              <path d="M-1,6 L6,-1 M4,8 L8,4" stroke="#546578" strokeWidth={0.7} />
            </pattern>
          </defs>
          {[200, 700, 900, 1100, 1600, 2000, 3100, 4300, 5700, 7400].map((h) => (
            <g key={h}>
              <line x1={54} x2={width} y1={y(h)} y2={y(h)} stroke="#ccd1d9" />
              <text x={3} y={y(h) + 4} fontSize={10}>
                {(h / 1000).toFixed(1)} km
              </text>
            </g>
          ))}
          {grid.map((r, i) =>
            r.map((l, j) => {
              const previous = r[j - 1];
              const warm = l && l.temp > 0 && previous && l.temp > previous.temp;
              const cold = l && l.temp < 0 && elevation !== null && l.height - elevation < 1000;
              const ice = l && l.temp >= -18 && l.temp <= -12 && l.rh >= 80;
              const fill = !l
                ? '#c5c9cf'
                : enabled('逆温暖层') && warm
                  ? '#ffdfb5'
                  : enabled('近地冷层') && cold
                    ? '#dedbe9'
                    : 'transparent';
              return (
                <g key={`${i}/${j}`}>
                  <rect x={x(i) - 10} y={y(heights[j]) - 4} width={20} height={8} fill={fill} />
                  {ice && enabled('冰晶增长潜势') && (
                    <rect x={x(i) - 10} y={y(heights[j]) - 4} width={20} height={8} fill={`url(#${id})`} />
                  )}
                </g>
              );
            }),
          )}
          {contours
            .filter((c) =>
              enabled(
                c.key === 'rh'
                  ? '90% RH'
                  : c.key === 'wet'
                    ? '湿球 0℃ 层'
                    : c.value === 0
                      ? '0℃ 层'
                      : c.value < 0
                        ? '负温（℃）'
                        : '正温（℃）',
              ),
            )
            .map((c, i) => (
              <g key={i}>
                <polyline
                  fill="none"
                  points={c.points.map((p) => `${x(p.x)},${y(200 + p.y * 200)}`).join(' ')}
                  stroke={
                    c.key === 'rh'
                      ? '#454545'
                      : c.key === 'wet'
                        ? '#287fc4'
                        : c.value === 0
                          ? '#d42222'
                          : c.value < 0
                            ? '#242424'
                            : '#ad622d'
                  }
                  strokeDasharray={c.key === 'rh' ? '5 4' : c.key === 'wet' ? '7 4' : undefined}
                  strokeWidth={c.value === 0 && c.key !== 'rh' ? 1.8 : 0.8}
                />
                {i % 9 === 0 && c.key === 'temp' && (
                  <text x={x(c.points[0].x)} y={y(200 + c.points[0].y * 200)} fontSize={9}>
                    {c.value}℃
                  </text>
                )}
              </g>
            ))}
          {enabled('估算雪线') && (
            <path
              d={line(snow, (v) => y(v))}
              stroke="#111"
              strokeDasharray="6 4"
              strokeWidth={2}
              fill="none"
            />
          )}
          {data.levelsByTime.map(
            (levels, i) =>
              i % 3 === 0 &&
              levels
                .filter((_, j) => j % 2 === 0)
                .map((l) => {
                  const agl = elevation === null ? null : l.height - elevation;
                  const category =
                    agl !== null && agl < 1500 && l.windSpeed >= 12
                      ? 'low_strong'
                      : agl !== null && agl >= 1500 && agl < 6000 && l.windSpeed >= 20
                        ? 'mid_strong'
                        : 'normal';
                  if (
                    !enabled('风羽') ||
                    (category === 'low_strong' && !enabled('低层强风')) ||
                    (category === 'mid_strong' && !enabled('中层强风')) ||
                    l.height < 200 ||
                    l.height > 7800
                  )
                    return null;
                  return (
                    <WindBarb
                      key={`${i}/${l.pressure}`}
                      x={x(i)}
                      y={y(l.height)}
                      speedMs={l.windSpeed}
                      dirDeg={l.windDir}
                      category={category}
                      scale={0.65}
                    />
                  );
                }),
          )}
          <text x={6} y={375}>
            雪深 cm
          </text>
          <line x1={54} x2={width} y1={465} y2={465} stroke="#ccd1d9" />
          {surface.map((s, i) => {
            const phase = phasePotential(rows[i], s);
            return (
              <g key={i}>
                <rect
                  x={x(i) - 10}
                  y={380}
                  width={20}
                  height={14}
                  fill={
                    phase === null ? (s.precipitation === 0 ? 'transparent' : '#b9bec6') : phases[phase][1]
                  }
                />
                {s.snowDepth === null && <rect x={x(i) - 10} y={405} width={20} height={60} fill="#ccd1d9" />}
              </g>
            );
          })}
          <path
            d={line(
              surface.map((s) => s.snowDepth),
              (v) => 465 - (v / depthMax) * 60,
            )}
            stroke="#176dcc"
            strokeWidth={2}
            fill="none"
          />
          {peak && (
            <text x={x(peak.index)} y={405} fontSize={11}>
              峰值 {peak.value.toFixed(1)} cm · {data.times[peak.index]?.slice(5, 16)}
            </text>
          )}
          <text x={6} y={493}>
            2 m ℃
          </text>
          {surface.map(
            (s, i) =>
              s.temp !== null &&
              s.precipitation !== null &&
              s.temp <= 0 &&
              s.precipitation > 0 && (
                <rect key={i} x={x(i) - 10} y={500} width={20} height={100} fill="#f9d9e1">
                  <title>道路结冰潜势：2 m 气温 ≤0℃ 且有降水，非路面观测</title>
                </rect>
              ),
          )}
          <line x1={54} x2={width} y1={ty(0)} y2={ty(0)} stroke="#2589d8" strokeDasharray="2 3" />
          <text x={4} y={ty(0)}>
            0℃
          </text>
          <text x={4} y={505}>
            {tMax.toFixed(0)}
          </text>
          <text x={4} y={600}>
            {tMin.toFixed(0)}
          </text>
          <path
            d={line(
              surface.map((s) => s.temp),
              ty,
            )}
            stroke="#db781f"
            strokeWidth={2}
            fill="none"
          />
          <path d={line(wet, ty)} stroke="#2578ba" strokeDasharray="6 3" strokeWidth={2} fill="none" />
          {data.times.map((t, i) => (
            <g key={t}>
              {i % 12 === 0 && (
                <text x={x(i) - 10} y={630} fontSize={10}>
                  {t.slice(5, 10)} {t.slice(11, 13)}Z
                </text>
              )}
              <rect
                x={x(i) - 9}
                y={20}
                width={18}
                height={590}
                fill="transparent"
                stroke={i === (hover ?? index) ? '#c74382' : 'none'}
                onMouseEnter={() => setHover(i)}
                onClick={() => select(i)}
                style={{ cursor: 'pointer' }}
              >
                <title>
                  {t} UTC · T {surface[i]?.temp ?? '—'}℃ · Tw {wet[i]?.toFixed(1) ?? '—'}℃ · 雪深{' '}
                  {surface[i]?.snowDepth ?? '—'}cm
                </title>
              </rect>
            </g>
          ))}
        </svg>
      </div>
      <div className="profile-strip">
        {phases.map(([name, color]) => (
          <span key={name}>
            <i style={{ display: 'inline-block', width: 12, height: 12, background: color }} /> {name}潜势
          </span>
        ))}
        <span>
          雪深：模式上游估计（不是积雪实测）；缺测不估填。中层强风 ≥20 m/s（AGL 1.5–6 km）；低层强风 ≥12
          m/s（AGL &lt;1.5 km）。冰晶增长：-18～-12℃ 且 RH≥80%。
        </span>
      </div>
    </section>
  );
}
