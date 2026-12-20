"use client";
import { BusinessText } from '@/modules/operations/BusinessText';


import React, { useMemo, useState } from "react";
import {
  BookmarkPlus,
  CheckSquare,
  Download,
  Filter,
  Layers,
  Sparkles,
  Square,
  Trash2,
} from "lucide-react";
import type {
  ChannelPreset,
  ImageryFrame,
  SpectralChannel,
  TyphoonEvent,
} from "@/modules/operations/satellite/db/schema";

interface MatrixBulkBuilderProps {
  events: TyphoonEvent[];
  channels: SpectralChannel[];
  presets: ChannelPreset[];
  allEventFrames: ImageryFrame[];
  activeEventCode: string;
  onChangeEventCode: (code: string) => void;
  selectedFrameIds: Set<number>;
  onBulkAddFrames: (ids: number[]) => void;
  onBulkRemoveFrames: (ids: number[]) => void;
  onClearSelection: () => void;
  onSelectEntireArchive: () => void;
  onOpenExportModal: () => void;
  onPresetsChanged: () => void;
}

export default function MatrixBulkBuilder({
  events,
  channels,
  presets,
  allEventFrames,
  activeEventCode,
  onChangeEventCode,
  selectedFrameIds,
  onBulkAddFrames,
  onBulkRemoveFrames,
  onClearSelection,
  onSelectEntireArchive,
  onOpenExportModal,
  onPresetsChanged,
}: MatrixBulkBuilderProps) {
  const [stepHours, setStepHours] = useState<number>(2);
  const [satFilter, setSatFilter] = useState<string>("ALL");
  const [presetName, setPresetName] = useState("");
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetFeedback, setPresetFeedback] = useState<string | null>(null);

  const visibleChannels = useMemo(() => {
    if (satFilter === "ALL") return channels;
    return channels.filter((c) => c.satellite === satFilter);
  }, [channels, satFilter]);

  const timestamps = useMemo(() => {
    const uniq = Array.from(
      new Set(allEventFrames.map((f) => new Date(f.obsTime).toISOString()))
    ).sort();
    if (stepHours <= 2) return uniq;
    return uniq.filter((iso) => new Date(iso).getUTCHours() % stepHours === 0);
  }, [allEventFrames, stepHours]);

  // Index [channelKey][timestampIso] -> ImageryFrame
  const gridMap = useMemo(() => {
    const map = new Map<string, ImageryFrame>();
    for (const f of allEventFrames) {
      const iso = new Date(f.obsTime).toISOString();
      map.set(`${f.channelKey}__${iso}`, f);
    }
    return map;
  }, [allEventFrames]);

  const visibleMatrixIds = useMemo(() => {
    const ids: number[] = [];
    for (const ch of visibleChannels) {
      for (const iso of timestamps) {
        const fr = gridMap.get(`${ch.channelKey}__${iso}`);
        if (fr) ids.push(fr.id);
      }
    }
    return ids;
  }, [visibleChannels, timestamps, gridMap]);

  const toggleChannelRow = (channelKey: string) => {
    const rowIds: number[] = [];
    for (const iso of timestamps) {
      const fr = gridMap.get(`${channelKey}__${iso}`);
      if (fr) rowIds.push(fr.id);
    }
    const allSelected =
      rowIds.length > 0 && rowIds.every((id) => selectedFrameIds.has(id));
    if (allSelected) {
      onBulkRemoveFrames(rowIds);
    } else {
      onBulkAddFrames(rowIds);
    }
  };

  const toggleTimestampCol = (iso: string) => {
    const colIds: number[] = [];
    for (const ch of visibleChannels) {
      const fr = gridMap.get(`${ch.channelKey}__${iso}`);
      if (fr) colIds.push(fr.id);
    }
    const allSelected =
      colIds.length > 0 && colIds.every((id) => selectedFrameIds.has(id));
    if (allSelected) {
      onBulkRemoveFrames(colIds);
    } else {
      onBulkAddFrames(colIds);
    }
  };

  const selectByCategory = (cat: string) => {
    const ids: number[] = [];
    for (const ch of channels) {
      if (cat === "ALL" || ch.category === cat) {
        for (const iso of timestamps) {
          const fr = gridMap.get(`${ch.channelKey}__${iso}`);
          if (fr) ids.push(fr.id);
        }
      }
    }
    onBulkAddFrames(ids);
  };

  const applyPresetToMatrix = (preset: ChannelPreset) => {
    const setKeys = new Set(preset.channelKeys);
    const ids: number[] = [];
    for (const ch of channels) {
      if (setKeys.has(ch.channelKey)) {
        for (const iso of timestamps) {
          const fr = gridMap.get(`${ch.channelKey}__${iso}`);
          if (fr) ids.push(fr.id);
        }
      }
    }
    onBulkAddFrames(ids);
  };

  // Determine currently active channels in matrix to allow saving as a preset
  const activeChannelKeysInMatrix = useMemo(() => {
    const keys: string[] = [];
    for (const ch of channels) {
      const hasAny = timestamps.some((iso) => {
        const fr = gridMap.get(`${ch.channelKey}__${iso}`);
        return fr && selectedFrameIds.has(fr.id);
      });
      if (hasAny) keys.push(ch.channelKey);
    }
    return keys;
  }, [channels, timestamps, gridMap, selectedFrameIds]);

  const handleSaveCustomPreset = async () => {
    if (!presetName.trim() || activeChannelKeysInMatrix.length === 0) {
      setPresetFeedback("请先在矩阵中勾选至少1个通道并填写预设名称");
      return;
    }
    setSavingPreset(true);
    setPresetFeedback(null);
    try {
      const resp = await fetch("/api/operations/satellite/presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: presetName.trim(),
          description: `包含 ${activeChannelKeysInMatrix.length} 个波段通道的自定义矩阵预设`,
          channelKeys: activeChannelKeysInMatrix,
          recommendedFormat: "PNG_QUANT",
        }),
      });
      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || "保存失败");
      }
      setPresetName("");
      setPresetFeedback("已将当前波段组合保存至预设库！");
      onPresetsChanged();
    } catch (e) {
      setPresetFeedback(e instanceof Error ? e.message : "保存失败");
    } finally {
      setSavingPreset(false);
    }
  };

  const selectedInCurrentMatrix = useMemo(
    () => visibleMatrixIds.filter((id) => selectedFrameIds.has(id)).length,
    [visibleMatrixIds, selectedFrameIds]
  );

  return (
    <div className="space-y-5">
      {/* Top Control Card */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0b1220] p-4 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Layers className="h-4 w-4 text-cyan-400" /><BusinessText text="二维【多波段通道 × 观测时次】大批量矩阵构建器" /></h2>
            <p className="text-xs text-slate-400 mt-0.5"><BusinessText text="点击行首可整通道全选，点击列首可整时次全选，支持跨台风过程累加至右侧全局批量下载篮。" /></p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSelectEntireArchive}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/20 transition"
              title="一次性勾选全平台4个台风/天气过程全部15通道共630帧数据"
            >
              <Sparkles className="h-3.5 w-3.5" /><BusinessText text="全库630帧一键全选" /></button>

            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 hover:border-rose-500/50 hover:text-rose-300 transition"
            >
              <Trash2 className="h-3.5 w-3.5" /><BusinessText text="清空已选 (" />{selectedFrameIds.size})
            </button>

            <button
              type="button"
              disabled={selectedFrameIds.size === 0}
              onClick={onOpenExportModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 transition"
            >
              <Download className="h-3.5 w-3.5" /><BusinessText text="立即打包下载已选 (" />{selectedFrameIds.size}<BusinessText text="帧)" /></button>
          </div>
        </div>

        {/* Filter Row: Event + Satellite + Step Hours */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-800/80">
          <div>
            <label className="block text-[11px] text-slate-400 mb-1"><BusinessText text="当前矩阵台风/天气个例" /></label>
            <select
              value={activeEventCode}
              onChange={(e) => onChangeEventCode(e.target.value)}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-100 focus:border-cyan-500 focus:outline-none"
            >
              {events.map((ev) => (
                <option key={ev.code} value={ev.code}>
                  {ev.code} · {ev.nameZh} ({ev.nameEn}) — {ev.peakCategory}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1"><BusinessText text="卫星传感器过滤" /></label>
            <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-950 p-1 border border-slate-800">
              {["ALL", "FY-4B", "Himawari-9", "GK-2A"].map((sat) => (
                <button
                  key={sat}
                  type="button"
                  onClick={() => setSatFilter(sat)}
                  className={`rounded py-1 text-[11px] font-mono transition ${
                    satFilter === sat
                      ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {sat === "ALL" ? "三星全部" : sat}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1"><BusinessText text="时间分辨率抽稀步长 (Temporal Subsampling)" /></label>
            <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-950 p-1 border border-slate-800">
              {[
                { h: 2, label: "全时次 (2h)" },
                { h: 4, label: "每4小时" },
                { h: 6, label: "每6小时" },
              ].map((st) => (
                <button
                  key={st.h}
                  type="button"
                  onClick={() => setStepHours(st.h)}
                  className={`rounded py-1 text-[11px] font-mono transition ${
                    stepHours === st.h
                      ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                      : "text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Spectral Family & Builtin Preset One-Click Bar */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-400">
            <Filter className="h-3 w-3 text-cyan-400" /><BusinessText text="快速批量勾选:" /></span>
          <button
            type="button"
            onClick={() => onBulkAddFrames(visibleMatrixIds)}
            className="rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/25"
          ><BusinessText text="勾选当前矩阵全部 (" />{visibleMatrixIds.length}<BusinessText text="帧)" /></button>
          <button
            type="button"
            onClick={() => selectByCategory("IR")}
            className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-500/40"
          ><BusinessText text="+ 全部红外窗区波段 (IR)" /></button>
          <button
            type="button"
            onClick={() => selectByCategory("WV")}
            className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-500/40"
          ><BusinessText text="+ 全部水汽波段 (WV)" /></button>
          <button
            type="button"
            onClick={() => selectByCategory("VIS")}
            className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-500/40"
          ><BusinessText text="+ 500米高分可见光 (VIS)" /></button>
          <button
            type="button"
            onClick={() => selectByCategory("RGB")}
            className="rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-300 hover:border-cyan-500/40"
          ><BusinessText text="+ 多通道合成图 (RGB)" /></button>
        </div>

        {/* Presets Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-slate-400"><BusinessText text="套用预设方案:" /></span>
            {presets.map((pr) => (
              <button
                key={pr.id}
                type="button"
                onClick={() => applyPresetToMatrix(pr)}
                className="rounded-md border border-slate-700/90 bg-slate-900/90 px-2.5 py-1 text-[11px] text-slate-200 hover:border-cyan-400 hover:text-cyan-300 transition"
                title={pr.description}
              >
                {pr.name} ({pr.channelKeys.length}<BusinessText text="通道)" /></button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="将已选波段存为新预设..."
              className="rounded-md border border-slate-700 bg-slate-950 px-2.5 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none w-44"
            />
            <button
              type="button"
              disabled={savingPreset}
              onClick={handleSaveCustomPreset}
              className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-xs text-cyan-300 hover:bg-cyan-500/25"
            >
              <BookmarkPlus className="h-3.5 w-3.5" /><BusinessText text="保存预设" /></button>
          </div>
        </div>
        {presetFeedback && (
          <div className="text-xs text-emerald-300 font-mono">
            {presetFeedback}
          </div>
        )}
      </div>

      {/* 2D Interactive Channel x Timestamp Matrix Table */}
      <div className="rounded-xl border border-slate-800/90 bg-[#080d19] overflow-hidden shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#0b1324] px-4 py-2.5">
          <span className="text-xs font-mono text-slate-300"><BusinessText text="矩阵维度:" />{" "}
            <strong className="text-white">{visibleChannels.length}</strong>{" "}<BusinessText text="个波段通道 ×" />{" "}
            <strong className="text-white">{timestamps.length}</strong><BusinessText text="个观测时次 = 共" />{" "}
            <strong className="text-cyan-300">{visibleMatrixIds.length}</strong>{" "}<BusinessText text="帧（当前矩阵已勾选" />{" "}
            <strong className="text-emerald-300">
              {selectedInCurrentMatrix}
            </strong>{" "}<BusinessText text="帧）" /></span>
          <span className="text-[11px] text-slate-400"><BusinessText text="提示：点击任意单元格单帧切换，点击行/列表头整排切换" /></span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-slate-800 bg-[#09101f]">
                <th className="sticky left-0 z-10 bg-[#09101f] px-3.5 py-2.5 text-xs font-semibold text-slate-300 min-w-[250px] border-r border-slate-800"><BusinessText text="卫星传感器 / 波段通道 (点击整行勾选)" /></th>
                {timestamps.map((iso) => {
                  const colIds = visibleChannels
                    .map((c) => gridMap.get(`${c.channelKey}__${iso}`)?.id)
                    .filter((id): id is number => Boolean(id));
                  const allColChecked =
                    colIds.length > 0 &&
                    colIds.every((id) => selectedFrameIds.has(id));
                  return (
                    <th
                      key={iso}
                      onClick={() => toggleTimestampCol(iso)}
                      className="cursor-pointer px-2 py-2 text-center font-mono text-[10px] text-slate-300 hover:bg-slate-800/70 transition min-w-[68px] border-r border-slate-800/50"
                      title="点击整列全选/取消该UTC时次所有通道"
                    >
                      <div className="text-cyan-400 font-bold">
                        {iso.slice(5, 10)}
                      </div>
                      <div>{iso.slice(11, 16)}Z</div>
                      <div className="mt-0.5 text-[9px] text-slate-500">
                        <BusinessText text={allColChecked ? "✓全选" : "整列"} />
                      </div>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {visibleChannels.map((ch) => {
                const rowIds = timestamps
                  .map((iso) => gridMap.get(`${ch.channelKey}__${iso}`)?.id)
                  .filter((id): id is number => Boolean(id));
                const rowSelectedCount = rowIds.filter((id) =>
                  selectedFrameIds.has(id)
                ).length;
                const allRowSelected =
                  rowIds.length > 0 && rowSelectedCount === rowIds.length;

                return (
                  <tr
                    key={ch.channelKey}
                    className="hover:bg-slate-900/40 transition"
                  >
                    <td
                      onClick={() => toggleChannelRow(ch.channelKey)}
                      className="sticky left-0 z-10 cursor-pointer bg-[#0a1120] hover:bg-[#101c33] px-3.5 py-2 border-r border-slate-800"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {allRowSelected ? (
                            <CheckSquare className="h-3.5 w-3.5 text-cyan-400 shrink-0" />
                          ) : (
                            <Square className="h-3.5 w-3.5 text-slate-500 shrink-0" />
                          )}
                          <div>
                            <div className="flex items-center gap-1.5 text-xs font-medium text-slate-100">
                              <span className="rounded bg-slate-800 px-1.5 py-0.2 font-mono text-[10px] text-cyan-300">
                                {ch.satellite} · {ch.bandCode}
                              </span>
                              <span>{ch.nameZh}</span>
                            </div>
                            <div className="text-[10px] font-mono text-slate-400"><BusinessText text="波长" />{ch.wavelength}<BusinessText text="· 分辨率" />{ch.resolutionKm}<BusinessText text="km ·" />{" "}
                              {ch.category}
                            </div>
                          </div>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400">
                          {rowSelectedCount}/{rowIds.length}
                        </span>
                      </div>
                    </td>

                    {timestamps.map((iso) => {
                      const fr = gridMap.get(`${ch.channelKey}__${iso}`);
                      if (!fr) {
                        return (
                          <td
                            key={iso}
                            className="px-2 py-2 text-center text-[10px] text-slate-700"
                          >
                            -
                          </td>
                        );
                      }
                      const checked = selectedFrameIds.has(fr.id);
                      return (
                        <td
                          key={iso}
                          onClick={() => {
                            if (checked) onBulkRemoveFrames([fr.id]);
                            else onBulkAddFrames([fr.id]);
                          }}
                          className={`cursor-pointer px-1.5 py-1.5 text-center border-r border-slate-800/40 transition ${
                            checked
                              ? "bg-cyan-500/25 hover:bg-cyan-500/35"
                              : "hover:bg-slate-800/60"
                          }`}
                          title={`${fr.frameUid}\n最低亮温: ${fr.minTbbK}K | 大小: ~${(fr.sizeKbPng / 1024).toFixed(1)}MB`}
                        >
                          <div
                            className={`mx-auto flex h-6 w-12 items-center justify-center rounded text-[10px] font-mono ${
                              checked
                                ? "border border-cyan-400 bg-cyan-500 text-slate-950 font-bold"
                                : "border border-slate-800 bg-slate-900/80 text-slate-400"
                            }`}
                          >
                            {fr.minTbbK.toFixed(0)}K
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
