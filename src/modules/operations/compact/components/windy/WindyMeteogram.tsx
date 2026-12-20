import { afterCommit } from '@/lib/afterCommit';
import React, { useEffect, useState } from 'react';
import {
  WINDY_MODELS,
  cardinalDir,
  fmtPress,
  fmtRain,
  fmtTemp,
  fmtWind,
  windVal,
  wmoIcon,
  type WindyModelId,
  type WindyUnits,
} from './windyConfig';
import {
  fetchMultiModelCompare,
  fetchPointForecast,
  type MultiModelData,
  type PointForecast,
} from './windyData';

export type MeteogramTab = 'basic' | 'airgram' | 'compare' | 'sounding' | 'waves' | 'aqi';

interface Props {
  lat: number;
  lon: number;
  label: string;
  model: WindyModelId;
  units: WindyUnits;
  activeStepTime?: string;
  onClose: () => void;
  onSelectFavorite: () => void;
  isFavorite: boolean;
}

function speedCellBg(kmh: number): string {
  if (kmh >= 120) return 'rgba(155, 42, 185, 0.78)';
  if (kmh >= 90) return 'rgba(195, 35, 65, 0.72)';
  if (kmh >= 65) return 'rgba(230, 110, 28, 0.68)';
  if (kmh >= 40) return 'rgba(210, 180, 35, 0.56)';
  if (kmh >= 22) return 'rgba(72, 155, 115, 0.55)';
  return 'rgba(58, 98, 155, 0.45)';
}

/** Meteorological wind barb SVG element */
function WindBarb({ x, y, spdKmh, dirDeg }: { x: number; y: number; spdKmh: number; dirDeg: number }) {
  const kt = Math.round(spdKmh * 0.539957);
  const staff = 24;
  const barbs: React.ReactNode[] = [];
  let rem = kt;
  let pos = staff;
  let key = 0;
  while (rem >= 48 && pos > 6) {
    barbs.push(<polygon key={key++} points={`0,${-pos} 9,${-pos + 3} 0,${-pos + 6}`} fill="#e2e8f0" />);
    rem -= 50; pos -= 7;
  }
  while (rem >= 8 && pos > 4) {
    barbs.push(<line key={key++} x1={0} y1={-pos} x2={9} y2={-pos - 3} stroke="#e2e8f0" strokeWidth={1.3} />);
    rem -= 10; pos -= 4;
  }
  if (rem >= 3 && pos > 2) {
    barbs.push(<line key={key++} x1={0} y1={-pos} x2={5} y2={-pos - 1.8} stroke="#e2e8f0" strokeWidth={1.3} />);
  }
  return (
    <g transform={`translate(${x},${y}) rotate(${dirDeg})`}>
      <line x1={0} y1={0} x2={0} y2={-staff} stroke="#e2e8f0" strokeWidth={1.2} />
      <circle cx={0} cy={0} r={2} fill="#e2e8f0" />
      {barbs}
    </g>
  );
}

