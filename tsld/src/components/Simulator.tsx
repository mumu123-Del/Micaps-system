import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  Play, Pause, RotateCcw, Wind, Activity, Gauge, Timer, Layers, FlaskConical,
  Zap, SlidersHorizontal, Eye, Sparkles, Scale, Info,
} from "lucide-react";
import { TSLDSolver, TAU_MIN, cascadeRange } from "../lib/lbm";
import type { Diagnostics, TSLDParams } from "../lib/lbm";
import { fitSlope } from "../lib/fft";

type VizMode = "vorticity" | "speed" | "pressure" | "streamlines";
type FieldMode = Exclude<VizMode, "streamlines">;

const VIZ_LABELS: Record<VizMode, string> = {
  vorticity: "涡量场 ω",
  speed: "流速场 |u|",
  pressure: "压力扰动 p′",
  streamlines: "流线粒子",
};

const GRIDS = [128, 192, 256];

const DEFAULT_PARAMS: TSLDParams = { re: 500, forceAmp: 0.02, kMin: 2, kMax: 4, kick: 0, uTarget: 0.055 };

const PRESETS: { name: string; desc: string; p: Partial<TSLDParams> }[] = [
  { name: "二维强迫湍流", desc: "基准 · 强迫带 k=2–4", p: { re: 500, forceAmp: 0.02, kMin: 2, kMax: 4, kick: 0 } },
  { name: "窄带谱格注入", desc: "强迫带 k=2–3", p: { re: 800, forceAmp: 0.024, kMin: 2, kMax: 3, kick: 0 } },
  { name: "高黏性", desc: "τ 增大 · 耗散更强", p: { re: 120, forceAmp: 0.02, kMin: 2, kMax: 4, kick: 0 } },
  { name: "白噪声对照", desc: "谱尾被数值噪声抬平", p: { re: 500, forceAmp: 0.02, kMin: 2, kMax: 4, kick: 0.3 } },
];

