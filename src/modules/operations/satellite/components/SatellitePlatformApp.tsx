"use client";
import { afterCommit } from '@/lib/afterCommit';
import { BusinessText } from '@/modules/operations/BusinessText';


import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Archive,
  CheckSquare,
  CloudLightning,
  Database,
  Download,
  ExternalLink,
  Eye,
  Filter,
  FolderKanban,
  Layers,
  Radio,
  RefreshCw,
  Satellite,
  Search,
  Sparkles,
  Square,
  Wind,
} from "lucide-react";
import type {
  BatchDownloadJob,
  ChannelPreset,
  ImageryFrame,
  SpectralChannel,
  TyphoonEvent,
} from "@/modules/operations/satellite/db/schema";
import SatelliteCanvasViewer from "./SatelliteCanvasViewer";
import BatchExportModal from "./BatchExportModal";
import MatrixBulkBuilder from "./MatrixBulkBuilder";
import JobsAndPresetsView from "./JobsAndPresetsView";

interface CatalogStats {
  totalFrames: number;
  satellitesCount: number;
  channelsCount: number;
  eventsCount: number;
  totalNetcdfGb: number;
  totalGeotiffGb: number;
}

interface InitialDataProps {
  initialEvents: TyphoonEvent[];
  initialChannels: SpectralChannel[];
  initialPresets: ChannelPreset[];
  initialFrames: ImageryFrame[];
  initialJobs: BatchDownloadJob[];
  initialStats: CatalogStats;
}

