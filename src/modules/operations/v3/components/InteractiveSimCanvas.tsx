"use client";
import { BusinessText } from '@/modules/operations/BusinessText';


import { useEffect, useMemo, useRef, useState } from "react";
import type { EonetEvent, QuakeItem } from "@/modules/operations/v3/lib/live-feeds";
import type { SimEngineMode } from "@/modules/operations/v3/lib/simulations-data";
import { EarthGlobe } from "./EarthGlobe";

export function InteractiveSimCanvas({
  mode,
  quakes,
  events,
  kp = 2,
}: {
  mode: SimEngineMode;
  quakes: QuakeItem[];
  events: EonetEvent[];
  kp?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [speed, setSpeed] = useState(1);
  // Rocket params
  const [thrust, setThrust] = useState(18);
  const [angle, setAngle] = useState(72);
  const [drag, setDrag] = useState(0.015);
  // EQ timeline
  const [timePct, setTimePct] = useState(100);
  // Financial crash params
  const [leverage, setLeverage] = useState(4.5);
  const [shock, setShock] = useState(0.35);

  const filteredQuakes = useMemo(() => {
    if (mode !== "eq-timeline") return quakes;
    const count = Math.max(1, Math.round((quakes.length * timePct) / 100));
    return [...quakes].sort((a, b) => a.time - b.time).slice(0, count);
  }, [quakes, mode, timePct]);

  useEffect(() => {
    if (
      mode === "eq-globe" ||
      mode === "seismic-pulse" ||
      mode === "eq-timeline" ||
      mode === "weather-globe" ||
      mode === "wildfire-globe" ||
      mode === "flights"
    ) {
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let t = 0;

    const draw = () => {
      t += 0.016 * speed;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, rect.width);
      const h = Math.max(320, rect.height);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = "#060b16";
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;

      if (mode === "solar-system") {
        // Stars
        for (let i = 0; i < 60; i++) {
          ctx.fillStyle = "rgba(255,255,255,0.45)";
          ctx.fillRect((i * 137) % w, (i * 89) % h, 1.2, 1.2);
        }
        // Sun
        const sg = ctx.createRadialGradient(cx, cy, 4, cx, cy, 34);
        sg.addColorStop(0, "#fef08a");
        sg.addColorStop(0.5, "#f59e0b");
        sg.addColorStop(1, "rgba(245,158,11,0)");
        ctx.fillStyle = sg;
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.fill();

        const planets = [
          { name: "Mercury", r: 42, sz: 3, sp: 4.1, col: "#94a3b8" },
          { name: "Venus", r: 62, sz: 4.5, sp: 1.6, col: "#fcd34d" },
          { name: "Earth", r: 86, sz: 5, sp: 1.0, col: "#38bdf8" },
          { name: "Mars", r: 112, sz: 4, sp: 0.53, col: "#f97316" },
          { name: "Jupiter", r: 148, sz: 9, sp: 0.22, col: "#fdba74" },
          { name: "Saturn", r: 184, sz: 7.5, sp: 0.14, col: "#fde68a" },
          { name: "Uranus", r: 214, sz: 5.5, sp: 0.08, col: "#67e8f9" },
          { name: "Neptune", r: 242, sz: 5.2, sp: 0.05, col: "#60a5fa" },
        ];
        const scale = Math.min(w, h) / 520;
        for (const p of planets) {
          const rad = p.r * scale;
          ctx.beginPath();
          ctx.ellipse(cx, cy, rad, rad * 0.62, 0, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(148,163,184,0.18)";
          ctx.stroke();
          const a = t * p.sp + p.r;
          const px = cx + Math.cos(a) * rad;
          const py = cy + Math.sin(a) * rad * 0.62;
          ctx.beginPath();
          ctx.arc(px, py, p.sz, 0, Math.PI * 2);
          ctx.fillStyle = p.col;
          ctx.fill();
          if (p.name === "Saturn") {
            ctx.beginPath();
            ctx.ellipse(px, py, p.sz * 2.1, p.sz * 0.7, -0.3, 0, Math.PI * 2);
            ctx.strokeStyle = "rgba(253,230,138,0.7)";
            ctx.stroke();
          }
          ctx.fillStyle = "rgba(226,232,240,0.75)";
          ctx.font = "10px monospace";
          ctx.fillText(p.name, px + p.sz + 4, py + 3);
        }
      } else if (mode === "saturn") {
        const tilt = 0.28 + Math.sin(t * 0.4) * 0.06;
        // Back rings
        for (let r = 95; r <= 175; r += 4) {
          if (r > 132 && r < 142) continue; // Cassini division
          ctx.beginPath();
          ctx.ellipse(cx, cy, r, r * tilt, -0.22, Math.PI, Math.PI * 2);
          ctx.strokeStyle = `rgba(253, 230, 138, ${0.15 + ((r % 12) / 40)})`;
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
        // Planet body
        const pg = ctx.createLinearGradient(cx - 60, cy - 60, cx + 60, cy + 60);
        pg.addColorStop(0, "#fef3c7");
        pg.addColorStop(0.5, "#d97706");
        pg.addColorStop(1, "#451a03");
        ctx.beginPath();
        ctx.arc(cx, cy, 66, 0, Math.PI * 2);
        ctx.fillStyle = pg;
        ctx.fill();
        // Front rings
        for (let r = 95; r <= 175; r += 4) {
          if (r > 132 && r < 142) continue;
          ctx.beginPath();
          ctx.ellipse(cx, cy, r, r * tilt, -0.22, 0, Math.PI);
          ctx.strokeStyle = `rgba(253, 230, 138, ${0.22 + ((r % 12) / 35)})`;
          ctx.lineWidth = 2.4;
          ctx.stroke();
        }
        // Orbiting Titan
        const tx = cx + Math.cos(t * 0.8) * 210;
        const ty = cy + Math.sin(t * 0.8) * 58;
        ctx.beginPath();
        ctx.arc(tx, ty, 5, 0, Math.PI * 2);
        ctx.fillStyle = "#fb923c";
        ctx.fill();
        ctx.fillStyle = "#cbd5e1";
        ctx.font = "11px monospace";
        ctx.fillText("Titan", tx + 8, ty + 4);
      } else if (mode === "magnetic-field") {
        // Solar wind particles from left
        const compression = 1 - Math.min(0.35, kp * 0.04);
        for (let i = 0; i < 45; i++) {
          const sx = ((i * 53 + t * (120 + kp * 28)) % (w + 40)) - 20;
          const sy = ((i * 37) % h);
          ctx.fillStyle = "rgba(250, 204, 21, 0.55)";
          ctx.fillRect(sx, sy, 6, 1.4);
        }
        // Dipole field lines
        for (let l = 1; l <= 5; l++) {
          const rxLeft = 42 * l * compression;
          const rxRight = 56 * l * (1.15 + kp * 0.04);
          const ry = 36 * l;
          ctx.strokeStyle = `rgba(56, 189, 248, ${0.65 - l * 0.09})`;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(cx - rxLeft * 0.35, cy, rxLeft, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(cx + rxRight * 0.38, cy, rxRight, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        // Earth
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.fillStyle = "#0284c7";
        ctx.fill();
        ctx.strokeStyle = "#7dd3fc";
        ctx.stroke();
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "12px monospace";
        ctx.fillText(`Solar Wind →   Kp=${kp.toFixed(1)}`, 16, 26);
      } else if (mode === "transparent-earth") {
        const layers = [
          { r: 155, col: "rgba(56,189,248,0.18)", stroke: "#38bdf8", label: "地壳 Crust (0–70 km)" },
          { r: 125, col: "rgba(234,88,12,0.28)", stroke: "#f97316", label: "地幔 Mantle (2,890 km)" },
          { r: 78, col: "rgba(234,179,8,0.42)", stroke: "#facc15", label: "液态外核 Outer Core" },
          { r: 38, col: "rgba(254,249,195,0.88)", stroke: "#fef08a", label: "固态内核 Inner Core" },
        ];
        for (const l of layers) {
          ctx.beginPath();
          ctx.arc(cx, cy, l.r, 0, Math.PI * 2);
          ctx.fillStyle = l.col;
          ctx.fill();
          ctx.strokeStyle = l.stroke;
          ctx.lineWidth = 1.2;
          ctx.stroke();
          ctx.fillStyle = "#e2e8f0";
          ctx.font = "11px monospace";
          ctx.fillText(l.label, cx + l.r * 0.65, cy - l.r * 0.55);
        }
        // Animated seismic ray
        const a = t * 0.9;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * 155, cy + Math.sin(a) * 155);
        ctx.quadraticCurveTo(cx, cy - 30, cx + Math.cos(a + 2.3) * 155, cy + Math.sin(a + 2.3) * 155);
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (mode === "rocket") {
        // Compute ballistic-powered trajectory
        const rad = (angle * Math.PI) / 180;
        let x = 0, y = 0, vx = 0, vy = 0;
        const pts: Array<[number, number]> = [[0, 0]];
        let maxAlt = 0, maxVel = 0;
        for (let step = 0; step < 320; step++) {
          const dt = 0.25;
          const burning = step < 90;
          const ax = (burning ? thrust * Math.cos(rad) : 0) - drag * vx;
          const ay = (burning ? thrust * Math.sin(rad) : 0) - 9.81 - drag * vy;
          vx += ax * dt;
          vy += ay * dt;
          x += vx * dt;
          y += vy * dt;
          if (y < 0) { y = 0; pts.push([x, y]); break; }
          maxAlt = Math.max(maxAlt, y);
          maxVel = Math.max(maxVel, Math.hypot(vx, vy));
          pts.push([x, y]);
        }
        const groundY = h - 42;
        const sx = (w - 80) / Math.max(1200, pts[pts.length - 1][0] * 1.05);
        const sy = (h - 90) / Math.max(800, maxAlt * 1.15);
        ctx.strokeStyle = "rgba(148,163,184,0.35)";
        ctx.beginPath();
        ctx.moveTo(24, groundY);
        ctx.lineTo(w - 24, groundY);
        ctx.stroke();

        ctx.beginPath();
        pts.forEach(([px, py], i) => {
          const gx = 40 + px * sx;
          const gy = groundY - py * sy;
          if (i === 0) ctx.moveTo(gx, gy);
          else ctx.lineTo(gx, gy);
        });
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2.2;
        ctx.stroke();

        const idx = Math.floor((t * 45) % pts.length);
        const [rx, ry] = pts[idx];
        ctx.beginPath();
        ctx.arc(40 + rx * sx, groundY - ry * sy, 5.5, 0, Math.PI * 2);
        ctx.fillStyle = "#f97316";
        ctx.fill();

        ctx.fillStyle = "#e2e8f0";
        ctx.font = "12px monospace";
        ctx.fillText(`远地点 Apogee: ${(maxAlt / 10).toFixed(1)} km   最大速度: ${(maxVel * 3.6).toFixed(0)} km/h   射程: ${(pts[pts.length - 1][0] / 10).toFixed(1)} km`, 20, 28);
      } else if (mode === "financial-crash") {
        // Cascading systemic shock curve
        const nodes = 18;
        const vals: number[] = [100];
        for (let i = 1; i < 60; i++) {
          const prev = vals[i - 1];
          const hit = i === 14 ? prev * shock : 0;
          const contagion = prev < 78 ? (78 - prev) * 0.04 * leverage : 0;
          const recovery = i > 30 ? (100 - prev) * 0.05 : 0;
          vals.push(Math.max(8, Math.min(115, prev - hit - contagion + recovery + Math.sin(i + t) * 1.1)));
        }
        ctx.strokeStyle = "rgba(148,163,184,0.18)";
        for (let g = 0; g <= 4; g++) {
          const gy = 40 + (g * (h - 80)) / 4;
          ctx.beginPath(); ctx.moveTo(40, gy); ctx.lineTo(w - 20, gy); ctx.stroke();
        }
        ctx.beginPath();
        vals.forEach((v, i) => {
          const gx = 40 + (i * (w - 60)) / (vals.length - 1);
          const gy = h - 40 - ((v / 120) * (h - 80));
          if (i === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
        });
        ctx.strokeStyle = Math.min(...vals) < 40 ? "#ef4444" : "#f59e0b";
        ctx.lineWidth = 2.4;
        ctx.stroke();
        const failed = Math.min(nodes, Math.round(((100 - Math.min(...vals)) / 100) * nodes));
        ctx.fillStyle = "#e2e8f0";
        ctx.font = "12px monospace";
        ctx.fillText(`市场指数最低: ${Math.min(...vals).toFixed(1)}   级联违约机构: ${failed}/${nodes}   杠杆: ${leverage}x   巨灾冲击: ${Math.round(shock * 100)}%`, 20, 26);
      }

      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [mode, speed, thrust, angle, drag, kp, leverage, shock]);

  if (mode === "eq-globe" || mode === "seismic-pulse" || mode === "eq-timeline" || mode === "weather-globe" || mode === "wildfire-globe" || mode === "flights") {
    const gMode =
      mode === "seismic-pulse" ? "pulse" :
      mode === "wildfire-globe" ? "wildfire" :
      mode === "weather-globe" ? "weather" :
      mode === "flights" ? "flights" : "default";
    return (
      <div className="space-y-3">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[#060b16] overflow-hidden">
          <EarthGlobe quakes={filteredQuakes} events={events} mode={gMode} height={420} />
        </div>
        {mode === "eq-timeline" && (
          <div className="flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3 py-2 text-xs">
            <span className="font-mono text-[var(--text-muted)] whitespace-nowrap"><BusinessText text="时间轴回放" /></span>
            <input type="range" min={5} max={100} value={timePct} onChange={(e) => setTimePct(+e.target.value)} className="flex-1 accent-sky-500" />
            <span className="font-mono tabular-nums">{filteredQuakes.length}/{quakes.length}<BusinessText text="events" /></span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="rounded-xl border border-[var(--border-subtle)] bg-[#060b16] overflow-hidden h-[420px]">
        <canvas ref={canvasRef} className="h-full w-full block" />
      </div>
      <div className="flex flex-wrap items-center gap-4 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3.5 py-2.5 text-xs">
        <label className="flex items-center gap-2">
          <span className="text-[var(--text-muted)]"><BusinessText text="倍速" /></span>
          <input type="range" min={0.2} max={3} step={0.1} value={speed} onChange={(e) => setSpeed(+e.target.value)} className="w-24 accent-sky-500" />
          <span className="font-mono">{speed.toFixed(1)}x</span>
        </label>
        {mode === "rocket" && (
          <>
            <label className="flex items-center gap-2">
              <span className="text-[var(--text-muted)]"><BusinessText text="推力" /></span>
              <input type="range" min={11} max={32} step={0.5} value={thrust} onChange={(e) => setThrust(+e.target.value)} className="w-24 accent-orange-500" />
              <span className="font-mono">{thrust}<BusinessText text="m/s²" /></span>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-[var(--text-muted)]"><BusinessText text="倾角" /></span>
              <input type="range" min={25} max={88} value={angle} onChange={(e) => setAngle(+e.target.value)} className="w-24 accent-sky-500" />
              <span className="font-mono">{angle}°</span>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-[var(--text-muted)]"><BusinessText text="阻力" /></span>
              <input type="range" min={0.002} max={0.05} step={0.002} value={drag} onChange={(e) => setDrag(+e.target.value)} className="w-24 accent-sky-500" />
              <span className="font-mono">{drag.toFixed(3)}</span>
            </label>
          </>
        )}
        {mode === "financial-crash" && (
          <>
            <label className="flex items-center gap-2">
              <span className="text-[var(--text-muted)]"><BusinessText text="杠杆率" /></span>
              <input type="range" min={1} max={10} step={0.5} value={leverage} onChange={(e) => setLeverage(+e.target.value)} className="w-24 accent-rose-500" />
              <span className="font-mono">{leverage}x</span>
            </label>
            <label className="flex items-center gap-2">
              <span className="text-[var(--text-muted)]"><BusinessText text="巨灾冲击" /></span>
              <input type="range" min={0.1} max={0.65} step={0.05} value={shock} onChange={(e) => setShock(+e.target.value)} className="w-24 accent-amber-500" />
              <span className="font-mono">{Math.round(shock * 100)}%</span>
            </label>
          </>
        )}
      </div>
    </div>
  );
}
