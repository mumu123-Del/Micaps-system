
import { afterCommit } from '@/lib/afterCommit';
import { ProductImage } from '@/components/ProductImage';
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useEffect, useMemo, useState } from 'react';
import {
  CAT_META,
  HAZARDS,
  MAX_DAYS,
  REGIONS,
  REG_BY_CODE,
  catFromProb,
  dayDate,
  fetchSummary,
  formatPct,
  formatRunLabel,
  formatShortDate,
  formatValidWindow,
  formatWeekday,
  imgUrl,
  parseRunDate,
  type CatLevel,
  type SummaryJson,
} from '../../data/anvilcast';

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
  const [lightbox, setLightbox] = useState<string | null>(null);

  const reg = REG_BY_CODE[regionCode] || REG_BY_CODE.us;
  const effHazard = hazard === 'hazards' ? 'categorical' : hazard;

  useEffect(() => afterCommit(() => {
    let active = true;
    setSummary(null);
    fetchSummary(run, reg.id).then((s) => {
      if (active) setSummary(s);
    });
    return () => {
      active = false;
    };
  }), [run, reg.id]);

  // Keyboard day navigation
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.key === 'ArrowRight') onDayChange(day < MAX_DAYS ? day + 1 : 1);
      if (e.key === 'ArrowLeft') onDayChange(day > 1 ? day - 1 : MAX_DAYS);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [day, onDayChange]);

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
    items.sort((a, b) => (b.peak!.p - a.peak!.p));
    return items[0];
  }, [curTor, curHail, curWind]);

  const mainUrl = imgUrl(run, effHazard, reg.id, day, theme);
  const hazObj = HAZARDS.find((h) => h.id === hazard) || HAZARDS[0];
  const curDate = dayDate(run, day, reg.labelTz || 0);
  const validStr = formatValidWindow(run, day, reg.dayStart);

  // History items: same target calendar date across recent runs
  const historyItems = useMemo(() => {
    const targetMs = parseRunDate(run).getTime() + (day - 1) * 86400000;
    const list: Array<{ r: string; eqDay: number }> = [];
    for (const r of runs.slice(0, 12)) {
      const rMs = parseRunDate(r).getTime();
      const diffDays = Math.round((targetMs - rMs) / 86400000) + 1;
      if (diffDays >= 1 && diffDays <= MAX_DAYS) {
        list.push({ r, eqDay: diffDays });
      }
    }
    return list;
  }, [runs, run, day]);

  const groupedRegions = useMemo(() => {
    const groups: Record<string, typeof REGIONS> = {};
    for (const r of REGIONS) {
      if (!groups[r.group]) groups[r.group] = [];
      groups[r.group].push(r);
    }
    return groups;
  }, []);

  return (
    <div>
      {/* Subbar */}
      <div className="ac-fc-subbar">
        <div className="ac-fc-subbar-row">
          <div className="ac-fc-field">
            <label className="ac-fc-label" htmlFor="ac-region-select"><BusinessText text="Region" /></label>
            <select
              id="ac-region-select"
              className="ac-fc-sel"
              value={regionCode}
              onChange={(e) => onRegionChange(e.target.value)}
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
            <label className="ac-fc-label" htmlFor="ac-run-select"><BusinessText text="Run" /></label>
            <select
              id="ac-run-select"
              className="ac-fc-sel mono"
              value={run}
              onChange={(e) => onRunChange(e.target.value)}
            >
              {runs.slice(0, 30).map((r) => (
                <option key={r} value={r}>{formatRunLabel(r)}</option>
              ))}
            </select>
          </div>
          <div className="mono" style={{ marginLeft: 'auto', fontSize: 11.5, color: 'var(--faint)' }}><BusinessText text="Use ← / → keys to step days" /></div>
        </div>
      </div>

      {/* 3-column shell */}
      <div className="ac-fc-shell">
        {/* LEFT RAIL */}
        <aside className="ac-fc-left" aria-label="Hazard and day selector">
          <div>
            <div className="ac-fc-side-head"><span><BusinessText text="Hazard" /></span><span><BusinessText text="max" /></span></div>
            <div className="ac-haz-list" role="tablist">
              {HAZARDS.map((h) => {
                const maxVal =
                  h.id === 'tornado' ? curTor?.p :
                  h.id === 'hail' ? curHail?.p :
                  h.id === 'wind' ? curWind?.p :
                  h.id === 'lightning' ? curLtg?.p : undefined;
                return (
                  <button
                    key={h.id}
                    className={`ac-haz-item ${hazard === h.id ? 'active' : ''}`}
                    onClick={() => onHazardChange(h.id)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <span className="ac-haz-dot" style={{ background: h.color }} />
                      {h.label}
                    </span>
                    <span className="mono" style={{ fontSize: 11.5, color: 'var(--faint)' }}>
                      {h.id === 'categorical' ? CAT_META[dayCats[day]].code : maxVal !== undefined ? formatPct(maxVal) : '2×2'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="ac-fc-side-head"><span><BusinessText text="Day" /></span><span><BusinessText text="D01–D14" /></span></div>
            <div className="ac-day-list" role="tablist">
              {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => {
                const dt = dayDate(run, d, reg.labelTz || 0);
                const cat = dayCats[d];
                const meta = CAT_META[cat];
                return (
                  <button
                    key={d}
                    className={`ac-day-item ${day === d ? 'active' : ''}`}
                    onClick={() => onDayChange(d)}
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
            <h1>{reg.name} · {hazObj.label}<BusinessText text="· Day" />{day} ({formatWeekday(curDate)} {formatShortDate(curDate)})</h1>
            <div className="ac-view-switch" role="tablist" aria-label="View">
              <button className={`ac-view-btn ${view === 'latest' ? 'active' : ''}`} onClick={() => setView('latest')}>
                <span>◻</span><BusinessText text="Day" /></button>
              <button className={`ac-view-btn ${view === 'alldays' ? 'active' : ''}`} onClick={() => setView('alldays')}>
                <span>⊞</span><BusinessText text="All" /></button>
              <button className={`ac-view-btn ${view === 'history' ? 'active' : ''}`} onClick={() => setView('history')}>
                <span>↺</span><BusinessText text="History" /></button>
            </div>
          </div>

          {/* Legend strip */}
          <div className="ac-legend-strip">
            <div className="ac-legend-items">
              {(['tstm', 'mrgl', 'slgt', 'enh', 'mdt', 'high'] as CatLevel[]).map((c) => (
                <span key={c} className="ac-legend-chip">
                  <i style={{ background: CAT_META[c].color }} />
                  {CAT_META[c].code}
                </span>
              ))}
              <span style={{ color: 'var(--border-2)', margin: '0 4px' }}>|</span>
              <span className="ac-legend-chip"><i className="ac-cig-sw d1" style={{ width: 14, height: 12 }} /><BusinessText text="CIG1" /></span>
              <span className="ac-legend-chip"><i className="ac-cig-sw d2" style={{ width: 14, height: 12 }} /><BusinessText text="CIG2" /></span>
              <span className="ac-legend-chip"><i className="ac-cig-sw d3" style={{ width: 14, height: 12 }} /><BusinessText text="CIG3" /></span>
            </div>
            <div className="mono" style={{ fontSize: 11, color: 'var(--faint)' }}><BusinessText text="VALID" />{validStr}</div>
          </div>

          {/* 14-day timeline */}
          <div className="ac-timeline">
            <div className="ac-tl-head">
              <span><BusinessText text="14-day outlook" /></span>
              <span><BusinessText text="Peak categorical per day" /></span>
            </div>
            <div className="ac-tl-grid" role="tablist">
              {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => {
                const dt = dayDate(run, d, reg.labelTz || 0);
                const cat = dayCats[d];
                return (
                  <button
                    key={d}
                    className={`ac-tl-cell ${day === d ? 'active' : ''}`}
                    onClick={() => onDayChange(d)}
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
            <div className="ac-map-wrap">
              <ProductImage
                src={mainUrl}
                alt={`${reg.name} ${hazObj.label} Day ${day}`}
                onLoadStart={() => setLoadingImg(true)}
                onLoad={() => setLoadingImg(false)}
                onError={() => setLoadingImg(false)}
                onClick={() => setLightbox(mainUrl)}
                style={{ opacity: loadingImg ? 0.65 : 1, transition: 'opacity 0.2s' }}
              />
              <div className="ac-map-tools">
                <a className="ac-map-tool" href={mainUrl} target="_blank" rel="noopener noreferrer" download><BusinessText text="↓ Download PNG" /></a>
                <button className="ac-map-tool" onClick={() => setLightbox(mainUrl)}><BusinessText text="⤢ Zoom" /></button>
              </div>
            </div>
          )}

          {view === 'latest' && hazard === 'hazards' && (
            <div className="ac-quad">
              {(['tornado', 'hail', 'wind', 'lightning'] as const).map((hz) => {
                const u = imgUrl(run, hz, reg.id, day, theme);
                return (
                  <div key={hz} className="ac-quad-cell" onClick={() => onHazardChange(hz)}>
                    <span className="ac-quad-label">{hz.toUpperCase()}</span>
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
                return (
                  <button
                    key={d}
                    className={`ac-thumb-card ${day === d ? 'active' : ''}`}
                    onClick={() => { onDayChange(d); setView('latest'); }}
                  >
                    <ProductImage src={u} alt={`Day ${d}`} loading="lazy" />
                    <div className="ac-thumb-cap">
                      <span><BusinessText text="Day" />{d}</span>
                      <span>{formatShortDate(dt)}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {view === 'history' && (
            <div>
              <div style={{ marginBottom: 12, fontSize: 13.5, color: 'var(--muted)' }}><BusinessText text="Run-to-run comparison for" /><strong style={{ color: 'var(--text)' }}>{formatWeekday(curDate)}, {formatShortDate(curDate)}</strong> ({reg.name} · {hazObj.label})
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
                        <span>D{eqDay}</span>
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
            <div className="ac-fc-side-head"><span><BusinessText text="Hazard probabilities" /></span><span><BusinessText text="Day" />{day}</span></div>
            <div className="ac-haz-breakdown">
              {[
                { label: 'Tornado', p: curTor?.p ?? 0, color: 'var(--haz-tor)' },
                { label: 'Hail', p: curHail?.p ?? 0, color: 'var(--haz-hail)' },
                { label: 'Wind', p: curWind?.p ?? 0, color: 'var(--haz-wind)' },
                { label: 'Lightning', p: curLtg?.p ?? 0, color: 'var(--haz-ltg)' },
              ].map((row) => (
                <div key={row.label} className="ac-hb-row">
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

          <div>
            <div className="ac-fc-side-head"><span><BusinessText text="Run metadata" /></span></div>
            <div className="ac-meta-list">
              <div className="ac-meta-row"><span><BusinessText text="Init" /></span><b>{formatRunLabel(run)}</b></div>
              <div className="ac-meta-row"><span><BusinessText text="Region" /></span><b>{reg.id.toUpperCase()}</b></div>
              <div className="ac-meta-row"><span><BusinessText text="Grid" /></span><b>0.25°</b></div>
              <div className="ac-meta-row"><span><BusinessText text="Horizon" /></span><b><BusinessText text="14 days" /></b></div>
              <div className="ac-meta-row"><span><BusinessText text="Day window" /></span><b>{String(reg.dayStart).padStart(2, '0')}<BusinessText text="Z–" />{String(reg.dayStart).padStart(2, '0')}Z</b></div>
              <div className="ac-meta-row"><span><BusinessText text="Cadence" /></span><b><BusinessText text="Daily (4×)" /></b></div>
            </div>
          </div>

          <div>
            <div className="ac-fc-side-head"><span><BusinessText text="Peak risk" /></span><span><BusinessText text="max" /></span></div>
            <button
              className="ac-peak-card"
              onClick={() => {
                if (peakSpot?.peak) {
                  onOpenSpot(
                    peakSpot.peak.lat,
                    peakSpot.peak.lon,
                    `${reg.name} Peak (${peakSpot.name})`
                  );
                }
              }}
            >
              <div>
                <div className="ac-peak-title">
                  {peakSpot ? `${peakSpot.name} · ${formatPct(peakSpot.peak!.p)}` : summary ? 'Low severe signal' : 'Loading…'}
                </div>
                <div className="ac-peak-sub">
                  {peakSpot ? `${peakSpot.peak!.lat.toFixed(2)}°, ${peakSpot.peak!.lon.toFixed(2)}° → Spot` : 'Inspect local spot forecast'}
                </div>
              </div>
              <span style={{ color: 'var(--accent)' }}>→</span>
            </button>
          </div>
        </aside>
      </div>

      {lightbox && (
        <div className="ac-lightbox" onClick={() => setLightbox(null)}>
          <ProductImage src={lightbox} alt="Full resolution forecast map" />
        </div>
      )}
    </div>
  );
};
