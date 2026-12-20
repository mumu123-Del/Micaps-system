"use client";
import { BusinessText } from '@/modules/operations/BusinessText';


import React, { useState } from "react";
import {
  Archive,
  Check,
  Code2,
  Copy,
  Download,
  FileSpreadsheet,
  FolderTree,
  Loader2,
  Terminal,
  X,
} from "lucide-react";
import type { DataFormatCode, NamingTemplateCode } from "@/modules/operations/satellite/lib/satellite-science";

interface BatchExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedFrameIds: number[];
  estimatedSizeMb: {
    png: number;
    geotiff: number;
    netcdf: number;
  };
  onJobSaved: () => void;
}

export default function BatchExportModal({
  isOpen,
  onClose,
  selectedFrameIds,
  estimatedSizeMb,
  onJobSaved,
}: BatchExportModalProps) {
  const [format, setFormat] = useState<DataFormatCode>("PNG_QUANT");
  const [namingTemplate, setNamingTemplate] =
    useState<NamingTemplateCode>("BY_CHANNEL_DIR");
  const [recordJob, setRecordJob] = useState(true);
  const [customJobTitle, setCustomJobTitle] = useState("");
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const [isGeneratingScript, setIsGeneratingScript] = useState(false);
  const [scriptResult, setScriptResult] = useState<{
    mode: "ARIA2_SCRIPT" | "WGET_SH" | "PYTHON_SDK";
    filename: string;
    content: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const currentEstimatedMb =
    format === "NETCDF4_RAW"
      ? estimatedSizeMb.netcdf
      : format === "GEOTIFF_L1B"
        ? estimatedSizeMb.geotiff
        : estimatedSizeMb.png;

  const handleDownloadZip = async () => {
    if (selectedFrameIds.length === 0) return;
    setIsDownloadingZip(true);
    setStatusMessage("正在服务端并发渲染多通道云图并封装 STAC / CSV 归档包...");
    try {
      const resp = await fetch("/api/operations/satellite/download/zip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          frameIds: selectedFrameIds,
          format,
          namingTemplate,
          recordJob,
          jobTitle: customJobTitle.trim() || undefined,
        }),
      });

      if (!resp.ok) {
        const err = await resp.json().catch(() => ({}));
        throw new Error(err.error || "打包请求失败");
      }

      const blob = await resp.blob();
      const cd = resp.headers.get("Content-Disposition") || "";
      const match = cd.match(/filename="([^"]+)"/);
      const filename =
        match?.[1] || `AetherSat_Batch_${selectedFrameIds.length}Frames.zip`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      setStatusMessage(
        `已完成打包并触发浏览器下载：${filename} (${(blob.size / 1024).toFixed(1)} KB 压缩流)`
      );
      if (recordJob) {
        onJobSaved();
      }
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? `错误：${err.message}` : "打包下载失败"
      );
    } finally {
      setIsDownloadingZip(false);
    }
  };

  const handleGenerateScript = async (
    mode: "ARIA2_SCRIPT" | "WGET_SH" | "PYTHON_SDK"
  ) => {
    if (selectedFrameIds.length === 0) return;
    setIsGeneratingScript(true);
    setCopied(false);
    try {
      const resp = await fetch("/api/operations/satellite/download/script", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          frameIds: selectedFrameIds,
          mode,
          format,
          namingTemplate,
          recordJob,
        }),
      });
      if (!resp.ok) {
        throw new Error("生成脚本失败");
      }
      const data = await resp.json();
      setScriptResult({
        mode,
        filename: data.filename,
        content: data.content,
      });
      if (recordJob) {
        onJobSaved();
      }
    } catch (err) {
      setStatusMessage(
        err instanceof Error ? err.message : "生成批量脚本失败"
      );
    } finally {
      setIsGeneratingScript(false);
    }
  };

  const handleCopyScript = async () => {
    if (!scriptResult) return;
    await navigator.clipboard.writeText(scriptResult.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSaveScriptFile = () => {
    if (!scriptResult) return;
    const blob = new Blob([scriptResult.content], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = scriptResult.filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-[#0b1220] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 bg-[#080e1a] px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-400">
              <Archive className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white"><BusinessText text="多通道遥感云图大批量打包与高速脚本交付中心" /></h2>
              <p className="text-xs text-slate-400 font-mono"><BusinessText text="已锁定待交付帧数:" />{" "}
                <span className="text-cyan-300 font-bold">
                  {selectedFrameIds.length} 帧
                </span>{" "}<BusinessText text="· 原始科研体量预估:" />{" "}
                <span className="text-amber-300 font-bold">
                  {currentEstimatedMb.toFixed(1)}<BusinessText text="MB" /></span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Step 1: Data Format Selection */}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2"><BusinessText text="1. 选择遥感数据产品等级 (Product Level)" /></label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  code: "PNG_QUANT" as DataFormatCode,
                  title: "定量色标渲染图包",
                  sub: "含Dvorak/水汽色标、经纬网、海岸线与WMO标牌",
                  mb: estimatedSizeMb.png,
                },
                {
                  code: "GEOTIFF_L1B" as DataFormatCode,
                  title: "等经纬投影配准栅格",
                  sub: "附带 .tfw 地理配准参数与 EPSG:4326 投影文件",
                  mb: estimatedSizeMb.geotiff,
                },
                {
                  code: "NETCDF4_RAW" as DataFormatCode,
                  title: "L1B 亮温定标科研包",
                  sub: "CF-1.8 普朗克定标常数与眼墙核心 TBB 格点矩阵",
                  mb: estimatedSizeMb.netcdf,
                },
              ].map((opt) => {
                const active = format === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setFormat(opt.code)}
                    className={`text-left rounded-xl border p-3 transition ${
                      active
                        ? "border-cyan-400 bg-cyan-500/15 shadow-sm"
                        : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold text-white">
                        {opt.title}
                      </span>
                      <span className="text-[11px] font-mono text-cyan-300">
                        ~{opt.mb.toFixed(0)}<BusinessText text="MB" /></span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      {opt.sub}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 2: Directory Hierarchy */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
              <FolderTree className="h-3.5 w-3.5 text-cyan-400" /><BusinessText text="2. 批量归档目录分层规则 (Directory Layout)" /></label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  code: "BY_CHANNEL_DIR" as NamingTemplateCode,
                  title: "按波段通道分文件夹",
                  example: "FY4B_C12_IR/FY4B-..._C12.svg",
                },
                {
                  code: "BY_TIME_DIR" as NamingTemplateCode,
                  title: "按UTC观测时次分文件夹",
                  example: "20240905T1400Z/C12_FY4B...svg",
                },
                {
                  code: "WMO_STD" as NamingTemplateCode,
                  title: "WMO国际气象平铺命名",
                  example: "FY4B-_AGRI--_N_REGC_...svg",
                },
              ].map((tpl) => {
                const active = namingTemplate === tpl.code;
                return (
                  <button
                    key={tpl.code}
                    type="button"
                    onClick={() => setNamingTemplate(tpl.code)}
                    className={`text-left rounded-xl border p-3 transition ${
                      active
                        ? "border-cyan-400 bg-cyan-500/15"
                        : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                    }`}
                  >
                    <div className="text-xs font-semibold text-white mb-1">
                      {tpl.title}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 truncate">
                      {tpl.example}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Step 3: Task Persistence Option */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-center gap-2.5 cursor-pointer text-xs text-slate-200">
              <input
                type="checkbox"
                checked={recordJob}
                onChange={(e) => setRecordJob(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-cyan-500 focus:ring-cyan-500"
              />
              <span><BusinessText text="同时将该批次持久化写入" />{" "}
                <strong className="text-cyan-300"><BusinessText text="下载任务队列数据库" /></strong><BusinessText text="（支持随时一键复下）" /></span>
            </label>
            {recordJob && (
              <input
                type="text"
                value={customJobTitle}
                onChange={(e) => setCustomJobTitle(e.target.value)}
                placeholder="可选：自定义任务单备注名称..."
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none sm:w-64"
              />
            )}
          </div>

          {/* Primary Delivery Buttons */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isDownloadingZip || selectedFrameIds.length === 0}
                onClick={handleDownloadZip}
                className="flex-1 min-w-[240px] inline-flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-500/20 hover:bg-cyan-400 disabled:opacity-50 transition"
              >
                {isDownloadingZip ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" /><BusinessText text="正在实时生成多通道 ZIP 压缩流..." /></>
                ) : (
                  <>
                    <Download className="h-4 w-4" /><BusinessText text="直接打包下载 .ZIP 归档包 (" />{selectedFrameIds.length}<BusinessText text="帧 + CSV/STAC清单)" /></>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={isGeneratingScript}
                onClick={() => handleGenerateScript("ARIA2_SCRIPT")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 transition"
              >
                <Terminal className="h-3.5 w-3.5 text-cyan-400" /><BusinessText text="生成 aria2c 16线程清单" /></button>
              <button
                type="button"
                disabled={isGeneratingScript}
                onClick={() => handleGenerateScript("WGET_SH")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 transition"
              >
                <Terminal className="h-3.5 w-3.5 text-emerald-400" /><BusinessText text="生成 Bash curl/wget 脚本" /></button>
              <button
                type="button"
                disabled={isGeneratingScript}
                onClick={() => handleGenerateScript("PYTHON_SDK")}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs font-medium text-slate-200 hover:border-cyan-500/50 hover:text-cyan-300 transition"
              >
                <Code2 className="h-3.5 w-3.5 text-amber-400" /><BusinessText text="生成 Python 并发拉取器" /></button>
            </div>
          </div>

          {/* Status Feedback Banner */}
          {statusMessage && (
            <div className="flex items-center gap-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3.5 py-2.5 text-xs text-cyan-200">
              <FileSpreadsheet className="h-4 w-4 shrink-0 text-cyan-400" />
              <span>{statusMessage}</span>
            </div>
          )}

          {/* Script Preview Console */}
          {scriptResult && (
            <div className="rounded-xl border border-slate-700 bg-[#050811] overflow-hidden">
              <div className="flex items-center justify-between border-b border-slate-800 bg-slate-900/90 px-3.5 py-2">
                <span className="text-xs font-mono text-cyan-300">
                  {scriptResult.filename}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyScript}
                    className="inline-flex items-center gap-1 rounded bg-slate-800 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" /><BusinessText text="已复制" /></>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" /><BusinessText text="复制代码" /></>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveScriptFile}
                    className="inline-flex items-center gap-1 rounded bg-cyan-500/20 border border-cyan-500/40 px-2.5 py-1 text-xs text-cyan-300 hover:bg-cyan-500/30"
                  >
                    <Download className="h-3.5 w-3.5" /><BusinessText text="保存脚本文件" /></button>
                </div>
              </div>
              <pre className="max-h-52 overflow-auto p-3.5 text-[11px] font-mono text-slate-300 leading-relaxed">
                {scriptResult.content}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
