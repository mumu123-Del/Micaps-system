"use client";
import { BusinessText } from '@/modules/operations/BusinessText';


import React, { useState } from "react";
import {
  Archive,
  Bookmark,
  Code2,
  Download,
  FolderKanban,
  Loader2,
  RotateCcw,
  Terminal,
  Trash2,
} from "lucide-react";
import type {
  BatchDownloadJob,
  ChannelPreset,
  SpectralChannel,
} from "@/modules/operations/satellite/db/schema";

interface JobsAndPresetsViewProps {
  jobs: BatchDownloadJob[];
  presets: ChannelPreset[];
  channels: SpectralChannel[];
  onRefreshJobs: () => void;
  onRefreshPresets: () => void;
  onRestoreJobFrames: (frameIds: number[], eventCode: string) => void;
  onApplyPresetToWorkspace: (channelKeys: string[]) => void;
}

export default function JobsAndPresetsView({
  jobs,
  presets,
  channels,
  onRefreshJobs,
  onRefreshPresets,
  onRestoreJobFrames,
  onApplyPresetToWorkspace,
}: JobsAndPresetsViewProps) {
  const [busyJobId, setBusyJobId] = useState<number | null>(null);

  const channelBadgeMap = new Map(
    channels.map((c) => [c.channelKey, `${c.satellite}·${c.bandCode}`])
  );

  const handleDeleteJob = async (id: number) => {
    setBusyJobId(id);
    try {
      await fetch(`/api/operations/satellite/jobs?id=${id}`, { method: "DELETE" });
      onRefreshJobs();
    } finally {
      setBusyJobId(null);
    }
  };

  const handleDownloadJobScript = async (
    job: BatchDownloadJob,
    mode: "ARIA2_SCRIPT" | "PYTHON_SDK"
  ) => {
    setBusyJobId(job.id);
    try {
      const resp = await fetch("/api/operations/satellite/download/script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          frameIds: job.frameIdsJson,
          mode,
          format: job.dataFormat,
          namingTemplate: job.namingTemplate,
          recordJob: false,
        }),
      });
      if (!resp.ok) return;
      const data = await resp.json();
      const blob = new Blob([data.content], {
        type: "text/plain;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = data.filename;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setBusyJobId(null);
    }
  };

  const handleDeletePreset = async (id: number) => {
    await fetch(`/api/operations/satellite/presets?id=${id}`, { method: "DELETE" });
    onRefreshPresets();
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[1.5fr_1fr] gap-5">
      {/* Left: Persistent Batch Download Jobs Queue */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0b1220] p-5 shadow-xl space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <FolderKanban className="h-5 w-5 text-cyan-400" />
            <div>
              <h2 className="text-base font-semibold text-white"><BusinessText text="持久化大批量下载任务单队列 (" />{jobs.length})
              </h2>
              <p className="text-xs text-slate-400"><BusinessText text="记录每次打包或脚本生成的精确帧索引，随时一键重拉 ZIP 流或生成离线并发脚本。" /></p>
            </div>
          </div>
        </div>

        {jobs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 py-12 text-center text-xs text-slate-400"><BusinessText text="暂无历史批量任务单。请在看图台或二维矩阵构建器中勾选多通道云图后创建打包任务。" /></div>
        ) : (
          <div className="space-y-3">
            {jobs.map((job) => {
              const isBusy = busyJobId === job.id;
              return (
                <div
                  key={job.id}
                  className="rounded-xl border border-slate-800 bg-[#080d19] p-4 hover:border-slate-700 transition space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="rounded bg-cyan-500/15 border border-cyan-500/30 px-2 py-0.5 font-mono text-[11px] text-cyan-300">
                          {job.jobCode}
                        </span>
                        <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                          {job.eventCode}
                        </span>
                        <h3 className="text-sm font-semibold text-slate-100">
                          {job.title}
                        </h3>
                      </div>
                      <div className="mt-1 text-xs font-mono text-slate-400 flex flex-wrap items-center gap-3">
                        <span><BusinessText text="卫星:" />{job.satelliteFilter}</span>
                        <span>·</span>
                        <span><BusinessText text="总帧数:" />{" "}
                          <strong className="text-white">
                            {job.frameCount} 帧
                          </strong>
                        </span>
                        <span>·</span>
                        <span><BusinessText text="等级:" />{job.dataFormat}</span>
                        <span>·</span>
                        <span><BusinessText text="预估体量:" />{job.totalEstimatedMb}<BusinessText text="MB" /></span>
                      </div>
                    </div>

                    <span className="text-[11px] font-mono text-slate-500">
                      {new Date(job.createdAt)
                        .toISOString()
                        .slice(0, 16)
                        .replace("T", " ")}{" "}<BusinessText text="UTC" /></span>
                  </div>

                  {/* Channel Badges */}
                  <div className="flex flex-wrap gap-1.5">
                    {(job.channelsJson || []).map((ck) => (
                      <span
                        key={ck}
                        className="rounded bg-slate-900 border border-slate-800 px-2 py-0.5 text-[10px] font-mono text-slate-300"
                      >
                        {channelBadgeMap.get(ck) ?? ck}
                      </span>
                    ))}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/70">
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={`/api/operations/satellite/download/zip?jobId=${job.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 transition"
                      >
                        <Archive className="h-3.5 w-3.5" /><BusinessText text="直连拉取 .ZIP 包" /></a>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleDownloadJobScript(job, "ARIA2_SCRIPT")
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 transition"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Terminal className="h-3.5 w-3.5 text-cyan-400" />
                        )}<BusinessText text="aria2c 清单" /></button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          handleDownloadJobScript(job, "PYTHON_SDK")
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 transition"
                      >
                        <Code2 className="h-3.5 w-3.5 text-amber-400" /><BusinessText text="Python 下载器" /></button>

                      <button
                        type="button"
                        onClick={() =>
                          onRestoreJobFrames(
                            job.frameIdsJson || [],
                            job.eventCode
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white transition"
                      >
                        <RotateCcw className="h-3.5 w-3.5" /><BusinessText text="载入帧至看图台" /></button>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDeleteJob(job.id)}
                      className="inline-flex items-center gap-1 rounded-lg p-1.5 text-xs text-slate-500 hover:bg-rose-500/10 hover:text-rose-400 transition"
                      title="删除该任务记录"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Spectral Channel Combination Presets */}
      <div className="rounded-xl border border-slate-800/90 bg-[#0b1220] p-5 shadow-xl space-y-4 h-fit">
        <div className="flex items-center gap-2.5 border-b border-slate-800 pb-3">
          <Bookmark className="h-5 w-5 text-amber-400" />
          <div>
            <h2 className="text-base font-semibold text-white"><BusinessText text="多波段遥感预设方案库 (" />{presets.length})
            </h2>
            <p className="text-xs text-slate-400"><BusinessText text="业务台风定强与水汽诊断常用波段组合，支持一键套用检索。" /></p>
          </div>
        </div>

        <div className="space-y-3">
          {presets.map((preset) => (
            <div
              key={preset.id}
              className="rounded-xl border border-slate-800 bg-[#080d19] p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-semibold text-white">
                      {preset.name}
                    </h3>
                    {preset.isBuiltin ? (
                      <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] text-cyan-300 font-mono"><BusinessText text="业务内置" /></span>
                    ) : (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-300 font-mono"><BusinessText text="自定义" /></span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    {preset.description}
                  </p>
                </div>

                {!preset.isBuiltin && (
                  <button
                    type="button"
                    onClick={() => handleDeletePreset(preset.id)}
                    className="text-slate-500 hover:text-rose-400 p-1"
                    title="删除自定义预设"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap gap-1">
                {preset.channelKeys.map((ck) => (
                  <span
                    key={ck}
                    className="rounded bg-slate-900 border border-slate-800 px-1.5 py-0.5 text-[10px] font-mono text-cyan-200"
                  >
                    {channelBadgeMap.get(ck) ?? ck}
                  </span>
                ))}
              </div>

              <div className="pt-1 flex items-center justify-between">
                <span className="text-[10px] font-mono text-slate-500"><BusinessText text="推荐等级:" />{preset.recommendedFormat}
                </span>
                <button
                  type="button"
                  onClick={() => onApplyPresetToWorkspace(preset.channelKeys)}
                  className="inline-flex items-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-300 hover:bg-cyan-500/25 transition"
                >
                  <Download className="h-3 w-3" /><BusinessText text="应用该波段组筛选" /></button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
