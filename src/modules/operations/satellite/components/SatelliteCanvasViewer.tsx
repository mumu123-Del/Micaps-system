"use client";
import { BusinessText } from '@/modules/operations/BusinessText';


import React, { useEffect, useMemo, useRef, useState, useCallback } from "react";
import {
  Crosshair,
  Download,
  Eye,
  Grid,
  Layers,
  MapPin,
  Maximize2,
  Pause,
  Play,
  Plus,
  Check,
  SkipBack,
  SkipForward,
  Compass,
} from "lucide-react";
import type {
  ImageryFrame,
  SpectralChannel,
  TyphoonEvent,
} from "@/modules/operations/satellite/db/schema";
import {
  buildPrecomputedLut256,
  kelvinToCelsius,
  LUT_STOPS,
  LutMode,
  radianceToTbbKelvin,
  WPAC_COASTLINES,
} from "@/modules/operations/satellite/lib/satellite-science";

interface SatelliteCanvasViewerProps {
  event: TyphoonEvent | null;
  channels: SpectralChannel[];
  activeChannelKey: string;
  onSelectChannelKey: (key: string) => void;
  timestamps: string[];
  activeTimestampIso: string;
  onSelectTimestampIso: (iso: string) => void;
  framesAtTimestamp: ImageryFrame[];
  selectedFrameIds: Set<number>;
  onToggleFrameSelect: (id: number) => void;
  onSelectAllAtTimestamp: (ids: number[]) => void;
}

interface ProbeReadout {
  normX: number;
  normY: number;
  lat: number;
  lon: number;
  intensity: number;
  tbbK: number;
  tbbC: number;
  albedoPct: number;
  cloudTopKm: number;
}

const CANVAS_W = 640;
const CANVAS_H = 480;

