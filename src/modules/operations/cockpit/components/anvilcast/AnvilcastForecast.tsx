import { afterCommit } from '@/lib/afterCommit';
import { ProductImage } from '@/components/ProductImage';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CACHED_20261211_REGIONS,
  CAT_META,
  CORE_HAZARDS,
  HAZARDS,
  HAZARD_LEGENDS,
  MAX_DAYS,
  REGIONS,
  REG_BY_CODE,
  TRIAL_HAZARDS,
  catFromProb,
  dayDate,
  fetchSummary,
  formatPct,
  formatRunLabel,
  formatShortDate,
  formatValidWindow,
  formatWeekday,
  getDayStart,
  imgUrl,
  parseRunDate,
  preloadImage,
  reverseGeocode,
  runDatetime,
  type CatLevel,
  type SummaryJson,
} from '../../data/anvilcast';
import { LiveOutlookMap } from '../common/LiveOutlookMap';

interface Props {
  theme: 'dark' | 'light';
  runs: string[];
  run: string;
  onRunChange: (r: string) => void;
  regionCode: string;
  onRegionChange: (code: string) => void;
  hazard: string;
  onHazardChange: (h: string) => void;
  day: number;
  onDayChange: (d: number) => void;
  onOpenSpot: (lat: number, lon: number, label: string) => void;
}

type ViewMode = 'latest' | 'alldays' | 'history';

