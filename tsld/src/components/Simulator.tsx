import { useCallback, useEffect, useRef, useState } from "react";
import {
  Play, Pause, RotateCcw, Wind, Activity, Gauge, Timer, Layers,
  FlaskConical, Zap, SlidersHorizontal, Eye, Sparkles,
} from "lucide-react";
import { TSLDSolver, Diagnostics, TSLDParams } from "../lib/lbm";
import { fitSlope } from "../lib/fft";

type VizMode = "vorticity" | "speed" | "pressure" | "streamlines";

const VIZ_LABELS: Record<VizMode, string> = {
  vorticity: "涡量场 ω",
  speed: "流速场 |u|",
  pressure: "压力场 p",
  streamlines: "流线粒子",
};

const PRESETS: { name: string; desc: string; p: Partial<TSLDParams> }[] = [
  { name: "均匀各向同性湍流", desc: "经典 HIT 基准", p: { re: 500, forceAmp: 0.02, kMin: 2, kMax: 4, kick: 0.15 } },
  { name: "窄带谱格注入", desc: "纯净级串实验", p: { re: 800, forceAmp: 0.024, kMin: 2, kMax: 3, kick: 0.08 } },
  { name: "高黏性衰减", desc: "观察能量衰减", p: { re: 130, forceAmp: 0.01, kMin: 2, kMax: 6, kick: 0.3 } },
  { name: "低黏性湍流", desc: "强级串、高锁相", p: { re: 1100, forceAmp: 0.02, kMin: 2, kMax: 5, kick: 0.12 } },
];

function makeLUT(stops: [number, [number, number, number]][]): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let a = stops[0];
    let b = stops[stops.length - 1];
    for (let s = 0; s < stops.length - 1; s++) {
      if (t >= stops[s][0] && t <= stops[s + 1][0]) { a = stops[s]; b = stops[s + 1]; break; }
    }
    const f = (t - a[0]) / Math.max(1e-6, b[0] - a[0]);
    lut[i * 4] = a[1][0] + (b[1][0] - a[1][0]) * f;
    lut[i * 4 + 1] = a[1][1] + (b[1][1] - a[1][1]) * f;
    lut[i * 4 + 2] = a[1][2] + (b[1][2] - a[1][2]) * f;
    lut[i * 4 + 3] = 255;
  }
  return lut;
}

const DIVERGING = makeLUT([
  [0, [30, 58, 138]], [0.22, [37, 99, 235]], [0.42, [56, 189, 248]],
  [0.5, [226, 232, 240]], [0.58, [251, 191, 36]], [0.78, [249, 115, 22]], [1, [220, 38, 38]],
]);
const SEQUENTIAL = makeLUT([
  [0, [68, 1, 84]], [0.2, [72, 39, 119]], [0.4, [63, 71, 136]], [0.55, [49, 104, 142]],
  [0.7, [38, 130, 142]], [0.82, [31, 158, 137]], [0.92, [184, 222, 43]], [1, [253, 231, 37]],
]);

function Slider({
  label, value, display, min, max, step, onChange, accent = "text-cyan-300",
}: {
  label: string; value: number; display: string; min: number; max: number; step: number;
  onChange: (v: number) => void; accent?: string;
}) {
  return (
    <label className="block">
      <div className="mb-1.5 flex items-baseline justify-between">
        <span className="text-xs tracking-wider text-slate-400">{label}</span>
        <span className={`font-mono text-xs font-medium ${accent}`}>{display}</span>
      </div>
      <input
        type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full"
      />
    </label>
  );
}

interface Stats extends Diagnostics {
  phaseLock: number;
  slope: number | null;
  ks: number[];
  E: number[];
}

