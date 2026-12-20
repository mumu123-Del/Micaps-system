'use client';

import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Paintbrush,
  RotateCcw,
  Save,
  Send,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { checkGridConsistency } from '@/lib/diagnostics';
import type { EditableGridField, GridBrushOp, GridEditOverride, GridEditRecord } from '@/lib/types';

interface GridEditPanelProps {
  field: EditableGridField;
  onFieldChange: (f: EditableGridField) => void;
  op: GridBrushOp;
  onOpChange: (o: GridBrushOp) => void;
  brushValue: number;
  onBrushValueChange: (v: number) => void;
  brushRadiusKm: number;
  onBrushRadiusChange: (r: number) => void;
  activeGrid: GridEditOverride;
  canUndo: boolean;
  onUndo: () => void;
  onReset: () => void;
  onSaveToDb: (status: 'draft' | 'submitted', title: string, notes: string) => Promise<void>;
  onExportDiamond4: () => void;
  savedEdits: GridEditRecord[];
  onLoadSavedEdit: (rec: GridEditRecord) => void;
  onDeleteSavedEdit: (id: number) => void;
  onClose: () => void;
}

const FIELD_META: Record<EditableGridField, { label: string; unit: string; step: number; defaultAdd: number }> = {
  temp: { label: '气温 T', unit: '℃', step: 0.5, defaultAdd: 2.0 },
  primary: { label: '气压/高度', unit: 'hPa/dagpm', step: 0.5, defaultAdd: -2.0 },
  wind: { label: '全风速', unit: 'm/s', step: 1, defaultAdd: 3.0 },
  rh: { label: '相对湿度', unit: '%', step: 2, defaultAdd: 10 },
  precip: { label: '3h 降水', unit: 'mm', step: 1, defaultAdd: 8 },
};