export default function SatelliteCanvasViewer({
  event,
  channels,
  activeChannelKey,
  onSelectChannelKey,
  timestamps,
  activeTimestampIso,
  onSelectTimestampIso,
  framesAtTimestamp,
  selectedFrameIds,
  onToggleFrameSelect,
  onSelectAllAtTimestamp,
}: SatelliteCanvasViewerProps) {
  const [viewMode, setViewMode] = useState<"SINGLE" | "QUAD">("SINGLE");
  const [isPlaying, setIsPlaying] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [showCoastlines, setShowCoastlines] = useState(true);
  const [showTrack, setShowTrack] = useState(true);
  const [probe, setProbe] = useState<ProbeReadout | null>(null);
  const [quadKeys, setQuadKeys] = useState<string[]>([
    "FY4B_C02_VIS",
    "FY4B_C09_WVH",
    "FY4B_C12_IR",
    "FY4B_SANDWICH",
  ]);

  // Cache grayscale normalized radiance buffer [CANVAS_W * CANVAS_H] per baseImagePath
  const [sourceGrayBuffer, setSourceGrayBuffer] = useState<Uint8Array | null>(
    null
  );
  const singleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const quadCanvasRefs = useRef<Array<HTMLCanvasElement | null>>([
    null,
    null,
    null,
    null,
  ]);

  const channelMap = useMemo(() => {
    const m = new Map<string, SpectralChannel>();
    for (const c of channels) m.set(c.channelKey, c);
    return m;
  }, [channels]);

  const frameByChannel = useMemo(() => {
    const m = new Map<string, ImageryFrame>();
    for (const f of framesAtTimestamp) m.set(f.channelKey, f);
    return m;
  }, [framesAtTimestamp]);

  const activeChannel =
    channelMap.get(activeChannelKey) ?? channels[0] ?? null;
  const activeFrame = frameByChannel.get(activeChannelKey) ?? framesAtTimestamp[0] ?? null;

  // Load base satellite monochrome image into normalized grayscale array
  useEffect(() => {
    if (!event?.baseImagePath) return;
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      const off = document.createElement("canvas");
      off.width = CANVAS_W;
      off.height = CANVAS_H;
      const ctx = off.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
      const imgData = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H).data;
      const gray = new Uint8Array(CANVAS_W * CANVAS_H);
      for (let i = 0; i < gray.length; i++) {
        // Luminance from satellite reflectance image
        const r = imgData[i * 4];
        const g = imgData[i * 4 + 1];
        const b = imgData[i * 4 + 2];
        gray[i] = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      }
      setSourceGrayBuffer(gray);
    };
    img.src = event.baseImagePath;
    return () => {
      cancelled = true;
    };
  }, [event?.baseImagePath]);

  // Time-series playback loop
  useEffect(() => {
    if (!isPlaying || timestamps.length <= 1) return;
    const timer = window.setInterval(() => {
      const idx = timestamps.indexOf(activeTimestampIso);
      const nextIdx = idx < 0 || idx >= timestamps.length - 1 ? 0 : idx + 1;
      onSelectTimestampIso(timestamps[nextIdx]);
    }, 650);
    return () => window.clearInterval(timer);
  }, [isPlaying, timestamps, activeTimestampIso, onSelectTimestampIso]);

  // Precompute LUT tables for fast rendering
  const lutCache = useMemo(() => {
    const cache = new Map<string, Uint8ClampedArray>();
    for (const ch of channels) {
      if (!cache.has(ch.lutMode)) {
        cache.set(
          ch.lutMode,
          buildPrecomputedLut256((ch.lutMode as LutMode) || "ir_dvorak_bd")
        );
      }
    }
    return cache;
  }, [channels]);

  const drawChannelToCanvas = useCallback(
    (
      canvas: HTMLCanvasElement | null,
      channel: SpectralChannel | undefined,
      frame: ImageryFrame | undefined,
      isCompactQuad: boolean
    ) => {
      if (!canvas || !event || !channel) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const w = CANVAS_W;
      const h = CANVAS_H;
      const lut =
        lutCache.get(channel.lutMode) ??
        buildPrecomputedLut256("ir_dvorak_bd");

      const lonSpan = Math.max(1, event.bboxEast - event.bboxWest);
      const latSpan = Math.max(1, event.bboxNorth - event.bboxSouth);
      const project = (lon: number, lat: number): [number, number] => [
        ((lon - event.bboxWest) / lonSpan) * w,
        ((event.bboxNorth - lat) / latSpan) * h,
      ];

      const centerLon = frame?.centerLon ?? (event.bboxWest + event.bboxEast) / 2;
      const centerLat = frame?.centerLat ?? (event.bboxNorth + event.bboxSouth) / 2;
      const [stormPx, stormPy] = project(centerLon, centerLat);
      const rotRad = ((frame?.rotationDeg ?? 0) * Math.PI) / 180;
      const cosR = Math.cos(rotRad);
      const sinR = Math.sin(rotRad);

      if (sourceGrayBuffer) {
        const out = ctx.createImageData(w, h);
        const dst = out.data;
        const imgCx = w * 0.5;
        const imgCy = h * 0.5;
        // Subtle shift so the storm center tracks best-track position smoothly
        const shiftX = (stormPx - imgCx) * 0.42;
        const shiftY = (stormPy - imgCy) * 0.42;

        // Water vapor channels emphasize mid/outer moisture plumes via gamma lift
        const isWv = channel.category === "WV";
        const isSwir = channel.lutMode === "swir_ice";

        for (let y = 0; y < h; y++) {
          const dy = y - (imgCy + shiftY);
          for (let x = 0; x < w; x++) {
            const dx = x - (imgCx + shiftX);
            // Inverse rotate around storm center for cyclonic animation
            const sx = Math.round(imgCx + dx * cosR + dy * sinR);
            const sy = Math.round(imgCy - dx * sinR + dy * cosR);

            let lum = 10;
            if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
              lum = sourceGrayBuffer[sy * w + sx];
            } else {
              // Edge clamp fallback
              const cxClamp = Math.max(0, Math.min(w - 1, sx));
              const cyClamp = Math.max(0, Math.min(h - 1, sy));
              lum = sourceGrayBuffer[cyClamp * w + cxClamp] * 0.55;
            }

            if (isWv) {
              lum = Math.min(255, Math.round(Math.pow(lum / 255, 0.72) * 255));
            } else if (isSwir) {
              lum = Math.min(255, Math.round(Math.pow(lum / 255, 0.85) * 255));
            }

            const lutIdx = lum * 3;
            const pIdx = (y * w + x) * 4;
            dst[pIdx] = lut[lutIdx];
            dst[pIdx + 1] = lut[lutIdx + 1];
            dst[pIdx + 2] = lut[lutIdx + 2];
            dst[pIdx + 3] = 255;
          }
        }
        ctx.putImageData(out, 0, 0);
      } else {
        ctx.fillStyle = "#060a12";
        ctx.fillRect(0, 0, w, h);
      }

      // 1. Graticules
      if (showGrid) {
        const step = lonSpan > 24 ? 5 : 2;
        ctx.save();
        ctx.strokeStyle = "rgba(148, 163, 184, 0.24)";
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.font = isCompactQuad ? "10px monospace" : "11px monospace";
        ctx.fillStyle = "rgba(203, 213, 225, 0.75)";

        for (
          let lon = Math.ceil(event.bboxWest / step) * step;
          lon <= event.bboxEast;
          lon += step
        ) {
          const [gx] = project(lon, event.bboxNorth);
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
          ctx.stroke();
          ctx.fillText(`${lon}°E`, gx + 3, h - 6);
        }
        for (
          let lat = Math.ceil(event.bboxSouth / step) * step;
          lat <= event.bboxNorth;
          lat += step
        ) {
          const [, gy] = project(event.bboxWest, lat);
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.stroke();
          ctx.fillText(`${lat}°N`, 5, gy - 4);
        }
        ctx.restore();
      }

      // 2. Vector Coastlines
      if (showCoastlines) {
        ctx.save();
        ctx.strokeStyle = "rgba(226, 232, 240, 0.72)";
        ctx.lineWidth = isCompactQuad ? 1.1 : 1.35;
        ctx.lineJoin = "round";
        for (const poly of WPAC_COASTLINES) {
          ctx.beginPath();
          poly.forEach(([lon, lat], idx) => {
            const [px, py] = project(lon, lat);
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();
        }
        ctx.restore();
      }

      // 3. Typhoon Best Track & Active Eye Reticle
      if (showTrack && event.trackJson?.length) {
        ctx.save();
        ctx.strokeStyle = "rgba(34, 211, 238, 0.85)";
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 3]);
        ctx.beginPath();
        event.trackJson.forEach((pt, idx) => {
          const [tx, ty] = project(pt.lon, pt.lat);
          if (idx === 0) ctx.moveTo(tx, ty);
          else ctx.lineTo(tx, ty);
        });
        ctx.stroke();
        ctx.setLineDash([]);

        for (const pt of event.trackJson) {
          const [tx, ty] = project(pt.lon, pt.lat);
          ctx.fillStyle = "#06b6d4";
          ctx.beginPath();
          ctx.arc(tx, ty, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }

        // Current Storm Center Reticle
        ctx.strokeStyle = "#f43f5e";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(stormPx, stormPy, 8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(stormPx - 14, stormPy);
        ctx.lineTo(stormPx + 14, stormPy);
        ctx.moveTo(stormPx, stormPy - 14);
        ctx.lineTo(stormPx, stormPy + 14);
        ctx.stroke();
        ctx.restore();
      }

      // 4. Synchronized Probe Crosshair (especially useful in 2x2 Quad Sync!)
      if (probe) {
        const px = probe.normX * w;
        const py = probe.normY * h;
        ctx.save();
        ctx.strokeStyle = "rgba(250, 204, 21, 0.82)";
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Embedded Telemetry Stamp at top-left of canvas (so exported PNG has scientific stamp!)
      ctx.save();
      ctx.fillStyle = "rgba(6, 10, 18, 0.78)";
      ctx.fillRect(8, 8, isCompactQuad ? 285 : 350, 24);
      ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
      ctx.strokeRect(8, 8, isCompactQuad ? 285 : 350, 24);
      ctx.fillStyle = "#f1f5f9";
      ctx.font = "bold 11px monospace";
      const timeLabel = activeTimestampIso
        ? activeTimestampIso.slice(0, 16).replace("T", " ") + "Z"
        : "";
      ctx.fillText(
        `${channel.satellite} ${channel.bandCode} (${channel.wavelength}) · ${timeLabel}`,
        14,
        24
      );
      ctx.restore();
    },
    [
      event,
      lutCache,
      sourceGrayBuffer,
      showGrid,
      showCoastlines,
      showTrack,
      probe,
      activeTimestampIso,
    ]
  );

  // Trigger redraw for SINGLE or QUAD mode
  useEffect(() => {
    if (viewMode === "SINGLE") {
      drawChannelToCanvas(
        singleCanvasRef.current,
        activeChannel ?? undefined,
        activeFrame ?? undefined,
        false
      );
    } else {
      quadKeys.forEach((key, idx) => {
        const ch = channelMap.get(key) ?? channels[idx];
        const fr = ch ? frameByChannel.get(ch.channelKey) : undefined;
        drawChannelToCanvas(quadCanvasRefs.current[idx], ch, fr, true);
      });
    }
  }, [
    viewMode,
    activeChannel,
    activeFrame,
    quadKeys,
    channelMap,
    channels,
    frameByChannel,
    drawChannelToCanvas,
  ]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!event) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = Math.max(
      0,
      Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))
    );
    const normY = Math.max(
      0,
      Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))
    );
    const lon = Number(
      (event.bboxWest + normX * (event.bboxEast - event.bboxWest)).toFixed(2)
    );
    const lat = Number(
      (event.bboxNorth - normY * (event.bboxNorth - event.bboxSouth)).toFixed(2)
    );

    let lum = 128;
    if (sourceGrayBuffer) {
      const sx = Math.min(CANVAS_W - 1, Math.floor(normX * CANVAS_W));
      const sy = Math.min(CANVAS_H - 1, Math.floor(normY * CANVAS_H));
      lum = sourceGrayBuffer[sy * CANVAS_W + sx];
    }
    const normInt = lum / 255;
    const minTbb = activeFrame?.minTbbK ?? event.minTbbK;
    const tbbK = radianceToTbbKelvin(normInt, minTbb);
    const tbbC = kelvinToCelsius(tbbK);
    const albedoPct = Number(Math.min(98.5, 4.5 + normInt * 93.5).toFixed(1));
    const cloudTopKm = Number(
      Math.max(0.4, ((301.8 - tbbK) / 6.5)).toFixed(1)
    );

    setProbe({
      normX,
      normY,
      lat,
      lon,
      intensity: normInt,
      tbbK,
      tbbC,
      albedoPct,
      cloudTopKm,
    });
  };

  const handleExportCurrentPng = () => {
    const target =
      viewMode === "SINGLE" ? singleCanvasRef.current : quadCanvasRefs.current[0];
    if (!target || !activeChannel) return;
    const url = target.toDataURL("image/png");
    const a = document.createElement("a");
    const tsCompact = activeTimestampIso.replace(/[-:]/g, "").slice(0, 13);
    a.href = url;
    a.download = `${event?.code ?? "SAT"}_${activeChannel.channelKey}_${tsCompact}Z.png`;
    a.click();
  };

  const currentStops = useMemo(() => {
    const mode = (activeChannel?.lutMode as LutMode) || "ir_dvorak_bd";
    return LUT_STOPS[mode] ?? LUT_STOPS.ir_dvorak_bd;
  }, [activeChannel]);

  const activeTsIdx = timestamps.indexOf(activeTimestampIso);
  const isCurrentFrameSelected = activeFrame
    ? selectedFrameIds.has(activeFrame.id)
    : false;

  const allAtTsIds = useMemo(
    () => framesAtTimestamp.map((f) => f.id),
    [framesAtTimestamp]
  );

  return (
    <div className="flex flex-col rounded-xl border border-slate-800/90 bg-[#080e1a] overflow-hidden shadow-2xl">
      {/* Top Darkroom Control Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/90 bg-[#0b1324] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-[#060a12] p-0.5 border border-slate-800">
            <button
              type="button"
              onClick={() => setViewMode("SINGLE")}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                viewMode === "SINGLE"
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Maximize2 className="h-3.5 w-3.5" /><BusinessText text="单通道高分精览" /></button>
            <button
              type="button"
              onClick={() => setViewMode("QUAD")}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                viewMode === "QUAD"
                  ? "bg-cyan-500/20 text-cyan-300 border border-cyan-500/40"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              <Layers className="h-3.5 w-3.5" /><BusinessText text="2×2 四通道同步对比" /></button>
          </div>

          {/* Map Layer Toggles */}
          <div className="hidden sm:flex items-center gap-1 pl-1">
            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] border transition ${
                showGrid
                  ? "border-slate-700 bg-slate-800/80 text-cyan-300"
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
              title="切换经纬网格"
            >
              <Grid className="h-3 w-3" /><BusinessText text="经纬网" /></button>
            <button
              type="button"
              onClick={() => setShowCoastlines((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] border transition ${
                showCoastlines
                  ? "border-slate-700 bg-slate-800/80 text-cyan-300"
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
              title="切换海岸线"
            >
              <Compass className="h-3 w-3" /><BusinessText text="海岸线" /></button>
            <button
              type="button"
              onClick={() => setShowTrack((v) => !v)}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] border transition ${
                showTrack
                  ? "border-slate-700 bg-slate-800/80 text-rose-300"
                  : "border-transparent text-slate-500 hover:text-slate-300"
              }`}
              title="切换台风最佳路径与风眼定位靶"
            >
              <MapPin className="h-3 w-3" /><BusinessText text="台风路径" /></button>
          </div>
        </div>

        {/* Quick Frame Actions */}
        <div className="flex items-center gap-2">
          {activeFrame && (
            <button
              type="button"
              onClick={() => onToggleFrameSelect(activeFrame.id)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium border transition ${
                isCurrentFrameSelected
                  ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-700 bg-slate-800/70 text-slate-200 hover:border-cyan-500/50"
              }`}
            >
              {isCurrentFrameSelected ? (
                <>
                  <Check className="h-3.5 w-3.5" /><BusinessText text="已在批量篮中" /></>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5 text-cyan-400" /><BusinessText text="当前帧入篮" /></>
              )}
            </button>
          )}

          {allAtTsIds.length > 0 && (
            <button
              type="button"
              onClick={() => onSelectAllAtTimestamp(allAtTsIds)}
              className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-300 hover:bg-cyan-500/20 transition"
              title="将该观测时次下的全部通道云图一键加入批量下载篮"
            >
              <Plus className="h-3.5 w-3.5" /><BusinessText text="当前时次全通道入篮 (" />{allAtTsIds.length}<BusinessText text="帧)" /></button>
          )}

          <button
            type="button"
            onClick={handleExportCurrentPng}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-300 hover:border-slate-500 hover:text-white transition"
            title="将当前伪彩色定量渲染画面直接保存为PNG"
          >
            <Download className="h-3.5 w-3.5 text-cyan-400" /><BusinessText text="快照.PNG" /></button>
        </div>
      </div>

      {/* Main Viewport Area */}
      <div className="relative bg-[#050811] p-3">
        {viewMode === "SINGLE" ? (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_118px] gap-3 items-stretch">
            <div className="relative rounded-lg overflow-hidden border border-slate-800 bg-[#04070f] flex items-center justify-center">
              <canvas
                ref={singleCanvasRef}
                width={CANVAS_W}
                height={CANVAS_H}
                onMouseMove={handleMouseMove}
                onMouseLeave={() => setProbe(null)}
                className="w-full h-auto max-h-[450px] object-contain cursor-crosshair block"
              />
              {/* Floating Channel Pill Bottom-Left */}
              {activeChannel && (
                <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-md bg-slate-950/85 border border-slate-800 px-2.5 py-1 text-[11px] text-slate-300 backdrop-blur-sm">
                  <span className="text-cyan-400 font-mono font-semibold">
                    {activeChannel.bandCode}
                  </span>{" "}
                  {activeChannel.nameZh}<BusinessText text="· 分辨率" />{" "}
                  <span className="font-mono text-white">
                    {activeChannel.resolutionKm}<BusinessText text="km" /></span>
                </div>
              )}
            </div>

            {/* Right Quantitative Colorbar Legend */}
            <div className="flex lg:flex-col items-center justify-between rounded-lg border border-slate-800/90 bg-[#09101f] p-2.5">
              <div className="text-[11px] font-mono font-semibold text-cyan-300 tracking-tight text-center">
                {activeChannel?.unit ?? "TBB (K)"}
              </div>
              <div className="flex lg:flex-1 items-stretch gap-2 my-2 w-full lg:w-auto justify-center">
                <div
                  className="h-5 lg:h-full w-full lg:w-5 rounded border border-slate-600"
                  style={{
                    background: `linear-gradient(to top, ${currentStops
                      .map((s) => `rgb(${s.r},${s.g},${s.b}) ${(s.pos * 100).toFixed(0)}%`)
                      .join(", ")})`,
                  }}
                />
                <div className="hidden lg:flex flex-col justify-between text-[10px] font-mono text-slate-300 py-0.5">
                  {[...currentStops]
                    .reverse()
                    .filter((_, i, arr) => i % 2 === 0 || i === arr.length - 1)
                    .map((st, idx) => (
                      <span key={idx} className="leading-none whitespace-nowrap">
                        {st.label}
                      </span>
                    ))}
                </div>
              </div>
              {activeFrame && (
                <div className="text-center border-t border-slate-800 pt-1.5 w-full">
                  <div className="text-[10px] text-slate-400"><BusinessText text="最低亮温极值" /></div>
                  <div className="text-xs font-mono font-bold text-rose-400">
                    {activeFrame.minTbbK.toFixed(1)} K
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* 2x2 Synchronized 4-Channel Quad Comparison Mode */
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {quadKeys.map((qKey, idx) => {
              const qCh = channelMap.get(qKey) ?? channels[idx];
              const qFr = qCh ? frameByChannel.get(qCh.channelKey) : undefined;
              const isSelected = qFr ? selectedFrameIds.has(qFr.id) : false;
              return (
                <div
                  key={idx}
                  className="relative rounded-lg border border-slate-800 bg-[#060a14] overflow-hidden flex flex-col"
                >
                  <div className="flex items-center justify-between gap-1.5 bg-[#0b1324] px-2.5 py-1.5 border-b border-slate-800/80">
                    <select
                      value={qCh?.channelKey ?? ""}
                      onChange={(e) => {
                        const next = [...quadKeys];
                        next[idx] = e.target.value;
                        setQuadKeys(next);
                      }}
                      className="bg-slate-900 border border-slate-700 rounded px-1.5 py-0.5 text-[11px] font-mono text-slate-200 focus:border-cyan-500 focus:outline-none max-w-[72%]"
                    >
                      {channels.map((c) => (
                        <option key={c.channelKey} value={c.channelKey}>
                          {c.satellite} · {c.bandCode} {c.nameZh} ({c.wavelength})
                        </option>
                      ))}
                    </select>
                    {qFr && (
                      <button
                        type="button"
                        onClick={() => onToggleFrameSelect(qFr.id)}
                        className={`rounded px-2 py-0.5 text-[11px] font-mono transition ${
                          isSelected
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "bg-slate-800 text-slate-300 hover:text-cyan-300"
                        }`}
                      >
                        <BusinessText text={isSelected ? "✓ 已选" : "+ 入篮"} />
                      </button>
                    )}
                  </div>
                  <canvas
                    ref={(el) => {
                      quadCanvasRefs.current[idx] = el;
                    }}
                    width={CANVAS_W}
                    height={CANVAS_H}
                    onMouseMove={handleMouseMove}
                    onMouseLeave={() => setProbe(null)}
                    className="w-full h-auto max-h-[225px] object-contain cursor-crosshair block"
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Live Pixel Radiometric Probe Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/90 bg-[#09101d] px-3.5 py-2 text-xs font-mono">
        <div className="flex items-center gap-3 flex-wrap">
          <span className="inline-flex items-center gap-1 text-cyan-400">
            <Crosshair className="h-3.5 w-3.5" /><BusinessText text="定量探针:" /></span>
          {probe ? (
            <>
              <span className="text-slate-200">
                {probe.lat.toFixed(2)}<BusinessText text="°N," />{probe.lon.toFixed(2)}<BusinessText text="°E" /></span>
              <span className="text-slate-600">|</span>
              <span><BusinessText text="TBB:" />{" "}
                <strong
                  className={
                    probe.tbbK < 200
                      ? "text-rose-400"
                      : probe.tbbK < 235
                        ? "text-amber-300"
                        : "text-cyan-300"
                  }
                >
                  {probe.tbbK}<BusinessText text="K (" />{probe.tbbC}<BusinessText text="°C)" /></strong>
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-slate-300"><BusinessText text="反照率:" /><strong>{probe.albedoPct}%</strong>
              </span>
              <span className="text-slate-600 hidden md:inline">|</span>
              <span className="text-slate-400 hidden md:inline"><BusinessText text="估算云顶高: ~" />{probe.cloudTopKm}<BusinessText text="km" /></span>
            </>
          ) : (
            <span className="text-slate-500"><BusinessText text="将光标移至卫星云图螺旋雨带或台风眼墙上，实时读取像素级亮温 (K/°C) 与云顶高度" /></span>
          )}
        </div>

        {activeFrame && (
          <div className="flex items-center gap-3 text-[11px] text-slate-400">
            <span><BusinessText text="中心气压:" />{" "}
              <strong className="text-amber-300">
                {activeFrame.typhoonPressureHpa}<BusinessText text="hPa" /></strong>
            </span>
            <span><BusinessText text="最大风速:" />{" "}
              <strong className="text-rose-400">
                {activeFrame.typhoonWindMs}<BusinessText text="m/s" /></strong>
            </span>
          </div>
        )}
      </div>

      {/* Spectral Band Fast Switcher Strip */}
      <div className="border-t border-slate-800/90 bg-[#0b1220] px-3.5 py-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-thin">
          <span className="text-[11px] text-slate-400 shrink-0 mr-1 flex items-center gap-1">
            <Eye className="h-3 w-3 text-cyan-400" /><BusinessText text="快切通道:" /></span>
          {channels.map((ch) => {
            const active = ch.channelKey === activeChannelKey;
            return (
              <button
                key={ch.channelKey}
                type="button"
                onClick={() => {
                  onSelectChannelKey(ch.channelKey);
                  if (viewMode === "QUAD") {
                    setViewMode("SINGLE");
                  }
                }}
                className={`shrink-0 rounded-md px-2 py-1 text-[11px] font-mono border transition ${
                  active
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-200 shadow-sm"
                    : "border-slate-800 bg-slate-900/80 text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
                title={`${ch.satellite} ${ch.nameZh} — ${ch.applicationNote}`}
              >
                <span className="text-[10px] opacity-75 mr-1">
                  {ch.satellite === "Himawari-9"
                    ? "H9"
                    : ch.satellite === "FY-4B"
                      ? "FY4B"
                      : "GK2A"}
                </span>
                <span className="font-semibold">{ch.bandCode}</span>
                <span className="hidden xl:inline ml-1 text-slate-400">
                  {ch.wavelength}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Time-Series Scrubber & Cyclonic Animation Bar */}
      <div className="flex flex-wrap items-center gap-3 border-t border-slate-800/90 bg-[#070c17] px-3.5 py-2.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              if (timestamps.length === 0) return;
              const prev =
                activeTsIdx <= 0 ? timestamps.length - 1 : activeTsIdx - 1;
              onSelectTimestampIso(timestamps[prev]);
            }}
            className="rounded-md border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:border-slate-600 hover:text-white"
            title="上一观测时次"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className={`inline-flex items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium transition ${
              isPlaying
                ? "bg-amber-500/20 text-amber-300 border border-amber-500/50"
                : "bg-cyan-500 text-slate-950 font-semibold hover:bg-cyan-400"
            }`}
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" /><BusinessText text="暂停连播" /></>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" /><BusinessText text="时序连播" /></>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              if (timestamps.length === 0) return;
              const next =
                activeTsIdx < 0 || activeTsIdx >= timestamps.length - 1
                  ? 0
                  : activeTsIdx + 1;
              onSelectTimestampIso(timestamps[next]);
            }}
            className="rounded-md border border-slate-800 bg-slate-900 p-1.5 text-slate-300 hover:border-slate-600 hover:text-white"
            title="下一观测时次"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Interactive Timestamp Stepper Pills */}
        <div className="flex-1 flex items-center gap-1 overflow-x-auto py-0.5">
          {timestamps.map((iso, idx) => {
            const isCurr = iso === activeTimestampIso;
            const shortLabel = iso.slice(5, 16).replace("T", " ") + "Z";
            return (
              <button
                key={iso}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  onSelectTimestampIso(iso);
                }}
                className={`shrink-0 rounded px-2 py-1 text-[11px] font-mono transition ${
                  isCurr
                    ? "bg-cyan-500 text-slate-950 font-bold shadow"
                    : "bg-slate-900/90 text-slate-400 border border-slate-800/80 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                <span className="opacity-60 mr-1">#{idx + 1}</span>
                {shortLabel}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
