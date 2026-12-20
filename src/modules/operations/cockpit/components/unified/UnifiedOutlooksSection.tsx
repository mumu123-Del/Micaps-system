
import { afterCommit } from '@/lib/afterCommit';
import { ProductImage } from '@/components/ProductImage';
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ANVILCAST_ORIGIN,
  ARCHIVE_FALLBACK_RUN,
  CACHED_20261211_REGIONS,
  CAT_META,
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
  runDatetime,
  type CatLevel,
  type SummaryJson,
} from '../../data/anvilcast';
import {
  STORM_OUTLOOK,
  STORM_RISKS,
  resolvePlaceName,
  stormDateFor,
  stormFormatText,
  stormSafetyFor,
} from '../../data/stormPlaces';
import { LiveOutlookMap } from '../common/LiveOutlookMap';
import { StormMapViewer } from '../storm/StormMapViewer';
import type { SharedLocation } from './types';

interface Props {
  runs: string[];
  run: string;
  onRunChange: (r: string) => void;
  theme: 'dark' | 'light';
  onPickSpot: (loc: SharedLocation) => void;
}

const QUICK_REGIONS = [
  { code: 'us', cn: '美国', d: 1 },
  { code: 'ea', cn: '东亚', d: 1 },
  { code: 'sa', cn: '南美洲', d: 5 },
  { code: 'au', cn: '澳大利亚', d: 5 },
  { code: 'nz', cn: '新西兰', d: 5 },
  { code: 'gl', cn: '全球', d: 5 },
  { code: 'eu', cn: '欧洲', d: 3 },
];

const HAZ_CN: Record<string, string> = {
  categorical: '综合分级',
  hazards: '2×2 四宫格',
  tornado: '龙卷风',
  wind: '大风',
  hail: '冰雹',
  lightning: '闪电',
  flash_flood: '山洪',
  heavy_rain: '暴雨',
  snow: '降雪',
  freezing_rain: '冻雨',
  gusts: '强阵风',
  fog: '大雾',
  low_cloud: '低云',
  low_visibility: '低能见度',
};

type ViewMode = 'latest' | 'alldays' | 'history';

