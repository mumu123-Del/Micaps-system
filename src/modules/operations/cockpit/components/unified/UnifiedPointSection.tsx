
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useRef, useState } from 'react';
import type { WindyModelId, WindyUnits } from '../../data/windy';
import { WINDY_MODELS } from '../../data/windy';
import { searchPlaces, type GeoPlace } from '../../utils/geo';
import { WindyPicker } from '../windy/WindyPicker';
import { AnvilcastSpot } from '../anvilcast/AnvilcastSpot';
import { PanditaDisasterReport } from '../pandita/PanditaDisasterReport';
import { PanditaSpainReport } from '../pandita/PanditaSpainReport';
import { QUICK_CITIES, type SharedLocation } from './types';

export type PointTab = 'all' | 'meteogram' | 'spot' | 'risk' | 'spain';

interface Props {
  selectedLoc: SharedLocation;
  onSelectLoc: (loc: SharedLocation, fly?: boolean) => void;
  isFav: boolean;
  onToggleFav: () => void;
  model: WindyModelId;
  onModelChange: (m: WindyModelId) => void;
  units: WindyUnits;
  syncHourISO: string;
  run: string;
  theme: 'dark' | 'light';
  activeTab: PointTab;
  onTabChange: (t: PointTab) => void;
}

export const UnifiedPointSection: React.FC<Props> = ({
  selectedLoc,
  onSelectLoc,
  isFav,
  onToggleFav,
  model,
  onModelChange,
  units,
  syncHourISO,
  run,
  theme,
  activeTab,
  onTabChange,
}) => {
  const [q, setQ] = useState('');
  const [sugs, setSugs] = useState<GeoPlace[]>([]);
  const timer = useRef<number | null>(null);

  const onSearch = (v: string) => {
    setQ(v);
    if (timer.current) window.clearTimeout(timer.current);
    if (v.trim().length < 2) { setSugs([]); return; }
    timer.current = window.setTimeout(async () => setSugs(await searchPlaces(v, { limit: 6 })), 300);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const hit = sugs[0] || (await searchPlaces(q, { limit: 1 }))[0];
    if (hit) {
      onSelectLoc({ lat: hit.lat, lon: hit.lon, label: hit.label }, true);
      setQ(hit.label);
      setSugs([]);
    }
  };

  return (
    <section className="u-section">
      <div className="u-container">
        <div className="u-sec-head">
          <div>
            <span className="u-sec-kicker"><BusinessText text="01 · SINGLE-POINT MULTI-ENGINE SYNC" /></span>
            <h2><BusinessText text="单点全维分析 —" />{selectedLoc.label}</h2>
            <p className="u-sec-sub"><BusinessText text="在上方地图点击或搜索任意地点，以下" /><strong><BusinessText text="模式预报图/剖面" /></strong>、<strong><BusinessText text="多时效强天气单点资料" /></strong>、<strong><BusinessText text="地块与灾害辅助报告" /></strong><BusinessText text="将全部自动联动更新。" /></p>
          </div>
          <div className="u-seg" role="tablist">
            {([
              ['meteogram', '📈 预报图 / 探空'],
              ['spot', '🌪 14天强天气 Spot'],
              ['risk', '🏠 房产与地灾报告'],
              ['spain', '🇪🇸 西班牙地块'],
              ['all', '⊞ 同屏展开'],
            ] as Array<[PointTab, string]>).map(([id, lbl]) => (
              <button key={id} type="button" className={`u-seg-btn ${activeTab === id ? 'on' : ''}`} onClick={() => onTabChange(id)}>
                <BusinessText text={lbl} />
              </button>
            ))}
          </div>
        </div>

        {/* Shared location & preset bar */}
        <div className="u-point-bar">
          <form className="u-point-search" onSubmit={submit}>
            <input value={q} onChange={(e) => onSearch(e.target.value)} placeholder="切换分析地点（城市 / 街道 / 经纬度）…" />
            {sugs.length > 0 && (
              <ul className="u-point-sug">
                {sugs.map((s, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => { onSelectLoc({ lat: s.lat, lon: s.lon, label: s.label }, true); setQ(s.label); setSugs([]); }}>
                      📍 {s.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </form>
          <select
            className="u-btn"
            value={model}
            onChange={(e) => onModelChange(e.target.value as WindyModelId)}
            aria-label="数值预报模式"
          >
            {WINDY_MODELS.map((m) => <option key={m.id} value={m.id}><BusinessText text="模式:" />{m.label}</option>)}
          </select>
          <button type="button" className="u-btn" onClick={onToggleFav}>
            <BusinessText text={isFav ? '★ 已收藏' : '☆ 收藏此地'} />
          </button>
          <button
            type="button"
            className="u-btn"
            onClick={() => document.getElementById('map')?.scrollIntoView({ behavior: 'smooth' })}
          ><BusinessText text="↑ 回到地图定位" /></button>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, width: '100%' }}>
            {QUICK_CITIES.map((c) => (
              <button
                key={c.label}
                type="button"
                className="u-btn sm"
                style={{
                  borderColor: Math.abs(c.lat - selectedLoc.lat) < 0.05 && Math.abs(c.lon - selectedLoc.lon) < 0.05 ? 'var(--u-accent)' : undefined,
                  color: Math.abs(c.lat - selectedLoc.lat) < 0.05 && Math.abs(c.lon - selectedLoc.lon) < 0.05 ? 'var(--u-accent)' : undefined,
                }}
                onClick={() => onSelectLoc(c, true)}
              >
                {c.label.split(',')[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Meteogram / Sounding / Model compare */}
        {(activeTab === 'meteogram' || activeTab === 'all') && (
          <div className="u-panel u-picker-inline" style={{ marginBottom: activeTab === 'all' ? 18 : 0 }}>
            <WindyPicker
              lat={selectedLoc.lat}
              lon={selectedLoc.lon}
              label={selectedLoc.label}
              model={model}
              units={units}
              syncHourISO={syncHourISO}
              isFav={isFav}
              onToggleFav={onToggleFav}
            />
          </div>
        )}

        {/* Anvilcast 14-day Spot */}
        {(activeTab === 'spot' || activeTab === 'all') && (
          <div className="u-panel" style={{ marginBottom: activeTab === 'all' ? 18 : 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <strong style={{ fontSize: 15 }}><BusinessText text="🌪 Anvilcast 14 天单点强天气概率（40 km 半径 · 双线性插值 / Open-Meteo 实时兜底）" /></strong>
              <span className="mono" style={{ fontSize: 11, color: 'var(--u-faint)' }}>{selectedLoc.lat.toFixed(2)}, {selectedLoc.lon.toFixed(2)}</span>
            </div>
            <AnvilcastSpot
              run={run}
              initialLat={selectedLoc.lat}
              initialLon={selectedLoc.lon}
              initialLabel={selectedLoc.label}
              theme={theme}
              embedded
              onLocationChange={(la, lo, lbl) => onSelectLoc({ lat: la, lon: lo, label: lbl }, false)}
            />
          </div>
        )}

        {/* Pandita Property Risk & Forensic Report */}
        {(activeTab === 'risk' || activeTab === 'all') && (
          <div className="u-panel" style={{ marginBottom: activeTab === 'all' ? 18 : 0 }}>
            <div style={{ marginBottom: 12 }}>
              <strong style={{ fontSize: 15 }}><BusinessText text="🏠 房产与地质灾害评估 · 承保评分 / 理赔取证报告导出" /></strong>
              <div style={{ fontSize: 12, color: 'var(--u-muted)', marginTop: 2 }}>
                实时调用 USGS 30 年地震目录（300 km）、Open-Meteo DEM 海拔/坡度、Overpass OSM 最近水体与 NOAA Kp，支持导出 HTML / 打印 PDF / 下载 JSON 附件。
              </div>
            </div>
            <PanditaDisasterReport
              initialAddress={selectedLoc.label}
              initialCoords={{ lat: selectedLoc.lat, lon: selectedLoc.lon }}
              autoRun={activeTab === 'risk'}
            />
          </div>
        )}

        {/* Spain Parcel Report */}
        {(activeTab === 'spain' || activeTab === 'all') && (
          <div className="u-panel">
            <div style={{ marginBottom: 12 }}>
              <strong style={{ fontSize: 15 }}><BusinessText text="🇪🇸 Informe España — 西班牙地块级自然灾害报告" /></strong>
              <div style={{ fontSize: 12, color: 'var(--u-muted)', marginTop: 2 }}><BusinessText text="T10–T500 洪水淹没深度筛查 · NCSE-02 基本地震加速度 · IGME 膨胀黏土/岩溶 · ERA5 气候基准。" /></div>
            </div>
            <PanditaSpainReport />
          </div>
        )}
      </div>
    </section>
  );
};
