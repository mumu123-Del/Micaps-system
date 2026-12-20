import { afterCommit } from '@/lib/afterCommit';
import { ProductImage } from '@/components/ProductImage';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CAT_META,
  CORE_HAZARDS,
  HAZARDS,
  HAZARD_LEGENDS,
  MAX_DAYS,
  REGIONS,
  REG_BY_CODE,
  TRIAL_HAZARDS,
  analyzeOutlookDays,
  availableDays,
  availableRegions,
  dayDate,
  formatRunLabel,
  formatShortDate,
  formatValidWindow,
  formatWeekday,
  imgUrl,
  reverseGeocode,
  type CatLevel,
  type DayAnalysis,
} from '../../data/anvilcast';
import {
  fetchSevereGrid,
  formatPct,
  peakLocation,
  preloadImage,
  type SevereGrid,
} from '../../data/severeEngine';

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
  theme, runs, run, onRunChange, regionCode, onRegionChange,
  hazard, onHazardChange, day, onDayChange, onOpenSpot,
}) => {
  const [view, setView] = useState<ViewMode>('latest');
  const [analysis, setAnalysis] = useState<DayAnalysis[]>([]);
  const [days, setDays] = useState<number[]>([]);
  const [regionIds, setRegionIds] = useState<string[]>([]);
  const [grid, setGrid] = useState<SevereGrid | null>(null);
  const [imgErr, setImgErr] = useState(false);
  const [showTrial, setShowTrial] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loopMs, setLoopMs] = useState(750);
  const [peakPlace, setPeakPlace] = useState('');
  const [analyzing, setAnalyzing] = useState(true);
  const [copied, setCopied] = useState(false);

  const [lbSrc, setLbSrc] = useState<string | null>(null);
  const [lbScale, setLbScale] = useState(1);
  const [lbPos, setLbPos] = useState({ x: 0, y: 0 });
  const lbDrag = useRef({ active: false, sx: 0, sy: 0, ox: 0, oy: 0 });
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const reg = REG_BY_CODE[regionCode] || REG_BY_CODE.us;
  const effHazard = hazard === 'hazards' ? 'categorical' : hazard;
  const visibleHazards = showTrial ? HAZARDS : CORE_HAZARDS;

  /* ── availability ── */
  useEffect(() => {
    let active = true;
    availableRegions(run, theme).then((ids) => { if (active) setRegionIds(ids); });
    availableDays(run, reg.id, theme).then((d) => {
      if (!active) return;
      setDays(d);
      if (d.length && !d.includes(day)) onDayChange(d[0]);
    });
    return () => { active = false; };
  }, [run, reg.id, theme, day, onDayChange]);

  /* ── categorical levels read from the published outlook images ── */
  useEffect(() => afterCommit(() => {
    let active = true;
    setAnalyzing(true);
    analyzeOutlookDays(run, reg.id, theme).then((res) => {
      if (!active) return;
      setAnalysis(res);
      setAnalyzing(false);
    });
    return () => { active = false; };
  }), [run, reg.id, theme]);

  /* ── numeric detail computed from live NWP fields ── */
  useEffect(() => {
    let active = true;
    const bbox = reg.bbox || [-58, 74, -180, 180];
    fetchSevereGrid({ south: bbox[0], north: bbox[1], west: bbox[2], east: bbox[3] }, 14, 5, 4)
      .then((g) => { if (active) setGrid(g); })
      .catch(() => { if (active) setGrid(null); });
    return () => { active = false; };
  }, [reg.id, reg.bbox]);

  /* ── preloading ── */
  useEffect(() => {
    const prev = days.length ? days[Math.max(0, days.indexOf(day) - 1)] : 1;
    const next = days.length ? days[Math.min(days.length - 1, days.indexOf(day) + 1)] : 1;
    if (next) preloadImage(imgUrl(run, effHazard, reg.id, next, theme));
    if (prev) preloadImage(imgUrl(run, effHazard, reg.id, prev, theme));
    for (const h of CORE_HAZARDS) {
      if (h.id !== 'hazards' && h.id !== effHazard) preloadImage(imgUrl(run, h.id, reg.id, day, theme));
    }
    preloadImage(imgUrl(run, effHazard, reg.id, day, theme === 'dark' ? 'light' : 'dark'));
  }, [run, effHazard, reg.id, day, theme, days]);

  /* ── playback ── */
  useEffect(() => {
    if (!playing || !days.length) return;
    for (const d of days) preloadImage(imgUrl(run, effHazard, reg.id, d, theme));
    const t = window.setInterval(() => {
      const i = days.indexOf(day);
      onDayChange(days[(i + 1) % days.length]);
    }, loopMs);
    return () => window.clearInterval(t);
  }, [playing, day, days, loopMs, onDayChange, run, effHazard, reg.id, theme]);

  /* ── keyboard ── */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t && ['INPUT', 'SELECT', 'TEXTAREA'].includes(t.tagName)) return;
      if (e.key === 'Escape' && lbSrc) { setLbSrc(null); return; }
      if (e.key === 'ArrowRight') { setPlaying(false); onDayChange(days[(days.indexOf(day) + 1) % days.length] || 1); }
      else if (e.key === 'ArrowLeft') { setPlaying(false); onDayChange(days[(days.indexOf(day) - 1 + days.length) % days.length] || 1); }
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const idx = visibleHazards.findIndex((h) => h.id === hazard);
        const nextIdx = e.key === 'ArrowDown'
          ? (idx + 1) % visibleHazards.length
          : (idx - 1 + visibleHazards.length) % visibleHazards.length;
        onHazardChange(visibleHazards[nextIdx].id);
      } else if (e.key === ' ') { e.preventDefault(); setPlaying((p) => !p); }
      else if (/^[1-9]$/.test(e.key)) {
        const d = Number(e.key);
        if (days.includes(d)) { setPlaying(false); onDayChange(d); }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [day, days, hazard, visibleHazards, lbSrc, onDayChange, onHazardChange]);

  const levelByDay = useMemo(() => {
    const m: Record<number, CatLevel> = {};
    for (const a of analysis) m[a.day] = a.level;
    return m;
  }, [analysis]);

  const dayIdx = Math.max(0, day - 1);
  const daySlice = useMemo(() => grid?.days?.[dayIdx] || [], [grid, dayIdx]);
  const cur = {
    tor: daySlice.reduce((m, p) => Math.max(m, p.tor), 0),
    hail: daySlice.reduce((m, p) => Math.max(m, p.hail), 0),
    wind: daySlice.reduce((m, p) => Math.max(m, p.wind), 0),
    ltg: daySlice.reduce((m, p) => Math.max(m, p.ltg), 0),
  };

  const peak = useMemo(() => {
    const p = peakLocation(daySlice, hazard === 'tornado' ? 'tor' : hazard === 'hail' ? 'hail' : hazard === 'wind' ? 'wind' : 'ltg');
    return p;
  }, [daySlice, hazard]);

  useEffect(() => afterCommit(() => {
    let active = true;
    if (!peak) { setPeakPlace(''); return; }
    reverseGeocode(peak.lat, peak.lon).then((n) => { if (active) setPeakPlace(n); });
    return () => { active = false; };
  }), [peak]);

  const mainUrl = imgUrl(run, effHazard, reg.id, day, theme);
  const hazObj = HAZARDS.find((h) => h.id === hazard) || HAZARDS[0];
  const curDate = dayDate(run, day, reg.labelTz || 0);
  const validStr = formatValidWindow(run, day, reg.dayStart);
  const activeLegend = HAZARD_LEGENDS[effHazard];

  const historyItems = useMemo(() => {
    const targetMs = Date.UTC(2026, 11, 10) + (day - 1) * 86400000;
    const list: Array<{ r: string; eqDay: number }> = [];
    for (const r of runs.slice(0, 14)) {
      const parts = r.split('/');
      const dt = parts[parts.length - 1] || '';
      const rMs = Date.UTC(Number(dt.slice(0, 4)), Number(dt.slice(4, 6)) - 1, Number(dt.slice(6, 8)));
      const diff = Math.round((targetMs - rMs) / 86400000) + 1;
      if (diff >= 1 && diff <= MAX_DAYS) list.push({ r, eqDay: diff });
    }
    return list;
  }, [runs, day]);

  const groupedRegions = useMemo(() => {
    const groups: Record<string, typeof REGIONS> = {};
    for (const r of REGIONS) {
      if (regionIds.length && !regionIds.includes(r.id)) continue;
      if (!groups[r.group]) groups[r.group] = [];
      groups[r.group].push(r);
    }
    return groups;
  }, [regionIds]);

  const copyShare = () => {
    const url = `${window.location.origin}${window.location.pathname}#anvilcast/forecast/${reg.code}/${hazard}/d${day}`;
    navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); });
  };

  const dayHasImage = days.includes(day);

  return (
    <div>
      <div className="ac-fc-subbar">
        <div className="ac-fc-subbar-row">
          <div className="ac-fc-field">
            <label className="ac-fc-label" htmlFor="ac-region-select">Region</label>
            <select id="ac-region-select" className="ac-fc-sel" value={regionCode}
              onChange={(e) => { setImgErr(false); onRegionChange(e.target.value); }}>
              {Object.entries(groupedRegions).map(([grp, list]) => (
                <optgroup key={grp} label={grp}>
                  {list.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
                </optgroup>
              ))}
            </select>
          </div>
          <div className="ac-fc-field">
            <label className="ac-fc-label" htmlFor="ac-run-select">Run</label>
            <select id="ac-run-select" className="ac-fc-sel mono" value={run} onChange={(e) => { setImgErr(false); onRunChange(e.target.value); }}>
              {runs.slice(0, 30).map((r) => <option key={r} value={r}>{formatRunLabel(r)}</option>)}
            </select>
          </div>
          <button className="ac-btn-secondary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => setShowTrial(!showTrial)}>
            {showTrial ? '− Hide 8 trial layers' : '+ 8 trial layers'}
          </button>
          <div className="mono" style={{ marginLeft: 'auto', fontSize: 11, color: 'var(--faint)' }}>
            ←/→ day · ↑/↓ hazard · Space loop · 1–9 jump
          </div>
        </div>
      </div>

      <div className="ac-fc-shell">
        <aside className="ac-fc-left" aria-label="Hazard and day selector">
          <div>
            <div className="ac-fc-side-head"><span>Hazard</span><span>max</span></div>
            <div className="ac-haz-list" role="tablist">
              {visibleHazards.map((h) => {
                const val = h.id === 'tornado' ? cur.tor : h.id === 'hail' ? cur.hail : h.id === 'wind' ? cur.wind : h.id === 'lightning' ? cur.ltg : undefined;
                return (
                  <button key={h.id} className={`ac-haz-item ${hazard === h.id ? 'active' : ''}`}
                    onClick={() => { setImgErr(false); onHazardChange(h.id); }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <span className="ac-haz-dot" style={{ background: h.color }} />
                      {h.label}
                      {h.trial && <span className="mono" style={{ fontSize: 9, color: 'var(--accent-2)' }}>TRIAL</span>}
                    </span>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--faint)' }}>
                      {h.id === 'categorical' ? (levelByDay[day] ? CAT_META[levelByDay[day]].code : '—')
                        : h.id === 'hazards' ? '2×2'
                          : val !== undefined ? formatPct(val) : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="ac-fc-side-head"><span>Day</span><span>{days.length} published</span></div>
            <div className="ac-day-list" role="tablist">
              {days.length ? days.map((d) => {
                const dt = dayDate(run, d, reg.labelTz || 0);
                const lvl = levelByDay[d] || 'none';
                const meta = CAT_META[lvl];
                return (
                  <button key={d} className={`ac-day-item ${day === d ? 'active' : ''}`}
                    onClick={() => { setPlaying(false); setImgErr(false); onDayChange(d); }}>
                    <span>
                      <strong className="mono" style={{ fontSize: 12 }}>D{String(d).padStart(2, '0')}</strong>{' '}
                      <span style={{ fontSize: 12, color: 'var(--muted)' }}>{formatWeekday(dt)} {formatShortDate(dt)}</span>
                    </span>
                    {lvl !== 'none' && (
                      <span className="ac-cat-pill" style={{ background: meta.color, color: lvl === 'tstm' || lvl === 'mdt' || lvl === 'high' ? '#fff' : '#111' }}>
                        {meta.code}
                      </span>
                    )}
                  </button>
                );
              }) : (
                <div style={{ fontSize: 12, color: 'var(--faint)', padding: '6px 8px' }}>Loading published days…</div>
              )}
            </div>
          </div>
        </aside>

        <div className="ac-fc-center">
          <div className="ac-valid-bar">
            <h1>{reg.name} · {hazObj.label} · Day {day} ({formatWeekday(curDate)} {formatShortDate(curDate)})</h1>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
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

          <div className="ac-legend-strip">
            <div className="ac-legend-items">
              {hazard === 'categorical' ? (
                <>
                  {(['tstm', 'mrgl', 'slgt', 'enh', 'mdt', 'high'] as CatLevel[]).map((c) => (
                    <span key={c} className="ac-legend-chip"><i style={{ background: CAT_META[c].color }} />{CAT_META[c].code}</span>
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
                    <span key={st.pct} className="ac-legend-chip"><i style={{ background: st.color }} />{st.pct}</span>
                  ))}
                  <span style={{ color: 'var(--border-2)', margin: '0 4px' }}>|</span>
                  <span className="ac-legend-chip"><i className="ac-cig-sw d1" style={{ width: 14, height: 12 }} />CIG1</span>
                  <span className="ac-legend-chip"><i className="ac-cig-sw d2" style={{ width: 14, height: 12 }} />CIG2</span>
                  <span className="ac-cig-sw d3" style={{ width: 14, height: 12 }} />
                </>
              )}
            </div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--faint)' }}>VALID {validStr}</div>
          </div>

          <div className="ac-timeline">
            <div className="ac-tl-head" style={{ alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button className="ac-view-btn" style={{ border: '1px solid var(--border)', padding: '2px 8px' }}
                  onClick={() => { setPlaying(false); const i = days.indexOf(day); onDayChange(days[(i - 1 + days.length) % days.length] || 1); }}>‹</button>
                <button className={`ac-view-btn ${playing ? 'active' : ''}`} style={{ border: '1px solid var(--border)', padding: '2px 10px' }}
                  onClick={() => setPlaying((p) => !p)}>{playing ? '⏸ Pause' : '▶ Loop'}</button>
                <button className="ac-view-btn" style={{ border: '1px solid var(--border)', padding: '2px 8px' }}
                  onClick={() => { setPlaying(false); const i = days.indexOf(day); onDayChange(days[(i + 1) % days.length] || 1); }}>›</button>
                <select className="ac-fc-sel mono" style={{ padding: '2px 6px', fontSize: 10.5 }} value={loopMs} onChange={(e) => setLoopMs(Number(e.target.value))}>
                  <option value={1200}>0.8×</option><option value={750}>1×</option><option value={400}>2×</option>
                </select>
              </div>
              <span>Categorical level per published day {analyzing ? '(reading outlook images…)' : ''}</span>
            </div>
            <div className="ac-tl-grid" role="tablist">
              {days.map((d) => {
                const dt = dayDate(run, d, reg.labelTz || 0);
                const lvl = levelByDay[d] || 'none';
                return (
                  <button key={d} className={`ac-tl-cell ${day === d ? 'active' : ''}`}
                    onClick={() => { setPlaying(false); setImgErr(false); onDayChange(d); }}>
                    <span className="mono">D{String(d).padStart(2, '0')}</span>
                    <span>{formatShortDate(dt).replace(' ', '/')}</span>
                    <span className="ac-tl-bar" style={{ background: CAT_META[lvl].color }} />
                  </button>
                );
              })}
            </div>
          </div>

          {view === 'latest' && hazard !== 'hazards' && (
            <div className="ac-map-wrap"
              onTouchStart={(e) => { const t = e.touches[0]; swipeStart.current = { x: t.clientX, y: t.clientY }; }}
              onTouchEnd={(e) => {
                if (!swipeStart.current) return;
                const t = e.changedTouches[0];
                const dx = t.clientX - swipeStart.current.x;
                const dy = t.clientY - swipeStart.current.y;
                swipeStart.current = null;
                if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
                  setPlaying(false);
                  const i = days.indexOf(day);
                  onDayChange(dx < 0 ? days[(i + 1) % days.length] : days[(i - 1 + days.length) % days.length]);
                }
              }}>
              {!imgErr && dayHasImage ? (
                <ProductImage key={mainUrl} src={mainUrl} alt={`${reg.name} ${hazObj.label} Day ${day}`}
                  onError={() => setImgErr(true)}
                  onClick={() => { setLbSrc(mainUrl); setLbScale(1); setLbPos({ x: 0, y: 0 }); }} />
              ) : (
                <div style={{ padding: 48, textAlign: 'center', color: 'var(--muted)' }}>
                  <p>{dayHasImage ? `Map image unavailable for this layer (${hazObj.label}).` : `No published outlook for ${reg.name} on Day ${day}.`}</p>
                  <button className="ac-btn-secondary" onClick={() => setImgErr(false)}>Retry</button>
                </div>
              )}
              <div className="ac-map-tools">
                <a className="ac-map-tool" href={mainUrl} target="_blank" rel="noopener noreferrer" download>↓ PNG</a>
                <button className="ac-map-tool" onClick={() => { setLbSrc(mainUrl); setLbScale(1); setLbPos({ x: 0, y: 0 }); }}>⤢ Zoom</button>
              </div>
            </div>
          )}

          {view === 'latest' && hazard === 'hazards' && (
            <div className="ac-quad">
              {(['tornado', 'hail', 'wind', 'lightning'] as const).map((hz) => (
                <div key={hz} className="ac-quad-cell" onClick={() => onHazardChange(hz)}>
                  <span className="ac-quad-label">{hz.toUpperCase()}</span>
                  <ProductImage src={imgUrl(run, hz, reg.id, day, theme)} alt={hz} loading="lazy"
                    onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />
                </div>
              ))}
            </div>
          )}

          {view === 'alldays' && (
            <div className="ac-thumb-grid">
              {days.map((d) => {
                const dt = dayDate(run, d, reg.labelTz || 0);
                const lvl = levelByDay[d] || 'none';
                return (
                  <button key={d} className={`ac-thumb-card ${day === d ? 'active' : ''}`}
                    onClick={() => { onDayChange(d); setView('latest'); }}>
                    <ProductImage src={imgUrl(run, effHazard, reg.id, d, theme)} alt={`Day ${d}`} loading="lazy" />
                    <div className="ac-thumb-cap">
                      <span>D{d} · {formatShortDate(dt)}</span>
                      <span style={{ color: CAT_META[lvl].color }}>{CAT_META[lvl].code}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {view === 'history' && (
            <div>
              <div style={{ marginBottom: 12, fontSize: 13.5, color: 'var(--muted)' }}>
                Run-to-run comparison for <strong style={{ color: 'var(--text)' }}>Day {day} lead</strong> ({reg.name} · {hazObj.label}) — {historyItems.length} runs
              </div>
              <div className="ac-thumb-grid">
                {historyItems.map(({ r, eqDay }) => (
                  <button key={r} className={`ac-thumb-card ${r === run ? 'active' : ''}`}
                    onClick={() => { onRunChange(r); onDayChange(eqDay); setView('latest'); }}>
                    <ProductImage src={imgUrl(r, effHazard, reg.id, eqDay, theme)} alt={r} loading="lazy"
                      onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />
                    <div className="ac-thumb-cap"><span>{formatRunLabel(r).slice(5)}</span><span>Lead D{eqDay}</span></div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <aside className="ac-fc-right" aria-label="Day summary">
          <div>
            <div className="ac-fc-side-head"><span>Hazard probabilities</span><span>Day {day}</span></div>
            <div className="ac-haz-breakdown">
              {[
                { id: 'tornado', label: 'Tornado', p: cur.tor, color: 'var(--haz-tor)' },
                { id: 'hail', label: 'Hail', p: cur.hail, color: 'var(--haz-hail)' },
                { id: 'wind', label: 'Wind', p: cur.wind, color: 'var(--haz-wind)' },
                { id: 'lightning', label: 'Lightning', p: cur.ltg, color: 'var(--haz-ltg)' },
              ].map((row) => (
                <div key={row.id} className="ac-hb-row" style={{ cursor: 'pointer' }} onClick={() => onHazardChange(row.id)}>
                  <div className="top"><span>{row.label}</span><b className="mono">{grid ? formatPct(row.p) : '…'}</b></div>
                  <div className="ac-hb-track">
                    <div className="ac-hb-fill" style={{ width: `${Math.min(100, row.p * 100)}%`, background: row.color }} />
                  </div>
                </div>
              ))}
            </div>
            <p style={{ fontSize: 10.5, color: 'var(--faint)', margin: '6px 0 0' }}>
              Computed from live NWP fields (CAPE · 0-6 km shear · gusts · precipitation) over the {reg.name} domain.
            </p>
          </div>

          {showTrial && (
            <div>
              <div className="ac-fc-side-head"><span>Published layers</span><span>trial</span></div>
              <div className="ac-meta-list">
                {TRIAL_HAZARDS.map((th) => (
                  <div key={th.id} className="ac-meta-row" style={{ cursor: 'pointer' }} onClick={() => onHazardChange(th.id)}>
                    <span>{th.label}</span>
                    <b>{th.id === 'gusts' ? '—' : 'published'}</b>
                  </div>
                ))}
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
              <div className="ac-meta-row"><span>Day window</span><b>{String(reg.dayStart).padStart(2, '0')}Z–{String(reg.dayStart).padStart(2, '0')}Z</b></div>
              <div className="ac-meta-row"><span>Published days</span><b>{days.length}/14</b></div>
              <div className="ac-meta-row"><span>Cadence</span><b>Daily (4×)</b></div>
            </div>
          </div>

          <div>
            <div className="ac-fc-side-head"><span>Peak signal</span><span>max</span></div>
            <button className="ac-peak-card"
              onClick={() => { if (peak) onOpenSpot(peak.lat, peak.lon, peakPlace || `${reg.name} peak`); }}>
              <div>
                <div className="ac-peak-title">
                  {peak ? `${hazObj.label} ${formatPct(hazard === 'tornado' ? peak.tor : hazard === 'hail' ? peak.hail : hazard === 'wind' ? peak.wind : peak.ltg)}` : grid ? 'Low signal' : 'Loading…'}
                </div>
                <div className="ac-peak-sub">
                  {peak ? `${peakPlace || 'Locating…'} · CAPE ${peak.cape} J/kg · shear ${peak.shear} m/s` : 'Inspect local spot forecast'}
                </div>
              </div>
              <span style={{ color: 'var(--accent)' }}>→</span>
            </button>
          </div>
        </aside>
      </div>

      {lbSrc && (
        <div className="ac-lightbox" style={{ flexDirection: 'column', gap: 10, padding: 12 }} onClick={() => setLbSrc(null)}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', zIndex: 2 }} onClick={(e) => e.stopPropagation()}>
            <button className="ac-map-tool" onClick={() => setLbScale((s) => Math.max(0.5, +(s - 0.25).toFixed(2)))}>−</button>
            <span className="mono" style={{ color: '#fff', fontSize: 12, minWidth: 44, textAlign: 'center' }}>{Math.round(lbScale * 100)}%</span>
            <button className="ac-map-tool" onClick={() => setLbScale((s) => Math.min(5, +(s + 0.25).toFixed(2)))}>+</button>
            <button className="ac-map-tool" onClick={() => { setLbScale(1); setLbPos({ x: 0, y: 0 }); }}>Reset</button>
            <a className="ac-map-tool" href={lbSrc} target="_blank" rel="noopener noreferrer" download>↓ PNG</a>
            <button className="ac-map-tool" onClick={() => setLbSrc(null)}>✕ Close</button>
          </div>
          <div style={{ flex: 1, width: '100%', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'grab' }}
            onClick={(e) => e.stopPropagation()}
            onWheel={(e) => { e.preventDefault(); setLbScale((s) => Math.min(5, Math.max(0.5, +(s + (e.deltaY < 0 ? 0.2 : -0.2)).toFixed(2)))); }}
            onDoubleClick={() => { if (lbScale > 1.2) { setLbScale(1); setLbPos({ x: 0, y: 0 }); } else setLbScale(2.2); }}
            onMouseDown={(e) => { lbDrag.current = { active: true, sx: e.clientX, sy: e.clientY, ox: lbPos.x, oy: lbPos.y }; }}
            onMouseMove={(e) => { if (!lbDrag.current.active) return; setLbPos({ x: lbDrag.current.ox + (e.clientX - lbDrag.current.sx), y: lbDrag.current.oy + (e.clientY - lbDrag.current.sy) }); }}
            onMouseUp={() => { lbDrag.current.active = false; }}
            onMouseLeave={() => { lbDrag.current.active = false; }}>
            <ProductImage src={lbSrc} alt="Full resolution forecast map" style={{ maxWidth: '94vw', maxHeight: '86vh', pointerEvents: 'none', transform: `translate(${lbPos.x}px, ${lbPos.y}px) scale(${lbScale})` }} />
          </div>
        </div>
      )}
    </div>
  );
};
