'use client';

import { useMemo, useState } from 'react';
import { Palette, Play, Terminal, X } from 'lucide-react';
import { DEFAULT_STYLE_CONFIG, PALETTE_OPTIONS } from '@/lib/layers';
import type {
  PrecipAccumHours,
  PressureLevel,
  RenderStyleConfig,
  ShadedField,
  StationObservation,
} from '@/lib/types';

export function StyleConfigModal({
  config,
  onChange,
  onClose,
}: {
  config: RenderStyleConfig;
  onChange: (next: RenderStyleConfig) => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[1200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-[460px] bg-[#0b1222] border border-[var(--micaps-border-strong)] rounded-lg shadow-2xl overflow-hidden text-[11.5px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2.5 bg-[#090f1d] border-b border-[var(--micaps-border)] flex items-center justify-between">
          <span className="flex items-center gap-2 text-[13px] font-bold text-slate-100">
            <Palette className="w-4 h-4 text-sky-400" />
            色标、等值线与高低空叠图配置
          </span>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5">
          <div>
            <div className="text-[11px] text-slate-300 mb-1.5 font-medium">色斑图配色方案</div>
            <div className="space-y-1.5">
              {PALETTE_OPTIONS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onChange({ ...config, palette: p.id })}
                  className={`w-full p-2 rounded border flex items-center justify-between gap-3 cursor-pointer ${
                    config.palette === p.id
                      ? 'bg-sky-500/15 border-sky-400 text-sky-100'
                      : 'bg-[#070c17] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  <span className="text-[11px] font-medium">{p.label}</span>
                  <span className="w-36 h-3 rounded-sm border border-white/15" style={{ background: p.preview }} />
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10.5px] text-slate-400 mb-1">主等值线间隔 (hPa / dagpm)</label>
              <select
                className="micaps-select w-full font-mono"
                value={config.contourInterval === null ? 'auto' : String(config.contourInterval)}
                onChange={(e) =>
                  onChange({
                    ...config,
                    contourInterval: e.target.value === 'auto' ? null : Number(e.target.value),
                  })
                }
              >
                <option value="auto">业务默认自动</option>
                <option value="2">2 (加密分析)</option>
                <option value="2.5">2.5 (地面标准)</option>
                <option value="4">4 (常规标准)</option>
                <option value="5">5</option>
                <option value="8">8 (简略形势)</option>
                <option value="12">12 (200hPa)</option>
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] text-slate-400 mb-1">等温线间隔 (℃)</label>
              <select
                className="micaps-select w-full font-mono"
                value={config.isothermInterval}
                onChange={(e) => onChange({ ...config, isothermInterval: Number(e.target.value) })}
              >
                <option value={2}>2 ℃ (加密)</option>
                <option value={4}>4 ℃ (标准)</option>
                <option value={8}>8 ℃ (粗略)</option>
              </select>
            </div>
          </div>

          <div>
            <div className="flex justify-between text-[10.5px] mb-1">
              <span className="text-slate-400">等值线线宽倍率</span>
              <span className="font-mono text-sky-300">{config.contourLineWidth.toFixed(1)}×</span>
            </div>
            <input
              type="range"
              min={0.6}
              max={2.0}
              step={0.1}
              value={config.contourLineWidth}
              onChange={(e) => onChange({ ...config, contourLineWidth: Number(e.target.value) })}
              className="micaps-range w-full"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10.5px] text-slate-400 mb-1">跨层叠加风场层次</label>
              <select
                className="micaps-select w-full font-mono"
                value={config.overlayWindLevel}
                onChange={(e) =>
                  onChange({ ...config, overlayWindLevel: e.target.value as Exclude<PressureLevel, 'surface'> })
                }
              >
                <option value="925">925 hPa 边界层急流</option>
                <option value="850">850 hPa 低空急流 (经典)</option>
                <option value="700">700 hPa 中低层水汽</option>
                <option value="500">500 hPa 引导气流</option>
                <option value="200">200 hPa 高空急流</option>
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] text-slate-400 mb-1">累计降水统计窗口</label>
              <select
                className="micaps-select w-full font-mono"
                value={config.precipAccumHours}
                onChange={(e) => onChange({ ...config, precipAccumHours: Number(e.target.value) as PrecipAccumHours })}
              >
                <option value={3}>3 小时降水</option>
                <option value={6}>6 小时累计</option>
                <option value={12}>12 小时累计</option>
                <option value={24}>24 小时累计</option>
                <option value={48}>48 小时过程累计</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 pt-1 cursor-pointer text-slate-200">
            <input
              type="checkbox"
              checked={config.showMultiAgencyTyphoon}
              onChange={(e) => onChange({ ...config, showMultiAgencyTyphoon: e.target.checked })}
              className="accent-sky-400"
            />
            <span>台风图层显示多家机构路径对比 (CMA / JMA / JTWC / ECMWF)</span>
          </label>
        </div>

        <div className="px-4 py-2.5 bg-[#090f1d] border-t border-[var(--micaps-border)] flex justify-between">
          <button type="button" onClick={() => onChange(DEFAULT_STYLE_CONFIG)} className="tool-pill-btn">
            恢复默认样式
          </button>
          <button type="button" onClick={onClose} className="tool-pill-btn primary px-4">
            完成
          </button>
        </div>
      </div>
    </div>
  );
}

export function MeteoInfoConsoleModal({
  stations,
  onRunCressman,
  onApplyDiagnosticField,
  onJumpStation,
  onClose,
}: {
  stations: StationObservation[];
  onRunCressman: (field: 'temperature' | 'pressure' | 'windSpeed' | 'rh' | 'precipitation3h', radii: number[]) => void;
  onApplyDiagnosticField: (field: ShadedField) => void;
  onJumpStation: (st: StationObservation) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'cressman' | 'query' | 'api'>('cressman');
  const [oaField, setOaField] = useState<'temperature' | 'pressure' | 'windSpeed' | 'rh' | 'precipitation3h'>('temperature');
  const [radiiText, setRadiiText] = useState('16, 10, 6');
  const [minTemp, setMinTemp] = useState('');
  const [maxTemp, setMaxTemp] = useState('0');
  const [minWind, setMinWind] = useState('');
  const [minRain, setMinRain] = useState('');

  const matched = useMemo(() => {
    return stations.filter((s) => {
      if (minTemp !== '' && s.temperature < Number(minTemp)) return false;
      if (maxTemp !== '' && s.temperature > Number(maxTemp)) return false;
      if (minWind !== '' && s.windSpeed < Number(minWind)) return false;
      if (minRain !== '' && s.precipitation3h < Number(minRain)) return false;
      return true;
    });
  }, [stations, minTemp, maxTemp, minWind, minRain]);

  return (
    <div className="fixed inset-0 z-[1200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-[700px] bg-[#0b1222] border border-[var(--micaps-border-strong)] rounded-lg shadow-2xl overflow-hidden text-[11.5px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2.5 bg-[#090f1d] border-b border-[var(--micaps-border)] flex items-center justify-between">
          <span className="flex items-center gap-2 text-[13px] font-bold text-slate-100">
            <Terminal className="w-4 h-4 text-emerald-400" />
            MeteoInfo 风格客观分析、条件检索与扩展接口台
          </span>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-[var(--micaps-border)] bg-[#080d18] px-3 pt-1.5 gap-1">
          {(
            [
              ['cressman', '站点→格点客观分析 & 物理量'],
              ['query', `极值站点条件筛选 (${matched.length})`],
              ['api', '二次开发 REST API 契约'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3 py-1.5 text-[11px] rounded-t border border-b-0 cursor-pointer ${
                tab === id
                  ? 'bg-[#0b1222] border-[var(--micaps-border)] text-sky-300 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="p-4 max-h-[72vh] overflow-y-auto space-y-4">
          {tab === 'cressman' && (
            <>
              <div className="p-3 rounded-md bg-[#070c17] border border-[var(--micaps-border)] space-y-2.5">
                <div className="font-semibold text-amber-300">Cressman 逐次订正客观分析 (66 站点 → 2°×2° 规则格点场)</div>
                <p className="text-[10.5px] text-slate-400">
                  类似 MeteoInfoLab <code className="font-mono text-sky-300">griddata(..., method=&apos;cressman&apos;)</code>，将当前时次离散站观测插值为连续格点并叠加为可导出的 Diamond 4 图层。
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">输入站点要素</label>
                    <select className="micaps-select w-full" value={oaField} onChange={(e) => setOaField(e.target.value as typeof oaField)}>
                      <option value="temperature">地面气温 T2m (℃)</option>
                      <option value="pressure">海平面气压 MSLP (hPa)</option>
                      <option value="windSpeed">10m 全风速 (m/s)</option>
                      <option value="rh">相对湿度 RH (%)</option>
                      <option value="precipitation3h">3小时降水量 (mm)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1">逐次扫描半径 R (度，逗号分隔)</label>
                    <input className="micaps-input w-full font-mono" value={radiiText} onChange={(e) => setRadiiText(e.target.value)} />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      const radii = radiiText
                        .split(/[,\s]+/)
                        .map(Number)
                        .filter((n) => Number.isFinite(n) && n >= 2 && n <= 40);
                      onRunCressman(oaField, radii.length ? radii : [16, 10, 6]);
                      onClose();
                    }}
                    className="tool-pill-btn primary px-3"
                  >
                    <Play className="w-3 h-3" />执行 Cressman 插值并渲染
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold text-sky-300 text-[11px]">快捷物理量网格计算宏（球面中央差分）</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 font-mono text-[10.5px]">
                  {(
                    [
                      ['vorticity', 'hcurl(u, v) · 相对涡度'],
                      ['divergence', 'hdivg(u, v) · 水平散度'],
                      ['temp_adv', '-adv(T, u, v) · 温度平流'],
                      ['theta_se', 'theta_se(T, RH, P)'],
                      ['specific_humidity', 'spechum(T, RH, P)'],
                      ['moisture_flux', 'mag(V*q/g) · 水汽通量'],
                      ['moisture_div', 'hdivg(V*q/g) · 水汽散度'],
                      ['ens_spread', 'std(GFS, EC, CMA)'],
                      ['ens_prob_rain', 'prob(precip ≥ 1.5mm)'],
                    ] as [ShadedField, string][]
                  ).map(([f, expr]) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => {
                        onApplyDiagnosticField(f);
                        onClose();
                      }}
                      className="px-2.5 py-2 rounded bg-[#070c17] border border-slate-800 hover:border-emerald-400 text-left text-emerald-300 cursor-pointer truncate"
                    >
                      {expr}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab === 'query' && (
            <div className="space-y-3">
              <div className="grid grid-cols-4 gap-2 font-mono">
                <div>
                  <label className="block font-sans text-[10px] text-slate-400 mb-1">气温 ≥ (℃)</label>
                  <input className="micaps-input w-full" type="number" value={minTemp} onChange={(e) => setMinTemp(e.target.value)} placeholder="不限" />
                </div>
                <div>
                  <label className="block font-sans text-[10px] text-slate-400 mb-1">气温 ≤ (℃)</label>
                  <input className="micaps-input w-full" type="number" value={maxTemp} onChange={(e) => setMaxTemp(e.target.value)} placeholder="不限" />
                </div>
                <div>
                  <label className="block font-sans text-[10px] text-slate-400 mb-1">风速 ≥ (m/s)</label>
                  <input className="micaps-input w-full" type="number" value={minWind} onChange={(e) => setMinWind(e.target.value)} placeholder="不限" />
                </div>
                <div>
                  <label className="block font-sans text-[10px] text-slate-400 mb-1">3h降水 ≥ (mm)</label>
                  <input className="micaps-input w-full" type="number" value={minRain} onChange={(e) => setMinRain(e.target.value)} placeholder="不限" />
                </div>
              </div>
              <div className="border border-slate-800 rounded max-h-[280px] overflow-y-auto bg-[#070c17]">
                <table className="w-full text-[10.5px] font-mono tabular-nums">
                  <thead className="bg-[#0f172a] text-slate-400 sticky top-0">
                    <tr>
                      <th className="py-1.5 px-2.5 text-left font-sans">站名 (区站号)</th>
                      <th className="py-1.5 px-2 text-right">气温</th>
                      <th className="py-1.5 px-2 text-right">气压</th>
                      <th className="py-1.5 px-2 text-right">风速</th>
                      <th className="py-1.5 px-2.5 text-right">3h降水</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {matched.map((s) => (
                      <tr
                        key={s.id}
                        onClick={() => {
                          onJumpStation(s);
                          onClose();
                        }}
                        className="hover:bg-sky-500/15 cursor-pointer"
                      >
                        <td className="py-1.5 px-2.5 font-sans text-slate-100">
                          {s.name} <span className="font-mono text-slate-400">{s.id}</span>
                        </td>
                        <td className="py-1.5 px-2 text-right text-rose-300">{s.temperature.toFixed(1)}℃</td>
                        <td className="py-1.5 px-2 text-right text-slate-200">{s.pressure.toFixed(1)}</td>
                        <td className="py-1.5 px-2 text-right text-emerald-300">{s.windSpeed.toFixed(1)}</td>
                        <td className="py-1.5 px-2.5 text-right text-sky-300">{s.precipitation3h.toFixed(1)}mm</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'api' && (
            <div className="space-y-2 text-[11px] font-mono">
              <p className="font-sans text-slate-300">
                本平台已将气象数据服务、格点订正库、方案工程、预警参考落区与会商简报封装为标准 REST JSON 接口，便于外部 Python / MeteoInfo 脚本或本地业务系统对接：
              </p>
              <pre className="p-3 rounded bg-[#060a13] border border-slate-800 text-[10px] text-sky-200 overflow-x-auto leading-relaxed">{`GET  /api/live/stations?model=OBS|ECMWF|GRAPES&force=0|1
GET  /api/live/grid?model=OBS|ECMWF|GRAPES&level=surface|925|850|700|500|200
GET  /api/live/radar
GET  /api/live/sounding?lat=30.62&lon=114.13&model=ECMWF
GET  /api/live/cross-section?lat1=46&lon1=108&lat2=20&lon2=118&timeIdx=0

GET/POST         /api/analyses        # 工程方案与 Diamond 14 图形持久化
GET/PATCH/DELETE /api/analyses/:id
GET/POST         /api/grid-edits      # 智能网格预报订正草稿与入库提交
PATCH/DELETE     /api/grid-edits/:id
GET/POST         /api/warnings        # 影响落区与预警参考草稿 (draft/review/active)
GET/POST         /api/bulletins       # 会商纪要与文字预报产品归档`}</pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
