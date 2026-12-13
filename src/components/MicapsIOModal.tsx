'use client';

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

  const readFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        handleParse(reader.result, file.name);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  return (
    <div className="fixed inset-0 z-[1200] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="w-full max-w-[680px] bg-[#0b1222] border border-[var(--micaps-border-strong)] rounded-lg shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2.5 bg-[#090f1d] border-b border-[var(--micaps-border)] flex items-center justify-between">
          <span className="flex items-center gap-2 text-[13px] font-bold text-slate-100">
            <FileCode2 className="w-4 h-4 text-pink-400" />
            MICAPS Diamond 数据格式导入 / 导出
          </span>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[82vh] overflow-y-auto text-[11.5px]">
          {/* Export current workspace */}
          <div>
            <div className="text-[11px] font-semibold text-amber-300 mb-2">导出当前实时/分析数据（兼容 MICAPS 3/4 与 MeteoInfo）</div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button type="button" onClick={onExportDiamond1} className="p-2.5 rounded-md bg-[#080d18] border border-[var(--micaps-border)] hover:border-sky-400 text-left cursor-pointer">
                <div className="flex items-center justify-between font-mono text-sky-300 font-bold text-[11px]">
                  <span>Diamond 1</span><Download className="w-3.5 h-3.5" />
                </div>
                <div className="text-[10px] text-slate-400 mt-1">地面66站全要素填图 (.000)</div>
              </button>
              <button type="button" onClick={onExportDiamond4} className="p-2.5 rounded-md bg-[#080d18] border border-[var(--micaps-border)] hover:border-sky-400 text-left cursor-pointer">
                <div className="flex items-center justify-between font-mono text-emerald-300 font-bold text-[11px]">
                  <span>Diamond 4</span><Download className="w-3.5 h-3.5" />
                </div>
                <div className="text-[10px] text-slate-400 mt-1">当前/订正等经纬格点 (.000)</div>
              </button>
              <button type="button" onClick={onExportDiamond14} className="p-2.5 rounded-md bg-[#080d18] border border-[var(--micaps-border)] hover:border-sky-400 text-left cursor-pointer">
                <div className="flex items-center justify-between font-mono text-amber-300 font-bold text-[11px]">
                  <span>Diamond 14</span><Download className="w-3.5 h-3.5" />
                </div>
                <div className="text-[10px] text-slate-400 mt-1">天气系统与落区 ({annotationCount}个)</div>
              </button>
              <button type="button" onClick={onExportGeoJson} className="p-2.5 rounded-md bg-[#080d18] border border-[var(--micaps-border)] hover:border-sky-400 text-left cursor-pointer">
                <div className="flex items-center justify-between font-mono text-purple-300 font-bold text-[11px]">
                  <span>GeoJSON</span><Download className="w-3.5 h-3.5" />
                </div>
                <div className="text-[10px] text-slate-400 mt-1">GIS 通用矢量 (.geojson)</div>
              </button>
            </div>
          </div>

          {/* Drag & drop import */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-sky-300">导入本地文件（支持 Diamond 1 / 3 / 4 / 14、CSV、GeoJSON）</span>
              <div className="flex items-center gap-1.5 text-[10px]">
                <span className="text-slate-500">加载样例：</span>
                <button type="button" onClick={() => handleParse(SAMPLE_DIAMOND_4, 'sample_d4.024')} className="text-pink-300 hover:underline cursor-pointer">4类降水格点</button>
                <button type="button" onClick={() => handleParse(SAMPLE_DIAMOND_3, 'sample_d3.000')} className="text-pink-300 hover:underline cursor-pointer">3类自动站</button>
                <button type="button" onClick={() => handleParse(SAMPLE_DIAMOND_14, 'sample_d14.000')} className="text-pink-300 hover:underline cursor-pointer">14类锋面图形</button>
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
                isDragging ? 'border-sky-400 bg-sky-500/12' : 'border-[var(--micaps-border-strong)] bg-[#070c17] hover:border-sky-400/70'
              }`}
            >
              <FileUp className="w-6 h-6 text-sky-400 mx-auto mb-1.5" />
              <div className="text-slate-200 font-medium">拖拽文件到此处，或点击浏览本地磁盘</div>
              <div className="text-[10px] text-slate-500 mt-1 font-mono">.000 / .024 / .txt / .m1 / .m3 / .m4 / .m14 / .csv / .geojson</div>
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                accept=".000,.003,.006,.012,.024,.036,.048,.txt,.dat,.m1,.m3,.m4,.m14,.csv,.geojson,.json"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) readFile(f);
                }}
              />
            </div>

            <div className="mt-2.5 space-y-1.5">
              <textarea
                rows={4}
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                placeholder="或直接粘贴 MICAPS diamond 1/3/4/14 文本 / CSV 经纬度表格 / GeoJSON..."
                className="micaps-textarea w-full font-mono text-[10.5px]"
              />
              {error && <div className="text-rose-300 text-[11px] bg-rose-950/35 border border-rose-500/40 rounded px-2.5 py-1.5">{error}</div>}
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
                  <button type="button" onClick={onClearCustomGrid} className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer" title="移除格点层">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {customPointLayer && (
                <div className="flex items-center justify-between gap-2 p-2 rounded bg-[#080d18] border border-pink-400/40">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-100 truncate">{customPointLayer.title}</div>
                    <div className="text-[10px] font-mono text-slate-400">{customPointLayer.sourceFormat}</div>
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
                    <button type="button" onClick={onClearCustomPoints} className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer" title="移除站点层">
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