export default function SatellitePlatformApp({
  initialEvents,
  initialChannels,
  initialPresets,
  initialFrames,
  initialJobs,
  initialStats,
}: InitialDataProps) {
  const [activeTab, setActiveTab] = useState<"WORKSPACE" | "MATRIX" | "JOBS">(
    "WORKSPACE"
  );

  // Catalog state
  const [events] = useState<TyphoonEvent[]>(initialEvents);
  const [channels] = useState<SpectralChannel[]>(initialChannels);
  const [presets, setPresets] = useState<ChannelPreset[]>(initialPresets);
  const [jobs, setJobs] = useState<BatchDownloadJob[]>(initialJobs);
  const [stats] = useState<CatalogStats>(initialStats);

  // Active Typhoon / Synoptic Event
  const [activeEventCode, setActiveEventCode] = useState<string>(
    initialEvents[0]?.code ?? "TY2411"
  );

  // Frames loaded for active event
  const [eventFrames, setEventFrames] = useState<ImageryFrame[]>(initialFrames);
  const [loadingFrames, setLoadingFrames] = useState(false);

  // Viewer active channel & timestamp
  const [viewerChannelKey, setViewerChannelKey] = useState<string>(
    "FY4B_C12_IR"
  );
  const [viewerTimestampIso, setViewerTimestampIso] = useState<string>(() => {
    const first = initialFrames[0];
    return first ? new Date(first.obsTime).toISOString() : "";
  });

  // Workspace Table Filters
  const [filterSatellite, setFilterSatellite] = useState<string>("ALL");
  const [filterChannelKeys, setFilterChannelKeys] = useState<Set<string>>(
    () => new Set(initialChannels.map((c) => c.channelKey))
  );
  const [filterStepHours, setFilterStepHours] = useState<number>(2);
  const [filterMaxTbb, setFilterMaxTbb] = useState<number>(0); // 0 = no limit
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [tablePage, setTablePage] = useState<number>(1);
  const PAGE_SIZE = 30;

  // Global Bulk Selection Cart (persists across tabs & events!)
  const [selectedFrameIds, setSelectedFrameIds] = useState<Set<number>>(() => {
    // Pre-select Dvorak 4 core channels at peak intensity (16 frames) so user can test 1-click download immediately
    const core = new Set([
      "FY4B_C02_VIS",
      "FY4B_C09_WVH",
      "FY4B_C12_IR",
      "FY4B_SANDWICH",
    ]);
    const pre = initialFrames
      .filter((f) => core.has(f.channelKey))
      .slice(0, 16)
      .map((f) => f.id);
    return new Set(pre);
  });

  // Cache frame sizes by ID so cross-event selections always compute accurate volume
  const [frameSizeIndex, setFrameSizeIndex] = useState<
    Map<number, { pngKb: number; tifKb: number; ncKb: number }>
  >(() => {
    const m = new Map<number, { pngKb: number; tifKb: number; ncKb: number }>();
    for (const f of initialFrames) {
      m.set(f.id, {
        pngKb: f.sizeKbPng,
        tifKb: f.sizeKbGeotiff,
        ncKb: f.sizeKbNetcdf,
      });
    }
    return m;
  });

  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  const activeEvent = useMemo(
    () => events.find((e) => e.code === activeEventCode) ?? events[0] ?? null,
    [events, activeEventCode]
  );

  const channelMap = useMemo(() => {
    const m = new Map<string, SpectralChannel>();
    for (const c of channels) m.set(c.channelKey, c);
    return m;
  }, [channels]);

  // Fetch frames whenever activeEventCode changes
  const loadEventFrames = useCallback(async (code: string) => {
    setLoadingFrames(true);
    try {
      const resp = await fetch(
        `/api/operations/satellite/frames?eventCode=${encodeURIComponent(code)}`
      );
      if (!resp.ok) return;
      const data = await resp.json();
      const loaded: ImageryFrame[] = data.frames || [];
      setEventFrames(loaded);
      setTablePage(1);

      setFrameSizeIndex((prev) => {
        const next = new Map(prev);
        for (const f of loaded) {
          next.set(f.id, {
            pngKb: f.sizeKbPng,
            tifKb: f.sizeKbGeotiff,
            ncKb: f.sizeKbNetcdf,
          });
        }
        return next;
      });

      if (loaded.length > 0) {
        // Default viewer timestamp to midpoint (peak intensity)
        const uniqTs = Array.from(
          new Set(loaded.map((x) => new Date(x.obsTime).toISOString()))
        ).sort();
        const midIso = uniqTs[Math.floor(uniqTs.length / 2)] ?? uniqTs[0];
        setViewerTimestampIso(midIso);
      }
    } finally {
      setLoadingFrames(false);
    }
  }, []);

  const handleSelectEvent = (code: string) => {
    if (code === activeEventCode) return;
    setActiveEventCode(code);
    loadEventFrames(code);
  };

  const refreshJobs = useCallback(async () => {
    const resp = await fetch("/api/operations/satellite/jobs");
    if (resp.ok) {
      const data = await resp.json();
      setJobs(data.jobs || []);
    }
  }, []);

  const refreshPresets = useCallback(async () => {
    const resp = await fetch("/api/operations/satellite/presets");
    if (resp.ok) {
      const data = await resp.json();
      setPresets(data.presets || []);
    }
  }, []);

  // Distinct sorted timestamps for active event
  const eventTimestamps = useMemo(() => {
    return Array.from(
      new Set(eventFrames.map((f) => new Date(f.obsTime).toISOString()))
    ).sort();
  }, [eventFrames]);

  useEffect(() => afterCommit(() => {
    if (
      eventTimestamps.length > 0 &&
      !eventTimestamps.includes(viewerTimestampIso)
    ) {
      setViewerTimestampIso(
        eventTimestamps[Math.floor(eventTimestamps.length / 2)]
      );
    }
  }), [eventTimestamps, viewerTimestampIso]);

  const framesAtViewerTimestamp = useMemo(() => {
    return eventFrames.filter(
      (f) => new Date(f.obsTime).toISOString() === viewerTimestampIso
    );
  }, [eventFrames, viewerTimestampIso]);

  // Filtered frames for the dense batch catalog table
  const filteredFrames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return eventFrames.filter((f) => {
      if (filterSatellite !== "ALL" && f.satellite !== filterSatellite) {
        return false;
      }
      if (!filterChannelKeys.has(f.channelKey)) {
        return false;
      }
      if (filterStepHours > 2) {
        const hr = new Date(f.obsTime).getUTCHours();
        if (hr % filterStepHours !== 0) return false;
      }
      if (filterMaxTbb > 0 && f.minTbbK > filterMaxTbb) {
        return false;
      }
      if (q) {
        const ch = channelMap.get(f.channelKey);
        const hay =
          `${f.frameUid} ${f.channelKey} ${ch?.nameZh ?? ""} ${ch?.wavelength ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    eventFrames,
    filterSatellite,
    filterChannelKeys,
    filterStepHours,
    filterMaxTbb,
    searchQuery,
    channelMap,
  ]);

  const totalPages = Math.max(1, Math.ceil(filteredFrames.length / PAGE_SIZE));
  const paginatedFrames = useMemo(() => {
    const safePage = Math.min(tablePage, totalPages);
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredFrames.slice(start, start + PAGE_SIZE);
  }, [filteredFrames, tablePage, totalPages]);

  // Selection helpers
  const toggleFrameSelect = useCallback((id: number) => {
    setSelectedFrameIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const bulkAddFrames = useCallback((ids: number[]) => {
    setSelectedFrameIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
  }, []);

  const bulkRemoveFrames = useCallback((ids: number[]) => {
    setSelectedFrameIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next;
    });
  }, []);

  const handleInvertFiltered = () => {
    setSelectedFrameIds((prev) => {
      const next = new Set(prev);
      for (const f of filteredFrames) {
        if (next.has(f.id)) next.delete(f.id);
        else next.add(f.id);
      }
      return next;
    });
  };

  const handleSelectEntireArchive630 = async () => {
    const resp = await fetch("/api/operations/satellite/frames?eventCode=ALL");
    if (!resp.ok) return;
    const data = await resp.json();
    const all: ImageryFrame[] = data.frames || [];
    setFrameSizeIndex((prev) => {
      const next = new Map(prev);
      for (const f of all) {
        next.set(f.id, {
          pngKb: f.sizeKbPng,
          tifKb: f.sizeKbGeotiff,
          ncKb: f.sizeKbNetcdf,
        });
      }
      return next;
    });
    setSelectedFrameIds(new Set(all.map((f) => f.id)));
  };

  // Compute live byte volume for selectedFrameIds
  const estimatedSizeMb = useMemo(() => {
    let pngKb = 0;
    let tifKb = 0;
    let ncKb = 0;
    for (const id of selectedFrameIds) {
      const sz = frameSizeIndex.get(id);
      if (sz) {
        pngKb += sz.pngKb;
        tifKb += sz.tifKb;
        ncKb += sz.ncKb;
      } else {
        pngKb += 3100;
        tifKb += 21000;
        ncKb += 56000;
      }
    }
    return {
      png: Number((pngKb / 1024).toFixed(1)),
      geotiff: Number((tifKb / 1024).toFixed(1)),
      netcdf: Number((ncKb / 1024).toFixed(1)),
    };
  }, [selectedFrameIds, frameSizeIndex]);

  const selectedIdsArray = useMemo(
    () => Array.from(selectedFrameIds),
    [selectedFrameIds]
  );

  const toggleFilterChannel = (channelKey: string) => {
    setFilterChannelKeys((prev) => {
      const next = new Set(prev);
      if (next.has(channelKey)) next.delete(channelKey);
      else next.add(channelKey);
      return next;
    });
    setTablePage(1);
  };

  const allFilteredSelected =
    filteredFrames.length > 0 &&
    filteredFrames.every((f) => selectedFrameIds.has(f.id));

  return (
    <div className="min-h-screen bg-[#060a12] text-slate-100 flex flex-col pb-20">
      {/* Top Orbital Telemetry Command Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-[#080d19]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          {/* Brand & Live Orbital Status */}
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 text-slate-950 shadow-lg shadow-cyan-500/20">
              <Satellite className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold tracking-tight text-white"><BusinessText text="卫星批量制图与任务" /></h1>
                <span className="hidden md:inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
                  <Radio className="h-2.5 w-2.5 animate-pulse" /><BusinessText text="3星15通道实时归档在线 (" />{stats.totalFrames}<BusinessText text="帧)" /></span>
              </div>
              <p className="text-[11px] text-slate-400 hidden sm:block"><BusinessText text="多波段生成示例 · 通道选择、矩阵任务与批量导出" /></p>
            </div>
          </div>

          {/* Center Primary Mode Navigation */}
          <nav className="flex items-center rounded-xl border border-slate-800 bg-[#050811] p-1">
            <button
              type="button"
              onClick={() => setActiveTab("WORKSPACE")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === "WORKSPACE"
                  ? "bg-cyan-500 text-slate-950 font-bold shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Eye className="h-3.5 w-3.5" /><BusinessText text="多通道看图与检索台" /></button>
            <button
              type="button"
              onClick={() => setActiveTab("MATRIX")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === "MATRIX"
                  ? "bg-cyan-500 text-slate-950 font-bold shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Layers className="h-3.5 w-3.5" /><BusinessText text="时空×波段矩阵批量器" /></button>
            <button
              type="button"
              onClick={() => setActiveTab("JOBS")}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                activeTab === "JOBS"
                  ? "bg-cyan-500 text-slate-950 font-bold shadow"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <FolderKanban className="h-3.5 w-3.5" /><BusinessText text="任务队列与预设" /><span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
                  activeTab === "JOBS"
                    ? "bg-slate-950/25 text-slate-950"
                    : "bg-slate-800 text-cyan-300"
                }`}
              >
                {jobs.length}
              </span>
            </button>
          </nav>

          {/* Right Global Batch Cart Trigger */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsExportModalOpen(true)}
              disabled={selectedFrameIds.size === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-bold text-slate-950 shadow-lg shadow-cyan-500/20 hover:bg-cyan-400 disabled:opacity-40 transition"
            >
              <Archive className="h-4 w-4" />
              <span><BusinessText text="批量下载篮 (" />{selectedFrameIds.size}<BusinessText text="帧)" /></span>
              <span className="hidden lg:inline rounded bg-slate-950/20 px-1.5 py-0.5 font-mono text-[10px]">
                ~{estimatedSizeMb.png}<BusinessText text="MB" /></span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-4">
        {activeTab === "WORKSPACE" && (
          <div className="grid grid-cols-1 xl:grid-cols-[330px_1fr] gap-4 items-start">
            {/* Left Sidebar: Typhoon Case Selector + 15-Band Spectral Filter */}
            <aside className="space-y-4">
              {/* 1. Typhoon & Synoptic Event Cards */}
              <div className="rounded-xl border border-slate-800/90 bg-[#0b1220] p-3.5 shadow-xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Wind className="h-4 w-4 text-rose-400" /><BusinessText text="台风个例与天气扇区 (" />{events.length})
                  </span>
                  {loadingFrames && (
                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-cyan-400" />
                  )}
                </div>

                <div className="space-y-2">
                  {events.map((ev) => {
                    const isSelected = ev.code === activeEventCode;
                    const isSuper = ev.maxWindMs >= 52;
                    return (
                      <button
                        key={ev.code}
                        type="button"
                        onClick={() => handleSelectEvent(ev.code)}
                        className={`w-full text-left rounded-xl border p-2.5 transition ${
                          isSelected
                            ? "border-cyan-400 bg-[#101c33] shadow-md"
                            : "border-slate-800/90 bg-[#080d19] hover:border-slate-700"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-xs font-bold text-cyan-300">
                              {ev.code}
                            </span>
                            <span className="text-xs font-semibold text-white">
                              {ev.nameZh} {ev.nameEn}
                            </span>
                          </div>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-mono ${
                              isSuper
                                ? "bg-rose-500/15 text-rose-300 border border-rose-500/30"
                                : "bg-cyan-500/15 text-cyan-300"
                            }`}
                          >
                            {ev.maxWindMs}<BusinessText text="m/s ·" />{ev.minPressureHpa}<BusinessText text="hPa" /></span>
                        </div>
                        <div className="mt-1 flex items-center justify-between text-[10px] font-mono text-slate-400">
                          <span><BusinessText text="最低亮温" />{ev.minTbbK}K</span>
                          <span>
                            {ev.bboxSouth}°-{ev.bboxNorth}<BusinessText text="°N," />{ev.bboxWest}°-
                            {ev.bboxEast}<BusinessText text="°E" /></span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Multi-Channel Filter & Quick Presets */}
              <div className="rounded-xl border border-slate-800/90 bg-[#0b1220] p-3.5 shadow-xl space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Filter className="h-3.5 w-3.5 text-cyan-400" /><BusinessText text="波段通道多选筛选 (" />{filterChannelKeys.size}/{channels.length})
                  </span>
                  <div className="flex items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() =>
                        setFilterChannelKeys(
                          new Set(channels.map((c) => c.channelKey))
                        )
                      }
                      className="text-cyan-400 hover:underline"
                    ><BusinessText text="全选" /></button>
                    <span className="text-slate-600">/</span>
                    <button
                      type="button"
                      onClick={() => setFilterChannelKeys(new Set())}
                      className="text-slate-400 hover:text-slate-200"
                    ><BusinessText text="清空" /></button>
                  </div>
                </div>

                {/* Preset Quick Pills */}
                <div className="flex flex-wrap gap-1">
                  {presets.slice(0, 4).map((pr) => (
                    <button
                      key={pr.id}
                      type="button"
                      onClick={() => {
                        setFilterChannelKeys(new Set(pr.channelKeys));
                        if (pr.channelKeys[0]) {
                          setViewerChannelKey(pr.channelKeys[0]);
                        }
                        setTablePage(1);
                      }}
                      className="rounded border border-slate-700/90 bg-slate-900 px-2 py-0.5 text-[10px] text-slate-300 hover:border-cyan-400 hover:text-cyan-300 transition truncate max-w-full"
                      title={pr.description}
                    ><BusinessText text="套用:" />{pr.name}
                    </button>
                  ))}
                </div>

                {/* Satellite Platform Filter */}
                <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#060a12] p-1 border border-slate-800">
                  {["ALL", "FY-4B", "Himawari-9", "GK-2A"].map((sat) => (
                    <button
                      key={sat}
                      type="button"
                      onClick={() => {
                        setFilterSatellite(sat);
                        setTablePage(1);
                      }}
                      className={`rounded py-1 text-[10px] font-mono transition ${
                        filterSatellite === sat
                          ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {sat === "ALL"
                        ? "全部星"
                        : sat === "Himawari-9"
                          ? "葵花9"
                          : sat}
                    </button>
                  ))}
                </div>

                {/* 15 Spectral Channels Checklist */}
                <div className="max-h-[340px] overflow-y-auto space-y-1 pr-1">
                  {channels
                    .filter(
                      (c) =>
                        filterSatellite === "ALL" ||
                        c.satellite === filterSatellite
                    )
                    .map((ch) => {
                      const checked = filterChannelKeys.has(ch.channelKey);
                      const isViewing = viewerChannelKey === ch.channelKey;
                      return (
                        <div
                          key={ch.channelKey}
                          className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition ${
                            isViewing
                              ? "border-cyan-500/60 bg-cyan-500/10"
                              : "border-slate-800/80 bg-[#080d19] hover:border-slate-700"
                          }`}
                        >
                          <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                toggleFilterChannel(ch.channelKey)
                              }
                              className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-900 text-cyan-500 focus:ring-0"
                            />
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 truncate">
                                <span className="font-mono text-[10px] font-bold text-cyan-300">
                                  {ch.bandCode}
                                </span>
                                <span className="truncate text-slate-200 text-[11px]">
                                  {ch.nameZh}
                                </span>
                              </div>
                              <div className="text-[10px] font-mono text-slate-500">
                                {ch.satellite} · {ch.wavelength} ·{" "}
                                {ch.resolutionKm}<BusinessText text="km" /></div>
                            </div>
                          </label>

                          <button
                            type="button"
                            onClick={() => setViewerChannelKey(ch.channelKey)}
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-mono transition ${
                              isViewing
                                ? "bg-cyan-500 text-slate-950 font-bold"
                                : "bg-slate-800 text-slate-400 hover:text-white"
                            }`}
                            title="在右侧暗房画布中预览该波段"
                          >
                            <BusinessText text={isViewing ? "预览中" : "看图"} />
                          </button>
                        </div>
                      );
                    })}
                </div>

                {/* Temporal Cadence & Convection TBB Filter */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800">
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1"><BusinessText text="时间抽稀步长" /></label>
                    <select
                      value={filterStepHours}
                      onChange={(e) => {
                        setFilterStepHours(Number(e.target.value));
                        setTablePage(1);
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-mono text-slate-200 focus:border-cyan-500 focus:outline-none"
                    >
                      <option value={2}><BusinessText text="全部时次 (2h)" /></option>
                      <option value={4}><BusinessText text="每 4 小时" /></option>
                      <option value={6}><BusinessText text="每 6 小时" /></option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 mb-1"><BusinessText text="强对流亮温极值" /></label>
                    <select
                      value={filterMaxTbb}
                      onChange={(e) => {
                        setFilterMaxTbb(Number(e.target.value));
                        setTablePage(1);
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-mono text-slate-200 focus:border-cyan-500 focus:outline-none"
                    >
                      <option value={0}><BusinessText text="不限亮温" /></option>
                      <option value={192}><BusinessText text="≤ 192K (强眼墙)" /></option>
                      <option value={189}><BusinessText text="≤ 189K (极端热塔)" /></option>
                    </select>
                  </div>
                </div>
              </div>
            </aside>

            {/* Right Main Column: Darkroom Multi-Channel Canvas + Dense Batch Selection Table */}
            <section className="space-y-4 min-w-0">
              {/* Synchronized Multi-Channel Darkroom Viewer */}
              <SatelliteCanvasViewer
                event={activeEvent}
                channels={channels}
                activeChannelKey={viewerChannelKey}
                onSelectChannelKey={setViewerChannelKey}
                timestamps={eventTimestamps}
                activeTimestampIso={viewerTimestampIso}
                onSelectTimestampIso={setViewerTimestampIso}
                framesAtTimestamp={framesAtViewerTimestamp}
                selectedFrameIds={selectedFrameIds}
                onToggleFrameSelect={toggleFrameSelect}
                onSelectAllAtTimestamp={bulkAddFrames}
              />

              {/* High-Density Multi-Channel Frame Catalog & Bulk Action Bar */}
              <div className="rounded-xl border border-slate-800/90 bg-[#0b1220] overflow-hidden shadow-xl">
                {/* Batch Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#080e1a] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                      <Database className="h-4 w-4 text-cyan-400" /><BusinessText text="多通道遥感帧检索结果:" />{" "}
                      <strong className="font-mono text-cyan-300">
                        {filteredFrames.length}
                      </strong>{" "}
                      帧
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        if (allFilteredSelected) {
                          bulkRemoveFrames(filteredFrames.map((f) => f.id));
                        } else {
                          bulkAddFrames(filteredFrames.map((f) => f.id));
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-xs font-medium text-cyan-300 hover:bg-cyan-500/25 transition"
                    >
                      <CheckSquare className="h-3.5 w-3.5" />
                      {allFilteredSelected
                        ? `取消当前筛选 (${filteredFrames.length}帧)`
                        : `一键全选当前筛选 (${filteredFrames.length}帧)`}
                    </button>

                    <button
                      type="button"
                      onClick={handleInvertFiltered}
                      className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-500 hover:text-white transition"
                    ><BusinessText text="反选列表" /></button>

                    <button
                      type="button"
                      onClick={() => setActiveTab("MATRIX")}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-300 hover:bg-amber-500/20 transition"
                    >
                      <Sparkles className="h-3.5 w-3.5" /><BusinessText text="切换二维波段矩阵视图" /></button>
                  </div>

                  {/* WMO Filename Search */}
                  <div className="relative w-full sm:w-64">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-500" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setTablePage(1);
                      }}
                      placeholder="检索 WMO文件名 / 波段 / 波长..."
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-3 py-1 text-xs text-slate-200 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Dense Scientific Frame Table */}
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 bg-[#09101f] text-[11px] font-semibold text-slate-400">
                        <th className="px-3 py-2.5 w-10 text-center">选</th>
                        <th className="px-3 py-2.5"><BusinessText text="观测时次 (UTC)" /></th>
                        <th className="px-3 py-2.5"><BusinessText text="卫星传感器" /></th>
                        <th className="px-3 py-2.5"><BusinessText text="通道与中心波长" /></th>
                        <th className="px-3 py-2.5"><BusinessText text="空间分辨率" /></th>
                        <th className="px-3 py-2.5"><BusinessText text="风眼极值遥测" /></th>
                        <th className="px-3 py-2.5"><BusinessText text="数据体量 (PNG/NC)" /></th>
                        <th className="px-3 py-2.5 text-right"><BusinessText text="操作" /></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/60 font-mono">
                      {paginatedFrames.length === 0 ? (
                        <tr>
                          <td
                            colSpan={8}
                            className="py-10 text-center font-sans text-xs text-slate-400"
                          ><BusinessText text="当前过滤条件下没有匹配的卫星观测帧，请在左侧勾选更多波段或放宽亮温阈值。" /></td>
                        </tr>
                      ) : (
                        paginatedFrames.map((fr) => {
                          const ch = channelMap.get(fr.channelKey);
                          const isChecked = selectedFrameIds.has(fr.id);
                          const iso = new Date(fr.obsTime).toISOString();
                          const isCurrentlyViewed =
                            viewerChannelKey === fr.channelKey &&
                            viewerTimestampIso === iso;

                          return (
                            <tr
                              key={fr.id}
                              className={`transition ${
                                isChecked
                                  ? "bg-cyan-500/10 hover:bg-cyan-500/15"
                                  : "hover:bg-slate-900/60"
                              }`}
                            >
                              <td
                                onClick={() => toggleFrameSelect(fr.id)}
                                className="cursor-pointer px-3 py-2 text-center"
                              >
                                {isChecked ? (
                                  <CheckSquare className="mx-auto h-4 w-4 text-cyan-400" />
                                ) : (
                                  <Square className="mx-auto h-4 w-4 text-slate-600" />
                                )}
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap text-slate-200">
                                {iso.slice(0, 16).replace("T", " ")}Z
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap">
                                <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-200">
                                  {fr.satellite}
                                </span>
                                <span className="ml-1.5 text-[10px] text-slate-500 font-sans">
                                  {fr.scanMode}
                                </span>
                              </td>
                              <td className="px-3 py-2">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-cyan-300">
                                    {ch?.bandCode ?? fr.channelKey}
                                  </span>
                                  <span className="font-sans text-slate-200">
                                    {ch?.nameZh}
                                  </span>
                                  <span className="text-[10px] text-slate-400">
                                    ({ch?.wavelength})
                                  </span>
                                </div>
                                <div className="text-[10px] text-slate-500 truncate max-w-[290px]">
                                  {fr.frameUid}
                                </div>
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap text-slate-300">
                                {ch?.resolutionKm ?? 2.0}<BusinessText text="km" /></td>
                              <td className="px-3 py-2 whitespace-nowrap">
                                <span
                                  className={fr.minTbbK <= 190
                                      ? "text-rose-400 font-bold"
                                      : "text-amber-300"}
                                >
                                  {fr.minTbbK.toFixed(1)}K
                                </span>
                                <span className="text-slate-500 mx-1">·</span>
                                <span className="text-slate-300">
                                  {fr.typhoonPressureHpa}<BusinessText text="hPa" /></span>
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap text-[11px] text-slate-400">
                                {(fr.sizeKbPng / 1024).toFixed(1)}<BusinessText text="M /" />{" "}
                                {(fr.sizeKbNetcdf / 1024).toFixed(0)}M
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap text-right">
                                <div className="inline-flex items-center gap-1.5 font-sans">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setViewerChannelKey(fr.channelKey);
                                      setViewerTimestampIso(iso);
                                      window.scrollTo({
                                        top: 0,
                                        behavior: "smooth",
                                      });
                                    }}
                                    className={`rounded px-2 py-1 text-[11px] transition ${
                                      isCurrentlyViewed
                                        ? "bg-cyan-500 text-slate-950 font-bold"
                                        : "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
                                    }`}
                                  ><BusinessText text="看图" /></button>
                                  <a
                                    href={`/api/operations/satellite/imagery/${fr.id}?format=PNG_QUANT&download=1`}
                                    className="inline-flex items-center gap-0.5 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-cyan-300 hover:border-cyan-500/50"
                                    title="直接下载该帧定量云图文件"
                                  >
                                    <ExternalLink className="h-3 w-3" /><BusinessText text="直下" /></a>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Table Pagination Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#080e1a] px-4 py-2.5 text-xs text-slate-400">
                  <span><BusinessText text="显示第" />{" "}
                    <strong className="font-mono text-slate-200">
                      {filteredFrames.length === 0
                        ? 0
                        : (tablePage - 1) * PAGE_SIZE + 1}
                    </strong>{" "}
                    –{" "}
                    <strong className="font-mono text-slate-200">
                      {Math.min(tablePage * PAGE_SIZE, filteredFrames.length)}
                    </strong>{" "}<BusinessText text="帧，共" />{" "}
                    <strong className="font-mono text-cyan-300">
                      {filteredFrames.length}
                    </strong>{" "}<BusinessText text="帧（点上方“一键全选当前筛选”可跨页全量勾选）" /></span>

                  <div className="flex items-center gap-1.5 font-mono">
                    <button
                      type="button"
                      disabled={tablePage <= 1}
                      onClick={() => setTablePage((p) => Math.max(1, p - 1))}
                      className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-300 disabled:opacity-40 hover:border-slate-500"
                    ><BusinessText text="上一页" /></button>
                    <span className="px-2 text-slate-300">
                      {tablePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={tablePage >= totalPages}
                      onClick={() =>
                        setTablePage((p) => Math.min(totalPages, p + 1))
                      }
                      className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-300 disabled:opacity-40 hover:border-slate-500"
                    ><BusinessText text="下一页" /></button>
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}

        {activeTab === "MATRIX" && (
          <MatrixBulkBuilder
            events={events}
            channels={channels}
            presets={presets}
            allEventFrames={eventFrames}
            activeEventCode={activeEventCode}
            onChangeEventCode={handleSelectEvent}
            selectedFrameIds={selectedFrameIds}
            onBulkAddFrames={bulkAddFrames}
            onBulkRemoveFrames={bulkRemoveFrames}
            onClearSelection={() => setSelectedFrameIds(new Set())}
            onSelectEntireArchive={handleSelectEntireArchive630}
            onOpenExportModal={() => setIsExportModalOpen(true)}
            onPresetsChanged={refreshPresets}
          />
        )}

        {activeTab === "JOBS" && (
          <JobsAndPresetsView
            jobs={jobs}
            presets={presets}
            channels={channels}
            onRefreshJobs={refreshJobs}
            onRefreshPresets={refreshPresets}
            onRestoreJobFrames={(ids, evCode) => {
              setSelectedFrameIds(new Set(ids));
              if (evCode && events.some((e) => e.code === evCode)) {
                handleSelectEvent(evCode);
              }
              setActiveTab("WORKSPACE");
            }}
            onApplyPresetToWorkspace={(keys) => {
              setFilterChannelKeys(new Set(keys));
              if (keys[0]) setViewerChannelKey(keys[0]);
              setActiveTab("WORKSPACE");
            }}
          />
        )}
      </main>

      {/* Sticky Bottom Bulk Download Action Bar */}
      {selectedFrameIds.size > 0 && (
        <div className="fixed bottom-0 inset-x-0 z-40 border-t border-cyan-500/30 bg-[#070d1a]/95 backdrop-blur-md shadow-2xl">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-cyan-300">
                <CloudLightning className="h-4 w-4" /><BusinessText text="批量下载待命篮: 已选" />{" "}
                <strong className="font-mono text-sm text-white">
                  {selectedFrameIds.size}
                </strong>{" "}<BusinessText text="帧遥感云图" /></span>
              <span className="hidden md:inline text-slate-600">|</span>
              <span className="hidden md:inline font-mono text-slate-300"><BusinessText text="定量图包: ~" />{estimatedSizeMb.png}<BusinessText text="MB · GeoTIFF: ~" />{estimatedSizeMb.geotiff}<BusinessText text="MB · L1B亮温: ~" />{estimatedSizeMb.netcdf}<BusinessText text="MB" /></span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedFrameIds(new Set())}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300 hover:border-rose-500/50 hover:text-rose-300 transition"
              ><BusinessText text="清空已选" /></button>
              <button
                type="button"
                onClick={() => setIsExportModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-cyan-500 px-4 py-1.5 text-xs font-bold text-slate-950 shadow-lg shadow-cyan-500/20 hover:bg-cyan-400 transition"
              >
                <Download className="h-3.5 w-3.5" /><BusinessText text="一键打包 .ZIP / 导出 aria2c · Python 批量脚本" /></button>
            </div>
          </div>
        </div>
      )}

      {/* Batch Export & CLI Script Delivery Modal */}
      <BatchExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        selectedFrameIds={selectedIdsArray}
        estimatedSizeMb={estimatedSizeMb}
        onJobSaved={refreshJobs}
      />
    </div>
  );
}
