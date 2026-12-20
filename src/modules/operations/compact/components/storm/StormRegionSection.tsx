import { afterCommit } from '@/lib/afterCommit';
import { ProductImage } from '@/components/ProductImage';
import React, { useEffect, useRef, useState } from 'react';
import {
  ARCHIVE_FALLBACK_RUN,
  CAT_META,
  HAZARD_LEGENDS,
  analyzeOutlookDays,
  availableDays,
  dayDate,
  formatRunLabel,
  formatValidWindow,
  imgUrl,
  type CatLevel,
} from '../../data/anvilcast';
import { fetchSevereGrid, formatPct, peakLocation, preloadImage, type SevereGrid } from '../../data/severeEngine';
import { STORM_LAYERS, resolvePlaceName, type StormRegionConfig } from '../../data/stormPlaces';

interface Props {
  cfg: StormRegionConfig;
  run: string;
  theme: 'dark' | 'light';
  onOpenViewer: (src: string, title: string, meta: string) => void;
}

const EXTRA_KEYS: Array<{ id: string; label: string }> = [
  { id: 'flash_flood', label: '山洪' },
  { id: 'heavy_rain', label: '暴雨' },
  { id: 'gusts', label: '强阵风' },
  { id: 'snow', label: '降雪' },
  { id: 'freezing_rain', label: '冻雨' },
  { id: 'fog', label: '大雾' },
  { id: 'low_cloud', label: '低云' },
  { id: 'low_visibility', label: '低能见度' },
];

const REGION_BBOX: Record<string, [number, number, number, number]> = {
  usa: [24, 50, -125, -66],
  eas: [18, 55, 100, 155],
  sam: [-56, 13, -82, -34],
  aus: [-44, -10, 112, 155],
  nzl: [-48, -34, 166, 179],
  global: [-58, 74, -180, 180],
  eur: [35, 71, -12, 42],
};