export default function Simulator() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const solverRef = useRef<TSLDSolver | null>(null);
  const offRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<{ x: number; y: number; life: number }[]>([]);
  const runningRef = useRef(true);
  const modeRef = useRef<VizMode>("vorticity");
  const substepsRef = useRef(2);
  const gridRef = useRef(160);

  const [running, setRunning] = useState(true);
  const [mode, setMode] = useState<VizMode>("vorticity");
  const [grid, setGrid] = useState(160);
  const [substeps, setSubsteps] = useState(2);
  const [params, setParams] = useState<Partial<TSLDParams>>({
    re: 500, forceAmp: 0.02, kMin: 2, kMax: 4, kick: 0.15, uTarget: 0.055,
  });
  const [stats, setStats] = useState<Stats | null>(null);
  const [fps, setFps] = useState(0);

  // keep refs in sync
  useEffect(() => { runningRef.current = running; }, [running]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { substepsRef.current = substeps; }, [substeps]);
  useEffect(() => { gridRef.current = grid; }, [grid]);

  // (re)create solver when grid changes
  useEffect(() => {
    const s = new TSLDSolver(grid, params);
    solverRef.current = s;
    const off = document.createElement("canvas");
    off.width = grid;
    off.height = grid;
    offRef.current = off;
    particlesRef.current = Array.from({ length: 380 }, () => ({
      x: Math.random() * grid, y: Math.random() * grid, life: Math.random() * 120,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid]);

  const renderField = useCallback((solver: TSLDSolver, m: VizMode) => {
    const canvas = canvasRef.current;
    const off = offRef.current;
    if (!canvas || !off) return;
    const ctx = canvas.getContext("2d");
    const offCtx = off.getContext("2d");
    if (!ctx || !offCtx) return;
    const kind = m === "streamlines" ? "speed" : m;
    const field = solver.fieldFor(kind as "vorticity" | "speed" | "pressure");
    const lut = m === "speed" ? SEQUENTIAL : DIVERGING;
    const img = offCtx.createImageData(solver.N, solver.N);
    const data = img.data;
    for (let i = 0; i < field.length; i++) {
      const v = field[i];
      const idx = m === "speed" ? Math.max(0, Math.min(255, Math.round(v * 255))) : Math.max(0, Math.min(255, Math.round(((v + 1) / 2) * 255)));
      const o = i * 4;
      data[o] = lut[idx * 4];
      data[o + 1] = lut[idx * 4 + 1];
      data[o + 2] = lut[idx * 4 + 2];
      data[o + 3] = 255;
    }
    offCtx.putImageData(img, 0, 0);
    ctx.drawImage(off, 0, 0);
  }, []);

  const renderStreamlines = useCallback((solver: TSLDSolver) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const N = solver.N;
    const { ux, uy } = solver.velocity();
    const sample = (arr: Float32Array, x: number, y: number) => {
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = x - x0;
      const fy = y - y0;
      const xa = ((x0 % N) + N) % N;
      const xb = (xa + 1) % N;
      const ya = ((y0 % N) + N) % N;
      const yb = (ya + 1) % N;
      return (
        arr[ya * N + xa] * (1 - fx) * (1 - fy) +
        arr[ya * N + xb] * fx * (1 - fy) +
        arr[yb * N + xa] * (1 - fx) * fy +
        arr[yb * N + xb] * fx * fy
      );
    };
    ctx.fillStyle = "rgba(5, 8, 12, 0.055)";
    ctx.fillRect(0, 0, N, N);
    ctx.lineWidth = 1;
    for (const p of particlesRef.current) {
      const vx = sample(ux, p.x, p.y);
      const vy = sample(uy, p.x, p.y);
      const speed = Math.hypot(vx, vy);
      const nx = p.x + vx * 42;
      const ny = p.y + vy * 42;
      const light = Math.min(90, 45 + speed * 900);
      ctx.strokeStyle = `hsla(${185 + speed * 300}, 90%, ${light}%, 0.85)`;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      p.x = nx;
      p.y = ny;
      p.life += 1;
      if (p.life > 130 || p.x < -10 || p.x > N + 10 || p.y < -10 || p.y > N + 10) {
        p.x = Math.random() * N;
        p.y = Math.random() * N;
        p.life = 0;
      }
    }
  }, []);

  // main loop
  useEffect(() => {
    let raf = 0;
    let lastFpsT = performance.now();
    let frames = 0;
    const loop = () => {
      const solver = solverRef.current;
      if (solver && runningRef.current) {
        for (let i = 0; i < substepsRef.current; i++) solver.step();
        if (modeRef.current === "streamlines") renderStreamlines(solver);
        else renderField(solver, modeRef.current);
      }
      frames += 1;
      const now = performance.now();
      if (now - lastFpsT > 600) {
        setFps(Math.round((frames * 1000) / (now - lastFpsT)));
        frames = 0;
        lastFpsT = now;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [renderField, renderStreamlines]);

  // stats polling
  useEffect(() => {
    const id = setInterval(() => {
      const solver = solverRef.current;
      if (!solver) return;
      const d = solver.diagnostics();
      const spec = solver.spectrum();
      const slope = fitSlope(spec.ks, spec.E, 7, 20); // unforced enstrophy-cascade tail
      setStats({ ...d, phaseLock: spec.phaseLock, slope, ks: spec.ks, E: spec.E });
    }, 300);
    return () => clearInterval(id);
  }, []);

  const applyParams = (patch: Partial<TSLDParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
    solverRef.current?.setParams(patch);
  };

  const applyPreset = (p: Partial<TSLDParams>) => {
    applyParams(p);
  };

  const reset = () => {
    solverRef.current?.reset();
    particlesRef.current = Array.from({ length: 380 }, () => ({
      x: Math.random() * gridRef.current,
      y: Math.random() * gridRef.current,
      life: Math.random() * 120,
    }));
  };

  const fmt = (v: number, digits = 4) =>
    v === 0 ? "0" : Math.abs(v) < 0.001 || Math.abs(v) > 100 ? v.toExponential(2) : v.toFixed(digits);

  const statCards: { label: string; value: string; icon: typeof Activity; accent?: string }[] = stats
    ? [
        { label: "湍动能 E", value: fmt(stats.energy), icon: Zap },
        { label: "能量耗散率 ε", value: fmt(stats.dissipation), icon: Activity },
        { label: "涡量平方 ⟨ω²⟩", value: fmt(2 * stats.enstrophy), icon: Wind },
        { label: "RMS 速度 u′", value: fmt(stats.urms), icon: Gauge },
        { label: "实测雷诺数 Re", value: Math.round(stats.reMeasured).toLocaleString(), icon: Gauge },
        { label: "Kolmogorov 尺度 η", value: stats.kolmogorovScale < 10 ? fmt(stats.kolmogorovScale, 2) : "—", icon: Layers },
        { label: "Taylor 微尺度 λ", value: stats.taylorScale < 50 ? fmt(stats.taylorScale, 2) : "—", icon: Timer },
        { label: "模拟步数", value: stats.step.toLocaleString(), icon: Timer },
      ]
    : [];

  // spectrum chart geometry
  const chartW = 560;
  const chartH = 260;
  const padL = 56, padR = 16, padT = 18, padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  let specPoints = "";
  let refPoints = "";
  let xTicks: { x: number; label: string }[] = [];
  let yTicks: { y: number; label: string }[] = [];
  if (stats && stats.ks.length > 2) {
    const finite = stats.ks
      .map((k, i) => ({ k, e: stats.E[i] }))
      .filter((p) => p.e > 0 && p.k >= 1 && p.k <= 32);
    if (finite.length > 3) {
      const kMin = 1, kMax = 32;
      const eMax = Math.max(...finite.map((p) => p.e)) * 1.2;
      const eMin = Math.min(...finite.map((p) => p.e)) / 1.2;
      const X = (k: number) => padL + ((Math.log10(k) - Math.log10(kMin)) / (Math.log10(kMax) - Math.log10(kMin))) * plotW;
      const Y = (e: number) => padT + ((Math.log10(eMax) - Math.log10(e)) / (Math.log10(eMax) - Math.log10(eMin))) * plotH;
      specPoints = finite.map((p, i) => `${i === 0 ? "M" : "L"}${X(p.k).toFixed(1)},${Y(p.e).toFixed(1)}`).join(" ");
      const e0 = finite[0].e;
      const k0 = finite[0].k;
      refPoints = `M${X(k0).toFixed(1)},${Y(e0).toFixed(1)} L${X(kMax).toFixed(1)},${Y(e0 * Math.pow(kMax / k0, -3)).toFixed(1)}`;
      xTicks = [1, 2, 4, 8, 16, 32].map((k) => ({ x: X(k), label: String(k) }));
      const decades = Math.ceil(Math.log10(eMax / eMin));
      for (let d = 0; d <= decades; d++) {
        const e = eMin * Math.pow(10, d);
        if (e < eMin || e > eMax) continue;
        yTicks.push({ y: Y(e), label: e.toExponential(0) });
      }
    }
  }

  return (
    <section id="lab" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="mb-10 max-w-3xl">
        <p className="font-mono text-xs tracking-[0.25em] text-cyan-400">03 · LIVE LABORATORY</p>
        <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
          模拟实验室：亲手检验这套数学
        </h2>
        <p className="mt-4 leading-relaxed text-slate-400">
          下方求解器实时运行 TSLD 的 D2Q9 格子玻尔兹曼实现：谱格强迫注入能量，
          三波相互作用驱动级串，锁相诊断实时计算。改变雷诺数与强迫参数，观察能量谱是否锁定在
          <span className="font-mono text-cyan-300"> k^(-5/3)</span> 律上。
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* left: canvas + controls */}
        <div className="lg:col-span-3">
          <div className="panel overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
              <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
                <Eye className="h-4 w-4 text-cyan-400" />
                {VIZ_LABELS[mode]}
                <span className="font-mono text-xs text-slate-500">· {grid}×{grid} 格点 · {fps} FPS</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setRunning((r) => !r)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition ${
                    running ? "bg-amber-500 text-slate-950 hover:bg-amber-400" : "bg-cyan-500 text-slate-950 hover:bg-cyan-400"
                  }`}
                >
                  {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {running ? "暂停" : "运行"}
                </button>
                <button
                  onClick={reset}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-600 px-3 py-1.5 text-sm text-slate-200 transition hover:border-cyan-500 hover:text-cyan-300"
                >
                  <RotateCcw className="h-4 w-4" /> 重置
                </button>
              </div>
            </div>
            <div className="bg-black p-0">
              <canvas
                ref={canvasRef}
                width={grid}
                height={grid}
                className="pixelated aspect-square w-full"
              />
            </div>
            <div className="flex flex-wrap gap-2 border-t border-slate-800 px-4 py-3">
              {(Object.keys(VIZ_LABELS) as VizMode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`rounded-md px-3 py-1.5 text-sm transition ${
                    mode === m
                      ? "bg-cyan-500 font-medium text-slate-950"
                      : "border border-slate-700 text-slate-300 hover:border-cyan-500 hover:text-cyan-300"
                  }`}
                >
                  {VIZ_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          <div className="panel mt-6 rounded-2xl p-5">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-100">
              <SlidersHorizontal className="h-4 w-4 text-cyan-400" />
              谱格参数
            </div>
            <div className="grid gap-x-6 gap-y-5 sm:grid-cols-2">
              <Slider
                label="标称雷诺数 Re"
                value={params.re ?? 500}
                display={String(params.re ?? 500)}
                min={80} max={1200} step={10}
                onChange={(v) => applyParams({ re: v })}
              />
              <Slider
                label="谱格强迫强度 A"
                value={params.forceAmp ?? 0.02}
                display={(params.forceAmp ?? 0.02).toFixed(3)}
                min={0.004} max={0.04} step={0.001}
                onChange={(v) => applyParams({ forceAmp: v })}
              />
              <Slider
                label="强迫波数下界 k₁"
                value={params.kMin ?? 2}
                display={String(params.kMin ?? 2)}
                min={1} max={4} step={1}
                onChange={(v) => applyParams({ kMin: Math.min(v, (params.kMax ?? 4) - 1) })}
              />
              <Slider
                label="强迫波数上界 k₂"
                value={params.kMax ?? 4}
                display={String(params.kMax ?? 4)}
                min={3} max={8} step={1}
                onChange={(v) => applyParams({ kMax: Math.max(v, (params.kMin ?? 2) + 1) })}
              />
              <Slider
                label="涡旋踢动（小尺度种子）"
                value={params.kick ?? 0.5}
                display={(params.kick ?? 0.5).toFixed(2)}
                min={0} max={1} step={0.05}
                onChange={(v) => applyParams({ kick: v })}
                accent="text-amber-300"
              />
              <Slider
                label="每帧推进步数"
                value={substeps}
                display={`${substeps} 步/帧`}
                min={1} max={4} step={1}
                onChange={setSubsteps}
                accent="text-amber-300"
              />
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs tracking-wider text-slate-400">网格分辨率：</span>
              {[128, 160, 192, 256].map((g) => (
                <button
                  key={g}
                  onClick={() => setGrid(g)}
                  className={`rounded-md px-3 py-1.5 text-sm font-mono transition ${
                    grid === g ? "bg-cyan-500 font-semibold text-slate-950" : "border border-slate-700 text-slate-300 hover:border-cyan-500 hover:text-cyan-300"
                  }`}
                >
                  {g}²
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* right: presets + diagnostics + spectrum */}
        <div className="space-y-6 lg:col-span-2">
          <div className="panel rounded-2xl p-5">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-100">
              <FlaskConical className="h-4 w-4 text-amber-400" />
              预设工况
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  onClick={() => applyPreset(p.p)}
                  className="rounded-lg border border-slate-700 px-3 py-2.5 text-left transition hover:border-cyan-500 hover:bg-cyan-950/30"
                >
                  <span className="block text-sm font-medium text-slate-100">{p.name}</span>
                  <span className="block text-xs text-slate-500">{p.desc}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="panel rounded-2xl p-5">
            <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Activity className="h-4 w-4 text-cyan-400" />
              实时诊断（TSLD 观测量）
            </div>
            <div className="grid grid-cols-2 gap-3">
              {statCards.map((c) => (
                <div key={c.label} className="rounded-lg border border-slate-800 bg-slate-900/40 px-3 py-2.5">
                  <p className="text-[11px] tracking-wider text-slate-500">{c.label}</p>
                  <p className="mt-1 font-mono text-base font-semibold text-slate-100">{c.value}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/30 px-3 py-3">
                <p className="text-[11px] tracking-wider text-cyan-300">相位锁相指数 L</p>
                <p className="mt-1 font-mono text-xl font-bold text-cyan-200">
                  {stats ? stats.phaseLock.toFixed(3) : "—"}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-cyan-400 transition-all duration-500"
                    style={{ width: `${(stats?.phaseLock ?? 0) * 100}%` }}
                  />
                </div>
              </div>
              <div className="rounded-lg border border-amber-500/30 bg-amber-950/30 px-3 py-3">
                <p className="text-[11px] tracking-wider text-amber-300">谱斜率（拟合 k∈[7,20]）</p>
                <p className="mt-1 font-mono text-xl font-bold text-amber-200">
                  {stats?.slope ? stats.slope.toFixed(3) : "—"}
                </p>
                <p className="mt-1 text-[11px] text-amber-200/70">Kraichnan 理论值 −3.0（二维 Enstrophy 级串）</p>
              </div>
            </div>
          </div>

          <div className="panel rounded-2xl p-5">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Sparkles className="h-4 w-4 text-amber-400" />
                能量谱 E(k)
              </div>
              <span className="font-mono text-[11px] text-slate-500">log–log · 64² FFT</span>
            </div>
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full">
              {xTicks.map((t) => (
                <g key={t.label}>
                  <line x1={t.x} y1={padT} x2={t.x} y2={padT + plotH} stroke="#16222f" strokeDasharray="3 4" />
                  <text x={t.x} y={padT + plotH + 18} textAnchor="middle" fill="#64748b" fontSize="11" fontFamily="monospace">
                    {t.label}
                  </text>
                </g>
              ))}
              {yTicks.map((t, i) => (
                <g key={i}>
                  <line x1={padL} y1={t.y} x2={padL + plotW} y2={t.y} stroke="#16222f" />
                  <text x={padL - 8} y={t.y + 4} textAnchor="end" fill="#64748b" fontSize="10" fontFamily="monospace">
                    {t.label}
                  </text>
                </g>
              ))}
              {specPoints && (
                <path d={specPoints} fill="none" stroke="#22d3ee" strokeWidth="2" strokeLinejoin="round" />
              )}
              {refPoints && (
                <path d={refPoints} fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeDasharray="6 4" />
              )}
              <text x={padL + plotW / 2} y={chartH - 2} textAnchor="middle" fill="#94a3b8" fontSize="12">波数 k</text>
              <text x={14} y={padT + plotH / 2} textAnchor="middle" fill="#94a3b8" fontSize="12" transform={`rotate(-90 14 ${padT + plotH / 2})`}>
                E(k)
              </text>
              <text x={padL + 8} y={padT + 14} fill="#22d3ee" fontSize="11" fontFamily="monospace">实测谱</text>
              <text x={padL + 8} y={padT + 30} fill="#fbbf24" fontSize="11" fontFamily="monospace">−5/3 参考</text>
            </svg>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              强迫带注入能量（大波数低端），三波转移核驱动级串；惯性区间谱线应平行于
              <span className="font-mono text-amber-300"> −5/3</span> 参考线，耗散端陡降。
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
