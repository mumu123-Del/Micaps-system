
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useState } from 'react';
import { PanditaSolarWeather } from '../pandita/PanditaSolarWeather';
import { PanditaMagnetometer } from '../pandita/PanditaMagnetometer';
import { PanditaExplore } from '../pandita/PanditaExplore';

const API_ENDPOINTS = [
  ['GET USGS M2.5+ (24h)', 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', '全球 24h 实时地震 GeoJSON'],
  ['GET NOAA SWPC Scales', 'https://services.swpc.noaa.gov/products/noaa-scales.json', '实时与 3 日 R/S/G 空间天气等级'],
  ['GET GOES-19 Magnetometer', 'https://services.swpc.noaa.gov/json/goes/primary/magnetometers-6-hour.json', '6 小时 1 分钟地磁矢量 (Hp/He/Hn)'],
  ['GET GloFAS River Discharge', 'https://flood-api.open-meteo.com/v1/flood?latitude=30.59&longitude=114.31&daily=river_discharge&forecast_days=7', '长江武汉站 7 天径流预报 (m³/s)'],
  ['GET Géorisques GASPAR (FR)', 'https://georisques.gouv.fr/api/v1/gaspar/risques?latlon=2.3522,48.8566&rayon=1000', '法国巴黎官方地质灾害登记'],
  ['GET NASA EONET Open Events', 'https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=5', '活跃山火 / 火山 / 风暴 / 洪水'],
] as const;

export const UnifiedSpaceSection: React.FC = () => {
  const [tab, setTab] = useState<'solar' | 'mag' | 'both'>('solar');
  return (
    <section className="u-section alt">
      <div className="u-container">
        <div className="u-sec-head">
          <div>
            <span className="u-sec-kicker"><BusinessText text="04 · SPACE WEATHER &amp; GEOMAGNETIC TELEMETRY" /></span>
            <h2><BusinessText text="空间天气指挥中心与全球地磁监测" /></h2>
            <p className="u-sec-sub">
              直连 NOAA SWPC 实时 R/S/G 等级、RTSW 太阳风速/密度、IMF Bz、GOES X 射线耀斑、南北极光 OVATION 预测图、WSA-Enlil 模型、GOES-19 磁力计 6h 波形与可调 σ 阈值异常检测。
            </p>
          </div>
          <div className="u-seg">
            <button type="button" className={`u-seg-btn ${tab === 'solar' ? 'on' : ''}`} onClick={() => setTab('solar')}><BusinessText text="☀️ 太阳与极光" /></button>
            <button type="button" className={`u-seg-btn ${tab === 'mag' ? 'on' : ''}`} onClick={() => setTab('mag')}><BusinessText text="🧲 地磁异常监测" /></button>
            <button type="button" className={`u-seg-btn ${tab === 'both' ? 'on' : ''}`} onClick={() => setTab('both')}><BusinessText text="⊞ 同时展开" /></button>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {(tab === 'solar' || tab === 'both') && <div className="u-panel"><PanditaSolarWeather /></div>}
          {(tab === 'mag' || tab === 'both') && <div className="u-panel"><PanditaMagnetometer /></div>}
        </div>
      </div>
    </section>
  );
};

export const UnifiedLabsSection: React.FC = () => {
  const [tab, setTab] = useState<'sims' | 'api' | 'plans'>('sims');
  const [apiOut, setApiOut] = useState('点击左侧任意「▶ 实时测试」按钮，直接查看真实 JSON 响应。');
  const [apiBusy, setApiBusy] = useState(false);

  const testEndpoint = async (url: string) => {
    setApiBusy(true);
    try {
      const r = await fetch(url);
      const j = await r.json();
      setApiOut(JSON.stringify(j, null, 2).slice(0, 4200));
    } catch (e: any) {
      setApiOut(`Error: ${e?.message}`);
    } finally {
      setApiBusy(false);
    }
  };

  return (
    <section className="u-section">
      <div className="u-container">
        <div className="u-sec-head">
          <div>
            <span className="u-sec-kicker"><BusinessText text="05 · 3D SIMULATIONS, CALCULATORS &amp; LIVE API PLAYGROUND" /></span>
            <h2><BusinessText text="3D 地球仿真实验室与开发者 API" /></h2>
            <p className="u-sec-sub"><BusinessText text="可拖拽 3D 实时地震地球仪、30 天地震时间轴回放、P/S 波传播与合成地震图、洪水重现期水文实验室、Mw 能量计算器、实时 JSON 接口调试台与行业方案。" /></p>
          </div>
          <div className="u-seg">
            <button type="button" className={`u-seg-btn ${tab === 'sims' ? 'on' : ''}`} onClick={() => setTab('sims')}><BusinessText text="🌍 3D 仿真与计算器" /></button>
            <button type="button" className={`u-seg-btn ${tab === 'api' ? 'on' : ''}`} onClick={() => setTab('api')}><BusinessText text="📄 API 实时调试" /></button>
            <button type="button" className={`u-seg-btn ${tab === 'plans' ? 'on' : ''}`} onClick={() => setTab('plans')}><BusinessText text="🏢 行业应用与方案" /></button>
          </div>
        </div>

        {tab === 'sims' && (
          <div className="u-panel">
            <PanditaExplore initialTab="globe" />
          </div>
        )}

        {tab === 'api' && (
          <div className="u-panel u-grid-2">
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {API_ENDPOINTS.map(([name, url, desc]) => (
                <div key={name} className="pd-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <div style={{ color: 'var(--u-accent)', fontWeight: 700, fontSize: 13 }}>{name}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--u-muted)' }}>{desc}</div>
                  </div>
                  <button type="button" className="u-btn sm primary" onClick={() => testEndpoint(url)}><BusinessText text="▶ 实时测试" /></button>
                </div>
              ))}
            </div>
            <div className="pd-card">
              <h4><BusinessText text={apiBusy ? '⏳ 请求中…' : 'Live JSON 响应'} /></h4>
              <pre style={{ margin: 0, maxHeight: 400, overflow: 'auto', fontSize: 11, background: 'var(--u-bg)', padding: 10, borderRadius: 8, color: 'var(--u-ok)', border: '1px solid var(--u-border)' }}>
                {apiOut}
              </pre>
            </div>
          </div>
        )}

        {tab === 'plans' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="u-grid-4">
              {[
                ['🛡️ 保险与承保', '实时 7 信号风险评分、组合监控与理赔科学验证。'],
                ['🇪🇸 西班牙房产', '单宗地籍地块尽调、T10–T500 淹没深度与 NCSE-02。'],
                ['☀️ 卫星与电网', '地磁暴 G 等级预警、GPS 闪烁与电网 GIC 风险。'],
                ['🧲 地震前兆监测', '150+ 全球地磁台站异常检测与历史震例回测。'],
                ['✈️ 航空与旅客', '恶劣天气与强风阵风绕飞/改签前瞻决策。'],
                ['🚚 物流与供应链', '洪水/滑坡路线规避与不可抗力理赔举证。'],
                ['⚡ 能源与公用事业', '风电/光伏/输电线路极端天气实时暴露度监控。'],
                ['🚒 应急与减灾', '地震、海啸、台风、山洪多源实时统一看板。'],
              ].map(([t, d]) => (
                <div key={t} className="u-panel" style={{ padding: 14 }}>
                  <strong style={{ fontSize: 13.5 }}>{t}</strong>
                  <p style={{ fontSize: 12, color: 'var(--u-muted)', margin: '6px 0 0' }}>{d}</p>
                </div>
              ))}
            </div>
            <div className="u-grid-3">
              {[
                ['Underwriting Suite', 'Underwriting Intelligence', 'API 密钥 · 1,000 req/天 · 原始流/房产引擎/西班牙批量/无限 PDF', 'mailto:contact@panditadata.com?subject=Underwriting%20Intelligence'],
                ['Forensic Report', 'Risk Evidence Report', '拒保或拒赔独立科学取证报告 · USGS/NASA/NOAA 引用 + 原始数据附件', '#point'],
                ['Enterprise', 'Custom Enterprise', '20,000+ req/天 · 白标定制报告 · 专属模型与私有化部署', 'mailto:contact@panditadata.com?subject=Enterprise%20access'],
              ].map(([badge, name, desc, href]) => (
                <div key={name} className="pd-pkg">
                  <span className="pd-pkg-badge cyan">{badge}</span>
                  <div className="pname">{name}</div>
                  <p style={{ fontSize: 12.5, color: 'var(--u-muted)', margin: '8px 0 14px', flex: 1 }}>{desc}</p>
                  {href.startsWith('#') ? (
                    <a className="pd-pkg-btn" href={href}><BusinessText text="📊 前往单点生成报告 →" /></a>
                  ) : (
                    <a className="pd-pkg-btn" href={href}><BusinessText text="📩 联系数据顾问 →" /></a>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
