'use client';

import { inspectFile, loadSlice, describe, type Selection, type Preview } from '@/lib/filePreview';
import MeteoConvert from './MeteoConvert';
import { useRef, useState } from 'react';
import { Download, FileCode2, FileUp, Trash2, X } from 'lucide-react';
import {
  parseMeteorologicalFile,
  SAMPLE_DIAMOND_14,
  SAMPLE_DIAMOND_3,
  SAMPLE_DIAMOND_4,
  type ParsedMicapsResult,
} from '@/lib/micapsFormat';
import type { CustomPointLayer, CustomScalarGrid } from '@/lib/types';

interface MicapsIOModalProps {
  onImportResult: (result: ParsedMicapsResult) => void;
  onExportDiamond1: () => void;
  onExportDiamond4: () => void;
  onExportDiamond14: () => void;
  onExportGeoJson: () => void;
  customGrid: CustomScalarGrid | null;
  customPointLayer: CustomPointLayer | null;
  onClearCustomGrid: () => void;
  onClearCustomPoints: () => void;
  onRunCressmanOnImported: (layer: CustomPointLayer) => void;
  annotationCount: number;
  onClose: () => void;
}

export default function MicapsIOModal({
  onImportResult,
  onExportDiamond1,
  onExportDiamond4,
  onExportDiamond14,
  onExportGeoJson,
  customGrid,
  customPointLayer,
  onClearCustomGrid,
  onClearCustomPoints,
  onRunCressmanOnImported,
  annotationCount,
  onClose,
}: MicapsIOModalProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [pasteText, setPasteText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleParse = (content: string, name: string) => {
    setError(null);
    try {
      const parsed = parseMeteorologicalFile(content, name);
      onImportResult(parsed);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : '解析文件失败');
    }
  };

  const [source, setSource] = useState<Selection>();
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [field, setField] = useState(0),
    [time, setTime] = useState(0),
    [level, setLevel] = useState(0);
  const variable = source?.variables[field];
  const [step, setStep] = useState('');
  const readFile = async (file?: File) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    setPreview(undefined);
    setStep('');
    try {
      if (file) {
        setSource(undefined);
        setField(0);
        setTime(0);
        setLevel(0);
        const info = await inspectFile(file);
        if ('variables' in info) setSource(info);
        else setPreview(info);
      } else if (source) setPreview(await loadSlice(source, field, time, level));
    } catch (err) {
      setError(err instanceof Error ? err.message : '读取失败');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[680px] bg-[#0b1222] border border-[var(--micaps-border-strong)] rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2.5 bg-[#090f1d] border-b border-[var(--micaps-border)] flex items-center justify-between">
          <span className="flex items-center gap-2 text-[13px] font-bold text-slate-100">
            <FileCode2 className="w-4 h-4 text-pink-400" />
            气象资料中心 · Diamond / GRIB / NetCDF
          </span>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[82vh] overflow-y-auto text-[11.5px]">
          {/* Export current workspace */}
          <div>
            <div className="text-[11px] font-semibold text-amber-300 mb-2">
              导出当前实时/分析数据（兼容 MICAPS 3/4 与 MeteoInfo）
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button
                type="button"
                onClick={onExportDiamond1}
                className="p-2.5 rounded-md bg-[#080d18] border border-[var(--micaps-border)] hover:border-sky-400 text-left cursor-pointer"
              >
                <div className="flex items-center justify-between font-mono text-sky-300 font-bold text-[11px]">
                  <span>Diamond 1</span>
                  <Download className="w-3.5 h-3.5" />
                </div>
                <div className="text-[10px] text-slate-400 mt-1">地面66站全要素填图 (.000)</div>
              </button>
              <button
                type="button"
                onClick={onExportDiamond4}
                className="p-2.5 rounded-md bg-[#080d18] border border-[var(--micaps-border)] hover:border-sky-400 text-left cursor-pointer"
              >
                <div className="flex items-center justify-between font-mono text-emerald-300 font-bold text-[11px]">
                  <span>Diamond 4</span>
                  <Download className="w-3.5 h-3.5" />
                </div>
                <div className="text-[10px] text-slate-400 mt-1">当前/订正等经纬格点 (.000)</div>
              </button>
              <button
                type="button"
                onClick={onExportDiamond14}
                className="p-2.5 rounded-md bg-[#080d18] border border-[var(--micaps-border)] hover:border-sky-400 text-left cursor-pointer"
              >
                <div className="flex items-center justify-between font-mono text-amber-300 font-bold text-[11px]">
                  <span>Diamond 14</span>
                  <Download className="w-3.5 h-3.5" />
                </div>
                <div className="text-[10px] text-slate-400 mt-1">天气系统与落区 ({annotationCount}个)</div>
              </button>
              <button
                type="button"
                onClick={onExportGeoJson}
                className="p-2.5 rounded-md bg-[#080d18] border border-[var(--micaps-border)] hover:border-sky-400 text-left cursor-pointer"
              >
                <div className="flex items-center justify-between font-mono text-purple-300 font-bold text-[11px]">
                  <span>GeoJSON</span>
                  <Download className="w-3.5 h-3.5" />
                </div>
                <div className="text-[10px] text-slate-400 mt-1">GIS 通用矢量 (.geojson)</div>
              </button>
            </div>
          </div>

          {/* Drag & drop import */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-sky-300">
                导入 Diamond 1 / 3 / 4 / 11 / 14 / 17、CSV、GeoJSON
              </span>
              <div className="flex items-center gap-1.5 text-[10px]">
                <span className="text-slate-500">加载样例：</span>
                <button
                  type="button"
                  onClick={() => handleParse(SAMPLE_DIAMOND_4, 'sample_d4.024')}
                  className="text-pink-300 hover:underline cursor-pointer"
                >
                  4类降水格点
                </button>
                <button
                  type="button"
                  onClick={() => handleParse(SAMPLE_DIAMOND_3, 'sample_d3.000')}
                  className="text-pink-300 hover:underline cursor-pointer"
                >
                  3类自动站
                </button>
                <button
                  type="button"
                  onClick={() => handleParse(SAMPLE_DIAMOND_14, 'sample_d14.000')}
                  className="text-pink-300 hover:underline cursor-pointer"
                >
                  14类锋面图形
                </button>
              </div>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const f = e.dataTransfer.files[0];
                if (f) readFile(f);
              }}
              onClick={() => fileRef.current?.click()}
              className={`border-2 border-dashed rounded-lg p-5 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-sky-400 bg-sky-500/12'
                  : 'border-[var(--micaps-border-strong)] bg-[#070c17] hover:border-sky-400/70'
              }`}
            >
              <FileUp className="w-6 h-6 text-sky-400 mx-auto mb-1.5" />
              <div className="text-slate-200 font-medium">拖拽文件到此处，或点击浏览本地磁盘</div>
              <div className="text-[10px] text-slate-500 mt-1 font-mono">
                ≤32 MiB · GRIB / NetCDF 发送至授权工作台读取，文本在浏览器内处理
              </div>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                disabled={busy}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (f) readFile(f);
                }}
              />
            </div>

            <MeteoConvert />
            {busy && <p role="status">正在解析资料…</p>}
            {source && variable && (
              <fieldset disabled={busy} className="flex flex-wrap items-center gap-2 py-2">
                <legend>
                  {source.format} · {source.file.name}
                </legend>
                <select
                  aria-label="要素"
                  className="bg-slate-900 max-w-full"
                  value={field}
                  onChange={(e) => {
                    setField(+e.target.value);
                    setTime(0);
                    setLevel(0);
                    setPreview(undefined);
                  }}
                >
                  {source.variables.map((v, i) => (
                    <option key={v.id} value={i}>
                      {v.id} {v.name} {v.unit}
                    </option>
                  ))}
                </select>
                {variable.times.length > 0 && (
                  <select
                    aria-label="时次"
                    className="bg-slate-900"
                    value={time}
                    onChange={(e) => {
                      setTime(+e.target.value);
                      setPreview(undefined);
                    }}
                  >
                    {variable.times.map((t, i) => (
                      <option key={i} value={i}>
                        {t}
                      </option>
                    ))}
                  </select>
                )}
                {variable.levels.length > 0 && (
                  <select
                    aria-label="高度层"
                    className="bg-slate-900"
                    value={level}
                    onChange={(e) => {
                      setLevel(+e.target.value);
                      setPreview(undefined);
                    }}
                  >
                    {variable.levels.map((z, i) => (
                      <option key={i} value={i}>
                        {z} {variable.levelUnit}
                      </option>
                    ))}
                  </select>
                )}
                <button className="tool-pill-btn" type="button" onClick={() => void readFile()}>
                  读取切片
                </button>
              </fieldset>
            )}
            {preview && (
              <div className="space-y-2 py-2 break-all text-sky-200">
                <p>{preview.header}</p>
                <p>{describe(preview.result)}</p>
                {preview.result.type === 'grid' && (
                  <label>
                    等值距{' '}
                    <input
                      className="bg-slate-900 w-24"
                      type="number"
                      min={0}
                      step="any"
                      placeholder="默认 / 0 关闭"
                      value={step}
                      onChange={(e) => setStep(e.target.value)}
                    />
                  </label>
                )}
                <button
                  className="tool-pill-btn primary"
                  type="button"
                  onClick={() => {
                    const r = preview.result;
                    onImportResult(
                      r.type === 'grid' && step
                        ? { ...r, grid: { ...r.grid, contourStep: Number(step) } }
                        : r,
                    );
                    onClose();
                  }}
                >
                  叠加到地图
                </button>
              </div>
            )}
            <div className="mt-2.5 space-y-1.5">
              <textarea
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="或直接粘贴 MICAPS diamond 1/3/4/14 文本 / CSV 经纬度表格 / GeoJSON..."
                className="micaps-textarea w-full font-mono text-[10.5px]"
              />
              {error && (
                <div className="text-rose-300 text-[11px] bg-rose-950/35 border border-rose-500/40 rounded px-2.5 py-1.5">
                  {error}
                </div>
              )}
              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!pasteText.trim()}
                  onClick={() => handleParse(pasteText, 'pasted.000')}
                  className="tool-pill-btn primary px-3"
                >
                  解析并叠加到地图
                </button>
              </div>
            </div>
          </div>

          {/* Active imported layers */}
          {(customGrid || customPointLayer) && (
            <div className="pt-3 border-t border-[var(--micaps-border)] space-y-1.5">
              <div className="text-[10.5px] font-semibold text-pink-300">当前已加载的本地 / 客观分析图层</div>
              {customGrid && (
                <div className="flex items-center justify-between p-2 rounded bg-[#080d18] border border-pink-400/40">
                  <div>
                    <div className="font-semibold text-slate-100">{customGrid.title}</div>
                    <div className="text-[10px] font-mono text-slate-400">{customGrid.sourceFormat}</div>
                  </div>
                  <button
                    type="button"
                    onClick={onClearCustomGrid}
                    className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                    title="移除格点层"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {customPointLayer && (
                <div className="flex items-center justify-between gap-2 p-2 rounded bg-[#080d18] border border-pink-400/40">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100 truncate">{customPointLayer.title}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {customPointLayer.sourceFormat}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        onRunCressmanOnImported(customPointLayer);
                        onClose();
                      }}
                      className="tool-pill-btn active !h-[22px] text-[10px]"
                    >
                      Cressman 格点插值
                    </button>
                    <button
                      type="button"
                      onClick={onClearCustomPoints}
                      className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                      title="移除站点层"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