export default function GridEditPanel({
  field,
  onFieldChange,
  op,
  onOpChange,
  brushValue,
  onBrushValueChange,
  brushRadiusKm,
  onBrushRadiusChange,
  activeGrid,
  canUndo,
  onUndo,
  onReset,
  onSaveToDb,
  onExportDiamond4,
  savedEdits,
  onLoadSavedEdit,
  onDeleteSavedEdit,
  onClose,
}: GridEditPanelProps) {
  const [showHistory, setShowHistory] = useState(false);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const report = useMemo(() => checkGridConsistency(activeGrid), [activeGrid]);
  const fm = FIELD_META[field];

  const handlePersist = async (status: 'draft' | 'submitted') => {
    setSubmitting(true);
    try {
      const title = `${activeGrid.model} ${activeGrid.level === 'surface' ? '地面' : `${activeGrid.level}hPa`} ${fm.label}主观订正`;
      await onSaveToDb(status, title, notes);
      setNotes('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-hud-interactive="true"
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
      className="absolute top-12 left-3 z-[640] w-[268px] hud-glass rounded-lg overflow-hidden text-[11px] shadow-2xl"
    >
      <div className="px-3 py-2 bg-[#0b1326] border-b border-amber-400/40 flex items-center justify-between">
        <span className="flex items-center gap-1.5 font-bold text-amber-300 text-[11.5px]">
          <Paintbrush className="w-3.5 h-3.5" />
          智能网格预报订正
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="text-[10px] text-sky-300 hover:text-sky-200 px-1.5 py-0.5 rounded bg-sky-500/10 border border-sky-400/30 cursor-pointer"
          >
            {showHistory ? '返回编辑' : `记录(${savedEdits.length})`}
          </button>
          <button type="button" onClick={onClose} className="p-0.5 text-slate-400 hover:text-white cursor-pointer" title="退出网格订正">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {showHistory ? (
        <div className="p-2.5 space-y-1.5 max-h-[380px] overflow-y-auto">
          {savedEdits.length === 0 ? (
            <div className="py-8 text-center text-slate-500 text-[10.5px]">暂无已入库的格点订正记录</div>
          ) : (
            savedEdits.map((rec) => (
              <div key={rec.id} className="p-2 rounded bg-[#070c17] border border-slate-800 space-y-1">
                <div className="flex items-start justify-between gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onLoadSavedEdit(rec);
                      setShowHistory(false);
                    }}
                    className="text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <div className="font-semibold text-slate-100 truncate">{rec.title}</div>
                    <div className="text-[9.5px] font-mono text-slate-400 mt-0.5">
                      改 {rec.editedCells} 格 · Δ {rec.minDelta > 0 ? `+${rec.minDelta}` : rec.minDelta} ~ {rec.maxDelta > 0 ? `+${rec.maxDelta}` : rec.maxDelta}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteSavedEdit(rec.id)}
                    className="text-slate-500 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
                <div className="flex items-center justify-between text-[9.5px]">
                  <span
                    className={`px-1.5 py-[0.5px] rounded border ${
                      rec.status === 'submitted'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40'
                        : 'bg-slate-800 text-slate-300 border-slate-600'
                    }`}
                  >
                    {rec.status === 'submitted' ? '已提交预报库' : '本地草稿'}
                  </span>
                  <span className="font-mono text-slate-500">{rec.forecaster}</span>
                </div>
              </div>
            ))
          )}
        </div>
      ) : (
        <div className="p-2.5 space-y-2.5 max-h-[72vh] overflow-y-auto">
          {/* Step 1: Base element */}
          <div>
            <div className="text-[10px] text-slate-400 mb-1">1. 订正目标要素（自动同步底板填色）</div>
            <div className="grid grid-cols-3 gap-1">
              {(Object.keys(FIELD_META) as EditableGridField[]).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    onFieldChange(k);
                    if (op === 'add') onBrushValueChange(FIELD_META[k].defaultAdd);
                  }}
                  className={`px-1.5 py-1 rounded text-[10px] border cursor-pointer ${
                    field === k
                      ? 'bg-sky-500/25 border-sky-400 text-sky-100 font-semibold'
                      : 'bg-[#070c17] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {FIELD_META[k].label}
                </button>
              ))}
            </div>
          </div>

          {/* Step 2: Edit operator */}
          <div>
            <div className="text-[10px] text-slate-400 mb-1">2. 交互订正算子</div>
            <div className="grid grid-cols-4 gap-1">
              {(
                [
                  ['add', '加减'],
                  ['set', '赋值'],
                  ['scale', '比例%'],
                  ['smooth', '平滑'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    onOpChange(k);
                    if (k === 'add') onBrushValueChange(fm.defaultAdd);
                    else if (k === 'scale') onBrushValueChange(15);
                    else if (k === 'set') onBrushValueChange(Math.round((report.minVal + report.maxVal) / 2));
                  }}
                  className={`py-1 rounded text-[10px] border cursor-pointer ${
                    op === k
                      ? 'bg-amber-500/25 border-amber-400 text-amber-200 font-semibold'
                      : 'bg-[#070c17] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {/* Step 3: Brush magnitude & radius */}
          {op !== 'smooth' && (
            <div>
              <div className="flex justify-between text-[10px] mb-1">
                <span className="text-slate-400">
                  {op === 'add' ? '增减幅度' : op === 'set' ? '目标赋值' : '比例增减'}
                </span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {op !== 'set' && brushValue > 0 ? `+${brushValue}` : brushValue}
                  {op === 'scale' ? '%' : ` ${fm.unit}`}
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="range"
                  min={op === 'add' ? -15 : op === 'scale' ? -60 : field === 'rh' ? 0 : field === 'temp' ? -30 : 0}
                  max={op === 'add' ? 15 : op === 'scale' ? 80 : field === 'rh' ? 100 : field === 'temp' ? 40 : field === 'primary' ? 1055 : 100}
                  step={op === 'scale' ? 5 : fm.step}
                  value={brushValue}
                  onChange={(e) => onBrushValueChange(Number(e.target.value))}
                  className="micaps-range flex-1"
                />
                <input
                  type="number"
                  step={fm.step}
                  value={brushValue}
                  onChange={(e) => onBrushValueChange(Number(e.target.value))}
                  className="micaps-input w-14 !h-[21px] !px-1 font-mono text-[10px] text-right"
                />
              </div>
            </div>
          )}

          <div>
            <div className="flex justify-between text-[10px] mb-1">
              <span className="text-slate-400">影响半径（余弦平滑过渡）</span>
              <span className="font-mono text-sky-300 tabular-nums">{brushRadiusKm} km</span>
            </div>
            <input
              type="range"
              min={220}
              max={1200}
              step={40}
              value={brushRadiusKm}
              onChange={(e) => onBrushRadiusChange(Number(e.target.value))}
              className="micaps-range w-full"
            />
          </div>

          {/* Undo / Reset */}
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" disabled={!canUndo} onClick={onUndo} className="tool-pill-btn justify-center">
              <Undo2 className="w-3 h-3" />撤销一笔
            </button>
            <button type="button" disabled={report.editedCells === 0} onClick={onReset} className="tool-pill-btn justify-center">
              <RotateCcw className="w-3 h-3" />还原底板
            </button>
          </div>

          {/* Step 4: Consistency check */}
          <div className="p-2 rounded bg-[#070c17] border border-slate-800 space-y-1.5">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-semibold text-slate-200">3. 一致性检查</span>
              <span className="font-mono text-amber-300 tabular-nums">
                已改 {report.editedCells}/{report.totalCells}
              </span>
            </div>
            {report.editedCells > 0 && (
              <div className="flex justify-between text-[9.5px] font-mono text-slate-400 tabular-nums">
                <span>值域 {report.minVal}..{report.maxVal}</span>
                <span>Δ {report.minDelta > 0 ? `+${report.minDelta}` : report.minDelta}..{report.maxDelta > 0 ? `+${report.maxDelta}` : report.maxDelta}</span>
              </div>
            )}
            <div className="space-y-1">
              {report.issues.map((it, idx) => (
                <div
                  key={idx}
                  className={`flex items-start gap-1 text-[9.5px] leading-snug ${
                    it.level === 'warn' ? 'text-amber-300' : 'text-emerald-300/90'
                  }`}
                >
                  {it.level === 'warn' ? (
                    <AlertCircle className="w-3 h-3 flex-shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3 flex-shrink-0 mt-0.5" />
                  )}
                  <span>{it.message}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Step 5: Save & Submit */}
          <input
            type="text"
            className="micaps-input w-full !h-[24px] text-[10.5px]"
            placeholder="订正备注（选填，如：参考最新实况上调降温）"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={submitting || report.editedCells === 0}
              onClick={() => void handlePersist('draft')}
              className="tool-pill-btn justify-center"
            >
              <Save className="w-3 h-3" />存为草稿
            </button>
            <button
              type="button"
              disabled={submitting || report.editedCells === 0}
              onClick={() => void handlePersist('submitted')}
              className="tool-pill-btn primary justify-center"
            >
              <Send className="w-3 h-3" />提交入库
            </button>
          </div>
          <button
            type="button"
            onClick={onExportDiamond4}
            className="w-full tool-pill-btn justify-center text-sky-300"
          >
            <Download className="w-3 h-3" />导出订正场 (MICAPS 第4类)
          </button>
        </div>
      )}
    </div>
  );
}