export const WindyMeteogram: React.FC<Props> = ({
  lat,
  lon,
  label,
  model,
  units,
  activeStepTime,
  onClose,
  onSelectFavorite,
  isFavorite,
}) => {
  const [tab, setTab] = useState<MeteogramTab>('basic');
  const [pf, setPf] = useState<PointForecast | null>(null);
  const [compare, setCompare] = useState<MultiModelData | null>(null);
  const [loading, setLoading] = useState(true);
  const [cmpLoading, setCmpLoading] = useState(false);
  const [soundingHour, setSoundingHour] = useState(0);

  useEffect(() => afterCommit(() => {
    let active = true;
    setLoading(true);
    fetchPointForecast(lat, lon, model)
      .then((d) => {
        if (active) {
          setPf(d);
          setLoading(false);
        }
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }), [lat, lon, model]);

  useEffect(() => afterCommit(() => {
    if (tab !== 'compare') return;
    let active = true;
    setCmpLoading(true);
    fetchMultiModelCompare(lat, lon)
      .then((d) => {
        if (active) {
          setCompare(d);
          setCmpLoading(false);
        }
      })
      .catch(() => {
        if (active) setCmpLoading(false);
      });
    return () => { active = false; };
  }), [tab, lat, lon]);

  // Sync sounding hour to timeline when activeStepTime changes
  useEffect(() => afterCommit(() => {
    if (!pf || !activeStepTime) return;
    const idx = pf.times.findIndex((t) => t.slice(0, 13) === activeStepTime.slice(0, 13));
    if (idx >= 0) setSoundingHour(idx);
  }), [activeStepTime, pf]);

  // 3-hourly columns for Basic/Airgram/Waves/AQI (40 columns = 5 days)
  const stride = 3;
  const cols = pf ? pf.times.map((_, i) => i).filter((i) => i % stride === 0).slice(0, 36) : [];

  return (
    <div className="wd-meteo-drawer">
      <div className="wd-meteo-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 14, color: '#fff' }}>📍 {label}</strong>
          <span className="mono" style={{ fontSize: 11, color: 'rgba(226,234,242,0.68)' }}>
            {Math.abs(lat).toFixed(3)}°{lat >= 0 ? 'N' : 'S'}, {Math.abs(lon).toFixed(3)}°{lon >= 0 ? 'E' : 'W'}
          </span>
          <button className={`wd-chip ${isFavorite ? 'active' : ''}`} onClick={onSelectFavorite}>
            {isFavorite ? '★ Saved' : '☆ Favorite'}
          </button>
        </div>

        <div className="wd-meteo-tabs">
          {([
            ['basic', 'Meteogram'],
            ['airgram', 'Airgram'],
            ['compare', 'Compare Models'],
            ['sounding', 'Sounding (Skew-T)'],
            ['waves', 'Waves'],
            ['aqi', 'Air Quality'],
          ] as const).map(([id, lbl]) => (
            <button
              key={id}
              className={`wd-meteo-tab ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              {lbl}
            </button>
          ))}
          <button className="wd-meteo-tab" onClick={onClose} style={{ marginLeft: 8, color: '#ffb74d' }}>
            ✕
          </button>
        </div>
      </div>

      <div className="wd-meteo-body">
        {loading && <div style={{ color: '#ffb74d', fontSize: 13 }}>Loading 5-day high-resolution forecast &amp; upper-air sounding…</div>}

        {!loading && !pf && <div style={{ color: '#ff6b6b', fontSize: 13 }}>Failed to load point forecast for this location.</div>}

        {/* BASIC METEOGRAM */}
        {!loading && pf && tab === 'basic' && (
          <div style={{ overflowX: 'auto' }}>
            {/* Temp & Rain SVG */}
            <svg viewBox={`0 0 ${Math.max(820, cols.length * 36)} 115`} style={{ width: Math.max(820, cols.length * 36), height: 110, display: 'block', marginBottom: 6 }}>
              {(() => {
                const W = Math.max(820, cols.length * 36);
                const temps = cols.map((i) => pf.temp[i] ?? 0);
                const rains = cols.map((i) => pf.rain[i] ?? 0);
                const tMin = Math.min(...temps) - 2;
                const tMax = Math.max(...temps) + 2;
                const tSpan = Math.max(1, tMax - tMin);
                const rMax = Math.max(3, ...rains);
                const dx = W / Math.max(1, cols.length);
                const pts = cols.map((i, idx) => `${idx * dx + dx / 2},${82 - ((pf.temp[i] - tMin) / tSpan) * 62}`).join(' ');
                return (
                  <>
                    {/* Rain bars */}
                    {cols.map((i, idx) => {
                      const r = pf.rain[i] || 0;
                      const h = (r / rMax) * 44;
                      return (
                        <g key={i}>
                          {r > 0.05 && <rect x={idx * dx + 5} y={96 - h} width={dx - 10} height={h} fill="#38bdf8" fillOpacity={0.62} rx={2} />}
                          {r >= 0.2 && <text x={idx * dx + dx / 2} y={93 - h} fontSize="8" fill="#7dd3fc" textAnchor="middle">{r.toFixed(1)}</text>}
                        </g>
                      );
                    })}
                    {/* Temp curve */}
                    <polyline fill="none" stroke="#ff9800" strokeWidth={2.3} points={pts} />
                    {cols.map((i, idx) => {
                      const x = idx * dx + dx / 2;
                      const y = 82 - ((pf.temp[i] - tMin) / tSpan) * 62;
                      return (
                        <g key={`t-${i}`}>
                          <circle cx={x} cy={y} r={2.8} fill="#ffb74d" />
                          {idx % 2 === 0 && (
                            <text x={x} y={y - 7} fontSize="9.5" fill="#fff" textAnchor="middle" fontFamily="JetBrains Mono">
                              {fmtTemp(pf.temp[i], units.temp).replace(/°[CF]/, '°')}
                            </text>
                          )}
                        </g>
                      );
                    })}
                    {/* Pressure baseline */}
                    <text x={4} y={12} fontSize="9" fill="#9fb0c0" fontFamily="JetBrains Mono">Temp ({units.temp === 'F' ? '°F' : '°C'}) · Rain ({units.rain})</text>
                  </>
                );
              })()}
            </svg>

            {/* Detailed Meteogram Table */}
            <table className="wd-airgram-table">
              <thead>
                <tr>
                  <th style={{ minWidth: 82, textAlign: 'left' }}>UTC</th>
                  {cols.map((i) => {
                    const t = pf.times[i];
                    const hr = t.slice(11, 13);
                    const isMid = hr === '00';
                    return (
                      <th key={i} style={{ background: isMid ? 'rgba(255,152,0,0.2)' : undefined, color: isMid ? '#ffb74d' : undefined }}>
                        {isMid ? t.slice(5, 10) : `${hr}h`}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0' }}>Sky</td>
                  {cols.map((i) => <td key={i} style={{ fontSize: 15 }}>{wmoIcon(pf.weatherCode[i])}</td>)}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0' }}>Temp</td>
                  {cols.map((i) => <td key={i} style={{ color: '#ffb74d', fontWeight: 700 }}>{fmtTemp(pf.temp[i], units.temp).replace(/[CF]$/, '')}</td>)}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0' }}>Rain</td>
                  {cols.map((i) => {
                    const r = pf.rain[i] || 0;
                    return <td key={i} style={{ color: r > 0 ? '#38bdf8' : 'rgba(255,255,255,0.28)' }}>{r > 0 ? fmtRain(r, units.rain).replace(/ (mm|in)/, '') : '·'}</td>;
                  })}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0' }}>Wind ({units.wind})</td>
                  {cols.map((i) => (
                    <td key={i} style={{ background: speedCellBg(pf.wind[i] || 0), color: '#fff', fontWeight: 700 }}>
                      {windVal(pf.wind[i] || 0, units.wind)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0' }}>Gusts</td>
                  {cols.map((i) => <td key={i} style={{ color: (pf.gust[i] || 0) >= 55 ? '#ff5252' : '#d0dbe5' }}>{windVal(pf.gust[i] || 0, units.wind)}</td>)}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0' }}>Dir</td>
                  {cols.map((i) => (
                    <td key={i} title={`${Math.round(pf.windDir[i] || 0)}° ${cardinalDir(pf.windDir[i] || 0)}`}>
                      <span style={{ display: 'inline-block', transform: `rotate(${(pf.windDir[i] || 0) + 180}deg)` }}>↑</span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0' }}>Press</td>
                  {cols.map((i) => <td key={i} style={{ color: '#9fb0c0' }}>{fmtPress(pf.pressure[i], units.pressure).replace(/ (hPa|inHg)/, '')}</td>)}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0' }}>CAPE</td>
                  {cols.map((i) => {
                    const c = Math.round(pf.cape[i] || 0);
                    return <td key={i} style={{ color: c >= 1000 ? '#ff5252' : c >= 300 ? '#ffb74d' : 'rgba(255,255,255,0.35)' }}>{c > 0 ? c : '·'}</td>;
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* AIRGRAM (Vertical Wind/Temp Cross-Section) */}
        {!loading && pf && tab === 'airgram' && (
          <div style={{ overflowX: 'auto' }}>
            <table className="wd-airgram-table">
              <thead>
                <tr>
                  <th style={{ minWidth: 88, textAlign: 'left' }}>Level / Alt</th>
                  {cols.slice(0, 28).map((i) => (
                    <th key={i}>{pf.times[i].slice(8, 10)}d {pf.times[i].slice(11, 13)}Z</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[...pf.levels].reverse().map((lv) => (
                  <tr key={lv.hPa}>
                    <td style={{ textAlign: 'left', color: '#fff', fontWeight: 700 }}>{lv.label}</td>
                    {cols.slice(0, 28).map((i) => {
                      const sp = lv.wind[i] ?? 0;
                      const dr = lv.windDir[i] ?? 0;
                      const tp = lv.temp[i] ?? 0;
                      return (
                        <td key={i} style={{ background: speedCellBg(sp), color: '#fff', lineHeight: 1.25 }}>
                          <div>
                            <span style={{ display: 'inline-block', transform: `rotate(${dr + 180}deg)`, marginRight: 2 }}>↑</span>
                            <b>{windVal(sp, units.wind)}</b>
                          </div>
                          <div style={{ fontSize: 9, opacity: 0.85 }}>{Math.round(tp)}°</div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
                <tr>
                  <td style={{ textAlign: 'left', color: '#ffb74d', fontWeight: 700 }}>Surface</td>
                  {cols.slice(0, 28).map((i) => (
                    <td key={i} style={{ background: speedCellBg(pf.wind[i] || 0), color: '#fff', lineHeight: 1.25 }}>
                      <div>
                        <span style={{ display: 'inline-block', transform: `rotate(${(pf.windDir[i] || 0) + 180}deg)`, marginRight: 2 }}>↑</span>
                        <b>{windVal(pf.wind[i] || 0, units.wind)}</b>
                      </div>
                      <div style={{ fontSize: 9, opacity: 0.85 }}>{Math.round(pf.temp[i] || 0)}°</div>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* COMPARE MODELS */}
        {tab === 'compare' && (
          <div>
            {cmpLoading && <div style={{ color: '#ffb74d', fontSize: 13 }}>Fetching ECMWF, GFS, ICON, JMA, GEM simultaneously…</div>}
            {!cmpLoading && compare && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 14 }}>
                {([
                  { key: 'temp', title: `Temperature Comparison (${units.temp === 'F' ? '°F' : '°C'})`, conv: (v: number) => units.temp === 'F' ? (v * 9) / 5 + 32 : v },
                  { key: 'wind', title: `Wind Speed Comparison (${units.wind})`, conv: (v: number) => windVal(v, units.wind) },
                  { key: 'rain', title: `Precipitation Comparison (${units.rain})`, conv: (v: number) => units.rain === 'in' ? v / 25.4 : v },
                ] as const).map((metric) => {
                  const seriesList = WINDY_MODELS.filter((m) => m.id !== 'best_match' && compare.models[m.id]?.[metric.key]?.some((x) => typeof x === 'number')).map((m) => ({
                    ...m,
                    vals: compare.models[m.id][metric.key].map((v) => typeof v === 'number' ? metric.conv(v) : NaN),
                  }));
                  const flat = seriesList.flatMap((s) => s.vals.filter((x) => !Number.isNaN(x)));
                  const lo = flat.length ? Math.min(...flat) : 0;
                  const hi = flat.length ? Math.max(...flat) : 10;
                  const span = Math.max(1, hi - lo);
                  return (
                    <div key={metric.key} style={{ background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 10, padding: 12 }}>
                      <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 6 }}>{metric.title}</div>
                      <svg viewBox="0 0 420 120" style={{ width: '100%', height: 120 }}>
                        {[0, 0.5, 1].map((f) => (
                          <g key={f}>
                            <line x1={32} y1={104 - f * 88} x2={414} y2={104 - f * 88} stroke="rgba(255,255,255,0.1)" />
                            <text x={2} y={107 - f * 88} fontSize="8" fill="#9fb0c0">{(lo + f * span).toFixed(0)}</text>
                          </g>
                        ))}
                        {seriesList.map((s) => {
                          const pts = s.vals
                            .map((v, idx) => Number.isNaN(v) ? null : `${32 + (idx / Math.max(1, s.vals.length - 1)) * 380},${104 - ((v - lo) / span) * 88}`)
                            .filter(Boolean)
                            .join(' ');
                          return <polyline key={s.id} fill="none" stroke={s.color} strokeWidth={2} points={pts} strokeOpacity={0.92} />;
                        })}
                      </svg>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11, marginTop: 4 }}>
                        {seriesList.map((s) => (
                          <span key={s.id} style={{ color: s.color, fontWeight: 700 }}>● {s.label}</span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* SOUNDING (Skew-T / Upper-Air Profile) */}
        {!loading && pf && tab === 'sounding' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(320px, 1.3fr) minmax(240px, 0.9fr)', gap: 16, alignItems: 'start' }}>
            <div style={{ background: '#050b12', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 10, padding: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, fontSize: 12 }}>
                <strong>Vertical Sounding (Skew-T Log-P)</strong>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <input type="range" min={0} max={Math.max(0, pf.times.length - 1)} value={soundingHour} onChange={(e) => setSoundingHour(Number(e.target.value))} style={{ width: 130 }} />
                  <span className="mono" style={{ color: '#ffb74d', fontSize: 11 }}>{pf.times[soundingHour]?.replace('T', ' ')}Z</span>
                </div>
              </div>
              <svg viewBox="0 0 500 290" style={{ width: '100%', height: 265 }}>
                {/* Pressure horizontal lines (log-P 1000 -> 200 hPa) */}
                {(() => {
                  const pToY = (p: number) => 260 - ((Math.log(1000) - Math.log(p)) / (Math.log(1000) - Math.log(200))) * 238;
                  const tToX = (t: number, p: number) => 55 + ((t + 65) / 105) * 355 + (1 - (p - 200) / 800) * 58;
                  // 0°C skewed freezing line
                  const tPts = pf.levels.map((lv) => {
                    const t = lv.temp[soundingHour] ?? NaN;
                    return Number.isNaN(t) ? null : `${tToX(t, lv.hPa)},${pToY(lv.hPa)}`;
                  }).filter(Boolean).join(' ');
                  const dPts = pf.levels.map((lv) => {
                    const td = lv.dewpoint[soundingHour] ?? NaN;
                    return Number.isNaN(td) ? null : `${tToX(td, lv.hPa)},${pToY(lv.hPa)}`;
                  }).filter(Boolean).join(' ');
                  return (
                    <>
                      {/* Skewed isotherms */}
                      {[-60, -40, -20, 0, 20, 40].map((tv) => (
                        <g key={tv}>
                          <line
                            x1={tToX(tv, 1000)} y1={pToY(1000)}
                            x2={tToX(tv, 200)} y2={pToY(200)}
                            stroke={tv === 0 ? '#38bdf8' : 'rgba(255,255,255,0.1)'}
                            strokeDasharray={tv === 0 ? '4 4' : undefined}
                            strokeWidth={tv === 0 ? 1.4 : 0.8}
                          />
                          <text x={Math.max(40, Math.min(410, tToX(tv, 1000)))} y={276} fontSize="9" fill={tv === 0 ? '#38bdf8' : '#8fa3b8'} textAnchor="middle">{tv}°C</text>
                        </g>
                      ))}
                      {pf.levels.map((lv) => {
                        const y = pToY(lv.hPa);
                        const rh = lv.rh[soundingHour] ?? 0;
                        return (
                          <g key={lv.hPa}>
                            {rh >= 85 && <rect x={44} y={y - 7} width={372} height={14} fill="rgba(180,220,255,0.12)" />}
                            <line x1={44} y1={y} x2={416} y2={y} stroke="rgba(255,255,255,0.12)" />
                            <text x={40} y={y + 3} fontSize="8.5" fill="#9fb0c0" textAnchor="end" fontFamily="JetBrains Mono">{lv.hPa}</text>
                            <WindBarb x={456} y={y} spdKmh={lv.wind[soundingHour] ?? 0} dirDeg={lv.windDir[soundingHour] ?? 0} />
                          </g>
                        );
                      })}
                      <polyline fill="none" stroke="#ff5252" strokeWidth={2.5} points={tPts} />
                      <polyline fill="none" stroke="#4adb8e" strokeWidth={2.2} points={dPts} />
                    </>
                  );
                })()}
              </svg>
            </div>

            <div style={{ fontSize: 12 }}>
              <table className="wd-airgram-table" style={{ minWidth: 0 }}>
                <thead>
                  <tr><th>hPa</th><th>Height</th><th>T</th><th>Td</th><th>RH</th><th>Wind</th></tr>
                </thead>
                <tbody>
                  {[...pf.levels].reverse().map((lv) => (
                    <tr key={lv.hPa}>
                      <td><b>{lv.hPa}</b></td>
                      <td>{Math.round(lv.height[soundingHour] ?? 0)}m</td>
                      <td style={{ color: '#ff7b7b' }}>{(lv.temp[soundingHour] ?? 0).toFixed(1)}°</td>
                      <td style={{ color: '#6fd59a' }}>{(lv.dewpoint[soundingHour] ?? 0).toFixed(1)}°</td>
                      <td style={{ color: (lv.rh[soundingHour] ?? 0) >= 85 ? '#7dd3fc' : undefined }}>{Math.round(lv.rh[soundingHour] ?? 0)}%</td>
                      <td>{fmtWind(lv.wind[soundingHour] ?? 0, units.wind)} {cardinalDir(lv.windDir[soundingHour] ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p style={{ color: '#9fb0c0', fontSize: 11, marginTop: 8 }}>
                Red = Temperature · Green = Dewpoint · Shaded blue = Cloud layer (RH≥85%) · Dashed cyan = 0°C freezing line. Right column shows meteorological wind barbs.
              </p>
            </div>
          </div>
        )}

        {/* WAVES / MARINE */}
        {!loading && pf && tab === 'waves' && (
          pf.marine ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="wd-airgram-table">
                <thead>
                  <tr>
                    <th style={{ minWidth: 86, textAlign: 'left' }}>UTC</th>
                    {cols.map((i) => <th key={i}>{pf.times[i].slice(8, 10)}d {pf.times[i].slice(11, 13)}h</th>)}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ textAlign: 'left', color: '#9fb0c0' }}>Waves (m)</td>
                    {cols.map((i) => {
                      const wh = pf.marine!.waveHeight[i];
                      return <td key={i} style={{ background: wh !== null && wh > 3 ? 'rgba(220,50,70,0.6)' : wh > 1.5 ? 'rgba(40,180,170,0.55)' : undefined, fontWeight: 700 }}>{wh !== null ? wh.toFixed(1) : '—'}</td>;
                    })}
                  </tr>
                  <tr>
                    <td style={{ textAlign: 'left', color: '#9fb0c0' }}>Swell (m)</td>
                    {cols.map((i) => <td key={i}>{pf.marine!.swellHeight[i] !== null ? pf.marine!.swellHeight[i].toFixed(1) : '—'}</td>)}
                  </tr>
                  <tr>
                    <td style={{ textAlign: 'left', color: '#9fb0c0' }}>Period (s)</td>
                    {cols.map((i) => <td key={i}>{pf.marine!.wavePeriod[i] !== null ? pf.marine!.wavePeriod[i].toFixed(1) : '—'}</td>)}
                  </tr>
                  <tr>
                    <td style={{ textAlign: 'left', color: '#9fb0c0' }}>Dir</td>
                    {cols.map((i) => (
                      <td key={i}>
                        {pf.marine!.waveDir[i] !== null ? <span style={{ display: 'inline-block', transform: `rotate(${pf.marine!.waveDir[i] + 180}deg)` }}>↑</span> : '—'}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: '#9fb0c0' }}>No marine wave data available here (try clicking over an ocean or coastal area).</div>
          )
        )}

        {/* AIR QUALITY */}
        {!loading && pf && tab === 'aqi' && (
          pf.aqi ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="wd-airgram-table">
                <thead>
                  <tr>
                    <th style={{ minWidth: 86, textAlign: 'left' }}>UTC</th>
                    {cols.map((i) => <th key={i}>{pf.times[i].slice(8, 10)}d {pf.times[i].slice(11, 13)}h</th>)}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ textAlign: 'left', color: '#9fb0c0' }}>US AQI</td>
                    {cols.map((i) => {
                      const v = Math.round(pf.aqi!.usAqi[i] ?? 0);
                      const bg = v > 150 ? 'rgba(205,35,80,0.65)' : v > 100 ? 'rgba(235,108,32,0.55)' : v > 50 ? 'rgba(235,195,35,0.4)' : 'rgba(35,190,115,0.45)';
                      return <td key={i} style={{ background: bg, fontWeight: 700 }}>{v}</td>;
                    })}
                  </tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}>PM2.5</td>{cols.map((i) => <td key={i}>{(pf.aqi!.pm25[i] ?? 0).toFixed(1)}</td>)}</tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}>PM10</td>{cols.map((i) => <td key={i}>{(pf.aqi!.pm10[i] ?? 0).toFixed(1)}</td>)}</tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}>O₃</td>{cols.map((i) => <td key={i}>{Math.round(pf.aqi!.ozone[i] ?? 0)}</td>)}</tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}>NO₂</td>{cols.map((i) => <td key={i}>{Math.round(pf.aqi!.no2[i] ?? 0)}</td>)}</tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}>SO₂</td>{cols.map((i) => <td key={i}>{Math.round(pf.aqi!.so2[i] ?? 0)}</td>)}</tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}>CO</td>{cols.map((i) => <td key={i}>{Math.round(pf.aqi!.co[i] ?? 0)}</td>)}</tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: '#9fb0c0' }}>Air quality forecast unavailable for this point.</div>
          )
        )}
      </div>
    </div>
  );
};