function makeLUT(stops: [number, [number, number, number]][]): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 4);
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let a = stops[0];
    let b = stops[stops.length - 1];
    for (let s = 0; s < stops.length - 1; s++) {
      if (t >= stops[s][0] && t <= stops[s + 1][0]) {
        a = stops[s];
        b = stops[s + 1];
        break;
      }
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

function seedParticles(n: number) {
  return Array.from({ length: 380 }, () => ({
    x: Math.random() * n,
    y: Math.random() * n,
    life: Math.random() * 120,
  }));
}

function Slider({
  label, value, display, min, max, step, onChange, accent = "text-cyan-300", hint,
}: {
  label: string; value: number; display: string; min: number; max: number; step: number;
  onChange: (v: number) => void; accent?: string; hint?: ReactNode;
}) {
  return (
    <div>
      <label className="block">
        <div className="mb-1.5 flex items-baseline justify-between gap-2">
          <span className="text-xs tracking-wider text-slate-400">{label}</span>
          <span className={`font-mono text-xs font-medium ${accent}`}>{display}</span>
        </div>
        <input
          type="range" min={min} max={max} step={step} value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full"
        />
      </label>
      {hint && <div className="mt-1.5 text-[11px] leading-relaxed text-slate-500">{hint}</div>}
    </div>
  );
}

interface Stats extends Diagnostics {
  phaseLock: number;
  slope: number | null;
  fitLo: number;
  fitHi: number;
  ks: number[];
  E: number[];
  specRes: number;
}

export default function Simulator() {
  const sectionRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const solverRef = useRef<TSLDSolver | null>(null);
  const offRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<{ x: number; y: number; life: number }[]>([]);
  const emaRef = useRef<number[] | null>(null);
  const runningRef = useRef(true);
  const visibleRef = useRef(true);
  const modeRef = useRef<VizMode>("vorticity");
  const substepsRef = useRef(3);
  const paramsRef = useRef<TSLDParams>(DEFAULT_PARAMS);

  const [running, setRunning] = useState(true);
  const [mode, setMode] = useState<VizMode>("vorticity");
  const [grid, setGrid] = useState(128);
  const [substeps, setSubsteps] = useState(3);
  const [params, setParams] = useState<TSLDParams>(DEFAULT_PARAMS);
  const [stats, setStats] = useState<Stats | null>(null);
  const [fps, setFps] = useState(0);

  useEffect(() => { runningRef.current = running; }, [running]);
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { substepsRef.current = substeps; }, [substeps]);

  // pause the solver while the lab is off-screen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => {
      visibleRef.current = entry.isIntersecting;
    }, { rootMargin: "200px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // (re)create the solver whenever the grid changes
  useEffect(() => {
    solverRef.current = new TSLDSolver(grid, paramsRef.current);
    const off = document.createElement("canvas");
    off.width = grid;
    off.height = grid;
    offRef.current = off;
    particlesRef.current = seedParticles(grid);
    emaRef.current = null;
  }, [grid]);

  const renderField = useCallback((solver: TSLDSolver, m: FieldMode) => {
    const canvas = canvasRef.current;
    const off = offRef.current;
    if (!canvas || !off || off.width !== solver.N) return;
    const ctx = canvas.getContext("2d");
    const offCtx = off.getContext("2d");
    if (!ctx || !offCtx) return;
    const field = solver.fieldFor(m);
    const lut = m === "speed" ? SEQUENTIAL : DIVERGING;
    const img = offCtx.createImageData(solver.N, solver.N);
    const data = img.data;
    for (let i = 0; i < field.length; i++) {
      const v = field[i];
      const li = m === "speed"
        ? Math.max(0, Math.min(255, Math.round(v * 255)))
        : Math.max(0, Math.min(255, Math.round((v + 1) * 127.5)));
      const o = i * 4;
      data[o] = lut[li * 4];
      data[o + 1] = lut[li * 4 + 1];
      data[o + 2] = lut[li * 4 + 2];
      data[o + 3] = 255;
    }
    offCtx.putImageData(img, 0, 0);
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  }, []);

  const renderStreamlines = useCallback((solver: TSLDSolver) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const N = solver.N;
    const { ux, uy } = solver.velocity();
    const sample = (arr: Float64Array, x: number, y: number) => {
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
    ctx.fillStyle = "rgba(5, 8, 12, 0.06)";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.lineWidth = 1;
    const sc = canvas.width / N;
    for (const p of particlesRef.current) {
      const vx = sample(ux, p.x, p.y);
      const vy = sample(uy, p.x, p.y);
      const speed = Math.sqrt(vx * vx + vy * vy);
      const nx = p.x + vx * 70;
      const ny = p.y + vy * 70;
      const light = Math.min(85, 40 + speed * 500);
      ctx.strokeStyle = `hsla(${185 + speed * 400}, 90%, ${light}%, 0.85)`;
      ctx.beginPath();
      ctx.moveTo(p.x * sc, p.y * sc);
      ctx.lineTo(nx * sc, ny * sc);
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

  // main animation loop
  useEffect(() => {
    let raf = 0;
    let lastFpsT = performance.now();
    let frames = 0;
    const loop = () => {
      const solver = solverRef.current;
      if (solver && runningRef.current && visibleRef.current) {
        for (let i = 0; i < substepsRef.current; i++) solver.step();
        const m = modeRef.current;
        if (m === "streamlines") renderStreamlines(solver);
        else renderField(solver, m);
        frames += 1;
      }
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

  // diagnostics + spectrum polling (EMA-smoothed spectrum)
  useEffect(() => {
    const id = setInterval(() => {
      const solver = solverRef.current;
      if (!solver || !visibleRef.current) return;
      const d = solver.diagnostics();
      const spec = solver.spectrum();
      const prev = emaRef.current;
      const E = prev && prev.length === spec.E.length
        ? spec.E.map((e, i) => 0.8 * prev[i] + 0.2 * e)
        : spec.E.slice();
      emaRef.current = E;
      const M = solver.spectrumResolution();
      const [fitLo, fitHi] = cascadeRange(solver.getParams().kMax, solver.N, M);
      const slope = fitSlope(spec.ks, E, fitLo, fitHi);
      setStats({ ...d, phaseLock: spec.phaseLock, slope, fitLo, fitHi, ks: spec.ks, E, specRes: M });
    }, 300);
    return () => clearInterval(id);
  }, []);

  const applyParams = (patch: Partial<TSLDParams>) => {
    const next = { ...paramsRef.current, ...patch };
    paramsRef.current = next;
    setParams(next);
    solverRef.current?.setParams(patch);
  };

  const reset = () => {
    solverRef.current?.reset();
    particlesRef.current = seedParticles(solverRef.current?.N ?? grid);
    emaRef.current = null;
  };

  const fmt = (v: number, digits = 4) =>
    !Number.isFinite(v) ? "—" :
    v === 0 ? "0" :
    Math.abs(v) < 0.001 || Math.abs(v) >= 1000 ? v.toExponential(2) : v.toFixed(digits);

  const statCards: { label: string; value: string; icon: typeof Activity }[] = stats
    ? [
        { label: "湍动能 E", value: fmt(stats.energy), icon: Zap },
        { label: "能量耗散率 ε", value: fmt(stats.dissipation), icon: Activity },
        { label: "涡量平方 ⟨ω²⟩", value: fmt(2 * stats.enstrophy), icon: Wind },
        { label: "RMS 速度 u′", value: `${fmt(stats.urms)}`, icon: Gauge },
        { label: "实测雷诺数 Re", value: Math.round(stats.reMeasured).toLocaleString(), icon: Gauge },
        { label: "Kolmogorov 尺度 η（格点）", value: fmt(stats.kolmogorovScale, 2), icon: Layers },
        { label: "Taylor 微尺度 λ（格点）", value: fmt(stats.taylorScale, 2), icon: Timer },
        { label: "全域质量漂移 |ΔM|/M", value: stats.massDrift > 0 ? stats.massDrift.toExponential(1) : "0", icon: Scale },
      ]
    : [];

  // ---- spectrum chart geometry ----
  const chartW = 560;
  const chartH = 260;
  const padL = 56;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;
  let specPath = "";
  let refPath = "";
  const xTicks: { x: number; label: string }[] = [];
  const yTicks: { y: number; label: string }[] = [];
  let bandRect: { x: number; w: number } | null = null;
  let fitRect: { x: number; w: number } | null = null;
  if (stats && stats.ks.length > 3) {
    const kTop = Math.min(64, stats.specRes / 2);
    const pts = stats.ks
      .map((k, i) => ({ k, e: stats.E[i] }))
      .filter((p) => p.e > 0 && p.k >= 1 && p.k <= kTop);
    if (pts.length > 3) {
      const kRef = Math.sqrt(stats.fitLo * stats.fitHi);
      const anchor = pts.reduce(
        (best, p) => (Math.abs(Math.log(p.k / kRef)) < Math.abs(Math.log(best.k / kRef)) ? p : best),
        pts[0],
      );
      const r0 = Math.max(1, stats.fitLo * 0.8);
      const r1 = Math.min(kTop, stats.fitHi * 1.5);
      const refE = (k: number) => anchor.e * Math.pow(k / anchor.k, -3);
      const allE = [...pts.map((p) => p.e), refE(r0), refE(r1)];
      const ly1 = Math.log10(Math.max(...allE) * 1.5);
      const ly0 = Math.log10(Math.min(...allE) / 1.5);
      const lx1 = Math.log10(kTop);
      const X = (k: number) => padL + (Math.log10(k) / lx1) * plotW;
      const Y = (e: number) => padT + ((ly1 - Math.log10(e)) / (ly1 - ly0)) * plotH;
      specPath = pts.map((p, i) => `${i ? "L" : "M"}${X(p.k).toFixed(1)},${Y(p.e).toFixed(1)}`).join(" ");
      refPath = `M${X(r0).toFixed(1)},${Y(refE(r0)).toFixed(1)} L${X(r1).toFixed(1)},${Y(refE(r1)).toFixed(1)}`;
      for (const k of [1, 2, 4, 8, 16, 32, 64]) if (k <= kTop) xTicks.push({ x: X(k), label: String(k) });
      const p0 = Math.ceil(ly0);
      const p1 = Math.floor(ly1);
      const stride = Math.max(1, Math.ceil((p1 - p0 + 1) / 6));
      for (let p = p0; p <= p1; p += stride) yTicks.push({ y: Y(Math.pow(10, p)), label: `1e${p}` });
      const b0 = X(Math.max(1, params.kMin));
      const b1 = X(Math.min(kTop, Math.SQRT2 * params.kMax));
      bandRect = { x: b0, w: Math.max(0, b1 - b0) };
      const f0 = X(stats.fitLo);
      const f1 = X(Math.min(kTop, stats.fitHi));
      fitRect = { x: f0, w: Math.max(0, f1 - f0) };
    }
  }

  const tauClamped = stats ? stats.tau <= TAU_MIN + 1e-9 : false;

  return (
    <section ref={sectionRef} id="lab" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="mb-10 max-w-3xl">
        <p className="font-mono text-xs tracking-[0.25em] text-cyan-400">03 · LIVE LABORATORY</p>
        <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
          模拟实验室：亲手检验，也亲眼看到难点
        </h2>
        <p className="mt-4 leading-relaxed text-slate-400">
          下方求解器在浏览器中实时运行 TSLD 的数值底座：D2Q9 格子玻尔兹曼（BGK 碰撞 + Guo 强迫）
          配合随机相位谱格强迫。能量在强迫带注入，经非线性三波相互作用级串；诊断量与能量谱每 0.3 秒更新一次。
        </p>
        <div className="mt-4 flex gap-3 rounded-lg border border-cyan-500/25 bg-cyan-950/25 px-4 py-3 text-sm leading-relaxed text-cyan-100/90">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-cyan-300" />
          <p>
            物理提示：二维湍流是「双级串」— 强迫尺度以下是 Enstrophy 前向级串，理论谱为
            <span className="font-mono text-cyan-300"> E(k) ∝ k^(−3)</span>（Kraichnan 1967），而不是三维的 k^(−5/3)。
            但在浏览器能承受的 128²–256² 分辨率下，这段级串几乎被黏性耗散吞没，实测谱会远陡于 −3。
            这里展示的是问题本身和 TSLD 的数值底座，不代表问题已被解决。
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        {/* left: canvas + controls */}
        <div className="lg:col-span-3">
          <div className="panel overflow-hidden rounded-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-200">
                <Eye className="h-4 w-4 text-cyan-400" />
                {VIZ_LABELS[mode]}
                <span className="font-mono text-xs text-slate-500">
                  · {grid}×{grid} · {fps} FPS · 第 {stats ? stats.step.toLocaleString() : 0} 步
                </span>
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
            <div className="bg-black">
              <canvas ref={canvasRef} width={grid} height={grid} className="pixelated aspect-square w-full" />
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
                label="标称雷诺数 Re（映射为黏性）"
                value={params.re}
                display={String(params.re)}
                min={60} max={1200} step={10}
                onChange={(v) => applyParams({ re: v })}
                hint={stats ? (
                  <>
                    τ = {stats.tau.toFixed(3)} · ν = {stats.nu.toFixed(4)}
                    {tauClamped && (
                      <span className="text-amber-300"> · τ 已触及稳定下限 {TAU_MIN}，再提高 Re 需更大网格或更稳健的碰撞算子</span>
                    )}
                  </>
                ) : null}
              />
              <Slider
                label="谱格强迫基准幅值 A"
                value={params.forceAmp}
                display={params.forceAmp.toFixed(3)}
                min={0.004} max={0.04} step={0.001}
                onChange={(v) => applyParams({ forceAmp: v })}
                hint={stats ? (
                  <>能量反馈系数 ×{stats.forceScale.toFixed(2)} → 实际幅值 {(params.forceAmp * stats.forceScale).toFixed(4)}（数值稳定措施，非物理闭合）</>
                ) : null}
              />
              <Slider
                label="强迫波数下界 k₁"
                value={params.kMin}
                display={String(params.kMin)}
                min={1} max={4} step={1}
                onChange={(v) => applyParams({ kMin: Math.min(v, params.kMax - 1) })}
              />
              <Slider
                label="强迫波数上界 k₂"
                value={params.kMax}
                display={String(params.kMax)}
                min={3} max={8} step={1}
                onChange={(v) => applyParams({ kMax: Math.max(v, params.kMin + 1) })}
              />
              <Slider
                label="白噪声扰动（数值注入）"
                value={params.kick}
                display={params.kick.toFixed(2)}
                min={0} max={1} step={0.05}
                onChange={(v) => applyParams({ kick: v })}
                accent="text-amber-300"
                hint="在所有波数注入能量，会把高波数谱尾抬平；默认关闭。"
              />
              <Slider
                label="每帧推进步数"
                value={substeps}
                display={`${substeps} 步/帧`}
                min={1} max={6} step={1}
                onChange={setSubsteps}
                accent="text-amber-300"
              />
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs tracking-wider text-slate-400">网格分辨率：</span>
              {GRIDS.map((g) => (
                <button
                  key={g}
                  onClick={() => setGrid(g)}
                  className={`rounded-md px-3 py-1.5 font-mono text-sm transition ${
                    grid === g
                      ? "bg-cyan-500 font-semibold text-slate-950"
                      : "border border-slate-700 text-slate-300 hover:border-cyan-500 hover:text-cyan-300"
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
                  onClick={() => applyParams(p.p)}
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
              实时诊断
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
                <p className="text-[11px] tracking-wider text-cyan-300">相位锁相指数 L（启发式）</p>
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
                <p className="text-[11px] tracking-wider text-amber-300">
                  谱斜率 · 拟合 k∈[{stats ? stats.fitLo : "–"}, {stats ? stats.fitHi : "–"}]
                </p>
                <p className="mt-1 font-mono text-xl font-bold text-amber-200">
                  {stats && stats.slope !== null ? stats.slope.toFixed(2) : "—"}
                </p>
                <p className="mt-1 text-[11px] text-amber-200/70">Kraichnan 理论值 −3（二维前向级串）</p>
              </div>
            </div>
          </div>

          <div className="panel rounded-2xl p-5">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
                <Sparkles className="h-4 w-4 text-amber-400" />
                能量谱 E(k)
              </div>
              <span className="font-mono text-[11px] text-slate-500">
                log–log · {stats ? `${stats.specRes}²` : "—"} FFT
              </span>
            </div>
            <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full" role="img" aria-label="能量谱">
              {bandRect && <rect x={bandRect.x} y={padT} width={bandRect.w} height={plotH} fill="#f59e0b" opacity="0.1" />}
              {fitRect && <rect x={fitRect.x} y={padT} width={fitRect.w} height={plotH} fill="#22d3ee" opacity="0.07" />}
              {xTicks.map((t) => (
                <g key={t.label}>
                  <line x1={t.x} y1={padT} x2={t.x} y2={padT + plotH} stroke="#16222f" strokeDasharray="3 4" />
                  <text x={t.x} y={padT + plotH + 18} textAnchor="middle" fill="#64748b" fontSize="11" fontFamily="monospace">
                    {t.label}
                  </text>
                </g>
              ))}
              {yTicks.map((t) => (
                <g key={t.label}>
                  <line x1={padL} y1={t.y} x2={padL + plotW} y2={t.y} stroke="#16222f" />
                  <text x={padL - 8} y={t.y + 4} textAnchor="end" fill="#64748b" fontSize="10" fontFamily="monospace">
                    {t.label}
                  </text>
                </g>
              ))}
              {specPath && <path d={specPath} fill="none" stroke="#22d3ee" strokeWidth="2" strokeLinejoin="round" />}
              {refPath && <path d={refPath} fill="none" stroke="#fbbf24" strokeWidth="1.5" strokeDasharray="6 4" />}
              <text x={padL + plotW / 2} y={chartH - 2} textAnchor="middle" fill="#94a3b8" fontSize="12">波数 k</text>
              <text
                x={14} y={padT + plotH / 2} textAnchor="middle" fill="#94a3b8" fontSize="12"
                transform={`rotate(-90 14 ${padT + plotH / 2})`}
              >
                E(k)
              </text>
              <text x={padL + plotW - 6} y={padT + 14} textAnchor="end" fill="#22d3ee" fontSize="11" fontFamily="monospace">实测谱（滑动平均）</text>
              <text x={padL + plotW - 6} y={padT + 30} textAnchor="end" fill="#fbbf24" fontSize="11" fontFamily="monospace">k⁻³ 理论参考</text>
            </svg>
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              琥珀色阴影为强迫带（|k| ≈ k₁ – √2·k₂），能量在此注入；青色阴影为拟合区间，理想情况下这里应出现
              k⁻³ 的 Enstrophy 级串。在 128²–256² 分辨率下它几乎被黏性耗散区吞没：Python 参考实现的时间平均斜率在
              128² 上为 −8.8、256² 上为 −7.9。这就是经典直接模拟面对的分辨率困境，也是 TSLD 模块 B–D 要攻克
              （尚未验证）的目标。
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
