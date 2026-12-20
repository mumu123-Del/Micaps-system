import { afterCommit } from '@/lib/afterCommit';
import { ProductImage } from '@/components/ProductImage';
import React, { useEffect, useRef, useState } from 'react';
import {
  ARCHIVE_FALLBACK_RUN,
  CAT_META,
  HAZARD_LEGENDS,
  MAX_DAYS,
  REG_BY_ID,
  catFromProb,
  dayDate,
  fetchSummary,
  formatPct,
  formatRunLabel,
  formatValidWindow,
  imgUrl,
  preloadImage,
  type SummaryJson,
} from '../../data/anvilcast';
import {
  STORM_LAYERS,
  resolvePlaceName,
  type StormRegionConfig,
} from '../../data/stormPlaces';
import { LiveOutlookMap } from '../common/LiveOutlookMap';

const TRIAL_LAYER_IDS = new Set([
  'flash_flood', 'heavy_rain', 'gusts', 'snow', 'freezing_rain', 'fog', 'low_cloud', 'low_visibility',
]);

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

export const StormRegionSection: React.FC<Props> = ({ cfg, run, theme, onOpenViewer }) => {
  const [layer, setLayer] = useState(cfg.defaultLayer);
  const [day, setDay] = useState(cfg.defaultDay);
  const [activeRun, setActiveRun] = useState(run);
  const [summary, setSummary] = useState<SummaryJson | null>(null);
  const [syncText, setSyncText] = useState('正在加载最新一期…');
  const [updatedAt, setUpdatedAt] = useState('');
  const [imgFailed, setImgFailed] = useState(false);
  const [mapMode, setMapMode] = useState<'auto' | 'live'>('auto');
  const [playing, setPlaying] = useState(false);
  const [inView, setInView] = useState(cfg.regionId === 'usa');
  const sectionRef = useRef<HTMLElement | null>(null);
  const swipeRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => afterCommit(() => { setActiveRun(run); }), [run]);

  useEffect(() => {
    if (inView || !sectionRef.current) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setInView(true);
          obs.disconnect();
        }
      },
      { rootMargin: '250px' }
    );
    obs.observe(sectionRef.current);
    return () => obs.disconnect();
  }, [inView]);

  useEffect(() => afterCommit(() => {
    if (!inView) return;
    let active = true;
    setSyncText('正在同步最新一期峰值数据…');
    fetchSummary(activeRun, cfg.regionId).then((s) => {
      if (!active) return;
      if (s) {
        setSummary(s);
        const now = new Date();
        setUpdatedAt(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`);
        setSyncText(
          s.source === 'open-meteo'
            ? `✓ 已接入实时 Open-Meteo 对流峰值数据（起报窗口参考 ${formatRunLabel(activeRun)}）`
            : `✓ 已同步：${formatRunLabel(activeRun)}${activeRun !== run ? '（备用归档期）' : '（最新一期 · 每天自动更新）'}`
        );
      } else {
        setSyncText(`已连接起报：${formatRunLabel(activeRun)}（峰值摘要暂不可用，可点击交互实况图查看）`);
      }
    });
    return () => { active = false; };
  }), [inView, activeRun, run, cfg.regionId]);

  useEffect(() => {
    if (!playing) return;
    for (let d = 1; d <= MAX_DAYS; d++) preloadImage(imgUrl(activeRun, layer, cfg.regionId, d, theme));
    const t = window.setInterval(() => {
      setDay((d) => (d < MAX_DAYS ? d + 1 : 1));
    }, 800);
    return () => window.clearInterval(t);
  }, [playing, activeRun, layer, cfg.regionId, theme]);

  const layerObj = STORM_LAYERS.find((l) => l.id === layer) || STORM_LAYERS[0];
  const mapSrc = imgUrl(activeRun, layer, cfg.regionId, day, theme);
  const validStr = formatValidWindow(activeRun, day, cfg.dayStart);
  const d1 = dayDate(activeRun, 1);
  const d1Label = `${d1.getUTCMonth() + 1} 月 ${d1.getUTCDate()} 日`;
  const k = String(day);

  const corePeaks = [
    { id: 'tornado', label: '龙卷风峰值', icon: 'i-tor', color: '#e05252', peak: summary?.hazards?.tornado?.[k] },
    { id: 'hail', label: '冰雹峰值', icon: 'i-hail', color: '#e9c84a', peak: summary?.hazards?.hail?.[k] },
    { id: 'wind', label: '大风峰值', icon: 'i-wind', color: '#ef8f3c', peak: summary?.hazards?.wind?.[k] },
    { id: 'lightning', label: '闪电峰值', icon: 'i-light', color: '#5ed69b', peak: summary?.hazards?.lightning?.[k] },
  ];

  const titleStr = `${layerObj.label}展望 · ${cfg.nameCn} · 第 ${day} 天`;
  const layerLegend = HAZARD_LEGENDS[layer];

  const regBbox = REG_BY_ID[cfg.regionId]?.bbox || [-50, 68, -170, 170];
  const useLiveMap = mapMode === 'live' || imgFailed || TRIAL_LAYER_IDS.has(layer);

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
          {updatedAt && <span className="sc-run-badge">本地同步 {updatedAt}</span>}
          <button
            className="sc-btn"
            style={{ padding: '4px 12px', fontSize: 12.5, marginLeft: 'auto', borderColor: mapMode === 'live' ? 'var(--green)' : undefined }}
            onClick={() => { setImgFailed(false); setMapMode(mapMode === 'live' ? 'auto' : 'live'); }}
          >
            {mapMode === 'live' ? '🗺 切回静态原图' : '🗺 交互实况图'}
          </button>
          <button
            className="sc-btn"
            style={{ padding: '4px 12px', fontSize: 12.5 }}
            onClick={() => setPlaying((p) => !p)}
          >
            {playing ? '⏸ 暂停轮播' : '▶ 14天自动轮播'}
          </button>
        </p>

        <p className="sc-ctl-label">灾害图层（共 13 种）</p>
        <div className="sc-tabs">
          {STORM_LAYERS.map((l) => (
            <button
              key={l.id}
              className={`sc-tab ${layer === l.id ? 'on' : ''}`}
              onClick={() => { setLayer(l.id); setImgFailed(false); }}
            >
              <svg className="sc-hz-ic" aria-hidden="true"><use href={`#${l.icon}`} /></svg>
              {l.label}
            </button>
          ))}
        </div>

        <p className="sc-ctl-label">预报日（第 1 天 = {d1Label} · 支持左右滑动图片切天）</p>
        <div className="sc-days">
          {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => {
            const dt = dayDate(activeRun, d);
            const dk = String(d);
            const cat = summary ? catFromProb(
              summary.hazards?.tornado?.[dk]?.p ?? 0,
              summary.hazards?.hail?.[dk]?.p ?? 0,
              summary.hazards?.wind?.[dk]?.p ?? 0,
              summary.hazards?.lightning?.[dk]?.p ?? 0
            ) : 'none';
            return (
              <button
                key={d}
                className={`sc-day-pill ${day === d ? 'on' : ''}`}
                onClick={() => { setPlaying(false); setDay(d); setImgFailed(false); }}
              >
                <span>第{d}天</span>
                <small>{dt.getUTCMonth() + 1}/{dt.getUTCDate()}</small>
                <span style={{ width: '70%', height: 3, borderRadius: 2, background: CAT_META[cat].color }} />
              </button>
            );
          })}
        </div>

        <div className="sc-outlook mapgrid">
          <div>
            <div
              className="sc-map-frame"
              style={useLiveMap ? { cursor: 'default' } : undefined}
              onClick={() => !useLiveMap && onOpenViewer(mapSrc, titleStr, `有效时段 ${validStr} · 起报 ${formatRunLabel(activeRun)}`)}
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
                  bbox={regBbox}
                  hazard={layer}
                  day={day}
                  theme={theme}
                  height={400}
                  label={`${cfg.nameCn} · ${layerObj.label}`}
                />
              ) : (
                <ProductImage
                  key={mapSrc}
                  src={mapSrc}
                  alt={titleStr}
                  loading="lazy"
                  onError={() => {
                    if (activeRun !== ARCHIVE_FALLBACK_RUN) {
                      setActiveRun(ARCHIVE_FALLBACK_RUN);
                    } else {
                      setImgFailed(true);
                    }
                  }}
                  onLoad={() => setImgFailed(false)}
                />
              )}
            </div>
            {layerLegend && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8, fontSize: 11 }}>
                {layerLegend.map((st) => (
                  <span key={st.pct} className="mono" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--muted)' }}>
                    <i style={{ width: 11, height: 11, borderRadius: 2, background: st.color, display: 'inline-block' }} />
                    {st.pct}
                  </span>
                ))}
              </div>
            )}
            <div className="sc-map-cap">
              <b>{titleStr}</b>
              <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}>有效时段 {validStr}</span>
            </div>
            <div className="sc-stamp">实验性辅助资料 · 请以官方预警为准 · 点击图片进入高清双指缩放查看</div>
          </div>

          <div>
            <h3 style={{ fontSize: 20 }}>第 {day} 天峰值概率（{cfg.peakScope}）</h3>
            <p style={{ color: 'var(--muted)', fontSize: 13, margin: '4px 0 12px' }}>
              全境最高概率，下方为峰值出现位置（地名＋经纬度）。
            </p>
            {corePeaks.map((cp) => (
              <div key={cp.id} className="sc-probrow" style={{ cursor: 'pointer' }} onClick={() => { setLayer(cp.id); setImgFailed(false); }}>
                <div className="lab">
                  <span>
                    <svg className="sc-hz-ic" style={{ color: cp.color }} aria-hidden="true"><use href={`#${cp.icon}`} /></svg>
                    {cp.label}
                  </span>
                  <b className="mono">{cp.peak ? formatPct(cp.peak.p) : '—'}</b>
                </div>
                <div className="bar">
                  <i style={{ width: `${Math.min(100, (cp.peak?.p ?? 0) * 100)}%`, background: cp.color }} />
                </div>
                <div className="loc">📍 {cp.peak ? resolvePlaceName(cp.peak.lat, cp.peak.lon) : '等待数据…'}</div>
              </div>
            ))}

            <p className="sc-ctl-label" style={{ marginTop: 16 }}>
              更多恶劣天气参数峰值（随当期更新 · 点击切换图层）
            </p>
            <div className="sc-extra-grid">
              {EXTRA_KEYS.map((ex) => {
                const pk = summary?.hazards?.[ex.id]?.[k];
                return (
                  <div
                    key={ex.id}
                    className="sc-extra-item"
                    style={{ cursor: 'pointer', borderColor: layer === ex.id ? 'var(--green)' : undefined }}
                    onClick={() => { setLayer(ex.id); setImgFailed(false); }}
                    title="点击切换到该图层"
                  >
                    <div className="top">
                      <span>{ex.label}</span>
                      <span className="mono" style={{ color: 'var(--green-dark)' }}>{pk ? formatPct(pk.p) : '—'}</span>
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
          {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => {
            const u = imgUrl(activeRun, 'categorical', cfg.regionId, d, theme);
            const dt = dayDate(activeRun, d);
            return (
              <button
                key={d}
                className={`sc-thumb ${day === d ? 'on' : ''}`}
                onClick={() => { setPlaying(false); setDay(d); setLayer('categorical'); setImgFailed(false); }}
              >
                <ProductImage src={u} alt={`${cfg.nameCn} 第${d}天`} loading="lazy" />
                <span>D{d} · {dt.getUTCMonth() + 1}/{dt.getUTCDate()}</span>
              </button>
            );
          })}
        </div>
        <p style={{ fontSize: 12.5, color: 'var(--faint)', marginTop: 12 }}>
          说明：展望图打开时从远程加载，最新期不可用时自动回退到备用归档期。本页为实验性系统，生命安全以官方预警为准。
        </p>
      </div>
    </section>
  );
};
