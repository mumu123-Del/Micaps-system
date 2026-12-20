"use client";
import { afterCommit } from '@/lib/afterCommit';
import { BusinessText } from '@/modules/operations/BusinessText';


import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Layers,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  buildAnvilcastImageUrl,
  formatRunLabel,
  formatValidWindow,
  getRegionDaySummary,
  getRunModel,
  HAZARD_BY_ID,
  HAZARDS,
  MAX_DAYS,
  REGION_BY_ID,
  STORM_CENTER_13_LAYERS,
} from "@/modules/operations/v3/lib/anvilcast";
import { cn, formatCoord } from "@/modules/operations/v3/lib/utils";
import { useApp } from "./AppProvider";
import { ProbBar, SpcBadge, SpcLegendBar } from "./SpcBadges";
import { VectorOutlookMap } from "./VectorOutlookMap";

interface OutlookViewerProps {
  run: string;
  regionId: string;
  initialDay?: number;
  initialHazard?: string;
  layerMode?: "13" | "all" | "core";
  showTitle?: boolean;
  compact?: boolean;
}

export function OutlookViewer({
  run,
  regionId,
  initialDay = 1,
  initialHazard = "categorical",
  layerMode = "13",
  showTitle = false,
  compact = false,
}: OutlookViewerProps) {
  const { theme, lang } = useApp();
  const region = REGION_BY_ID[regionId] ?? REGION_BY_ID.usa;
  const [day, setDay] = useState(initialDay);
  const [hazard, setHazard] = useState(initialHazard);
  const [mapTheme, setMapTheme] = useState<"dark" | "light">(theme);
  const [forceVector, setForceVector] = useState(false);
  const [imgState, setImgState] = useState<"primary" | "alt" | "vector">("primary");
  const [playing, setPlaying] = useState(false);
  const [showExtra, setShowExtra] = useState(false);
  const [lightbox, setLightbox] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);

  useEffect(() => afterCommit(() => {
    setMapTheme(theme);
  }), [theme]);

  useEffect(() => afterCommit(() => {
    setImgState("primary");
  }), [run, regionId, day, hazard, mapTheme]);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      setDay((d) => (d >= MAX_DAYS ? 1 : d + 1));
    }, 1100);
    return () => clearInterval(t);
  }, [playing]);

  useEffect(() => {
    if (!lightbox) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightbox(false);
      if (e.key === "ArrowLeft") setDay((d) => (d <= 1 ? MAX_DAYS : d - 1));
      if (e.key === "ArrowRight") setDay((d) => (d >= MAX_DAYS ? 1 : d + 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [lightbox]);

  const layers = useMemo(() => {
    if (layerMode === "core") return HAZARDS.filter((h) => h.group === "core" && h.id !== "hazards");
    if (layerMode === "13") return STORM_CENTER_13_LAYERS.map((id) => HAZARD_BY_ID[id]).filter(Boolean);
    return HAZARDS;
  }, [layerMode]);

  const summary = useMemo(() => getRegionDaySummary(run, regionId, day), [run, regionId, day]);
  const allDays = useMemo(
    () => Array.from({ length: MAX_DAYS }, (_, i) => getRegionDaySummary(run, regionId, i + 1)),
    [run, regionId]
  );
  const valid = useMemo(() => formatValidWindow(run, region, day), [run, region, day]);
  const hazDef = HAZARD_BY_ID[hazard] ?? HAZARD_BY_ID.categorical;

  const primaryUrl = buildAnvilcastImageUrl(run, hazard, regionId, day, mapTheme);
  const altUrl = buildAnvilcastImageUrl(run, hazard, regionId, day, mapTheme === "dark" ? "light" : "dark");
  const activeUrl = imgState === "primary" ? primaryUrl : altUrl;
  const useVector = forceVector || imgState === "vector";

  const extraKeys: Array<keyof typeof summary.peaks> = [
    "flash_flood", "heavy_rain", "gusts", "snow", "freezing_rain", "fog", "low_cloud", "low_visibility",
  ];

  const openLightbox = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setLightbox(true);
  };

  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-4">
      {showTitle && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold">
              {lang === "zh" ? `${region.zh}展望图` : `${region.en} Outlook`}
              {region.experimental && (
                <span className="ml-2 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-mono font-medium text-amber-400">
                  <BusinessText text={lang === "zh" ? "实验性" : "EXPERIMENTAL"} />
                </span>
              )}
            </h3>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-[var(--text-muted)]">
            <span className="rounded bg-sky-500/15 px-2 py-0.5 text-sky-400">{getRunModel(run)}</span>
            <span><BusinessText text="RUN" />{formatRunLabel(run)}</span>
            <span>0.25°</span>
          </div>
        </div>
      )}

      {/* Layer selector */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1.5">
            <Layers className="h-3.5 w-3.5" />
            <BusinessText text={lang === "zh" ? "灾害图层" : "Hazard Layer"} />
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setForceVector((v) => !v)}
              className={cn(
                "rounded-md border px-2 py-1 text-[11px] font-mono transition-colors",
                useVector
                  ? "border-sky-500/50 bg-sky-500/15 text-sky-400"
                  : "border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              {useVector ? (lang === "zh" ? "矢量SPC模式" : "Vector SPC") : (lang === "zh" ? "高清原图" : "CDN PNG")}
            </button>
            <button
              type="button"
              onClick={() => setMapTheme((t) => (t === "dark" ? "light" : "dark"))}
              className="rounded-md border border-[var(--border-subtle)] px-2 py-1 text-[11px] font-mono text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <BusinessText text={mapTheme === "dark" ? "DARK" : "LIGHT"} />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {layers.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setHazard(l.id)}
              className={cn(
                "rounded-md px-2.5 py-1 text-xs font-medium border transition-all whitespace-nowrap",
                hazard === l.id
                  ? "border-sky-400 bg-sky-500/20 text-sky-300 shadow-sm"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              {lang === "zh" ? l.zh : l.en}
              {l.group === "spread" && <span className="ml-1 text-[9px] text-pink-400">25%</span>}
            </button>
          ))}
        </div>
      </div>

      {/* Day 1-14 selector */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setPlaying((p) => !p)}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:text-sky-400"
          title={playing ? "Pause" : "Play 14-day loop"}
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => setDay((d) => (d <= 1 ? MAX_DAYS : d - 1))}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:text-sky-400"
          aria-label="Previous day"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        {allDays.map((d) => {
          const vw = formatValidWindow(run, region, d.day);
          return (
            <button
              key={d.day}
              type="button"
              onClick={() => setDay(d.day)}
              className={cn(
                "shrink-0 rounded-md border px-2 py-1 text-center transition-colors min-w-[54px]",
                day === d.day
                  ? "border-sky-400 bg-sky-500/20 text-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              )}
            >
              <div className="text-[11px] font-mono font-bold">D{d.day}</div>
              <div className="text-[9px] leading-tight">{lang === "zh" ? vw.localDateZh : vw.localDateEn}</div>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setDay((d) => (d >= MAX_DAYS ? 1 : d + 1))}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:text-sky-400"
          aria-label="Next day"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Main grid: Map + Peak sidebar */}
      <div className={cn("grid gap-4", compact ? "lg:grid-cols-12" : "xl:grid-cols-12")}>
        <div className={cn("space-y-2.5 min-w-0", compact ? "lg:col-span-8" : "xl:col-span-8")}>
          <div
            onClick={openLightbox}
            className="group relative cursor-zoom-in overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#0b1220]"
          >
            {!useVector ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={activeUrl}
                src={activeUrl}
                alt={`${region.en} ${hazDef.en} Day ${day}`}
                className="w-full h-auto block object-contain"
                onError={() => {
                  if (imgState === "primary") setImgState("alt");
                  else setImgState("vector");
                }}
              />
            ) : (
              <VectorOutlookMap regionId={regionId} hazard={hazard} summary={summary} theme={mapTheme} />
            )}
            <div className="absolute right-2.5 top-2.5 flex items-center gap-1.5 opacity-80 group-hover:opacity-100 transition-opacity">
              <span className="rounded-md bg-slate-950/80 px-2 py-1 text-[10px] font-mono text-slate-200 border border-white/10">
                <BusinessText text={useVector ? "VECTOR FALLBACK" : "ANVILCAST CDN"} />
              </span>
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-slate-950/80 text-white border border-white/10">
                <Maximize2 className="h-3.5 w-3.5" />
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <strong className="font-display">
                {lang === "zh"
                  ? `${hazDef.zh}展望 · ${region.zh} · 第 ${day} 天`
                  : `${hazDef.en} · ${region.en} · Day ${day}`}
              </strong>
              <SpcBadge category={summary.category} lang={lang} />
              {summary.cig !== "NONE" && (
                <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-mono text-amber-400"><BusinessText text="CIG:" />{summary.cig}
                </span>
              )}
            </div>
            <span className="font-mono text-[11px] text-[var(--text-muted)]">
              <BusinessText text={lang === "zh" ? "有效时段 " : "Valid "} /> {valid.windowUtc}
            </span>
          </div>

          <SpcLegendBar lang={lang} />
        </div>

        {/* Peak probability sidebar */}
        <aside className={cn("rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4 space-y-3.5 min-w-0", compact ? "lg:col-span-4" : "xl:col-span-4")}>
          <div className="flex items-center justify-between">
            <h4 className="font-display text-sm font-bold">
              {lang === "zh" ? `第 ${day} 天峰值概率` : `Day ${day} Peak Probabilities`}
            </h4>
            <span className="text-[10px] font-mono text-[var(--text-muted)]">{region.id.toUpperCase()}</span>
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            <BusinessText text={lang === "zh" ? "全域最高概率，下方为峰值出现位置（地名＋经纬度）。" : "Domain peak within 40 km radius & peak location."} />
          </p>

          <div className="space-y-3">
            <ProbBar
              label={lang === "zh" ? "龙卷风峰值" : "Tornado Peak"}
              value={summary.peaks.tornado.value}
              color="#ef4444"
              max={30}
              sub={`${formatCoord(summary.peaks.tornado.lat, summary.peaks.tornado.lon)} · ${lang === "zh" ? summary.peaks.tornado.placeZh : summary.peaks.tornado.placeEn}`}
            />
            <ProbBar
              label={lang === "zh" ? "冰雹峰值" : "Hail Peak"}
              value={summary.peaks.hail.value}
              color="#eab308"
              max={60}
              sub={`${formatCoord(summary.peaks.hail.lat, summary.peaks.hail.lon)} · ${lang === "zh" ? summary.peaks.hail.placeZh : summary.peaks.hail.placeEn}`}
            />
            <ProbBar
              label={lang === "zh" ? "大风峰值" : "Wind Peak"}
              value={summary.peaks.wind.value}
              color="#f97316"
              max={60}
              sub={`${formatCoord(summary.peaks.wind.lat, summary.peaks.wind.lon)} · ${lang === "zh" ? summary.peaks.wind.placeZh : summary.peaks.wind.placeEn}`}
            />
            <ProbBar
              label={lang === "zh" ? "闪电峰值" : "Lightning Peak"}
              value={summary.peaks.lightning.value}
              color="#38bdf8"
              max={100}
              sub={`${formatCoord(summary.peaks.lightning.lat, summary.peaks.lightning.lon)} · ${lang === "zh" ? summary.peaks.lightning.placeZh : summary.peaks.lightning.placeEn}`}
            />
          </div>

          <button
            type="button"
            onClick={() => setShowExtra((v) => !v)}
            className="flex w-full items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <span><BusinessText text={lang === "zh" ? "更多恶劣天气参数峰值 (8项)" : "More Severe Parameters (8)"} /></span>
            <ChevronDown className={cn("h-3.5 w-3.5 transition-transform", showExtra && "rotate-180")} />
          </button>

          {showExtra && (
            <div className="grid grid-cols-2 gap-2 pt-1">
              {extraKeys.map((k) => {
                const hd = HAZARD_BY_ID[k];
                const pk = summary.peaks[k];
                return (
                  <div key={k} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[var(--text-muted)]">{lang === "zh" ? hd.zh : hd.en}</span>
                      <span className="font-mono font-bold tabular-nums">{pk.value}%</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-[11px] leading-relaxed text-[var(--text-secondary)]">
            {lang === "zh" ? summary.tipZh : summary.tipEn}
          </div>
        </aside>
      </div>

      {/* 14-day overview strip */}
      {!compact && (
        <div className="space-y-2 pt-1">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
            <BusinessText text={lang === "zh" ? "14 天综合展望总览（点任意一天切换）" : "14-Day Categorical Overview"} />
          </div>
          <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5">
            {allDays.map((d) => (
              <button
                key={d.day}
                type="button"
                onClick={() => setDay(d.day)}
                className={cn(
                  "rounded-lg border p-1.5 text-center transition-all",
                  day === d.day
                    ? "border-sky-400 ring-1 ring-sky-400/50 bg-sky-500/10"
                    : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 hover:bg-[var(--bg-subtle)]"
                )}
              >
                <div className="text-[10px] font-mono text-[var(--text-muted)] mb-1">D{d.day}</div>
                <SpcBadge category={d.category} compact />
                <div className="mt-1 text-[9px] font-mono tabular-nums text-[var(--text-muted)]">
                  {Math.round(Math.max(d.peaks.hail.value, d.peaks.wind.value))}%
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* HD Zoom/Pan Lightbox */}
      {lightbox && (
        <div className="fixed inset-0 z-[100] flex flex-col bg-slate-950/95 backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-white/10 px-4 py-3 text-white">
            <div className="text-sm font-display font-bold">
              {lang === "zh" ? `${region.zh} · ${hazDef.zh} · 第 ${day} 天` : `${region.en} · ${hazDef.en} · Day ${day}`}
              <span className="ml-3 text-xs font-mono text-slate-400">{valid.windowUtc}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))} className="rounded-md bg-white/10 p-2 hover:bg-white/20" aria-label="Zoom out"><ZoomOut className="h-4 w-4" /></button>
              <span className="w-12 text-center font-mono text-xs">{Math.round(zoom * 100)}%</span>
              <button type="button" onClick={() => setZoom((z) => Math.min(4, +(z + 0.25).toFixed(2)))} className="rounded-md bg-white/10 p-2 hover:bg-white/20" aria-label="Zoom in"><ZoomIn className="h-4 w-4" /></button>
              <button type="button" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} className="rounded-md bg-white/10 p-2 hover:bg-white/20" aria-label="Reset"><RotateCcw className="h-4 w-4" /></button>
              {!useVector && (
                <a href={activeUrl} target="_blank" rel="noreferrer" className="rounded-md bg-white/10 p-2 hover:bg-white/20" aria-label="Download">
                  <Download className="h-4 w-4" />
                </a>
              )}
              <button type="button" onClick={() => setLightbox(false)} className="rounded-md bg-white/10 p-2 hover:bg-white/20" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
          </div>
          <div
            className="flex-1 overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing p-4"
            onWheel={(e) => setZoom((z) => Math.max(0.75, Math.min(4, +(z + (e.deltaY < 0 ? 0.15 : -0.15)).toFixed(2))))}
            onMouseDown={(e) => { setDragging(true); dragRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y }; }}
            onMouseMove={(e) => {
              if (!dragRef.current) return;
              setPan({ x: dragRef.current.px + e.clientX - dragRef.current.x, y: dragRef.current.py + e.clientY - dragRef.current.y });
            }}
            onMouseUp={() => { setDragging(false); dragRef.current = null; }}
            onMouseLeave={() => { setDragging(false); dragRef.current = null; }}
          >
            <div
              style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transition: dragging ? "none" : "transform 120ms ease" }}
              className="max-w-6xl w-full"
            >
              {!useVector ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={activeUrl} alt="HD Outlook" className="w-full h-auto rounded-lg shadow-2xl pointer-events-none" />
              ) : (
                <VectorOutlookMap regionId={regionId} hazard={hazard} summary={summary} theme={mapTheme} className="rounded-lg shadow-2xl" />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
