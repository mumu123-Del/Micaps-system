
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useState } from 'react';
import { PanditaBrainWidget } from '../pandita/PanditaBrainWidget';
import { PanditaChinaDashboard } from '../pandita/PanditaChinaDashboard';
import { PanditaJapanDashboard } from '../pandita/PanditaJapanDashboard';
import { PanditaEuropeMonitor } from '../pandita/PanditaEuropeMonitor';
import { PanditaGlobalReports } from '../pandita/PanditaGlobalReports';

export type RegionTab = 'brain' | 'china' | 'japan' | 'europe' | 'global' | 'all';

interface Props {
  activeTab: RegionTab;
  onTabChange: (t: RegionTab) => void;
}

export const UnifiedRegionsSection: React.FC<Props> = ({ activeTab, onTabChange }) => {
  const [cityPreset, setCityPreset] = useState<string>('London');

  return (
    <section className="u-section">
      <div className="u-container">
        <div className="u-sec-head">
          <div>
            <span className="u-sec-kicker"><BusinessText text="03 · GLOBAL &amp; REGIONAL GEOHAZARD INTELLIGENCE" /></span>
            <h2><BusinessText text="全球 7 信号地灾 BI 与区域专题监测" /></h2>
            <p className="u-sec-sub">
              集成全球 Brain 7 信号合成看板（CSV 导出 + 散点图）、中国 34 省区（12 河 GloFAS / 25 城 AQI / 滑坡临近 / 30 天地震 / 台风 / 百科）、日本（JMA 震度 / 南海海槽 / 海浪 / 火山）、欧洲 26 城（干旱/火险/洪水/滑坡）与全球 242 国报告（法国 Géorisques / 德国 DWD）。
            </p>
          </div>
          <div className="u-seg" role="tablist">
            {([
              ['brain', '🧠 全球 Brain'],
              ['china', '🇨🇳 中国 34 省'],
              ['japan', '🇯🇵 日本监测'],
              ['europe', '🇪🇺 欧洲 26 城'],
              ['global', '🌍 全球 242 国'],
              ['all', '⊞ 全部展开'],
            ] as Array<[RegionTab, string]>).map(([id, lbl]) => (
              <button key={id} type="button" className={`u-seg-btn ${activeTab === id ? 'on' : ''}`} onClick={() => onTabChange(id)}>
                <BusinessText text={lbl} />
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {(activeTab === 'brain' || activeTab === 'all') && (
            <div className="u-panel">
              <div style={{ marginBottom: 10 }}>
                <strong style={{ fontSize: 15 }}><BusinessText text="🧠 全球 Brain GeoHazard BI · 7 信号合成引擎" /></strong>
              </div>
              <PanditaBrainWidget height={500} />
            </div>
          )}

          {(activeTab === 'china' || activeTab === 'all') && (
            <div className="u-panel">
              <div style={{ marginBottom: 10 }}>
                <strong style={{ fontSize: 15 }}><BusinessText text="🇨🇳 中国 34 省级行政区实时灾害监测" /></strong>
              </div>
              <PanditaChinaDashboard />
            </div>
          )}

          {(activeTab === 'japan' || activeTab === 'all') && (
            <div className="u-panel">
              <div style={{ marginBottom: 10 }}>
                <strong style={{ fontSize: 15 }}><BusinessText text="🇯🇵 日本综合灾害看板（JMA 震度 · USGS · 南海海槽 · 沿岸海浪 · 火山）" /></strong>
              </div>
              <PanditaJapanDashboard />
            </div>
          )}

          {(activeTab === 'europe' || activeTab === 'all') && (
            <div className="u-panel">
              <div style={{ marginBottom: 10 }}>
                <strong style={{ fontSize: 15 }}><BusinessText text="🇪🇺 欧洲灾害监测（26 城干旱 / 火险 / 洪水 / 滑坡 · 8 大河流 · DWD）" /></strong>
              </div>
              <PanditaEuropeMonitor />
            </div>
          )}

          {(activeTab === 'global' || activeTab === 'all') && (
            <div className="u-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
                <strong style={{ fontSize: 15 }}><BusinessText text="🌍 全球 242 国首都与城市实时风险报告" /></strong>
                <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap' }}>
                  {['Paris', 'London', 'Berlin', 'Tokyo', 'Beijing', 'New Delhi'].map((c) => (
                    <button key={c} type="button" className="u-btn sm" onClick={() => setCityPreset(c)}>{c}</button>
                  ))}
                </div>
              </div>
              <PanditaGlobalReports key={cityPreset} initialCity={cityPreset} />
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
