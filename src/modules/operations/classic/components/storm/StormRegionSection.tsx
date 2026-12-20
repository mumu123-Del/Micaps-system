
import { afterCommit } from '@/lib/afterCommit';
import { ProductImage } from '@/components/ProductImage';
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useEffect, useState } from 'react';
import {
  MAX_DAYS,
  dayDate,
  fetchSummary,
  formatPct,
  formatRunLabel,
  formatValidWindow,
  imgUrl,
  type SummaryJson,
} from '../../data/anvilcast';
import {
  STORM_LAYERS,
  resolvePlaceName,
  type StormRegionConfig,
} from '../../data/stormPlaces';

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
  const [summary, setSummary] = useState<SummaryJson | null>(null);
  const [syncText, setSyncText] = useState('正在加载最新一期…');
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => afterCommit(() => {
    let active = true;
    setSyncText('正在同步最新一期峰值数据…');
    fetchSummary(run, cfg.regionId).then((s) => {
      if (!active) return;
      if (s) {
        setSummary(s);
        setSyncText(`✓ 已同步最新一期：${formatRunLabel(run)}（每天随新一期自动更新）`);
      } else {
        setSyncText(`已连接起报：${formatRunLabel(run)}（该区域峰值摘要暂不可用，仍可查看展望图）`);
      }
    });
    return () => { active = false; };
  }), [run, cfg.regionId]);

  const layerObj = STORM_LAYERS.find((l) => l.id === layer) || STORM_LAYERS[0];
  const mapSrc = imgUrl(run, layer, cfg.regionId, day, theme);
  const validStr = formatValidWindow(run, day, cfg.dayStart);
  const d1 = dayDate(run, 1);
  const d1Label = `${d1.getUTCMonth() + 1} 月 ${d1.getUTCDate()} 日`;
  const k = String(day);

  const corePeaks = [
    { id: 'tornado', label: '龙卷风峰值', icon: 'i-tor', color: '#e05252', peak: summary?.hazards?.tornado?.[k] },
    { id: 'hail', label: '冰雹峰值', icon: 'i-hail', color: '#e9c84a', peak: summary?.hazards?.hail?.[k] },
    { id: 'wind', label: '大风峰值', icon: 'i-wind', color: '#ef8f3c', peak: summary?.hazards?.wind?.[k] },
    { id: 'lightning', label: '闪电峰值', icon: 'i-light', color: '#5ed69b', peak: summary?.hazards?.lightning?.[k] },
  ];

  const titleStr = `${layerObj.label}展望 · ${cfg.nameCn} · 第 ${day} 天`;

  return (
    <section className="sc-section" id={cfg.sectionId}>
      <div className="sc-wrap">
        <p className="sc-kicker">{cfg.kicker}</p>
        <h2>{cfg.title}</h2>
        <p className="sc-lead" style={{ maxWidth: 960 }}>
          {cfg.lead}
          {cfg.leadWarn && <> <strong>{cfg.leadWarn}</strong></>}
        </p>
        <div className="sc-sync-status" role="status">{syncText}</div>
        <p style={{ marginTop: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <span className="sc-run-badge"><BusinessText text="起报 RUN：" />{formatRunLabel(run)}</span>
          <span className="sc-run-badge"><BusinessText text="网格 GRID：0.25°" /></span>
          {cfg.regionBadge && <span className="sc-run-badge">{cfg.regionBadge}</span>}
        </p>

        <p className="sc-ctl-label"><BusinessText text="灾害图层（共 13 种）" /></p>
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

        <p className="sc-ctl-label"><BusinessText text="预报日（第 1 天 =" />{d1Label}）</p>
        <div className="sc-days">
          {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => {
            const dt = dayDate(run, d);
            return (
              <button
                key={d}
                className={`sc-day-pill ${day === d ? 'on' : ''}`}
                onClick={() => { setDay(d); setImgFailed(false); }}
              >
                <span>第{d}天</span>
                <small>{dt.getUTCMonth() + 1}/{dt.getUTCDate()}</small>
              </button>
            );
          })}
        </div>

        <div className="sc-outlook mapgrid">
          <div>
            <div
              className="sc-map-frame"
              onClick={() => !imgFailed && onOpenViewer(mapSrc, titleStr, `有效时段 ${validStr} · 起报 ${formatRunLabel(run)}`)}
            >
              {!imgFailed ? (
                <ProductImage
                  src={mapSrc}
                  alt={titleStr}
                  loading="lazy"
                  onError={() => setImgFailed(true)}
                  onLoad={() => setImgFailed(false)}
                />
              ) : (
                <div className="sc-map-fail"><BusinessText text="该图层或预报日图片加载失败（可能尚未发布）。请切换其他图层或预报日重试。" /></div>
              )}
            </div>
            <div className="sc-map-cap">
              <b>{titleStr}</b>
              <span className="mono" style={{ fontSize: 12, color: 'var(--muted)' }}><BusinessText text="有效时段" />{validStr}</span>
            </div>
            <div className="sc-stamp"><BusinessText text="实验性辅助资料 · 请以官方预警为准 · 点击图片进入高清缩放查看" /></div>
          </div>

          <div>
            <h3 style={{ fontSize: 20 }}>第 {day}<BusinessText text="天峰值概率（" />{cfg.peakScope}）</h3>
            <p style={{ color: 'var(--muted)', fontSize: 13, margin: '4px 0 12px' }}><BusinessText text="全境最高概率，下方为峰值出现位置（地名＋经纬度）。" /></p>
            {corePeaks.map((cp) => (
              <div key={cp.id} className="sc-probrow">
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

            <p className="sc-ctl-label" style={{ marginTop: 16 }}><BusinessText text="更多恶劣天气参数峰值（随当期更新 · 条件强度 CIG 纹理叠加在图上，见强度说明）" /></p>
            <div className="sc-extra-grid">
              {EXTRA_KEYS.map((ex) => {
                const pk = summary?.hazards?.[ex.id]?.[k];
                return (
                  <div
                    key={ex.id}
                    className="sc-extra-item"
                    style={{ cursor: 'pointer' }}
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

        <p className="sc-ctl-label"><BusinessText text="14 天综合展望总览（点任意一天看大图）" /></p>
        <div className="sc-thumb-grid">
          {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => {
            const u = imgUrl(run, 'categorical', cfg.regionId, d, theme);
            const dt = dayDate(run, d);
            return (
              <button
                key={d}
                className={`sc-thumb ${day === d ? 'on' : ''}`}
                onClick={() => { setDay(d); setLayer('categorical'); setImgFailed(false); }}
              >
                <ProductImage src={u} alt={`${cfg.nameCn} 第${d}天`} loading="lazy" />
                <span>D{d} · {dt.getUTCMonth() + 1}/{dt.getUTCDate()}</span>
              </button>
            );
          })}
        </div>
        <p style={{ fontSize: 12.5, color: 'var(--faint)', marginTop: 12 }}><BusinessText text="说明：展望图打开时从远程加载，当前显示哪一期见上方状态提示，取不到图时会显示加载失败提示。本页为实验性系统，生命安全以官方预警为准。" /></p>
      </div>
    </section>
  );
};
