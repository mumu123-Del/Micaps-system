import { afterCommit } from '@/lib/afterCommit';
import Profile from '@/modules/profile/Profile';
import React, { useEffect, useMemo, useState } from 'react';
import {
  fetchModelCompare,
  fetchPointForecast,
  fmtPrecip,
  fmtPressure,
  fmtTemp,
  fmtWind,
  type PointForecast,
  type WindyUnits,
} from '../../data/windy';

interface Props {
  lat: number;
  lon: number;
  label: string;
  model: string;
  units: WindyUnits;
  syncHourISO: string;
  isFav: boolean;
  onToggleFav: () => void;
  onClose?: () => void;
  compact?: boolean;
}

type TabId = 'meteogram' | 'sounding' | 'table';

function dirArrow(deg: number): string {
  const arrows = ['↓', '↙', '←', '↖', '↑', '↗', '→', '↘'];
  return arrows[Math.round((((deg + 180) % 360) / 45)) % 8];
}

const COMPARE_COLORS: Record<string, string> = {
  ecmwf_ifs025: '#f87171',
  gfs_seamless: '#38bdf8',
  icon_seamless: '#fbbf24',
};

export const WindyPicker: React.FC<Props> = ({ lat, lon, label, model, units, syncHourISO, isFav, onToggleFav, onClose }) => {
  const [tab, setTab] = useState<TabId>('meteogram');
  const [cmpMetric, setCmpMetric] = useState<'temp' | 'wind' | 'precip'>('temp');
  const [fc, setFc] = useState<PointForecast | null>(null);
  const [compare, setCompare] = useState<Awaited<ReturnType<typeof fetchModelCompare>>>([]);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => afterCommit(() => {
    let active = true;
    setLoading(true);
    setFc(null);
    setHoverIdx(null);
    Promise.all([
      fetchPointForecast(lat, lon, model, 10),
      fetchModelCompare(lat, lon),
    ]).then(([f, c]) => {
      if (!active) return;
      setFc(f);
      setCompare(c);
      setLoading(false);
    });
    return () => { active = false; };
  }), [lat, lon, model]);



  const n = fc?.times.length || 0;

  // Sync cursor: nearest hour to global timeline selection (times are local to point).
  // Runs only when the global timeline or forecast reloads; mouse hover may then override it.
  useEffect(() => afterCommit(() => {
    if (!fc) return;
    let best = 0, bd = Infinity;
    const target = new Date(syncHourISO).getTime();
    fc.times.forEach((t, i) => {
      const diff = Math.abs(new Date(t).getTime() - target);
      if (diff < bd) { bd = diff; best = i; }
    });
    setHoverIdx(best);
  }), [fc, syncHourISO]);

  const chart = useMemo(() => {
    if (!fc || !n) return null;
    const temp = fc.hourly.temperature_2m || [];
    const dew = fc.hourly.dew_point_2m || [];
    const wind = fc.hourly.wind_speed_10m || [];
    const gust = fc.hourly.wind_gusts_10m || [];
    const precip = fc.hourly.precipitation || [];
    const pressure = fc.hourly.pressure_msl || [];
    const cape = fc.hourly.cape || [];
    const cloud = fc.hourly.cloud_cover || [];
    const tMin = Math.min(...temp) - 2;
    const tMax = Math.max(...temp) + 2;
    const wMax = Math.max(20, ...gust, ...wind);
    const pMin = Math.min(...pressure) - 4;
    const pMax = Math.max(...pressure) + 4;
    const prMax = Math.max(2, ...precip);
    return { temp, dew, wind, gust, precip, pressure, cape, cloud, tMin, tMax, wMax, pMin, pMax, prMax };
  }, [fc, n]);

  const W = 720, H = 230, padL = 34, padR = 34, baseY = 196, topY = 26;
  const xAt = (i: number) => padL + (i / Math.max(1, n - 1)) * (W - padL - padR);
  const yTemp = (v: number) => baseY - ((v - chart!.tMin) / Math.max(1, chart!.tMax - chart!.tMin)) * (baseY - topY);
  const yWind = (v: number) => baseY - (v / chart!.wMax) * (baseY - topY) * 0.72 - 8;
  const yPres = (v: number) => baseY - ((v - chart!.pMin) / Math.max(1, chart!.pMax - chart!.pMin)) * (baseY - topY);

  const line = (arr: number[], yFn: (v: number) => number) =>
    arr.map((v, i) => `${xAt(i).toFixed(1)},${yFn(v).toFixed(1)}`).join(' ');



  const hv = hoverIdx !== null && fc && chart ? hoverIdx : null;

  return (
    <div className="windy-picker">
      <div className="windy-picker-head">
        <div style={{ minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <strong style={{ fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{label}</strong>
            <button type="button" className="windy-icon-btn" onClick={onToggleFav} title="收藏地点" style={{ color: isFav ? '#fbbf24' : '#9fb0c0' }}>
              {isFav ? '★' : '☆'}
            </button>
          </div>
          <div className="mono" style={{ fontSize: 11, color: '#8ea2b5' }}>
            {Math.abs(lat).toFixed(2)}°{lat >= 0 ? 'N' : 'S'} {Math.abs(lon).toFixed(2)}°{lon >= 0 ? 'E' : 'W'}
            {fc ? ` · ${fc.timezone}` : ''} · {model.toUpperCase()}
          </div>
        </div>
        {onClose && <button type="button" className="windy-icon-btn" onClick={onClose} title="关闭">✕</button>}
      </div>

      <div className="windy-tabs">
        {([
          ['meteogram', '📈 预报图 Meteogram'],
          ['sounding', '🎈 探空 Sounding'],
          ['table', '🕐 逐时列表'],
        ] as Array<[TabId, string]>).map(([id, lbl]) => (
          <button key={id} type="button" className={`windy-tab ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>{lbl}</button>
        ))}
      </div>

      {loading && <div style={{ padding: 24, textAlign: 'center', color: '#8ea2b5', fontSize: 13 }}>⏳ 正在取回实时预报（Open-Meteo 多模式）…</div>}

      {!loading && !fc && <div style={{ padding: 20, fontSize: 13, color: '#fda4af' }}>该地点预报暂不可用，请重试或移动地图选点。</div>}

      {fc && chart && tab === 'meteogram' && (
        <div>
          <svg
            viewBox={`0 0 ${W} ${H + 22}`}
            style={{ width: '100%', height: 'auto', display: 'block', cursor: 'crosshair' }}
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const svgX = ((e.clientX - rect.left) / rect.width) * W;
              const rel = (svgX - padL) / Math.max(1, W - padL - padR);
              setHoverIdx(Math.max(0, Math.min(n - 1, Math.round(rel * (n - 1)))));
            }}
          >
            {/* grid */}
            {[0.25, 0.5, 0.75, 1].map((f) => (
              <line key={f} x1={padL} y1={baseY - f * (baseY - topY)} x2={W - padR} y2={baseY - f * (baseY - topY)} stroke="#ffffff" strokeOpacity="0.07" />
            ))}
            {/* CAPE fill */}
            <polygon
              fill="rgba(168,85,247,0.14)" stroke="none"
              points={`${padL},${baseY} ${chart.cape.map((v, i) => `${xAt(i)},${baseY - Math.min(1, v / 2500) * 70}`).join(' ')} ${W - padR},${baseY}`}
            />
            {/* cloud cover band */}
            {chart.cloud.map((v, i) => (
              <rect key={`c${i}`} x={xAt(i) - 1.4} y={6} width={2.6} height={Math.max(1, (v / 100) * 12)} fill="#e8f1f8" fillOpacity={v / 130} />
            ))}
            {/* precip bars */}
            {chart.precip.map((v, i) => {
              const h = Math.min(64, Math.sqrt(Math.max(0, v)) * 16);
              return <rect key={`p${i}`} x={xAt(i) - 1.3} y={baseY - h} width={2.5} height={h} fill="#38bdf8" fillOpacity={0.85} />;
            })}
            {/* pressure */}
            <polyline fill="none" stroke="#fbbf24" strokeOpacity="0.55" strokeWidth="1.2" strokeDasharray="4 3" points={line(chart.pressure, yPres)} />
            {/* gust area */}
            <polygon
              fill="rgba(56,189,248,0.16)" stroke="none"
              points={`${chart.gust.map((v, i) => `${xAt(i)},${yWind(v)}`).join(' ')} ${[...chart.wind].reverse().map((v, i) => `${xAt(n - 1 - i)},${yWind(v)}`).join(' ')}`}
            />
            {/* wind + gust lines */}
            <polyline fill="none" stroke="#38bdf8" strokeWidth="1.6" points={line(chart.wind, yWind)} />
            <polyline fill="none" stroke="#7dd3fc" strokeOpacity="0.8" strokeWidth="1" points={line(chart.gust, yWind)} />
            {/* temp + dew */}
            <polyline fill="none" stroke="#f87171" strokeWidth="2.2" points={line(chart.temp, yTemp)} />
            <polyline fill="none" stroke="#4ade80" strokeWidth="1.4" strokeDasharray="5 3" points={line(chart.dew, yTemp)} />
            {/* day separators + labels */}
            {fc.times.map((t, i) => {
              if (!t.endsWith('T00:00') && i !== 0) return null;
              return (
                <g key={`d${i}`}>
                  <line x1={xAt(i)} y1={topY} x2={xAt(i)} y2={baseY} stroke="#ffffff" strokeOpacity="0.1" />
                  <text x={xAt(i) + 3} y={baseY + 16} fontSize="9.5" fill="#8ea2b5">{t.slice(5, 10)}</text>
                </g>
              );
            })}
            {hv !== null && (
              <line x1={xAt(hv)} y1={topY - 6} x2={xAt(hv)} y2={baseY} stroke="#ffffff" strokeOpacity="0.65" strokeDasharray="3 3" />
            )}
            <text x={4} y={topY + 4} fontSize="9.5" fill="#f87171">{fmtTemp(chart.tMax, units)}</text>
            <text x={4} y={baseY} fontSize="9.5" fill="#f87171">{fmtTemp(chart.tMin, units)}</text>
            <text x={W - padR + 4} y={topY + 4} fontSize="9.5" fill="#fbbf24">{Math.round(chart.pMax)}</text>
            <text x={W - padR + 4} y={baseY} fontSize="9.5" fill="#fbbf24">{Math.round(chart.pMin)}</text>
          </svg>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11, color: '#9fb6c9', padding: '2px 2px 8px' }}>
            <span><i style={{ color: '#f87171' }}>●</i> 温度 Temperature</span>
            <span><i style={{ color: '#4ade80' }}>●</i> 露点 Dew</span>
            <span><i style={{ color: '#38bdf8' }}>●</i> 风速 Wind</span>
            <span><i style={{ color: '#7dd3fc' }}>●</i> 阵风 Gust</span>
            <span><i style={{ color: '#38bdf8' }}>▮</i> 降水 Precipitation</span>
            <span><i style={{ color: '#fbbf24' }}>●</i> 气压 Pressure</span>
            <span><i style={{ color: '#c084fc' }}>▮</i> CAPE</span>
            <span><i style={{}}>▮</i> 云量(顶条) Cloud</span>
          </div>

          {hv !== null && fc.hourly.temperature_2m && (
            <div className="windy-hover-grid">
              <div><span>时间</span><b>{fc.times[hv].replace('T', ' ')}</b></div>
              <div><span>温度</span><b style={{ color: '#f87171' }}>{fmtTemp(chart.temp[hv], units)}</b></div>
              <div><span>露点</span><b style={{ color: '#4ade80' }}>{fmtTemp(chart.dew[hv], units)}</b></div>
              <div><span>风</span><b>{dirArrow(fc.hourly.wind_direction_10m?.[hv] ?? 0)} {fmtWind(chart.wind[hv], units)}</b></div>
              <div><span>阵风</span><b>{fmtWind(chart.gust[hv], units)}</b></div>
              <div><span>降水</span><b>{fmtPrecip(chart.precip[hv], units)}</b></div>
              <div><span>气压</span><b>{fmtPressure(chart.pressure[hv], units)}</b></div>
              <div><span>云量</span><b>{Math.round(chart.cloud[hv] ?? 0)}%</b></div>
              <div><span>CAPE</span><b style={{ color: '#c084fc' }}>{Math.round(chart.cape[hv] ?? 0)} J/kg</b></div>
              <div><span>湿度</span><b>{Math.round(fc.hourly.relative_humidity_2m?.[hv] ?? 0)}%</b></div>
            </div>
          )}

          {/* Model comparison chart + table */}
          <div style={{ marginTop: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginBottom: 6 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#cfe3f5' }}>多模式对比曲线（ECMWF / GFS / ICON · 未来5天）</span>
              <div style={{ display: 'flex', gap: 4 }}>
                {([['temp', '温度'], ['wind', '风速'], ['precip', '降水']] as const).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={`windy-tab ${cmpMetric === k ? 'on' : ''}`}
                    style={{ padding: '2px 8px', fontSize: 10.5 }}
                    onClick={() => setCmpMetric(k)}
                  >{lbl}</button>
                ))}
              </div>
            </div>
            {compare.some((c) => c[cmpMetric].length > 0) && (() => {
              const allVals = compare.flatMap((c) => c[cmpMetric]);
              const lo = cmpMetric === 'temp' ? Math.min(...allVals) - 1 : 0;
              const hi = Math.max(lo + 2, ...allVals) + (cmpMetric === 'temp' ? 1 : 1);
              const maxLen = Math.max(...compare.map((c) => c[cmpMetric].length));
              return (
                <svg viewBox="0 0 680 96" style={{ width: '100%', height: 92, background: 'rgba(255,255,255,0.03)', borderRadius: 8, marginBottom: 6 }}>
                  <line x1="30" y1="80" x2="670" y2="80" stroke="#fff" strokeOpacity="0.12" />
                  <line x1="30" y1="14" x2="670" y2="14" stroke="#fff" strokeOpacity="0.06" strokeDasharray="3 3" />
                  {compare.map((c) => {
                    const arr = c[cmpMetric];
                    if (!arr.length) return null;
                    const pts = arr.map((v, i) => `${(30 + (i / Math.max(1, maxLen - 1)) * 640).toFixed(1)},${(80 - ((v - lo) / Math.max(1e-6, hi - lo)) * 64).toFixed(1)}`).join(' ');
                    return <polyline key={c.model} fill="none" stroke={COMPARE_COLORS[c.model] || '#fff'} strokeWidth={c.model === model ? 2.4 : 1.4} strokeOpacity={c.model === model ? 1 : 0.72} points={pts} />;
                  })}
                  <text x="4" y="18" fontSize="8.5" fill="#9fb6c9">{cmpMetric === 'temp' ? fmtTemp(hi, units) : cmpMetric === 'wind' ? Math.round(hi) : hi.toFixed(1)}</text>
                  <text x="4" y="82" fontSize="8.5" fill="#9fb6c9">{cmpMetric === 'temp' ? fmtTemp(lo, units) : '0'}</text>
                  <text x="30" y="92" fontSize="8" fill="#71869a">0h</text>
                  <text x="342" y="92" fontSize="8" fill="#71869a">+60h</text>
                  <text x="646" y="92" fontSize="8" fill="#71869a">+120h</text>
                </svg>
              );
            })()}
            <div style={{ display: 'flex', gap: 12, fontSize: 10.5, marginBottom: 6 }}>
              {compare.map((c) => (
                <span key={c.model}><i style={{ color: COMPARE_COLORS[c.model] }}>●</i> {c.label}</span>
              ))}
            </div>
            <div className="windy-compare">
              {[24, 48, 72, 119].map((h) => (
                <div key={h} className="windy-compare-row">
                  <span className="windy-compare-when">+{h === 119 ? 120 : h}h</span>
                  {compare.map((c) => (
                    <span key={c.model} className={c.model === model ? 'windy-compare-cell on' : 'windy-compare-cell'}>
                      <b>{c.label}</b>
                      {c.temp[h] !== undefined ? ` ${fmtTemp(c.temp[h], units)} · ${fmtWind(c.wind[h], units)} · ${fmtPrecip(c.precip[h] || 0, units)}` : ' —'}
                    </span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'sounding' && <Profile lat={lat} lon={lon} model={model} valid={syncHourISO} section/>}

      {tab === 'table' && fc && chart && (
        <div style={{ overflowY: 'auto', maxHeight: 380 }}>
          <table className="windy-table">
            <thead><tr><th>时间 (当地)</th><th>温度</th><th>露点</th><th>风 / 阵风</th><th>降水</th><th>气压</th><th>云</th><th>CAPE</th></tr></thead>
            <tbody>
              {fc.times.map((t, i) => i % 3 === 0 && (
                <tr key={t} onMouseEnter={() => setHoverIdx(i)} style={hv === i ? { background: 'rgba(56,189,248,0.14)' } : undefined}>
                  <td>{t.replace('T', ' ').slice(5)}</td>
                  <td style={{ color: '#f87171' }}>{fmtTemp(chart.temp[i], units)}</td>
                  <td style={{ color: '#4ade80' }}>{fmtTemp(chart.dew[i], units)}</td>
                  <td>{dirArrow(fc.hourly.wind_direction_10m?.[i] ?? 0)} {fmtWind(chart.wind[i], units)} / {fmtWind(chart.gust[i], units)}</td>
                  <td>{fmtPrecip(chart.precip[i], units)}</td>
                  <td>{Math.round(chart.pressure[i])}</td>
                  <td>{Math.round(chart.cloud[i] ?? 0)}%</td>
                  <td>{Math.round(chart.cape[i] ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ fontSize: 10.5, color: '#71869a', padding: '8px 2px' }}>每 3 小时一行 · 数据源 Open-Meteo（{fc.timezone}）· 悬停行同步预报图高亮</div>
        </div>
      )}
    </div>
  );
};