export const UnifiedOutlooksSection: React.FC<Props> = ({ runs, run, onRunChange, theme, onPickSpot }) => {
  const [regionCode, setRegionCode] = useState('us');
  const [hazard, setHazard] = useState('categorical');
  const [day, setDay] = useState(1);
  const [view, setView] = useState<ViewMode>('latest');
  const [mapMode, setMapMode] = useState<'auto' | 'live'>('auto');
  const [imgErr, setImgErr] = useState(false);
  const [activeImgRun, setActiveImgRun] = useState(run);
  const [summary, setSummary] = useState<SummaryJson | null>(null);
  const [playing, setPlaying] = useState(false);
  const [loopMs, setLoopMs] = useState(750);
  const [viewer, setViewer] = useState<{ src: string | null; title: string; meta: string }>({ src: null, title: '', meta: '' });
  const swipeRef = useRef<{ x: number; y: number } | null>(null);

  // Sample 14-day SPC text reader (Storm Center)
  const [sampleDay, setSampleDay] = useState(1);
  const [copiedFmt, setCopiedFmt] = useState(false);

  useEffect(() => afterCommit(() => { setActiveImgRun(run); }), [run]);

  const reg = REG_BY_CODE[regionCode] || REG_BY_CODE.us;
  const effHazard = hazard === 'hazards' ? 'categorical' : hazard;
  const hazObj = HAZARDS.find((h) => h.id === hazard) || HAZARDS[0];
  const dsh = getDayStart(reg, run);

  useEffect(() => afterCommit(() => {
    let active = true;
    setSummary(null);
    fetchSummary(run, reg.id).then((s) => { if (active) setSummary(s); });
    return () => { active = false; };
  }), [run, reg.id]);

  useEffect(() => {
    if (!playing) return;
    for (let d = 1; d <= MAX_DAYS; d++) preloadImage(imgUrl(activeImgRun, effHazard, reg.id, d, theme));
    const id = window.setInterval(() => setDay((d) => (d < MAX_DAYS ? d + 1 : 1)), loopMs);
    return () => window.clearInterval(id);
  }, [playing, loopMs, activeImgRun, effHazard, reg.id, theme]);

  const dayCats = useMemo(() => {
    const out: Record<number, CatLevel> = {};
    for (let d = 1; d <= MAX_DAYS; d++) {
      const k = String(d);
      out[d] = summary
        ? catFromProb(
            summary.hazards.tornado?.[k]?.p ?? 0,
            summary.hazards.hail?.[k]?.p ?? 0,
            summary.hazards.wind?.[k]?.p ?? 0,
            summary.hazards.lightning?.[k]?.p ?? 0
          )
        : 'none';
    }
    return out;
  }, [summary]);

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

  const historyItems = useMemo(() => {
    const targetMs = parseRunDate(run).getTime() + (day - 1) * 86400000;
    const list: Array<{ r: string; eqDay: number }> = [];
    for (const r of runs.slice(0, 14)) {
      const diff = Math.round((targetMs - parseRunDate(r).getTime()) / 86400000) + 1;
      if (diff >= 1 && diff <= MAX_DAYS) list.push({ r, eqDay: diff });
    }
    return list;
  }, [runs, run, day]);

  const curKey = String(day);
  const curTor = summary?.hazards.tornado?.[curKey];
  const curHail = summary?.hazards.hail?.[curKey];
  const curWind = summary?.hazards.wind?.[curKey];
  const curLtg = summary?.hazards.lightning?.[curKey];

  const peakSpot = useMemo(() => {
    const arr = [
      { name: '龙卷风 Tornado', peak: curTor },
      { name: '冰雹 Hail', peak: curHail },
      { name: '大风 Wind', peak: curWind },
    ].filter((x) => x.peak && x.peak.p > 0);
    arr.sort((a, b) => b.peak!.p - a.peak!.p);
    return arr[0] || null;
  }, [curTor, curHail, curWind]);

  const curDate = dayDate(run, day, reg.labelTz || 0);
  const validStr = formatValidWindow(run, day, dsh);
  const mainUrl = imgUrl(activeImgRun, effHazard, reg.id, day, theme);
  const useLiveMap = mapMode === 'live' || imgErr || Boolean(hazObj.trial) || !CACHED_20261211_REGIONS.has(reg.id);
  const activeLegend = HAZARD_LEGENDS[effHazard];
  const sample = STORM_OUTLOOK[sampleDay - 1];
  const sampleRisk = STORM_RISKS[sample.risk];

  return (
    <section className="u-section alt">
      <div className="u-container">
        <div className="u-sec-head">
          <div>
            <span className="u-sec-kicker"><BusinessText text="02 · 14-DAY SEVERE WEATHER OUTLOOKS (ANVILCAST × 风暴中心)" /></span>
            <h2><BusinessText text="全球 14 天强天气概率展望工作台" /></h2>
            <p className="u-sec-sub">
              合并 Anvilcast 26 个全球区域与风暴中心 7 大中文重点区域 · 13 种灾害图层（含 8 种试验图层）· Day / 2×2 / All / History 视图 · 14 天动画轮播与中文峰值地名解析。静态图缺失时自动渲染 Open-Meteo 实时交互图。
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
            <select className="u-btn" value={regionCode} onChange={(e) => { setRegionCode(e.target.value); setImgErr(false); setActiveImgRun(run); }} aria-label="26 区域选择">
              {Object.entries(groupedRegions).map(([grp, list]) => (
                <optgroup key={grp} label={grp}>
                  {list.map((r) => <option key={r.code} value={r.code}>{r.name}</option>)}
                </optgroup>
              ))}
            </select>
            <select className="u-btn mono" value={run} onChange={(e) => { onRunChange(e.target.value); setImgErr(false); }} aria-label="起报期次">
              {runs.slice(0, 24).map((r) => <option key={r} value={r}>{formatRunLabel(r)}</option>)}
            </select>
          </div>
        </div>

        {/* 7 Storm Center quick-region chips */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
          {QUICK_REGIONS.map((qr) => (
            <button
              key={qr.code}
              type="button"
              className={`u-btn sm ${regionCode === qr.code ? 'primary' : ''}`}
              onClick={() => { setRegionCode(qr.code); setImgErr(false); setActiveImgRun(run); }}
            >
              {qr.cn} ({qr.code.toUpperCase()})
            </button>
          ))}
          <button
            type="button"
            className="u-btn sm"
            style={{ marginLeft: 'auto', borderColor: mapMode === 'live' ? 'var(--u-ok)' : undefined, color: mapMode === 'live' ? 'var(--u-ok)' : undefined }}
            onClick={() => { setImgErr(false); setMapMode(mapMode === 'live' ? 'auto' : 'live'); }}
          >
            <BusinessText text={mapMode === 'live' ? '🗺 实时交互图 ON' : '🗺 切换实时交互图'} />
          </button>
        </div>

        {/* 3-column workbench */}
        <div className="u-outlook-shell">
          {/* Left: 13 hazard layers */}
          <div className="u-panel" style={{ padding: 12 }}>
            <div className="ac-fc-side-head"><span><BusinessText text="灾害图层 (13+)" /></span><span><BusinessText text="峰值" /></span></div>
            <div className="ac-haz-list">
              {HAZARDS.map((h) => {
                const maxVal = h.id !== 'categorical' && h.id !== 'hazards' ? summary?.hazards[h.id]?.[curKey]?.p : undefined;
                return (
                  <button
                    key={h.id}
                    type="button"
                    className={`ac-haz-item ${hazard === h.id ? 'active' : ''}`}
                    style={{ padding: '6px 8px', fontSize: 12 }}
                    onClick={() => { setHazard(h.id); setImgErr(false); }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      <span className="ac-haz-dot" style={{ background: h.color }} />
                      {HAZ_CN[h.id] || h.label}
                      {h.trial && <span className="mono" style={{ fontSize: 8.5, color: 'var(--u-warn)' }}>T</span>}
                    </span>
                    <span className="mono" style={{ fontSize: 10.5, color: 'var(--u-faint)' }}>
                      {h.id === 'categorical' ? CAT_META[dayCats[day]].code : h.id === 'hazards' ? '2×2' : maxVal !== undefined ? formatPct(maxVal) : '—'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center: view switch, legend, 14d timeline, map */}
          <div className="u-panel" style={{ padding: 14, minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
              <strong style={{ fontSize: 16 }}>
                {reg.name} · {HAZ_CN[hazard] || hazObj.label}<BusinessText text="· 第" />{day}<BusinessText text="天 (" />{formatWeekday(curDate)} {formatShortDate(curDate)})
              </strong>
              <div className="ac-view-switch">
                <button type="button" className={`ac-view-btn ${view === 'latest' ? 'active' : ''}`} onClick={() => setView('latest')}><BusinessText text="◻ 单日" /></button>
                <button type="button" className={`ac-view-btn ${view === 'alldays' ? 'active' : ''}`} onClick={() => setView('alldays')}><BusinessText text="⊞ 14天总览" /></button>
                <button type="button" className={`ac-view-btn ${view === 'history' ? 'active' : ''}`} onClick={() => setView('history')}><BusinessText text="↺ 跨期对比" /></button>
              </div>
            </div>

            {/* Dynamic SPC Legend */}
            <div className="ac-legend-strip" style={{ padding: '7px 10px', marginBottom: 10 }}>
              <div className="ac-legend-items">
                {hazard === 'categorical' || hazard === 'hazards' ? (
                  (['tstm', 'mrgl', 'slgt', 'enh', 'mdt', 'high'] as CatLevel[]).map((c) => (
                    <span key={c} className="ac-legend-chip"><i style={{ background: CAT_META[c].color }} />{CAT_META[c].code}</span>
                  ))
                ) : (
                  (activeLegend || []).map((st) => (
                    <span key={st.pct} className="ac-legend-chip"><i style={{ background: st.color }} />{st.pct}</span>
                  ))
                )}
              </div>
              <span className="mono" style={{ fontSize: 10.5, color: 'var(--u-faint)' }}><BusinessText text="VALID" />{validStr}</span>
            </div>

            {/* 14-day timeline + loop */}
            <div className="ac-timeline" style={{ padding: '8px 10px', marginBottom: 12 }}>
              <div className="ac-tl-head" style={{ alignItems: 'center' }}>
                <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
                  <button type="button" className="u-btn sm" onClick={() => { setPlaying(false); setDay(day > 1 ? day - 1 : MAX_DAYS); }}>‹</button>
                  <button type="button" className={`u-btn sm ${playing ? 'hot' : ''}`} onClick={() => setPlaying(!playing)}>
                    <BusinessText text={playing ? '⏸ 暂停' : '▶ 14天轮播'} />
                  </button>
                  <button type="button" className="u-btn sm" onClick={() => { setPlaying(false); setDay(day < MAX_DAYS ? day + 1 : 1); }}>›</button>
                  <select className="u-btn sm mono" value={loopMs} onChange={(e) => setLoopMs(Number(e.target.value))}>
                    <option value={1200}>0.8×</option>
                    <option value={750}>1×</option>
                    <option value={400}>2×</option>
                  </select>
                </div>
                <span className="mono" style={{ fontSize: 10.5 }}>
                  <BusinessText text={summary?.source === 'open-meteo' ? '● Live Open-Meteo 峰值' : '● Anvilcast 校准峰值'} />
                </span>
              </div>
              <div className="ac-tl-grid">
                {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => {
                  const dt = dayDate(run, d, reg.labelTz || 0);
                  return (
                    <button key={d} type="button" className={`ac-tl-cell ${day === d ? 'active' : ''}`} onClick={() => { setPlaying(false); setImgErr(false); setDay(d); }}>
                      <span className="mono">D{String(d).padStart(2, '0')}</span>
                      <span>{dt.getUTCMonth() + 1}/{dt.getUTCDate()}</span>
                      <span className="ac-tl-bar" style={{ background: CAT_META[dayCats[d]].color }} />
                    </button>
                  );
                })}
              </div>
            </div>

            {view === 'latest' && hazard !== 'hazards' && (
              <div
                className="ac-map-wrap"
                onTouchStart={(e) => { if (!useLiveMap) swipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
                onTouchEnd={(e) => {
                  if (!swipeRef.current) return;
                  const dx = e.changedTouches[0].clientX - swipeRef.current.x;
                  const dy = e.changedTouches[0].clientY - swipeRef.current.y;
                  swipeRef.current = null;
                  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
                    setPlaying(false);
                    setDay((d) => dx < 0 ? (d < MAX_DAYS ? d + 1 : 1) : (d > 1 ? d - 1 : MAX_DAYS));
                  }
                }}
              >
                {useLiveMap ? (
                  <LiveOutlookMap
                    bbox={reg.bbox || [-50, 68, -170, 170]}
                    hazard={effHazard}
                    day={day}
                    theme={theme}
                    height={430}
                    label={`${reg.name} · ${HAZ_CN[effHazard] || effHazard}`}
                    onPointClick={(la, lo) => onPickSpot({ lat: la, lon: lo, label: `${la.toFixed(2)}°, ${lo.toFixed(2)}°` })}
                  />
                ) : (
                  <>
                    <ProductImage
                      key={mainUrl}
                      src={mainUrl}
                      alt={`${reg.name} ${hazObj.label} Day ${day}`}
                      onError={() => {
                        if (activeImgRun !== ARCHIVE_FALLBACK_RUN) setActiveImgRun(ARCHIVE_FALLBACK_RUN);
                        else setImgErr(true);
                      }}
                      onClick={() => setViewer({ src: mainUrl, title: `${reg.name} · ${HAZ_CN[hazard]} · 第 ${day} 天`, meta: `VALID ${validStr} · RUN ${formatRunLabel(activeImgRun)}` })}
                    />
                    <div className="ac-map-tools">
                      <a className="ac-map-tool" href={mainUrl} target="_blank" rel="noopener noreferrer" download><BusinessText text="↓ PNG" /></a>
                      <button type="button" className="ac-map-tool" onClick={() => setViewer({ src: mainUrl, title: `${reg.name} · ${HAZ_CN[hazard]} · 第 ${day} 天`, meta: `VALID ${validStr}` })}><BusinessText text="⤢ 高清缩放" /></button>
                    </div>
                  </>
                )}
              </div>
            )}

            {view === 'latest' && hazard === 'hazards' && (
              <div className="ac-quad">
                {(['tornado', 'hail', 'wind', 'lightning'] as const).map((hz) => (
                  <div key={hz} className="ac-quad-cell" onClick={() => setHazard(hz)}>
                    <span className="ac-quad-label">{HAZ_CN[hz]} · {formatPct(summary?.hazards[hz]?.[curKey]?.p)}</span>
                    <ProductImage src={imgUrl(activeImgRun, hz, reg.id, day, theme)} alt={hz} loading="lazy" />
                  </div>
                ))}
              </div>
            )}

            {view === 'alldays' && (
              <div className="ac-thumb-grid">
                {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => {
                  const dt = dayDate(run, d, reg.labelTz || 0);
                  const c = dayCats[d];
                  const dk = String(d);
                  const peak = summary?.hazards[effHazard === 'categorical' ? 'wind' : effHazard]?.[dk]?.p;
                  const canShowImg = !hazObj.trial && CACHED_20261211_REGIONS.has(reg.id);
                  return (
                    <button key={d} type="button" className={`ac-thumb-card ${day === d ? 'active' : ''}`} onClick={() => { setDay(d); setView('latest'); }}>
                      {canShowImg ? (
                        <ProductImage
                          src={imgUrl(activeImgRun, effHazard, reg.id, d, theme)}
                          alt={`D${d}`}
                          loading="lazy"
                          onError={(e) => { e.currentTarget.style.display = 'none'; }}
                        />
                      ) : (
                        <div style={{ height: 96, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: `linear-gradient(135deg, ${CAT_META[c].color}33, var(--u-bg))`, gap: 4 }}>
                          <span className="ac-cat-pill" style={{ background: CAT_META[c].color, color: c === 'tstm' || c === 'mdt' || c === 'high' || c === 'none' ? '#fff' : '#111' }}>{CAT_META[c].code}</span>
                          <span className="mono" style={{ fontSize: 11, color: 'var(--u-muted)' }}><BusinessText text="峰值" />{formatPct(peak)}</span>
                        </div>
                      )}
                      <div className="ac-thumb-cap">
                        <span>D{d} · {dt.getUTCMonth() + 1}/{dt.getUTCDate()}</span>
                        <span style={{ color: CAT_META[c].color }}>{CAT_META[c].code}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}

            {view === 'history' && (
              <div className="ac-thumb-grid">
                {historyItems.map(({ r, eqDay }) => (
                  <button key={r} type="button" className={`ac-thumb-card ${r === run ? 'active' : ''}`} onClick={() => { onRunChange(r); setDay(eqDay); setView('latest'); }}>
                    <ProductImage
                      src={imgUrl(r, effHazard, reg.id, eqDay, theme)}
                      alt={r}
                      loading="lazy"
                      onError={(e) => { e.currentTarget.style.opacity = '0.15'; }}
                    />
                    <div className="ac-thumb-cap">
                      <span>{formatRunLabel(r).slice(5)}</span>
                      <span><BusinessText text="提前 D" />{eqDay}</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Peak probabilities + Chinese place names + 8 trial peaks */}
          <div className="u-panel" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div>
              <div className="ac-fc-side-head"><span>第 {day}<BusinessText text="天峰值概率" /></span><span><BusinessText text="地名+坐标" /></span></div>
              {[
                { id: 'tornado', label: '龙卷风', peak: curTor, color: 'var(--haz-tor)' },
                { id: 'hail', label: '冰雹', peak: curHail, color: 'var(--haz-hail)' },
                { id: 'wind', label: '大风', peak: curWind, color: 'var(--haz-wind)' },
                { id: 'lightning', label: '闪电', peak: curLtg, color: 'var(--haz-ltg)' },
              ].map((row) => (
                <div key={row.id} style={{ marginBottom: 9, cursor: 'pointer' }} onClick={() => setHazard(row.id)}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                    <span>{row.label}</span>
                    <b className="mono">{summary ? formatPct(row.peak?.p) : '…'}</b>
                  </div>
                  <div className="ac-hb-track" style={{ margin: '3px 0' }}>
                    <div className="ac-hb-fill" style={{ width: `${Math.min(100, (row.peak?.p ?? 0) * 100)}%`, background: row.color }} />
                  </div>
                  <div style={{ fontSize: 10.5, color: 'var(--u-faint)' }}>
                    {row.peak ? resolvePlaceName(row.peak.lat, row.peak.lon) : '等待数据…'}
                  </div>
                </div>
              ))}
            </div>

            {peakSpot?.peak && (
              <button
                type="button"
                className="ac-peak-card"
                onClick={() => onPickSpot({
                  lat: peakSpot.peak!.lat,
                  lon: peakSpot.peak!.lon,
                  label: resolvePlaceName(peakSpot.peak!.lat, peakSpot.peak!.lon).split('（')[0],
                })}
              >
                <div>
                  <div className="ac-peak-title"><BusinessText text="最高风险:" />{peakSpot.name} {formatPct(peakSpot.peak.p)}</div>
                  <div className="ac-peak-sub"><BusinessText text="点击同步至单点分析 →" /></div>
                </div>
                <span style={{ color: 'var(--u-accent)' }}>→</span>
              </button>
            )}

            <div>
              <div className="ac-fc-side-head"><span><BusinessText text="8 项扩展参数峰值" /></span><span><BusinessText text="点击切换" /></span></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 5 }}>
                {TRIAL_HAZARDS.map((th) => {
                  const pk = summary?.hazards[th.id]?.[curKey];
                  return (
                    <button
                      key={th.id}
                      type="button"
                      onClick={() => setHazard(th.id)}
                      style={{
                        textAlign: 'left', padding: '5px 7px', borderRadius: 7, cursor: 'pointer',
                        background: hazard === th.id ? 'var(--u-surface-2)' : 'var(--u-bg)',
                        border: `1px solid ${hazard === th.id ? 'var(--u-accent)' : 'var(--u-border)'}`,
                        color: 'var(--u-text)', fontSize: 11,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span>{HAZ_CN[th.id]}</span>
                        <b className="mono" style={{ color: 'var(--u-ok)' }}>{pk ? formatPct(pk.p) : '—'}</b>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="ac-meta-list" style={{ fontSize: 11.5 }}>
              <div className="ac-meta-row"><span><BusinessText text="起报 RUN" /></span><b>{formatRunLabel(run)}</b></div>
              <div className="ac-meta-row"><span><BusinessText text="网格 GRID" /></span><b><BusinessText text="0.25° (~25 km)" /></b></div>
              <div className="ac-meta-row"><span><BusinessText text="日窗口" /></span><b>{String(dsh).padStart(2, '0')}<BusinessText text="Z–" />{String(dsh).padStart(2, '0')}Z</b></div>
              <div className="ac-meta-row"><span><BusinessText text="数据源" /></span><b><BusinessText text={summary?.source === 'open-meteo' ? 'Live Open-Meteo' : 'Anvilcast'} /></b></div>
            </div>
          </div>
        </div>

        {/* Bottom Reference Band: SPC sample text reader + CIG & Safety + ~3% Problem */}
        <div className="u-grid-2" style={{ marginTop: 18 }}>
          <div className="u-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong style={{ fontSize: 14.5 }}><BusinessText text="📋 14 天分级速查与 SPC 格式文本（示例读法）" /></strong>
              <button
                type="button"
                className="u-btn sm"
                onClick={() => {
                  navigator.clipboard?.writeText(stormFormatText(sample)).then(() => {
                    setCopiedFmt(true);
                    setTimeout(() => setCopiedFmt(false), 1600);
                  });
                }}
              ><BusinessText text={copiedFmt ? '✓ 已复制' : '⎘ 复制文本'} /></button>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 10 }}>
              {STORM_OUTLOOK.map((o) => (
                <button key={o.day} type="button" className={`u-btn sm ${sampleDay === o.day ? 'primary' : ''}`} style={{ padding: '3px 7px', fontSize: 11 }} onClick={() => setSampleDay(o.day)}>
                  D{o.day}
                </button>
              ))}
            </div>
            <div style={{ fontSize: 13, marginBottom: 6 }}>
              <span className={`sc-riskchip ${sampleRisk.cls}`}>{sampleRisk.code} {sampleRisk.cn}</span>{' '}
              <strong>{sample.region}</strong>（{stormDateFor(sample.day)}）
            </div>
            <div className="sc-format-block" style={{ fontSize: 11.5 }}>{stormFormatText(sample)}</div>
            <div style={{ fontSize: 12, color: 'var(--u-muted)', marginTop: 8 }}>{stormSafetyFor(sample.risk)}</div>
          </div>

          <div className="u-panel">
            <strong style={{ fontSize: 14.5, display: 'block', marginBottom: 10 }}><BusinessText text="🎚️ 条件强度（CIG）与强天气避险指南" /></strong>
            <div style={{ display: 'grid', gap: 8, marginBottom: 12 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 12.5 }}>
                <div className="ac-cig-sw d1" style={{ width: 38, height: 28 }} />
                <div><strong><BusinessText text="一般 Notable" /></strong><BusinessText text="：稀疏点纹，强度略高于气候平均。" /></div>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 12.5 }}>
                <div className="ac-cig-sw d2" style={{ width: 38, height: 28 }} />
                <div><strong><BusinessText text="显著 Significant" /></strong><BusinessText text="：斜线纹，EF2+ 龙卷风 / 2″+ 冰雹 / 65kt+ 大风信号。" /></div>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 12.5 }}>
                <div className="ac-cig-sw d3" style={{ width: 38, height: 28 }} />
                <div><strong><BusinessText text="极端 Extreme" /></strong><BusinessText text="：交叉线纹，强对流爆发级高端环境。" /></div>
              </div>
            </div>
            <div className="u-grid-3" style={{ gap: 8, fontSize: 11.5 }}>
              <div style={{ padding: 8, borderRadius: 8, background: 'var(--u-surface-2)' }}>
                <strong><BusinessText text="🌪️ 龙卷风" /></strong><br /><BusinessText text="进坚固建筑最低层无窗内间，护住头颈；勿躲车内或桥洞。" /></div>
              <div style={{ padding: 8, borderRadius: 8, background: 'var(--u-surface-2)' }}>
                <strong><BusinessText text="🧊 冰雹" /></strong><br /><BusinessText text="留室内远离窗户天窗；驾车找遮蔽停靠，勿停树下。" /></div>
              <div style={{ padding: 8, borderRadius: 8, background: 'var(--u-surface-2)' }}>
                <strong><BusinessText text="💨 破坏性大风" /></strong><br /><BusinessText text="固定户外杂物，远离广告牌、树木与电线。" /></div>
            </div>
            <details style={{ marginTop: 10, fontSize: 12, color: 'var(--u-muted)' }}>
              <summary style={{ cursor: 'pointer', color: 'var(--u-accent)', fontWeight: 600 }}><BusinessText text="为什么覆盖全球？SPC 仅占 ~3% 陆地 + 4 步 AI 预报流程" /></summary>
              <ProductImage
                src={`${ANVILCAST_ORIGIN}/world_problem_${theme}.png`}
                alt="Global coverage comparison"
                loading="lazy"
                style={{ width: '100%', borderRadius: 8, marginTop: 8, border: '1px solid var(--u-border)' }}
              />
              <div className="u-grid-4" style={{ gap: 6, marginTop: 8, fontSize: 11 }}>
                <div><strong><BusinessText text="01 接入集合" /></strong><BusinessText text="：每日刷新 AI 集合预报" /></div>
                <div><strong><BusinessText text="02 提取要素" /></strong><BusinessText text="：不稳定/切变/水汽/抬升" /></div>
                <div><strong><BusinessText text="03 分灾害建模" /></strong><BusinessText text="：按灾害与阈值独立训练" /></div>
                <div><strong><BusinessText text="04 校准发布" /></strong><BusinessText text="：20+年风暴报告校准" /></div>
              </div>
            </details>
          </div>
        </div>
      </div>

      <StormMapViewer
        src={viewer.src}
        title={viewer.title}
        meta={viewer.meta}
        onClose={() => setViewer({ src: null, title: '', meta: '' })}
      />
    </section>
  );
};
