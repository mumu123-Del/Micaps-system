
import { afterCommit } from '@/lib/afterCommit';
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useEffect, useState } from 'react';
import {
  WINDY_MODELS,
  cardinalDir,
  fmtAlt,
  fmtPress,
  fmtRain,
  fmtTemp,
  fmtWind,
  moonPhaseEmoji,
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

import Profile from '@/modules/profile/Profile';
export type MeteogramTab = 'basic' | 'meteogram' | 'airgram' | 'compare' | 'sounding' | 'waves' | 'aqi';

interface Props {
  lat: number;
  lon: number;
  label: string;
  model: WindyModelId;
  units: WindyUnits;
  activeStepTime?: string;
  initialTab?: MeteogramTab;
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

function WindBarb({ x, y, spdKmh, dirDeg }: { x: number; y: number; spdKmh: number; dirDeg: number }) {
  const kt = Math.round(spdKmh * 0.539957);
  const staff = 22;
  const barbs: React.ReactNode[] = [];
  let rem = kt;
  let pos = staff;
  let key = 0;
  while (rem >= 48 && pos > 6) {
    barbs.push(<polygon key={key++} points={`0,${-pos} 8.5,${-pos + 3} 0,${-pos + 6}`} fill="#e2e8f0" />);
    rem -= 50; pos -= 7;
  }
  while (rem >= 8 && pos > 4) {
    barbs.push(<line key={key++} x1={0} y1={-pos} x2={8.5} y2={-pos - 3} stroke="#e2e8f0" strokeWidth={1.25} />);
    rem -= 10; pos -= 4;
  }
  if (rem >= 3 && pos > 2) {
    barbs.push(<line key={key++} x1={0} y1={-pos} x2={4.5} y2={-pos - 1.7} stroke="#e2e8f0" strokeWidth={1.25} />);
  }
  return (
    <g transform={`translate(${x},${y}) rotate(${dirDeg})`}>
      <line x1={0} y1={0} x2={0} y2={-staff} stroke="#e2e8f0" strokeWidth={1.15} />
      <circle cx={0} cy={0} r={1.8} fill="#e2e8f0" />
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
  initialTab = 'basic',
  onClose,
  onSelectFavorite,
  isFavorite,
}) => {
  const [tab, setTab] = useState<MeteogramTab>(initialTab);
  const [stepH, setStepH] = useState<1 | 3>(3);
  const [pf, setPf] = useState<PointForecast | null>(null);
  const [compare, setCompare] = useState<MultiModelData | null>(null);
  const [loading, setLoading] = useState(true);
  const [cmpLoading, setCmpLoading] = useState(false);

  useEffect(() => afterCommit(() => { setTab(initialTab); }), [initialTab]);

  useEffect(() => afterCommit(() => {
    let active = true;
    setLoading(true);
    fetchPointForecast(lat, lon, model)
      .then((d) => { if (active) { setPf(d); setLoading(false); } })
      .catch(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }), [lat, lon, model]);

  useEffect(() => afterCommit(() => {
    if (tab !== 'compare') return;
    let active = true;
    setCmpLoading(true);
    fetchMultiModelCompare(lat, lon)
      .then((d) => { if (active) { setCompare(d); setCmpLoading(false); } })
      .catch(() => { if (active) setCmpLoading(false); });
    return () => { active = false; };
  }), [tab, lat, lon]);


  const cols = pf
    ? pf.times.map((_, i) => i).filter((i) => i % stepH === 0).slice(0, stepH === 1 ? 96 : 80)
    : [];

  const todaySr = pf?.daily?.sunrise?.[0]?.slice(11, 16);
  const todaySs = pf?.daily?.sunset?.[0]?.slice(11, 16);
  const todayDl = pf?.daily?.daylight?.[0] ? `${(pf.daily.daylight[0] / 3600).toFixed(1)}h` : '';
  const todayUv = pf?.daily?.uvMax?.[0];
  const moon = moonPhaseEmoji(new Date());

  return (
    <div className="wd-meteo-drawer">
      <div className="wd-meteo-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <strong style={{ fontSize: 14, color: '#fff' }}>📍 {label}</strong>
          <span className="mono" style={{ fontSize: 11, color: 'rgba(226,234,242,0.68)' }}>
            {Math.abs(lat).toFixed(3)}°<BusinessText text={lat >= 0 ? 'N' : 'S'} />, {Math.abs(lon).toFixed(3)}°<BusinessText text={lon >= 0 ? 'E' : 'W'} />
          </span>
          {todaySr && (
            <span className="mono" style={{ fontSize: 10.5, color: '#cbd5e1' }}>
              🌅 {todaySr} · 🌇 {todaySs} ({todayDl}) · {moon.icon} {moon.name}
              {todayUv !== undefined ? ` · UV ${todayUv.toFixed(0)}` : ''}
            </span>
          )}
          <button className={`wd-chip ${isFavorite ? 'active' : ''}`} onClick={onSelectFavorite}>
            <BusinessText text={isFavorite ? '★ Saved' : '☆ Favorite'} />
          </button>
          <div className="wd-seg">
            <button className={stepH === 1 ? 'active' : ''} onClick={() => setStepH(1)}><BusinessText text="1h" /></button>
            <button className={stepH === 3 ? 'active' : ''} onClick={() => setStepH(3)}><BusinessText text="3h" /></button>
          </div>
        </div>

        <div className="wd-meteo-tabs">
          {([
            ['basic', 'Basic (10d)'],
            ['meteogram', 'Meteogram'],
            ['airgram', 'Airgram'],
            ['compare', 'Compare'],
            ['sounding', 'Sounding'],
            ['waves', 'Waves'],
            ['aqi', 'Air Quality'],
          ] as const).map(([id, lbl]) => (
            <button key={id} className={`wd-meteo-tab ${tab === id ? 'active' : ''}`} onClick={() => setTab(id)}>
              {lbl}
            </button>
          ))}
          <button className="wd-meteo-tab" onClick={onClose} style={{ marginLeft: 6, color: '#ffb74d' }}>✕</button>
        </div>
      </div>

      <div className="wd-meteo-body">
        {loading && <div style={{ color: '#ffb74d', fontSize: 13 }}><BusinessText text="Loading 10-day forecast, 13-level sounding, marine &amp; CAMS air quality…" /></div>}
        {!loading && !pf && <div style={{ color: '#ff6b6b', fontSize: 13 }}><BusinessText text="Failed to load point forecast." /></div>}

        {/* 1. BASIC 10-DAY TABLE */}
        {!loading && pf && tab === 'basic' && (
          <div style={{ overflowX: 'auto' }}>
            <table className="wd-airgram-table">
              <thead>
                <tr>
                  <th style={{ minWidth: 82, textAlign: 'left', position: 'sticky', left: 0, zIndex: 2, background: '#0e141c' }}><BusinessText text="UTC" /></th>
                  {cols.map((i) => {
                    const t = pf.times[i];
                    const hr = t.slice(11, 13);
                    const isMid = hr === '00';
                    return (
                      <th key={i} style={{ background: isMid ? 'rgba(255,152,0,0.22)' : undefined, color: isMid ? '#ffb74d' : undefined, minWidth: 34 }}>
                        {isMid ? t.slice(5, 10) : `${hr}h`}
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0', position: 'sticky', left: 0, background: '#0e141c' }}><BusinessText text="Sky" /></td>
                  {cols.map((i) => <td key={i} style={{ fontSize: 15 }}>{wmoIcon(pf.weatherCode[i])}</td>)}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0', position: 'sticky', left: 0, background: '#0e141c' }}><BusinessText text="Temp" /></td>
                  {cols.map((i) => <td key={i} style={{ color: '#ffb74d', fontWeight: 700 }}>{fmtTemp(pf.temp[i], units.temp).replace(/[CF]$/, '')}</td>)}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0', position: 'sticky', left: 0, background: '#0e141c' }}><BusinessText text="Rain" /></td>
                  {cols.map((i) => {
                    const r = pf.rain[i] || 0;
                    return <td key={i} style={{ color: r > 0 ? '#38bdf8' : 'rgba(255,255,255,0.24)' }}>{r > 0 ? fmtRain(r, units.rain).replace(/ (mm|in)/, '') : '·'}</td>;
                  })}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0', position: 'sticky', left: 0, background: '#0e141c' }}><BusinessText text="Snow cm" /></td>
                  {cols.map((i) => {
                    const sn = pf.snow[i] || 0;
                    return <td key={i} style={{ color: sn > 0 ? '#e0f2fe' : 'rgba(255,255,255,0.2)' }}>{sn > 0 ? sn.toFixed(1) : '·'}</td>;
                  })}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0', position: 'sticky', left: 0, background: '#0e141c' }}><BusinessText text="Wind (" />{units.wind})</td>
                  {cols.map((i) => (
                    <td key={i} style={{ background: speedCellBg(pf.wind[i] || 0), color: '#fff', fontWeight: 700 }}>
                      {windVal(pf.wind[i] || 0, units.wind)}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0', position: 'sticky', left: 0, background: '#0e141c' }}><BusinessText text="Gusts" /></td>
                  {cols.map((i) => <td key={i} style={{ color: (pf.gust[i] || 0) >= 55 ? '#ff5252' : '#d0dbe5' }}>{windVal(pf.gust[i] || 0, units.wind)}</td>)}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0', position: 'sticky', left: 0, background: '#0e141c' }}><BusinessText text="Dir" /></td>
                  {cols.map((i) => (
                    <td key={i} title={`${Math.round(pf.windDir[i] || 0)}° ${cardinalDir(pf.windDir[i] || 0)}`}>
                      <span style={{ display: 'inline-block', transform: `rotate(${(pf.windDir[i] || 0) + 180}deg)` }}>↑</span>
                    </td>
                  ))}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0', position: 'sticky', left: 0, background: '#0e141c' }}><BusinessText text="Clouds %" /></td>
                  {cols.map((i) => <td key={i} style={{ color: '#cbd5e1', background: `rgba(220,232,245,${((pf.cloud[i] || 0) / 100) * 0.28})` }}>{Math.round(pf.cloud[i] || 0)}</td>)}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0', position: 'sticky', left: 0, background: '#0e141c' }}><BusinessText text="Press" /></td>
                  {cols.map((i) => <td key={i} style={{ color: '#9fb0c0' }}>{fmtPress(pf.pressure[i], units.pressure).replace(/ (hPa|inHg)/, '')}</td>)}
                </tr>
                <tr>
                  <td style={{ textAlign: 'left', color: '#9fb0c0', position: 'sticky', left: 0, background: '#0e141c' }}><BusinessText text="CAPE" /></td>
                  {cols.map((i) => {
                    const c = Math.round(pf.cape[i] || 0);
                    return <td key={i} style={{ color: c >= 1000 ? '#ff5252' : c >= 300 ? '#ffb74d' : 'rgba(255,255,255,0.28)' }}>{c > 0 ? c : '·'}</td>;
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* 2. WINDY CLASSIC METEOGRAM (Cloud bands + Temp/Dewpoint + Rain/Snow) */}
        {!loading && pf && tab === 'meteogram' && (
          <div style={{ overflowX: 'auto' }}>
            {(() => {
              const W = Math.max(960, cols.length * 28);
              const dx = W / Math.max(1, cols.length);
              const temps = cols.map((i) => pf.temp[i] ?? 0);
              const dews = cols.map((i) => pf.dewpoint[i] ?? 0);
              const rains = cols.map((i) => pf.rain[i] ?? 0);
              const tMin = Math.min(...temps, ...dews) - 2;
              const tMax = Math.max(...temps, ...dews) + 2;
              const tSpan = Math.max(1, tMax - tMin);
              const rMax = Math.max(3, ...rains);
              const tPts = cols.map((i, idx) => `${idx * dx + dx / 2},${175 - ((pf.temp[i] - tMin) / tSpan) * 78}`).join(' ');
              const dPts = cols.map((i, idx) => `${idx * dx + dx / 2},${175 - ((pf.dewpoint[i] - tMin) / tSpan) * 78}`).join(' ');
              return (
                <svg viewBox={`0 0 ${W} 215`} style={{ width: W, height: 215, display: 'block', background: '#070c12', borderRadius: 8 }}>
                  {/* High / Mid / Low cloud deck bands (Windy signature) */}
                  {cols.map((i, idx) => {
                    const x = idx * dx;
                    const hc = (pf.cloudHigh[i] ?? 0) / 100;
                    const mc = (pf.cloudMid[i] ?? 0) / 100;
                    const lc = (pf.cloudLow[i] ?? 0) / 100;
                    return (
                      <g key={i}>
                        <rect x={x} y={14} width={dx + 0.4} height={22} fill={`rgba(215,210,250,${hc * 0.65})`} />
                        <rect x={x} y={36} width={dx + 0.4} height={24} fill={`rgba(175,210,245,${mc * 0.7})`} />
                        <rect x={x} y={60} width={dx + 0.4} height={24} fill={`rgba(240,230,200,${lc * 0.72})`} />
                        {pf.times[i].slice(11, 13) === '00' && (
                          <line x1={x} y1={0} x2={x} y2={205} stroke="rgba(255,152,0,0.35)" strokeDasharray="3 3" />
                        )}
                      </g>
                    );
                  })}
                  <text x={6} y={27} fontSize="8.5" fill="#e2e8f0" fontFamily="JetBrains Mono"><BusinessText text="HIGH CLOUDS (&gt;6 km)" /></text>
                  <text x={6} y={50} fontSize="8.5" fill="#e2e8f0" fontFamily="JetBrains Mono"><BusinessText text="MID CLOUDS (2–6 km)" /></text>
                  <text x={6} y={74} fontSize="8.5" fill="#e2e8f0" fontFamily="JetBrains Mono"><BusinessText text="LOW CLOUDS (&lt;2 km)" /></text>

                  {/* Rain & snow bars */}
                  {cols.map((i, idx) => {
                    const r = pf.rain[i] || 0;
                    const sn = pf.snow[i] || 0;
                    const h = (r / rMax) * 55;
                    const sh = (sn / rMax) * 55;
                    return (
                      <g key={`p-${i}`}>
                        {r > 0.05 && <rect x={idx * dx + 4} y={190 - h} width={Math.max(4, dx - 8)} height={h} fill="#38bdf8" fillOpacity={0.7} rx={2} />}
                        {sn > 0.05 && <rect x={idx * dx + 6} y={190 - sh} width={Math.max(3, dx - 12)} height={sh} fill="#f8fafc" fillOpacity={0.9} rx={1} />}
                        {r >= 0.3 && <text x={idx * dx + dx / 2} y={187 - h} fontSize="7.5" fill="#7dd3fc" textAnchor="middle">{r.toFixed(1)}</text>}
                      </g>
                    );
                  })}

                  {/* Temperature (orange) & Dewpoint (green) */}
                  <polyline fill="none" stroke="#ff9800" strokeWidth={2.4} points={tPts} />
                  <polyline fill="none" stroke="#4adb8e" strokeWidth={1.8} strokeDasharray="4 2" points={dPts} />
                  {cols.map((i, idx) => {
                    const x = idx * dx + dx / 2;
                    const y = 175 - ((pf.temp[i] - tMin) / tSpan) * 78;
                    const isMid = pf.times[i].slice(11, 13) === '00';
                    return (
                      <g key={`l-${i}`}>
                        {idx % 2 === 0 && (
                          <text x={x} y={y - 6} fontSize="8.5" fill="#fff" textAnchor="middle" fontFamily="JetBrains Mono">
                            {fmtTemp(pf.temp[i], units.temp).replace(/[CF]$/, '')}
                          </text>
                        )}
                        <text x={x} y={206} fontSize="8" fill={isMid ? '#ffb74d' : '#94a3b8'} textAnchor="middle" fontFamily="JetBrains Mono">
                          {isMid ? pf.times[i].slice(5, 10) : pf.times[i].slice(11, 13)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
            <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 6 }}>
              Orange = Temperature · Dashed green = Dew point · Blue bars = Rain · White bars = Snow · Top bands = Low / Mid / High cloud cover.
            </div>
          </div>
        )}

        {/* 3. AIRGRAM (13-level vertical wind/temp/cloud cross-section) */}
        {!loading && pf && tab === 'airgram' && (
          <div style={{ overflowX: 'auto' }}>
            {(() => {
              const airCols = cols.filter((i) => i < (pf.levels[0]?.temp.length || 0)).slice(0, 32);
              return (
                <table className="wd-airgram-table">
                  <thead>
                    <tr>
                      <th style={{ minWidth: 88, textAlign: 'left' }}><BusinessText text="Level / Alt" /></th>
                      {airCols.map((i) => <th key={i}>{pf.times[i].slice(8, 10)}d {pf.times[i].slice(11, 13)}Z</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {[...pf.levels].reverse().map((lv) => (
                      <tr key={lv.hPa}>
                        <td style={{ textAlign: 'left', color: '#fff', fontWeight: 700 }}>{lv.label}</td>
                        {airCols.map((i) => {
                          const sp = lv.wind[i] ?? 0;
                          const dr = lv.windDir[i] ?? 0;
                          const tp = lv.temp[i] ?? 0;
                          const rh = lv.rh[i] ?? 0;
                          return (
                            <td key={i} style={{ background: speedCellBg(sp), color: '#fff', lineHeight: 1.2, boxShadow: rh >= 85 ? 'inset 0 0 0 1.5px rgba(255,255,255,0.65)' : undefined }}>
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
                  </tbody>
                </table>
              );
            })()}
            <div style={{ fontSize: 10.5, color: '#94a3b8', marginTop: 6 }}><BusinessText text="White inner border highlights saturated cloud layers (RH ≥ 85%)." /></div>
          </div>
        )}

        {/* 4. COMPARE MODELS (5 global models, 7 days) */}
        {tab === 'compare' && (
          <div>
            {cmpLoading && <div style={{ color: '#ffb74d', fontSize: 13 }}><BusinessText text="Fetching ECMWF, GFS, ICON, JMA, GEM (7 days)…" /></div>}
            {!cmpLoading && compare && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 14 }}>
                {([
                  { key: 'temp', title: `Temperature (${units.temp === 'F' ? '°F' : '°C'})`, conv: (v: number) => units.temp === 'F' ? (v * 9) / 5 + 32 : v },
                  { key: 'wind', title: `Wind Speed (${units.wind})`, conv: (v: number) => windVal(v, units.wind) },
                  { key: 'rain', title: `Precipitation (${units.rain})`, conv: (v: number) => units.rain === 'in' ? v / 25.4 : v },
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
                      <svg viewBox="0 0 420 124" style={{ width: '100%', height: 124 }}>
                        {[0, 0.5, 1].map((f) => (
                          <g key={f}>
                            <line x1={32} y1={106 - f * 90} x2={414} y2={106 - f * 90} stroke="rgba(255,255,255,0.1)" />
                            <text x={2} y={109 - f * 90} fontSize="8" fill="#9fb0c0">{(lo + f * span).toFixed(0)}</text>
                          </g>
                        ))}
                        {seriesList.map((s) => {
                          const pts = s.vals
                            .map((v, idx) => Number.isNaN(v) ? null : `${32 + (idx / Math.max(1, s.vals.length - 1)) * 380},${106 - ((v - lo) / span) * 90}`)
                            .filter(Boolean)
                            .join(' ');
                          return <polyline key={s.id} fill="none" stroke={s.color} strokeWidth={2} points={pts} strokeOpacity={0.92} />;
                        })}
                      </svg>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 11, marginTop: 4 }}>
                        {seriesList.map((s) => {
                          const latest = s.vals.find((v) => !Number.isNaN(v));
                          return <span key={s.id} style={{ color: s.color, fontWeight: 700 }}>● {s.label} ({latest !== undefined ? latest.toFixed(0) : '—'})</span>;
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === 'sounding' && <Profile lat={lat} lon={lon} model={model} valid={activeStepTime} section/>}

        {/* 6. WAVES & MARINE */}
        {!loading && pf && tab === 'waves' && (
          pf.marine ? (
            <div style={{ overflowX: 'auto' }}>
              <table className="wd-airgram-table">
                <thead>
                  <tr>
                    <th style={{ minWidth: 88, textAlign: 'left' }}><BusinessText text="UTC" /></th>
                    {cols.map((i) => <th key={i}>{pf.times[i].slice(8, 10)}d {pf.times[i].slice(11, 13)}h</th>)}
                  </tr>
                </thead>
                <tbody>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="Waves (m)" /></td>{cols.map((i) => { const w = pf.marine!.waveHeight[i]; return <td key={i} style={{ background: w != null && w > 3 ? 'rgba(220,50,70,0.6)' : w > 1.5 ? 'rgba(40,180,170,0.55)' : undefined, fontWeight: 700 }}>{w != null ? w.toFixed(1) : '—'}</td>; })}</tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="Swell 1 (m)" /></td>{cols.map((i) => <td key={i}>{pf.marine!.swellHeight[i] != null ? pf.marine!.swellHeight[i].toFixed(1) : '—'}</td>)}</tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="Swell 2 (m)" /></td>{cols.map((i) => <td key={i}>{pf.marine!.swell2Height[i] != null ? pf.marine!.swell2Height[i].toFixed(1) : '—'}</td>)}</tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="Wind Wave" /></td>{cols.map((i) => <td key={i}>{pf.marine!.windWaveHeight[i] != null ? pf.marine!.windWaveHeight[i].toFixed(1) : '—'}</td>)}</tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="Period (s)" /></td>{cols.map((i) => <td key={i}>{pf.marine!.wavePeriod[i] != null ? pf.marine!.wavePeriod[i].toFixed(1) : '—'}</td>)}</tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="Dir" /></td>{cols.map((i) => <td key={i}>{pf.marine!.waveDir[i] != null ? <span style={{ display: 'inline-block', transform: `rotate(${pf.marine!.waveDir[i] + 180}deg)` }}>↑</span> : '—'}</td>)}</tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="SST" /></td>{cols.map((i) => <td key={i} style={{ color: '#ffb74d' }}>{pf.marine!.sst[i] != null ? `${pf.marine!.sst[i].toFixed(1)}°` : '—'}</td>)}</tr>
                  <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="Current" /></td>{cols.map((i) => <td key={i} style={{ color: '#5eead4' }}>{pf.marine!.currentSpeed[i] != null ? (pf.marine!.currentSpeed[i] * 0.54).toFixed(1) : '—'}</td>)}</tr>
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ fontSize: 13, color: '#9fb0c0' }}><BusinessText text="No marine data here (click over an ocean or coastal area)." /></div>
          )
        )}

        {/* 7. AIR QUALITY */}
        {!loading && pf && tab === 'aqi' && (
          pf.aqi ? (
            <div style={{ overflowX: 'auto' }}>
              {(() => {
                const aqCols = cols.filter((i) => i < pf.aqi!.usAqi.length);
                return (
                  <table className="wd-airgram-table">
                    <thead>
                      <tr>
                        <th style={{ minWidth: 88, textAlign: 'left' }}><BusinessText text="UTC" /></th>
                        {aqCols.map((i) => <th key={i}>{pf.times[i].slice(8, 10)}d {pf.times[i].slice(11, 13)}h</th>)}
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="US AQI" /></td>
                        {aqCols.map((i) => {
                          const v = Math.round(pf.aqi!.usAqi[i] ?? 0);
                          const bg = v > 150 ? 'rgba(205,35,80,0.65)' : v > 100 ? 'rgba(235,108,32,0.55)' : v > 50 ? 'rgba(235,195,35,0.4)' : 'rgba(35,190,115,0.45)';
                          return <td key={i} style={{ background: bg, fontWeight: 700 }}>{v}</td>;
                        })}
                      </tr>
                      <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="PM2.5" /></td>{aqCols.map((i) => <td key={i}>{(pf.aqi!.pm25[i] ?? 0).toFixed(1)}</td>)}</tr>
                      <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="PM10" /></td>{aqCols.map((i) => <td key={i}>{(pf.aqi!.pm10[i] ?? 0).toFixed(1)}</td>)}</tr>
                      <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="O₃" /></td>{aqCols.map((i) => <td key={i}>{Math.round(pf.aqi!.ozone[i] ?? 0)}</td>)}</tr>
                      <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="NO₂" /></td>{aqCols.map((i) => <td key={i}>{Math.round(pf.aqi!.no2[i] ?? 0)}</td>)}</tr>
                      <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="SO₂" /></td>{aqCols.map((i) => <td key={i}>{Math.round(pf.aqi!.so2[i] ?? 0)}</td>)}</tr>
                      <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="CO" /></td>{aqCols.map((i) => <td key={i}>{Math.round(pf.aqi!.co[i] ?? 0)}</td>)}</tr>
                      <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="Dust" /></td>{aqCols.map((i) => <td key={i}>{Math.round(pf.aqi!.dust[i] ?? 0)}</td>)}</tr>
                      <tr><td style={{ textAlign: 'left', color: '#9fb0c0' }}><BusinessText text="Pollen" /></td>{aqCols.map((i) => <td key={i}>{Math.round(pf.aqi!.pollen[i] ?? 0)}</td>)}</tr>
                    </tbody>
                  </table>
                );
              })()}
            </div>
          ) : (
            <div style={{ fontSize: 13, color: '#9fb0c0' }}><BusinessText text="Air quality forecast unavailable for this point." /></div>
          )
        )}
      </div>
    </div>
  );
};
