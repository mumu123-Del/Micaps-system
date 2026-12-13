'use client';

import { useState } from 'react';
import { AlertTriangle, FileText, Save, Sparkles, Trash2, X } from 'lucide-react';
import { wrapLongitude } from '@/lib/monitoringRegion';
import { WARNING_SEVERITY_META, WARNING_TYPE_LABELS } from '@/lib/layers';
import type {
  ForecastBulletinRecord,
  StationObservation,
  WarningSeverity,
  WarningType,
  WarningWorkflowStatus,
} from '@/lib/types';

/* 1. Save Analysis As Modal */
export function SaveAnalysisModal({
  defaultTitle,
  defaultAnalyst,
  defaultDesc,
  onConfirm,
  onClose,
}: {
  defaultTitle: string;
  defaultAnalyst: string;
  defaultDesc: string;
  onConfirm: (payload: { title: string; analyst: string; description: string }) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(defaultTitle);
  const [analyst, setAnalyst] = useState(defaultAnalyst || '值班预报员');
  const [description, setDescription] = useState(defaultDesc);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    try {
      await onConfirm({ title: title.trim(), analyst: analyst.trim() || '值班预报员', description: description.trim() });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[440px] bg-[#0b1222] border border-[var(--micaps-border-strong)] rounded-lg shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-2.5 bg-[#090f1d] border-b border-[var(--micaps-border)] flex items-center justify-between">
          <span className="flex items-center gap-2 text-[13px] font-bold text-slate-100">
            <Save className="w-4 h-4 text-sky-400" />
            另存天气图分析方案
          </span>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4 space-y-3">
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">方案标题 *</label>
            <input
              required
              autoFocus
              className="micaps-input w-full"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：江淮气旋锋面主观订正图"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">值班预报员</label>
            <input
              className="micaps-input w-full"
              value={analyst}
              onChange={(e) => setAnalyst(e.target.value)}
              placeholder="姓名 / 岗位"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-300 mb-1">分析说明</label>
            <textarea
              rows={3}
              className="micaps-textarea w-full"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="记录主要影响系统、图层叠加意图或模式偏差..."
            />
          </div>
        </div>
        <div className="px-4 py-2.5 bg-[#090f1d] border-t border-[var(--micaps-border)] flex justify-end gap-2">
          <button type="button" onClick={onClose} className="tool-pill-btn">取消</button>
          <button type="submit" disabled={saving || !title.trim()} className="tool-pill-btn primary px-3">
            {saving ? '保存中...' : '确认保存到数据库'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* 2. Issue Weather Warning Signal Modal */
export function WarningModal({
  selectedStation,
  mapCenter,
  onCreate,
  onClose,
}: {
  selectedStation: StationObservation | null;
  mapCenter?: { lat: number; lon: number };
  onCreate: (payload: {
    title: string;
    warningType: WarningType;
    severity: WarningSeverity;
    region: string;
    centerLat: number;
    centerLon: number;
    radiusDeg: number;
    description: string;
    guideline: string;
    validHours: number;
    status: WarningWorkflowStatus;
  }) => Promise<void>;
  onClose: () => void;
}) {
  const [warningType, setWarningType] = useState<WarningType>('rainstorm');
  const [severity, setSeverity] = useState<WarningSeverity>('yellow');
  const [status, setStatus] = useState<WarningWorkflowStatus>('draft');
  const [region, setRegion] = useState(selectedStation ? `${selectedStation.province}${selectedStation.name}及周边地区` : '');
  const [title, setTitle] = useState(selectedStation ? `${selectedStation.name}附近暴雨黄色预警` : '');
  const [centerLat, setCenterLat] = useState((mapCenter?.lat ?? selectedStation?.lat ?? 31.2).toFixed(4));
  const [centerLon, setCenterLon] = useState(wrapLongitude(mapCenter?.lon ?? selectedStation?.lon ?? 120.4).toFixed(4));
  const [radiusDeg, setRadiusDeg] = useState('2.2');
  const [validHours, setValidHours] = useState('12');
  const [description, setDescription] = useState('');
  const [guideline, setGuideline] = useState('政府及相关部门做好防暴雨准备工作；切断有危险的室外电源；注意防范城市内涝与次生灾害。');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const lat = Number(centerLat);
    const lon = Number(centerLon);
    if (!centerLat.trim() || !centerLon.trim() || !Number.isFinite(lat) || !Number.isFinite(lon)) {
      setSubmitError('请输入有效的中心经纬度。');
      return;
    }
    setSubmitError('');
    setSubmitting(true);
    try {
      await onCreate({
        title: title.trim(),
        warningType,
        severity,
        region: region.trim(),
        centerLat: lat,
        centerLon: lon,
        radiusDeg: Math.min(8, Math.max(0.8, Number(radiusDeg) || 2.2)),
        validHours: Math.min(120, Math.max(1, Number(validHours) || 12)),
        description: description.trim(),
        guideline: guideline.trim(),
        status,
      });
      onClose();
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : '保存失败。');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <form
        aria-label="制作影响落区 / 预警参考草稿" role="dialog" aria-modal="true"
        onSubmit={handleSubmit}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.nativeEvent.isComposing || e.keyCode === 229) return;
          if (e.key === 'Enter' && e.target instanceof HTMLInputElement) e.preventDefault();
          if (e.key === 'Escape' && !submitting) onClose();
        }}
        className="w-full max-w-[500px] max-h-[calc(100dvh-2rem)] flex flex-col bg-[#0b1222] border border-[var(--micaps-border-strong)] rounded-lg shadow-2xl overflow-hidden"
      >
        <div className="px-4 py-2.5 bg-[#090f1d] border-b border-[var(--micaps-border)] flex items-center justify-between">
          <span className="flex items-center gap-2 text-[13px] font-bold text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400" />
            制作影响落区 / 预警参考草稿
          </span>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-2.5 max-h-[76vh] overflow-y-auto">
          <div className="text-[10.5px] text-amber-200/90 bg-amber-950/30 border border-amber-500/35 rounded px-2.5 py-1.5 leading-relaxed">
            业务说明：本模块用于落区底图制作与会商分析参考；正式面向公众的气象灾害预警信号需经突发事件预警信息发布系统审核签发。
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-slate-300 mb-1">预警灾种</label>
              <select
                className="micaps-select w-full"
                value={warningType}
                onChange={(e) => setWarningType(e.target.value as WarningType)}
              >
                {(Object.keys(WARNING_TYPE_LABELS) as WarningType[]).map((k) => (
                  <option key={k} value={k}>{WARNING_TYPE_LABELS[k]}预警</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-300 mb-1">预警等级</label>
              <select
                className="micaps-select w-full"
                value={severity}
                onChange={(e) => setSeverity(e.target.value as WarningSeverity)}
              >
                {(Object.keys(WARNING_SEVERITY_META) as WarningSeverity[]).map((k) => (
                  <option key={k} value={k}>{WARNING_SEVERITY_META[k].label.replace('预警', '级')}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-300 mb-1">流转状态</label>
              <select
                className="micaps-select w-full"
                value={status}
                onChange={(e) => setStatus(e.target.value as WarningWorkflowStatus)}
              >
                <option value="draft">分析草稿</option>
                <option value="review">提交待审</option>
                <option value="active">参考生效</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-300 mb-1">预警标题 *</label>
            <input required className="micaps-input w-full" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div>
            <label className="block text-[11px] text-slate-300 mb-1">落区描述 *</label>
            <input required className="micaps-input w-full" value={region} onChange={(e) => setRegion(e.target.value)} />
          </div>

          <div className="grid grid-cols-4 gap-2 font-mono">
            <div>
              <label className="block text-[10.5px] font-sans text-slate-400 mb-1">中心纬度</label>
              <input className="micaps-input w-full" required type="number" step="any" min={-90} max={90} value={centerLat} onChange={(e) => setCenterLat(e.target.value)} />
            </div>
            <div>
              <label className="block text-[10.5px] font-sans text-slate-400 mb-1">中心经度</label>
              <input className="micaps-input w-full" required type="number" step="any" min={-180} max={180} value={centerLon} onChange={(e) => setCenterLon(e.target.value)} />
            </div>
            <div>
              <label className="block text-[10.5px] font-sans text-slate-400 mb-1">半径(度)</label>
              <input className="micaps-input w-full" type="number" step="0.2" min={0.8} max={7} value={radiusDeg} onChange={(e) => setRadiusDeg(e.target.value)} />
            </div>
            <div>
              <label className="block text-[10.5px] font-sans text-slate-400 mb-1">时效(h)</label>
              <input className="micaps-input w-full" type="number" min={1} max={120} value={validHours} onChange={(e) => setValidHours(e.target.value)} />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-300 mb-1">实况与落区预报说明 *</label>
            <textarea required rows={3} className="micaps-textarea w-full" value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>

          <div>
            <label className="block text-[11px] text-slate-300 mb-1">防御指南</label>
            <textarea rows={2} className="micaps-textarea w-full" value={guideline} onChange={(e) => setGuideline(e.target.value)} />
          </div>
        </div>

        <div className="px-4 py-2.5 bg-[#090f1d] border-t border-[var(--micaps-border)] flex justify-end gap-2">
          {submitError && <p role="alert" className="mr-auto self-center text-sm text-rose-300">{submitError}</p>}
          <button type="button" disabled={submitting} onClick={onClose} className="tool-pill-btn">取消</button>
          <button type="submit" disabled={submitting} className="tool-pill-btn primary px-3">
            {submitting ? '保存中...' : '保存落区草稿并叠加'}
          </button>
        </div>
      </form>
    </div>
  );
}

/* 3. Forecast Discussion & Bulletin Drawer/Modal */
export function BulletinModal({
  bulletins,
  activeAnalysisId,
  onCreate,
  onDelete,
  onAutoDraft,
  onClose,
}: {
  bulletins: ForecastBulletinRecord[];
  activeAnalysisId: number | null;
  onCreate: (payload: {
    title: string;
    shiftType: '早间会商' | '午间订正' | '晚间领班' | '强天气加密';
    forecaster: string;
    severityLevel: '常规' | '关注' | '重要' | '重大';
    validPeriod: string;
    synopticSummary: string;
    keyRegions: string;
    conclusion: string;
    analysisId: number | null;
  }) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
  onAutoDraft?: () => { title: string; keyRegions: string; synopticSummary: string; conclusion: string; validPeriod: string };
  onClose: () => void;
}) {
  const [title, setTitle] = useState('');
  const [shiftType, setShiftType] = useState<'早间会商' | '午间订正' | '晚间领班' | '强天气加密'>('午间订正');
  const [forecaster, setForecaster] = useState('首席值班员');
  const [severityLevel, setSeverityLevel] = useState<'常规' | '关注' | '重要' | '重大'>('重要');
  const [validPeriod, setValidPeriod] = useState('未来24～48小时 (BT)');
  const [keyRegions, setKeyRegions] = useState('长江中下游、华东南部');
  const [synopticSummary, setSynopticSummary] = useState('');
  const [conclusion, setConclusion] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !synopticSummary.trim() || !conclusion.trim()) return;
    setSaving(true);
    try {
      await onCreate({
        title: title.trim(),
        shiftType,
        forecaster: forecaster.trim() || '值班预报员',
        severityLevel,
        validPeriod: validPeriod.trim(),
        keyRegions: keyRegions.trim(),
        synopticSummary: synopticSummary.trim(),
        conclusion: conclusion.trim(),
        analysisId: activeAnalysisId,
      });
      setTitle('');
      setSynopticSummary('');
      setConclusion('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[1200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[920px] max-h-[88vh] bg-[#0b1222] border border-[var(--micaps-border-strong)] rounded-lg shadow-2xl overflow-hidden flex flex-col"
      >
        <div className="px-4 py-2.5 bg-[#090f1d] border-b border-[var(--micaps-border)] flex items-center justify-between">
          <span className="flex items-center gap-2 text-[13px] font-bold text-slate-100">
            <FileText className="w-4 h-4 text-sky-400" />
            天气会商纪要与预报结论签发 ({bulletins.length})
          </span>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_1fr] divide-y lg:divide-y-0 lg:divide-x divide-[var(--micaps-border)] overflow-hidden flex-1">
          {/* History list */}
          <div className="p-3.5 overflow-y-auto space-y-2.5 bg-[#080d18]">
            {bulletins.map((b) => (
              <article key={b.id} className="p-3 rounded-md bg-[#0c1426] border border-[var(--micaps-border)] space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-1.5 py-[0.5px] rounded bg-sky-500/20 text-sky-300 border border-sky-400/30 text-[9.5px] font-semibold">
                      {b.shiftType}
                    </span>
                    <span
                      className={`px-1.5 py-[0.5px] rounded text-[9.5px] font-semibold ${
                        b.severityLevel === '重大'
                          ? 'bg-rose-500/20 text-rose-300'
                          : b.severityLevel === '重要'
                            ? 'bg-amber-500/20 text-amber-300'
                            : 'bg-slate-700 text-slate-200'
                      }`}
                    >
                      {b.severityLevel}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">{b.validPeriod}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDelete(b.id)}
                    className="text-slate-500 hover:text-rose-400 cursor-pointer flex-shrink-0"
                    title="删除纪要"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <h4 className="text-[12.5px] font-bold text-slate-100 leading-snug">{b.title}</h4>
                <div className="text-[10px] text-amber-300/90">重点区域：{b.keyRegions}</div>
                <p className="text-[11px] text-slate-300 leading-relaxed whitespace-pre-line">{b.synopticSummary}</p>
                <div className="p-2 rounded bg-[#070b14] border-l-2 border-sky-400 text-[11px] text-slate-200 leading-relaxed whitespace-pre-line">
                  {b.conclusion}
                </div>
                <div className="text-[10px] text-slate-500 flex justify-between pt-0.5">
                  <span>签发人：{b.forecaster}</span>
                  <span className="font-mono">{new Date(b.createdAt).toLocaleString('zh-CN', { hour12: false })}</span>
                </div>
              </article>
            ))}
            {bulletins.length === 0 && (
              <div className="py-12 text-center text-slate-500 text-[11.5px]">暂无历史会商纪要</div>
            )}
          </div>

          {/* Composer */}
          <form onSubmit={handleSubmit} className="p-3.5 overflow-y-auto space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-semibold text-amber-300">起草新会商结论单</span>
              {onAutoDraft && (
                <button
                  type="button"
                  onClick={() => {
                    const d = onAutoDraft();
                    setTitle(d.title);
                    setKeyRegions(d.keyRegions);
                    setValidPeriod(d.validPeriod);
                    setSynopticSummary(d.synopticSummary);
                    setConclusion(d.conclusion);
                  }}
                  className="tool-pill-btn active !h-[22px] text-[10px]"
                >
                  <Sparkles className="w-3 h-3" />
                  由当前实况自动生成模板底稿
                </button>
              )}
            </div>
            <div>
              <label className="block text-[10.5px] text-slate-300 mb-1">标题 *</label>
              <input
                required
                className="micaps-input w-full"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="例如：第 139 期：江淮暴雨落区午间订正纪要"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[10.5px] text-slate-400 mb-1">班次</label>
                <select className="micaps-select w-full" value={shiftType} onChange={(e) => setShiftType(e.target.value as typeof shiftType)}>
                  <option value="早间会商">早间会商</option>
                  <option value="午间订正">午间订正</option>
                  <option value="晚间领班">晚间领班</option>
                  <option value="强天气加密">强天气加密</option>
                </select>
              </div>
              <div>
                <label className="block text-[10.5px] text-slate-400 mb-1">关注等级</label>
                <select className="micaps-select w-full" value={severityLevel} onChange={(e) => setSeverityLevel(e.target.value as typeof severityLevel)}>
                  <option value="常规">常规</option>
                  <option value="关注">关注</option>
                  <option value="重要">重要</option>
                  <option value="重大">重大</option>
                </select>
              </div>
              <div>
                <label className="block text-[10.5px] text-slate-400 mb-1">预报员</label>
                <input required className="micaps-input w-full" value={forecaster} onChange={(e) => setForecaster(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10.5px] text-slate-400 mb-1">预报时效</label>
                <input required className="micaps-input w-full" value={validPeriod} onChange={(e) => setValidPeriod(e.target.value)} />
              </div>
              <div>
                <label className="block text-[10.5px] text-slate-400 mb-1">重点影响区域</label>
                <input required className="micaps-input w-full" value={keyRegions} onChange={(e) => setKeyRegions(e.target.value)} />
              </div>
            </div>
            <div>
              <label className="block text-[10.5px] text-slate-300 mb-1">高低空天气形势概要 *</label>
              <textarea
                required
                rows={4}
                className="micaps-textarea w-full"
                value={synopticSummary}
                onChange={(e) => setSynopticSummary(e.target.value)}
                placeholder="简述 500hPa 槽脊与副高 588 线、850hPa 低空急流、地面气旋锋面及雷达回波演变..."
              />
            </div>
            <div>
              <label className="block text-[10.5px] text-slate-300 mb-1">预报结论与服务建议 *</label>
              <textarea
                required
                rows={4}
                className="micaps-textarea w-full"
                value={conclusion}
                onChange={(e) => setConclusion(e.target.value)}
                placeholder="列出逐条主观订正结论、模式权重取舍与预警调整建议..."
              />
            </div>
            <button type="submit" disabled={saving} className="w-full tool-pill-btn primary justify-center !h-[30px] font-semibold">
              {saving ? '签发归档中...' : '正式签发并归档至 PostgreSQL'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