export const AnvilcastForecast: React.FC<Props> = ({
  theme,
  runs,
  run,
  onRunChange,
  regionCode,
  onRegionChange,
  hazard,
  onHazardChange,
  day,
  onDayChange,
  onOpenSpot,
}) => {
  const [view, setView] = useState<ViewMode>('latest');
  const [summary, setSummary] = useState<SummaryJson | null>(null);
  const [loadingImg, setLoadingImg] = useState(false);
  const [imgErr, setImgErr] = useState(false);
  const [mapMode, setMapMode] = useState<'auto' | 'live'>('auto');
  const [showTrial, setShowTrial] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loopMs, setLoopMs] = useState(750);
  const [peakPlace, setPeakPlace] = useState<string>('');
  const [copied, setCopied] = useState(false);

  // Interactive zoom/pan lightbox
  const [lbSrc, setLbSrc] = useState<string | null>(null);
  const [lbScale, setLbScale] = useState(1);
  const [lbPos, setLbPos] = useState({ x: 0, y: 0 });
  const lbDrag = useRef({ active: false, sx: 0, sy: 0, ox: 0, oy: 0 });
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const reg = REG_BY_CODE[regionCode] || REG_BY_CODE.us;
  const effHazard = hazard === 'hazards' ? 'categorical' : hazard;
  const dsh = getDayStart(reg, run);
  const visibleHazards = showTrial ? HAZARDS : CORE_HAZARDS;

  useEffect(() => afterCommit(() => {
    let active = true;
    setSummary(null);
    fetchSummary(run, reg.id).then((s) => {
      if (active) setSummary(s);
    });
    return () => { active = false; };
  }), [run, reg.id]);

  // Preload adjacent days, sibling hazards, opposite theme
  useEffect(() => {
    const prev = day > 1 ? day - 1 : MAX_DAYS;
    const next = day < MAX_DAYS ? day + 1 : 1;
    preloadImage(imgUrl(run, effHazard, reg.id, next, theme));
    preloadImage(imgUrl(run, effHazard, reg.id, prev, theme));
    for (const h of CORE_HAZARDS) {
      if (h.id !== 'hazards' && h.id !== effHazard) {
        preloadImage(imgUrl(run, h.id, reg.id, day, theme));
      }
    }
    preloadImage(imgUrl(run, effHazard, reg.id, day, theme === 'dark' ? 'light' : 'dark'));
  }, [run, effHazard, reg.id, day, theme]);

  // 14-day animation loop
  useEffect(() => {
    if (!playing) return;
    // Preload all 14 days for smooth playback
    for (let d = 1; d <= MAX_DAYS; d++) {
      preloadImage(imgUrl(run, effHazard, reg.id, d, theme));
    }
    const id = window.setInterval(() => {
      onDayChange(day < MAX_DAYS ? day + 1 : 1);
    }, loopMs);
    return () => window.clearInterval(id);
  }, [playing, day, loopMs, onDayChange, run, effHazard, reg.id, theme]);

  // Keyboard navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape' && lbSrc) { setLbSrc(null); return; }
      if (e.key === 'ArrowRight') { setPlaying(false); onDayChange(day < MAX_DAYS ? day + 1 : 1); }
      else if (e.key === 'ArrowLeft') { setPlaying(false); onDayChange(day > 1 ? day - 1 : MAX_DAYS); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const idx = visibleHazards.findIndex((h) => h.id === hazard);
        const nextIdx = e.key === 'ArrowDown'
          ? (idx + 1) % visibleHazards.length
          : (idx - 1 + visibleHazards.length) % visibleHazards.length;
        onHazardChange(visibleHazards[nextIdx].id);
      } else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (/^[1-9]$/.test(e.key)) {
        setPlaying(false);
        onDayChange(Number(e.key));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [day, hazard, visibleHazards, lbSrc, onDayChange, onHazardChange]);

  const dayCats = useMemo(() => {
    const out: Record<number, CatLevel> = {};
    for (let d = 1; d <= MAX_DAYS; d++) {
      const k = String(d);
      const t = summary?.hazards?.tornado?.[k]?.p ?? 0;
      const h = summary?.hazards?.hail?.[k]?.p ?? 0;
      const w = summary?.hazards?.wind?.[k]?.p ?? 0;
      const l = summary?.hazards?.lightning?.[k]?.p ?? 0;
      out[d] = summary ? catFromProb(t, h, w, l) : 'none';
    }
    return out;
  }, [summary]);

  const curKey = String(day);
  const curTor = summary?.hazards?.tornado?.[curKey];
  const curHail = summary?.hazards?.hail?.[curKey];
  const curWind = summary?.hazards?.wind?.[curKey];
  const curLtg = summary?.hazards?.lightning?.[curKey];

  const peakSpot = useMemo(() => {
    const items = [
      { name: 'Tornado', peak: curTor },
      { name: 'Hail', peak: curHail },
      { name: 'Wind', peak: curWind },
    ].filter((x) => x.peak && x.peak.p > 0);
    if (!items.length) return null;
    items.sort((a, b) => b.peak!.p - a.peak!.p);
    return items[0];
  }, [curTor, curHail, curWind]);

  // Reverse geocode peak spot
  useEffect(() => afterCommit(() => {
    let active = true;
    if (!peakSpot?.peak) { setPeakPlace(''); return; }
    setPeakPlace('');
    reverseGeocode(peakSpot.peak.lat, peakSpot.peak.lon).then((name) => {
      if (active) setPeakPlace(name);
    });
    return () => { active = false; };
  }), [peakSpot]);

  const mainUrl = imgUrl(run, effHazard, reg.id, day, theme);
  const hazObj = HAZARDS.find((h) => h.id === hazard) || HAZARDS[0];
  const curDate = dayDate(run, day, reg.labelTz || 0);
  const validStr = formatValidWindow(run, day, dsh);

  const historyItems = useMemo(() => {
    const targetMs = parseRunDate(run).getTime() + (day - 1) * 86400000;
    const list: Array<{ r: string; eqDay: number }> = [];
    for (const r of runs.slice(0, 14)) {
      const rMs = parseRunDate(r).getTime();
      const diffDays = Math.round((targetMs - rMs) / 86400000) + 1;
      if (diffDays >= 1 && diffDays <= MAX_DAYS) {
        list.push({ r, eqDay: diffDays });
      }
    }
    return list;
  }, [runs, run, day]);

  const groupedRegions = useMemo(() => {
    const dt = runDatetime(run);
    const groups: Record<string, typeof REGIONS> = {};
    for (const r of REGIONS) {
      if (r.since && dt < r.since) continue;
      if (!groups[r.group]) groups[r.group] = [];
      groups[r.group].push(r);
    }
    return groups;
  }, [run]);

  const activeLegend = HAZARD_LEGENDS[effHazard];

  const copyShare = () => {
    const url = `${window.location.origin}${window.location.pathname}#anvilcast/forecast/${reg.code}/${hazard}/d${day}`;
    navigator.clipboard?.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div>
      {/* Subbar */}
      <div className="ac-fc-subbar">
        <div className="ac-fc-subbar-row">
          <div className="ac-fc-field">
            <label className="ac-fc-label" htmlFor="ac-region-select">Region</label>
            <select
              id="ac-region-select"
              className="ac-fc-sel"
              value={regionCode}
              onChange={(e) => { setImgErr(false); onRegionChange(e.target.value); }}
            >
              {Object.entries(groupedRegions).map(([grp, list]) => (
                <optgroup key={grp} label={grp}>
                  {list.map((r) => (
                    <option key={r.code} value={r.code}>{r.name}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="ac-fc-field">
            <label className="ac-fc-label" htmlFor="ac-run-select">Run</label>
            <select
              id="ac-run-select"
              className="ac-fc-sel mono"
              value={run}
              onChange={(e) => { setImgErr(false); onRunChange(e.target.value); }}
            >
              {runs.slice(0, 30).map((r) => (
                <option key={r} value={r}>{formatRunLabel(r)}</option>
              ))}
            </select>
          </div>
          <button
            className="ac-btn-secondary"
            style={{ padding: '5px 10px', fontSize: 12 }}
            onClick={() => setShowTrial(!showTrial)}
          >
            {showTrial ? '− Hide 8 trial layers' : '+ 8 trial layers'}
          </button>
          <div className="mono" style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--faint)' }}>
            ←/→ day · ↑/↓ hazard · Space loop · 1–9 jump
          </div>
        </div>
      </div>

      {/* 3-column shell */}
      <div className="ac-fc-shell">
        {/* LEFT RAIL */}
        <aside className="ac-fc-left" aria-label="Hazard and day selector">
          <div>
            <div className="ac-fc-side-head"><span>Hazard</span><span>max</span></div>
            <div className="ac-haz-list" role="tablist">
              {visibleHazards.map((h) => {
                const maxVal = h.id !== 'categorical' && h.id !== 'hazards'
                  ? summary?.hazards?.[h.id]?.[curKey]?.p
                  : undefined;
                return (
                  <button
                    key={h.id}
                    className={`ac-haz-item ${hazard === h.id ? 'active' : ''}`}
                    onClick={() => { setImgErr(false); onHazardChange(h.id); }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <span className="ac-haz-dot" style={{ background: h.color }} />
                      {h.label}
                      {h.trial && <span className="mono" style={{ fontSize: 9, color: 'var(--accent-2)' }}>TRIAL</span>}
                    </span>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--faint)' }}>
                      {h.id === 'categorical' ? CAT_META[dayCats[day]].code : h.id === 'hazards' ? '2×2' : maxVal !== undefined ? formatPct(maxVal) : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="ac-fc-side-head"><span>Day</span><span>D01–D14</span></div>
            <div className="ac-day-list" role="tablist">
              {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => {
                const dt = dayDate(run, d, reg.labelTz || 0);
                const cat = dayCats[d];
                const meta = CAT_META[cat];
                return (
                  <button
                    key={d}
                    className={`ac-day-item ${day === d ? 'active' : ''}`}
                    onClick={() => { setPlaying(false); setImgErr(false); onDayChange(d); }}
                  >
                    <span>
                      <strong className="mono" style={{ fontSize: 12 }}>D{String(d).padStart(2, '0')}</strong>{' '}
                      <span style={{ fontSize: 12, color: 'var(--muted)' }}>{formatWeekday(dt)} {formatShortDate(dt)}</span>
                    </span>
                    {cat !== 'none' && (
                      <span
                        className="ac-cat-pill"
                        style={{ background: meta.color, color: cat === 'tstm' || cat === 'mdt' || cat === 'high' ? '#fff' : '#111' }}
                      >
                        {meta.code}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </aside>

        {/* CENTER */}
        <div className="ac-fc-center">
          <div className="ac-valid-bar">
            <h1>{reg.name} · {hazObj.label} · Day {day} ({formatWeekday(curDate)} {formatShortDate(curDate)})</h1>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                className="ac-btn-secondary"
                style={{ padding: '6px 10px', fontSize: 12, borderColor: mapMode === 'live' ? 'var(--accent)' : undefined, color: mapMode === 'live' ? 'var(--accent)' : undefined }}
                onClick={() => { setImgErr(false); setMapMode(mapMode === 'live' ? 'auto' : 'live'); }}
              >
                {mapMode === 'live' ? '🗺 Live Map ON' : '🗺 Live Map'}
              </button>
              <div className="ac-view-switch" role="tablist" aria-label="View">
                <button className={`ac-view-btn ${view === 'latest' ? 'active' : ''}`} onClick={() => setView('latest')}>◻ Day</button>
                <button className={`ac-view-btn ${view === 'alldays' ? 'active' : ''}`} onClick={() => setView('alldays')}>⊞ All</button>
                <button className={`ac-view-btn ${view === 'history' ? 'active' : ''}`} onClick={() => setView('history')}>↺ History</button>
              </div>
              <button className="ac-btn-secondary" style={{ padding: '6px 10px', fontSize: 12 }} onClick={copyShare}>
                {copied ? '✓ Copied' : '⎘ Share'}
              </button>
            </div>
          </div>

          {/* Dynamic per-hazard SPC legend strip */}
          <div className="ac-legend-strip">
            <div className="ac-legend-items">
              {hazard === 'categorical' ? (
                <>
                  {(['tstm', 'mrgl', 'slgt', 'enh', 'mdt', 'high'] as CatLevel[]).map((c) => (
                    <span key={c} className="ac-legend-chip">
                      <i style={{ background: CAT_META[c].color }} />
                      {CAT_META[c].code}
                    </span>
                  ))}
                  <span style={{ color: 'var(--border-2)', margin: '0 4px' }}>|</span>
                  <span className="ac-legend-chip"><i className="ac-cig-sw d1" style={{ width: 14, height: 12 }} />CIG1</span>
                  <span className="ac-legend-chip"><i className="ac-cig-sw d2" style={{ width: 14, height: 12 }} />CIG2</span>
                  <span className="ac-legend-chip"><i className="ac-cig-sw d3" style={{ width: 14, height: 12 }} />CIG3</span>
                </>
              ) : hazard === 'hazards' ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  {(['tornado', 'hail', 'wind', 'lightning'] as const).map((hk) => (
                    <div key={hk} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      <span className="mono" style={{ fontSize: 10, width: 34, color: 'var(--faint)' }}>{hk.slice(0, 3).toUpperCase()}</span>
                      {HAZARD_LEGENDS[hk].map((st) => (
                        <span key={st.pct} className="ac-legend-chip" style={{ fontSize: 10 }}>
                          <i style={{ background: st.color, width: 10, height: 10 }} />{st.pct}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                <>
                  <span className="mono" style={{ fontSize: 10.5, color: 'var(--faint)', marginRight: 2 }}>PROB (40 km)</span>
                  {(activeLegend || []).map((st) => (
                    <span key={st.pct} className="ac-legend-chip">
                      <i style={{ background: st.color }} />
                      {st.pct}
                    </span>
                  ))}
                  {!hazObj.trial && (
                    <>
                      <span style={{ color: 'var(--border-2)', margin: '0 4px' }}>|</span>
                      <span className="ac-legend-chip"><i className="ac-cig-sw d1" style={{ width: 14, height: 12 }} />CIG1</span>
                      <span className="ac-legend-chip"><i className="ac-cig-sw d2" style={{ width: 14, height: 12 }} />CIG2</span>
                      <span className="ac-legend-chip"><i className="ac-cig-sw d3" style={{ width: 14, height: 12 }} />CIG3</span>
                    </>
                  )}
                </>
              )}
            </div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--faint)' }}>VALID {validStr}</div>
          </div>

          {/* 14-day timeline with playback controls */}
          <div className="ac-timeline">
            <div className="ac-tl-head" style={{ alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  className="ac-view-btn"
                  style={{ border: '1px solid var(--border)', padding: '2px 8px' }}
                  onClick={() => { setPlaying(false); onDayChange(day > 1 ? day - 1 : MAX_DAYS); }}
                  title="Previous day"
                >‹</button>
                <button
                  className={`ac-view-btn ${playing ? 'active' : ''}`}
                  style={{ border: '1px solid var(--border)', padding: '2px 10px' }}
                  onClick={() => setPlaying((p) => !p)}
                >
                  {playing ? '⏸ Pause' : '▶ Loop 14d'}
                </button>
                <button
                  className="ac-view-btn"
                  style={{ border: '1px solid var(--border)', padding: '2px 8px' }}
                  onClick={() => { setPlaying(false); onDayChange(day < MAX_DAYS ? day + 1 : 1); }}
                  title="Next day"
                >›</button>
                <select
                  className="ac-fc-sel mono"
                  style={{ padding: '2px 6px', fontSize: 10.5 }}
                  value={loopMs}
                  onChange={(e) => setLoopMs(Number(e.target.value))}
                  aria-label="Loop speed"
                >
                  <option value={1200}>0.8×</option>
                  <option value={750}>1×</option>
                  <option value={400}>2×</option>
                </select>
              </div>
              <span>Peak categorical per day</span>
            </div>
            <div className="ac-tl-grid" role="tablist">
              {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => {
                const dt = dayDate(run, d, reg.labelTz || 0);
                const cat = dayCats[d];
                return (
                  <button
                    key={d}
                    className={`ac-tl-cell ${day === d ? 'active' : ''}`}
                    onClick={() => { setPlaying(false); setImgErr(false); onDayChange(d); }}
                  >
                    <span className="mono">D{String(d).padStart(2, '0')}</span>
                    <span>{formatShortDate(dt).replace(' ', '/')}</span>
                    <span className="ac-tl-bar" style={{ background: CAT_META[cat].color }} />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Content by view */}
          {view === 'latest' && hazard !== 'hazards' && (
            <div
              className="ac-map-wrap"
              onTouchStart={(e) => {
                const t = e.touches[0];
                swipeStart.current = { x: t.clientX, y: t.clientY };
              }}
              onTouchEnd={(e) => {
                if (!swipeStart.current) return;
                const t = e.changedTouches[0];
                const dx = t.clientX - swipeStart.current.x;
                const dy = t.clientY - swipeStart.current.y;
                swipeStart.current = null;
                if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
                  setPlaying(false);
                  if (dx < 0) onDayChange(day < MAX_DAYS ? day + 1 : 1);
                  else onDayChange(day > 1 ? day - 1 : MAX_DAYS);
                }
              }}
            >
              {mapMode === 'live' || imgErr || hazObj.trial || !CACHED_20261211_REGIONS.has(reg.id) ? (
                <LiveOutlookMap
                  bbox={reg.bbox || [-50, 68, -170, 170]}
                  hazard={effHazard}
                  day={day}
                  theme={theme}
                  height={440}
                  label={`${reg.name} · ${hazObj.label}`}
                  onPointClick={(la, lo) => onOpenSpot(la, lo, `${la.toFixed(2)}°, ${lo.toFixed(2)}°`)}
                />
              ) : (
                <>
                  <ProductImage
                    key={mainUrl}
                    src={mainUrl}
                    alt={`${reg.name} ${hazObj.label} Day ${day}`}
                    onLoadStart={() => setLoadingImg(true)}
                    onLoad={() => { setLoadingImg(false); setImgErr(false); }}
                    onError={() => { setLoadingImg(false); setImgErr(true); }}
                    onClick={() => { setLbSrc(mainUrl); setLbScale(1); setLbPos({ x: 0, y: 0 }); }}
                    style={{ opacity: loadingImg ? 0.65 : 1, transition: 'opacity 0.2s' }}
                  />
                  <div className="ac-map-tools">
                    <a className="ac-map-tool" href={mainUrl} target="_blank" rel="noopener noreferrer" download>↓ PNG</a>
                    <button className="ac-map-tool" onClick={() => { setLbSrc(mainUrl); setLbScale(1); setLbPos({ x: 0, y: 0 }); }}>⤢ Zoom</button>
                  </div>
                </>
              )}
            </div>
          )}

          {view === 'latest' && hazard === 'hazards' && (
            <div className="ac-quad">
              {(['tornado', 'hail', 'wind', 'lightning'] as const).map((hz) => {
                const u = imgUrl(run, hz, reg.id, day, theme);
                return (
                  <div key={hz} className="ac-quad-cell" onClick={() => onHazardChange(hz)}>
                    <span className="ac-quad-label">{hz.toUpperCase()} · {formatPct(summary?.hazards?.[hz]?.[curKey]?.p)}</span>
                    <ProductImage src={u} alt={hz} loading="lazy" />
                  </div>
                );
              })}
            </div>
          )}

          {view === 'alldays' && (
            <div className="ac-thumb-grid">
              {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => {
                const dt = dayDate(run, d, reg.labelTz || 0);
                const u = imgUrl(run, effHazard, reg.id, d, theme);
                const c = dayCats[d];
                return (
                  <button
                    key={d}
                    className={`ac-thumb-card ${day === d ? 'active' : ''}`}
                    onClick={() => { onDayChange(d); setView('latest'); }}
                  >
                    <ProductImage src={u} alt={`Day ${d}`} loading="lazy" />
                    <div className="ac-thumb-cap">
                      <span>D{d} · {formatShortDate(dt)}</span>
                      <span style={{ color: CAT_META[c].color }}>{CAT_META[c].code}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {view === 'history' && (
            <div>
              <div style={{ marginBottom: 12, fontSize: 13.5, color: 'var(--muted)' }}>
                Run-to-run comparison for <strong style={{ color: 'var(--text)' }}>{formatWeekday(curDate)}, {formatShortDate(curDate)}</strong> ({reg.name} · {hazObj.label}) — {historyItems.length} runs
              </div>
              <div className="ac-thumb-grid">
                {historyItems.map(({ r, eqDay }) => {
                  const u = imgUrl(r, effHazard, reg.id, eqDay, theme);
                  return (
                    <button
                      key={r}
                      className={`ac-thumb-card ${r === run ? 'active' : ''}`}
                      onClick={() => { onRunChange(r); onDayChange(eqDay); setView('latest'); }}
                    >
                      <ProductImage src={u} alt={r} loading="lazy" />
                      <div className="ac-thumb-cap">
                        <span>{formatRunLabel(r).slice(5)}</span>
                        <span>Lead D{eqDay}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT RAIL */}
        <aside className="ac-fc-right" aria-label="Day summary">
          <div>
            <div className="ac-fc-side-head"><span>Hazard probabilities</span><span>Day {day}</span></div>
            <div className="ac-haz-breakdown">
              {[
                { id: 'tornado', label: 'Tornado', p: curTor?.p ?? 0, color: 'var(--haz-tor)' },
                { id: 'hail', label: 'Hail', p: curHail?.p ?? 0, color: 'var(--haz-hail)' },
                { id: 'wind', label: 'Wind', p: curWind?.p ?? 0, color: 'var(--haz-wind)' },
                { id: 'lightning', label: 'Lightning', p: curLtg?.p ?? 0, color: 'var(--haz-ltg)' },
              ].map((row) => (
                <div key={row.id} className="ac-hb-row" style={{ cursor: 'pointer' }} onClick={() => onHazardChange(row.id)}>
                  <div className="top">
                    <span>{row.label}</span>
                    <b className="mono">{summary ? formatPct(row.p) : '…'}</b>
                  </div>
                  <div className="ac-hb-track">
                    <div className="ac-hb-fill" style={{ width: `${Math.min(100, row.p * 100)}%`, background: row.color }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {showTrial && summary && (
            <div>
              <div className="ac-fc-side-head"><span>Trial layers</span><span>max</span></div>
              <div className="ac-meta-list">
                {TRIAL_HAZARDS.map((th) => {
                  const pk = summary.hazards?.[th.id]?.[curKey];
                  return (
                    <div
                      key={th.id}
                      className="ac-meta-row"
                      style={{ cursor: 'pointer' }}
                      onClick={() => onHazardChange(th.id)}
                    >
                      <span>{th.label}</span>
                      <b>{pk ? formatPct(pk.p) : '—'}</b>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div>
            <div className="ac-fc-side-head"><span>Run metadata</span></div>
            <div className="ac-meta-list">
              <div className="ac-meta-row"><span>Init</span><b>{formatRunLabel(run)}</b></div>
              <div className="ac-meta-row"><span>Region</span><b>{reg.id.toUpperCase()}</b></div>
              <div className="ac-meta-row"><span>Grid</span><b>0.25° (~25 km)</b></div>
              <div className="ac-meta-row"><span>Horizon</span><b>14 days</b></div>
              <div className="ac-meta-row"><span>Day window</span><b>{String(dsh).padStart(2, '0')}Z–{String(dsh).padStart(2, '0')}Z</b></div>
              <div className="ac-meta-row"><span>Cadence</span><b>Daily (4×)</b></div>
              <div className="ac-meta-row"><span>Data</span><b style={{ color: summary?.source === 'open-meteo' ? 'var(--accent)' : undefined }}>{summary?.source === 'open-meteo' ? 'Live Open-Meteo' : summary ? 'Anvilcast Calib.' : 'Loading…'}</b></div>
            </div>
          </div>

          <div>
            <div className="ac-fc-side-head"><span>Peak risk</span><span>max</span></div>
            <button
              className="ac-peak-card"
              onClick={() => {
                if (peakSpot?.peak) {
                  onOpenSpot(
                    peakSpot.peak.lat,
                    peakSpot.peak.lon,
                    peakPlace || `${reg.name} Peak (${peakSpot.name})`
                  );
                }
              }}
            >
              <div>
                <div className="ac-peak-title">
                  {peakSpot ? `${peakSpot.name} · ${formatPct(peakSpot.peak!.p)}` : summary ? 'Low severe signal' : 'Loading…'}
                </div>
                <div className="ac-peak-sub">
                  {peakSpot
                    ? `${peakPlace || 'Locating…'} (${peakSpot.peak!.lat.toFixed(2)}°, ${peakSpot.peak!.lon.toFixed(2)}°)`
                    : 'Inspect local spot forecast'}
                </div>
              </div>
              <span style={{ color: 'var(--accent)' }}>→</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Interactive zoom/pan lightbox */}
      {lbSrc && (
        <div
          className="ac-lightbox"
          style={{ flexDirection: 'column', gap: 10, padding: 12 }}
          onClick={() => setLbSrc(null)}
        >
          <div
            style={{ display: 'flex', gap: 8, alignItems: 'center', zIndex: 2 }}
            onClick={(e) => e.stopPropagation()}
          >
            <button className="ac-map-tool" onClick={() => setLbScale((s) => Math.max(0.5, +(s - 0.25).toFixed(2)))}>−</button>
            <span className="mono" style={{ color: '#fff', fontSize: 12, minWidth: 44, textAlign: 'center' }}>{Math.round(lbScale * 100)}%</span>
            <button className="ac-map-tool" onClick={() => setLbScale((s) => Math.min(5, +(s + 0.25).toFixed(2)))}>+</button>
            <button className="ac-map-tool" onClick={() => { setLbScale(1); setLbPos({ x: 0, y: 0 }); }}>Reset</button>
            <a className="ac-map-tool" href={lbSrc} target="_blank" rel="noopener noreferrer" download>↓ PNG</a>
            <button className="ac-map-tool" onClick={() => setLbSrc(null)}>✕ Close</button>
          </div>
          <div
            style={{ flex: 1, width: '100%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'grab' }}
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => {
              e.preventDefault();
              setLbScale((s) => Math.min(5, Math.max(0.5, +(s + (e.deltaY < 0 ? 0.2 : -0.2)).toFixed(2))));
            }}
            onDoubleClick={() => { if (lbScale > 1.2) { setLbScale(1); setLbPos({ x: 0, y: 0 }); } else setLbScale(2.2); }}
            onMouseDown={(e) => { lbDrag.current = { active: true, sx: e.clientX, sy: e.clientY, ox: lbPos.x, oy: lbPos.y }; }}
            onMouseMove={(e) => {
              if (!lbDrag.current.active) return;
              setLbPos({ x: lbDrag.current.ox + (e.clientX - lbDrag.current.sx), y: lbDrag.current.oy + (e.clientY - lbDrag.current.sy) });
            }}
            onMouseUp={() => { lbDrag.current.active = false; }}
            onMouseLeave={() => { lbDrag.current.active = false; }}
          >
            <ProductImage
              src={lbSrc}
              alt="Full resolution forecast map"
              style={{
                maxWidth: '94vw',
                maxHeight: '86vh',
                pointerEvents: 'none',
                transform: `translate(${lbPos.x}px, ${lbPos.y}px) scale(${lbScale})`,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
