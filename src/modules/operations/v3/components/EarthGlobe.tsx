"use client";
import { BusinessText } from '@/modules/operations/BusinessText';


import { useEffect, useRef, useState } from "react";
import { geoGraticule10, geoOrthographic, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import worldAtlas from "world-atlas/countries-110m.json";
import type { EonetEvent, QuakeItem } from "@/modules/operations/v3/lib/live-feeds";

const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>;
const landGeo = feature(topo, topo.objects.countries);

export interface GlobeProps {
  quakes?: QuakeItem[];
  events?: EonetEvent[];
  mode?: "default" | "pulse" | "wildfire" | "weather" | "flights";
  height?: number;
  autoRotate?: boolean;
  onSelectPoint?: (info: { title: string; subtitle: string; lat: number; lon: number }) => void;
}

const FLIGHT_HUBS: Array<[number, number]> = [
  [116.4, 39.9], [121.47, 31.23], [139.69, 35.68], [103.82, 1.35],
  [-0.13, 51.51], [2.35, 48.86], [-74.0, 40.71], [-122.42, 37.77],
  [-46.63, -23.55], [151.21, -33.87], [55.27, 25.2], [77.21, 28.61],
];

export function EarthGlobe({
  quakes = [],
  events = [],
  mode = "default",
  height = 420,
  autoRotate = true,
  onSelectPoint,
}: GlobeProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rotRef = useRef<[number, number, number]>([-115, -26, 0]);
  const zoomRef = useRef(1);
  const dragRef = useRef<{ x: number; y: number; r0: [number, number, number] } | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number; text: string } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let tick = 0;

    const render = () => {
      tick += 1;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(260, rect.width);
      const h = Math.max(260, rect.height);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      if (autoRotate && !dragRef.current) {
        rotRef.current = [rotRef.current[0] + 0.14, rotRef.current[1], 0];
      }

      const radius = Math.min(w, h) * 0.44 * zoomRef.current;
      const proj = geoOrthographic()
        .scale(radius)
        .translate([w / 2, h / 2])
        .rotate(rotRef.current)
        .clipAngle(90);

      const path = geoPath(proj, ctx);

      // Outer atmospheric glow
      const glow = ctx.createRadialGradient(w / 2, h / 2, radius * 0.85, w / 2, h / 2, radius * 1.18);
      glow.addColorStop(0, "rgba(56, 189, 248, 0.22)");
      glow.addColorStop(1, "rgba(56, 189, 248, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, radius * 1.18, 0, Math.PI * 2);
      ctx.fill();

      // Ocean sphere
      const ocean = ctx.createRadialGradient(w / 2 - radius * 0.3, h / 2 - radius * 0.3, radius * 0.1, w / 2, h / 2, radius);
      if (mode === "weather") {
        ocean.addColorStop(0, "#102a43");
        ocean.addColorStop(1, "#06111f");
      } else if (mode === "wildfire") {
        ocean.addColorStop(0, "#1e1620");
        ocean.addColorStop(1, "#09080f");
      } else {
        ocean.addColorStop(0, "#0f223d");
        ocean.addColorStop(1, "#050b16");
      }
      ctx.beginPath();
      path({ type: "Sphere" });
      ctx.fillStyle = ocean;
      ctx.fill();
      ctx.strokeStyle = "rgba(56, 189, 248, 0.35)";
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Graticule
      ctx.beginPath();
      path(geoGraticule10());
      ctx.strokeStyle = "rgba(148, 163, 184, 0.1)";
      ctx.lineWidth = 0.6;
      ctx.stroke();

      // Countries
      ctx.beginPath();
      path(landGeo);
      ctx.fillStyle = mode === "wildfire" ? "#2a2024" : mode === "weather" ? "#1e3a4c" : "#1a2b44";
      ctx.fill();
      ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
      ctx.lineWidth = 0.55;
      ctx.stroke();

      // Weather latitude thermal bands
      if (mode === "weather") {
        for (let lat = -60; lat <= 60; lat += 20) {
          ctx.beginPath();
          path({
            type: "LineString",
            coordinates: Array.from({ length: 73 }, (_, i) => [-180 + i * 5, lat + Math.sin(i * 0.4 + tick * 0.03) * 3]),
          });
          ctx.strokeStyle = Math.abs(lat) <= 20 ? "rgba(249,115,22,0.35)" : Math.abs(lat) <= 40 ? "rgba(56,189,248,0.3)" : "rgba(147,197,253,0.28)";
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }

      // Flight great-circle arcs
      if (mode === "flights") {
        for (let i = 0; i < FLIGHT_HUBS.length; i++) {
          const a = FLIGHT_HUBS[i];
          const b = FLIGHT_HUBS[(i + 3) % FLIGHT_HUBS.length];
          ctx.beginPath();
          path({ type: "LineString", coordinates: [a, b] });
          ctx.strokeStyle = "rgba(56, 189, 248, 0.5)";
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        for (const hub of FLIGHT_HUBS) {
          const p = proj(hub);
          if (!p) continue;
          ctx.fillStyle = "#38bdf8";
          ctx.beginPath();
          ctx.arc(p[0], p[1], 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Helper to check front hemisphere
      const isVisible = (lon: number, lat: number) => {
        const [rlon, rlat] = rotRef.current;
        const clat = (-rlat * Math.PI) / 180;
        const clon = (-rlon * Math.PI) / 180;
        const plat = (lat * Math.PI) / 180;
        const plon = (lon * Math.PI) / 180;
        const cosD = Math.sin(clat) * Math.sin(plat) + Math.cos(clat) * Math.cos(plat) * Math.cos(plon - clon);
        return cosD > 0;
      };

      // Earthquakes
      if (mode !== "wildfire" && mode !== "flights") {
        for (const q of quakes.slice(0, 120)) {
          if (!isVisible(q.lon, q.lat)) continue;
          const p = proj([q.lon, q.lat]);
          if (!p) continue;
          const r = Math.max(2.2, (q.mag - 1.5) * 1.9);
          const color = q.mag >= 5.5 ? "#ef4444" : q.mag >= 4.5 ? "#f97316" : "#eab308";
          if (mode === "pulse" || q.mag >= 4.8) {
            const wave = ((tick * 0.6 + q.mag * 13) % 28);
            ctx.beginPath();
            ctx.arc(p[0], p[1], r + wave, 0, Math.PI * 2);
            ctx.strokeStyle = color;
            ctx.globalAlpha = Math.max(0, 0.6 - wave / 45);
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          ctx.beginPath();
          ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
          ctx.fillStyle = color;
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.65)";
          ctx.lineWidth = 0.6;
          ctx.stroke();
        }
      }

      // EONET events (fires, volcanoes, storms)
      for (const ev of events.slice(0, 80)) {
        if (mode === "wildfire" && ev.category !== "wildfires") continue;
        if (mode === "flights") continue;
        if (!isVisible(ev.lon, ev.lat)) continue;
        const p = proj([ev.lon, ev.lat]);
        if (!p) continue;
        const col =
          ev.category === "wildfires" ? "#fb923c" : ev.category === "volcanoes" ? "#e879f9" : ev.category === "severeStorms" ? "#38bdf8" : "#22d3ee";
        ctx.beginPath();
        ctx.arc(p[0], p[1], mode === "wildfire" ? 4.2 : 3.2, 0, Math.PI * 2);
        ctx.fillStyle = col;
        ctx.fill();
        if (mode === "wildfire") {
          ctx.beginPath();
          ctx.arc(p[0], p[1], 8 + Math.sin(tick * 0.08) * 2, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(251, 146, 60, 0.25)";
          ctx.fill();
        }
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [quakes, events, mode, autoRotate]);

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (dragRef.current) {
      const dx = e.clientX - dragRef.current.x;
      const dy = e.clientY - dragRef.current.y;
      rotRef.current = [
        dragRef.current.r0[0] + dx * 0.35,
        Math.max(-75, Math.min(75, dragRef.current.r0[1] - dy * 0.35)),
        0,
      ];
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const radius = Math.min(rect.width, rect.height) * 0.44 * zoomRef.current;
    const proj = geoOrthographic().scale(radius).translate([rect.width / 2, rect.height / 2]).rotate(rotRef.current).clipAngle(90);
    for (const q of quakes.slice(0, 80)) {
      const p = proj([q.lon, q.lat]);
      if (p && Math.hypot(p[0] - mx, p[1] - my) < 8) {
        setHover({ x: mx, y: my, text: `M${q.mag} · ${q.place}` });
        return;
      }
    }
    setHover(null);
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSelectPoint || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const radius = Math.min(rect.width, rect.height) * 0.44 * zoomRef.current;
    const proj = geoOrthographic().scale(radius).translate([rect.width / 2, rect.height / 2]).rotate(rotRef.current).clipAngle(90);
    for (const q of quakes.slice(0, 80)) {
      const p = proj([q.lon, q.lat]);
      if (p && Math.hypot(p[0] - mx, p[1] - my) < 10) {
        onSelectPoint({ title: `M${q.mag} Earthquake`, subtitle: q.place, lat: q.lat, lon: q.lon });
        return;
      }
    }
  };

  return (
    <div className="relative w-full select-none" style={{ height }}>
      <canvas
        ref={canvasRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        onMouseDown={(e) => {
          dragRef.current = { x: e.clientX, y: e.clientY, r0: [...rotRef.current] as [number, number, number] };
        }}
        onMouseMove={handleMouseMove}
        onMouseUp={() => { dragRef.current = null; }}
        onMouseLeave={() => { dragRef.current = null; setHover(null); }}
        onClick={handleClick}
        onWheel={(e) => {
          zoomRef.current = Math.max(0.75, Math.min(2.2, zoomRef.current + (e.deltaY < 0 ? 0.08 : -0.08)));
        }}
      />
      {hover && (
        <div
          className="pointer-events-none absolute z-10 rounded-md bg-slate-950/90 px-2.5 py-1 text-[11px] font-mono text-white border border-white/15 shadow-lg max-w-[240px] truncate"
          style={{ left: Math.min(hover.x + 12, 260), top: Math.max(8, hover.y - 28) }}
        >
          {hover.text}
        </div>
      )}
      <div className="pointer-events-none absolute bottom-2 left-3 flex items-center gap-3 text-[10px] font-mono text-slate-400">
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-red-500" /><BusinessText text="M5.5+" /></span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-amber-400" /><BusinessText text="M2.5+" /></span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-orange-400" /><BusinessText text="Fire" /></span>
        <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-sky-400" /><BusinessText text="Storm" /></span>
      </div>
      <div className="pointer-events-none absolute bottom-2 right-3 text-[10px] font-mono text-slate-500"><BusinessText text="Drag to rotate · Scroll to zoom" /></div>
    </div>
  );
}