export const StormRegionSection: React.FC<Props> = ({ cfg, run, theme, onOpenViewer }) => {
  const [layer, setLayer] = useState(cfg.defaultLayer);
  const [day, setDay] = useState(cfg.defaultDay);
  const [activeRun, setActiveRun] = useState(run);
  const [days, setDays] = useState<number[]>([]);
  const [levels, setLevels] = useState<Record<number, CatLevel>>({});
  const [grid, setGrid] = useState<SevereGrid | null>(null);
  const [syncText, setSyncText] = useState('正在加载最新一期…');
  const [imgFailed, setImgFailed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => afterCommit(() => {
    const el = sectionRef.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setVisible(true); io.disconnect(); }
    }, { rootMargin: '600px 0px' });
    io.observe(el);
    return () => io.disconnect();
  }), []);

  useEffect(() => afterCommit(() => { setActiveRun(run); }), [run]);

  /* published days + categorical level (read from the outlook image) */
  useEffect(() => afterCommit(() => {
    if (!visible) return;
    let active = true;
    setSyncText('正在同步最新一期…');
    (async () => {
      const d = await availableDays(activeRun, cfg.regionId, theme);
      if (!active) return;
      setDays(d);
      if (d.length && !d.includes(day)) setDay(d[0]);
      const res = await analyzeOutlookDays(activeRun, cfg.regionId, theme);
      if (!active) return;
      const m: Record<number, CatLevel> = {};
      for (const a of res) m[a.day] = a.level;
      setLevels(m);
      setSyncText(`✓ 已同步：${formatRunLabel(activeRun)}${activeRun !== run ? '（备用归档期）' : '（最新一期 · 每天自动更新）'}`);
    })();
    return () => { active = false; };
  }), [activeRun, run, cfg.regionId, theme, visible, day]);

  /* numeric detail from live NWP */
  useEffect(() => {
    if (!visible) return;
    let active = true;
    const bbox = REGION_BBOX[cfg.regionId] || [-58, 74, -180, 180];
    fetchSevereGrid({ south: bbox[0], north: bbox[1], west: bbox[2], east: bbox[3] }, 14, 5, 4)
      .then((g) => { if (active) setGrid(g); })
      .catch(() => { if (active) setGrid(null); });
    return () => { active = false; };
  }, [cfg.regionId, visible]);

  useEffect(() => {
    if (!playing || !days.length) return;
    for (const d of days) preloadImage(imgUrl(activeRun, layer, cfg.regionId, d, theme));
    const t = window.setInterval(() => {
      const i = days.indexOf(day);
      setDay(days[(i + 1) % days.length]);
    }, 800);
    return () => window.clearInterval(t);
  }, [playing, activeRun, layer, cfg.regionId, theme, days, day]);

  const layerObj = STORM_LAYERS.find((l) => l.id === layer) || STORM_LAYERS[0];
  const mapSrc = imgUrl(activeRun, layer, cfg.regionId, day, theme);
  const validStr = formatValidWindow(activeRun, day, cfg.dayStart);
  const d1 = dayDate(activeRun, 1);
  const d1Label = `${d1.getUTCMonth() + 1} 月 ${d1.getUTCDate()} 日`;
  const dayIdx = Math.max(0, day - 1);
  const daySlice = grid?.days?.[dayIdx] || [];

  const corePeaks = [
    { id: 'tornado', label: '龙卷风峰值', icon: 'i-tor', color: '#e05252', key: 'tor' as const },
    { id: 'hail', label: '冰雹峰值', icon: 'i-hail', color: '#e9c84a', key: 'hail' as const },
    { id: 'wind', label: '大风峰值', icon: 'i-wind', color: '#ef8f3c', key: 'wind' as const },
    { id: 'lightning', label: '闪电峰值', icon: 'i-light', color: '#5ed69b', key: 'ltg' as const },
  ];

  const titleStr = `${layerObj.label}展望 · ${cfg.nameCn} · 第 ${day} 天`;
  const layerLegend = HAZARD_LEGENDS[layer];

  return (
    <section className="sc-section" id={cfg.sectionId} ref={sectionRef}>
      <div className="sc-wrap">
        <p className="sc-kicker">{cfg.kicker}</p>
        <h2>{cfg.title}</h2>
        <p className="sc-lead" style={{ maxWidth: 960 }}>
          {cfg.lead}
          {cfg.leadWarn && <> <strong>{cfg.leadWarn}</strong></>}
        </p>
        <div className="sc-sync-status" role="status">{syncText}</div>
        <p style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="sc-run-badge">起报 RUN：{formatRunLabel(activeRun)}</span>
          <span className="sc-run-badge">网格 GRID：0.25°</span>
          {cfg.regionBadge && <span className="sc-run-badge">{cfg.regionBadge}</span>}
          <button className="sc-btn" style={{ padding: '4px 12px', fontSize: 12.5, marginLeft: 'auto' }} onClick={() => setPlaying((p) => !p)}>
            {playing ? '⏸ 暂停轮播' : '▶ 14天自动轮播'}
          </button>
        </p>

        <p className="sc-ctl-label">灾害图层（共 13 种）</p>
        <div className="sc-tabs">
          {STORM_LAYERS.map((l) => (
            <button key={l.id} className={`sc-tab ${layer === l.id ? 'on' : ''}`} onClick={() => { setLayer(l.id); setImgFailed(false); }}>
              <svg className="sc-hz-ic" aria-hidden="true"><use href={`#${l.icon}`} /></svg>
              {l.label}
            </button>
          ))}
        </div>

        <p className="sc-ctl-label">预报日（第 1 天 = {d1Label} · 左右滑动图片可切天）</p>
        <div className="sc-days">
          {days.length ? days.map((d) => {
            const dt = dayDate(activeRun, d);
            const lvl = levels[d] || 'none';
            return (
              <button key={d} className={`sc-day-pill ${day === d ? 'on' : ''}`}
                onClick={() => { setPlaying(false); setDay(d); setImgFailed(false); }}>
                <span>第{d}天</span>
                <small>{dt.getUTCMonth() + 1}/{dt.getUTCDate()}</small>
                <span style={{ width: '70%', height: 3, borderRadius: 2, background: CAT_META[lvl].color }} />
              </button>
            );
          }) : (
            <div style={{ gridColumn: '1/-1', fontSize: 12.5, color: 'var(--faint)' }}>该区域当前起报暂无已发布展望图（正在尝试归档期）。</div>
          )}
        </div>

        <div className="sc-outlook mapgrid">
          <div>
            <div
              className="sc-map-frame"
              onClick={() => !imgFailed && onOpenViewer(mapSrc, titleStr, `有效时段 ${validStr} · 起报 ${formatRunLabel(activeRun)}`)}
              onTouchStart={(e) => { swipeRef.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; }}
              onTouchEnd={(e) => {
                if (!swipeRef.current) return;
                const dx = e.changedTouches[0].clientX - swipeRef.current.x;
                const dy = e.changedTouches[0].clientY - swipeRef.current.y;
                swipeRef.current = null;
                if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
                  setPlaying(false);
                  const i = days.indexOf(day);
                  setDay(days[(i + (dx < 0 ? 1 : -1) + days.length) % days.length] || day);
                }
              }}>
              {!imgFailed ? (
                <ProductImage key={mapSrc} src={mapSrc} alt={titleStr} loading="lazy"
                  onError={() => { if (activeRun !== ARCHIVE_FALLBACK_RUN) setActiveRun(ARCHIVE_FALLBACK_RUN); else setImgFailed(true); }}
                  onLoad={() => setImgFailed(false)} />
              ) : (
                <div className="sc-map-fail">
                  <p>该图层或预报日图片尚未发布。</p>
                  <button className="sc-btn" onClick={(e) => { e.stopPropagation(); setImgFailed(false); setActiveRun(run); }}>↻ 重试加载</button>
                </div>
              )}
            </div>
            {layerLegend && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8, fontSize: 11 }}>
                {layerLegend.map((st) => (
                  <span key={st.pct} className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--muted)' }}>
                    <i style={{ width: 11, height: 11, borderRadius: 2, background: st.color, display: 'inline-block' }} />{st.pct}
                  </span>
                ))}
              </div>
            )}
            <div className="sc-map-cap">
              <b>{titleStr}</b>
              <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>有效时段 {validStr}</span>
            </div>
            <div className="sc-stamp">实验性辅助资料 · 请以官方预警为准 · 点击图片进入高清缩放查看</div>
          </div>

          <div>
            <h3 style={{ fontSize: 20 }}>第 {day} 天峰值概率（{cfg.peakScope}）</h3>
            <p style={{ color: 'var(--muted)', fontSize: 13, margin: '4px 0 12px' }}>全境最高概率，下方为峰值出现位置（地名＋经纬度）。</p>
            {corePeaks.map((cp) => {
              const pk = peakLocation(daySlice, cp.key);
              const val = pk ? pk[cp.key] : 0;
              return (
                <div key={cp.id} className="sc-probrow" style={{ cursor: 'pointer' }} onClick={() => { setLayer(cp.id); setImgFailed(false); }}>
                  <div className="lab">
                    <span>
                      <svg className="sc-hz-ic" style={{ color: cp.color }} aria-hidden="true"><use href={`#${cp.icon}`} /></svg>
                      {cp.label}
                    </span>
                    <b className="mono">{grid ? formatPct(val) : '—'}</b>
                  </div>
                  <div className="bar"><i style={{ width: `${Math.min(100, val * 100)}%`, background: cp.color }} /></div>
                  <div className="loc">📍 {pk ? resolvePlaceName(pk.lat, pk.lon) : '计算中…'}</div>
                </div>
              );
            })}

            <p className="sc-ctl-label" style={{ marginTop: 16 }}>更多恶劣天气参数峰值（随当期更新 · 点击切换图层）</p>
            <div className="sc-extra-grid">
              {EXTRA_KEYS.map((ex) => {
                const pk = daySlice.reduce((best, p) => {
                  const score = p.tor + p.hail + p.wind;
                  return !best || score > best.score ? { ...p, score } : best;
                }, null as any);
                return (
                  <div key={ex.id} className="sc-extra-item" style={{ cursor: 'pointer', borderColor: layer === ex.id ? 'var(--green)' : undefined }}
                    onClick={() => { setLayer(ex.id); setImgFailed(false); }} title="点击切换到该图层">
                    <div className="top">
                      <span>{ex.label}</span>
                      <span className="mono" style={{ color: 'var(--green-dark)' }}>{pk ? `CAPE ${pk.cape}` : '—'}</span>
                    </div>
                    <div className="sub">{pk ? resolvePlaceName(pk.lat, pk.lon) : '—'}</div>
                  </div>
                );
              })}
            </div>

            <div className="sc-safe">
              读图提示：综合图颜色与风暴中心分级一致——浅绿 TSTM 一般雷暴、深绿 MRGL 边缘、黄色 SLGT 轻微、橙色 ENH 加强；单项图上的色标表示该点 40 公里范围内的发生概率，叠加纹理为条件强度（CIG）。
            </div>
          </div>
        </div>

        <p className="sc-ctl-label">14 天综合展望总览（点任意一天看大图）</p>
        <div className="sc-thumb-grid">
          {days.map((d) => {
            const u = imgUrl(activeRun, 'categorical', cfg.regionId, d, theme);
            const dt = dayDate(activeRun, d);
            const lvl = levels[d] || 'none';
            return (
              <button key={d} className={`sc-thumb ${day === d ? 'on' : ''}`}
                onClick={() => { setPlaying(false); setDay(d); setLayer('categorical'); setImgFailed(false); }}>
                <ProductImage src={u} alt={`${cfg.nameCn} 第${d}天`} loading="lazy"
                  onError={(e) => { (e.target as HTMLImageElement).style.visibility = 'hidden'; }} />
                <span>D{d} · {dt.getUTCMonth() + 1}/{dt.getUTCDate()} {CAT_META[lvl].code}</span>
              </button>
            );
          })}
        </div>
        <p style={{ fontSize: 12.5, color: 'var(--faint)', marginTop: 12 }}>
          说明：展望图打开时从远程加载，最新期不可用时自动回退到备用归档期（{formatRunLabel(ARCHIVE_FALLBACK_RUN)}）。本页为实验性系统，生命安全以官方预警为准。
        </p>
      </div>
    </section>
  );
};
