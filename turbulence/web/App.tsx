import { useEffect, useRef, useState } from "react";
import { AFSCSolver, DEFAULT_CONFIG, type AFSCConfig, type Diagnostics } from "../afsc/afsc";

type Snap = { t: number; bal: number; zbal: number };

const N_OPTIONS = [64, 128];
const KF_OPTIONS = [3, 4, 5, 6];

/* ---------- colour map (blue ← 0 → red) ---------- */
function colorOf(v: number): [number, number, number] {
  const t = Math.max(-1, Math.min(1, v));
  if (t >= 0) return [255, Math.round(255 * (1 - 0.85 * t)), Math.round(255 * (1 - t))];
  const s = -t;
  return [Math.round(255 * (1 - s)), Math.round(255 * (1 - 0.85 * s)), 255];
}

/* ---------- drawing ---------- */
function drawField(c: HTMLCanvasElement | null, s: AFSCSolver) {
  if (!c) return;
  const N = s.N;
  const w = s.vorticityField();
  if (c.width !== N) {
    c.width = N;
    c.height = N;
  }
  const ctx = c.getContext("2d");
  if (!ctx) return;
  let m = 0;
  for (let i = 0; i < w.length; i++) m = Math.max(m, Math.abs(w[i]));
  m = m || 1;
  const img = ctx.createImageData(N, N);
  for (let iy = 0; iy < N; iy++) {
    for (let ix = 0; ix < N; ix++) {
      const [r, g, b] = colorOf(w[iy * N + ix] / m);
      const p = ((N - 1 - iy) * N + ix) * 4; // y axis points up
      img.data[p] = r;
      img.data[p + 1] = g;
      img.data[p + 2] = b;
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

function drawSpectrum(c: HTMLCanvasElement | null, s: AFSCSolver, kf: number) {
  if (!c) return;
  const W = 640;
  const H = 400;
  if (c.width !== W) {
    c.width = W;
    c.height = H;
  }
  const ctx = c.getContext("2d");
  if (!ctx) return;
  const spec = s.spectrum();
  const L = 58;
  const R = 16;
  const T = 16;
  const B = 42;
  const pw = W - L - R;
  const ph = H - T - B;

  const kmax = spec.k[spec.k.length - 1];
  const xs = (k: number) => L + (Math.log10(k) / Math.log10(kmax)) * pw;

  const pos = spec.E.filter((e) => e > 0);
  const yMaxRaw = Math.max(...pos, 1e-12);
  const yMinRaw = Math.max(Math.min(...pos), yMaxRaw * 1e-12);
  const yTop = Math.ceil(Math.log10(yMaxRaw)) + 0.3;
  const yBot = Math.floor(Math.log10(yMinRaw)) - 0.3;
  const ys = (e: number) => T + ((yTop - Math.log10(e)) / (yTop - yBot)) * ph;

  ctx.fillStyle = "#020617";
  ctx.fillRect(0, 0, W, H);

  // decade grid
  ctx.font = "12px ui-monospace, monospace";
  ctx.strokeStyle = "rgba(148,163,184,0.15)";
  ctx.fillStyle = "#94a3b8";
  ctx.lineWidth = 1;
  for (let e = Math.ceil(yBot); e <= yTop; e++) {
    const y = ys(Math.pow(10, e));
    ctx.beginPath();
    ctx.moveTo(L, y);
    ctx.lineTo(W - R, y);
    ctx.stroke();
    ctx.fillText(`1e${e}`, 8, y + 4);
  }
  for (const k of [1, 2, 4, 8, 16, 32, 64]) {
    if (k > kmax) break;
    const x = xs(k);
    ctx.beginPath();
    ctx.moveTo(x, T);
    ctx.lineTo(x, T + ph);
    ctx.stroke();
    ctx.fillText(String(k), x - 4, H - B + 16);
  }
  ctx.fillText("k", W - R - 8, H - B + 32);
  ctx.fillText("E(k)", 8, T + 12);

  // fit window shading [2k_f, N/6]
  const kLo = 2 * kf;
  const kHi = Math.floor(s.N / 6);
  if (kHi > kLo) {
    ctx.fillStyle = "rgba(34,197,94,0.08)";
    ctx.fillRect(xs(kLo), T, xs(kHi) - xs(kLo), ph);
  }
  // forcing shell marker
  ctx.strokeStyle = "rgba(251,191,36,0.6)";
  ctx.setLineDash([3, 4]);
  ctx.beginPath();
  ctx.moveTo(xs(kf), T);
  ctx.lineTo(xs(kf), T + ph);
  ctx.stroke();
  ctx.setLineDash([]);

  // reference slopes, matched at k = k_f + 1
  const kRef = Math.min(kf + 1, kmax);
  const idxRef = spec.k.indexOf(kRef);
  const eRef = idxRef >= 0 ? spec.E[idxRef] : 0;
  if (eRef > 0) {
    const refLine = (p: number, color: string, label: string) => {
      ctx.strokeStyle = color;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      let first = true;
      for (let k = kRef; k <= kmax; k += 0.25) {
        const e = eRef * Math.pow(k / kRef, p);
        const x = xs(k);
        const y = ys(e);
        if (y < T || y > T + ph) {
          first = true;
          continue;
        }
        if (first) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
        first = false;
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = color;
      ctx.fillText(label, xs(kmax * 0.55), ys(eRef * Math.pow(kmax * 0.55 / kRef, p)) - 6);
    };
    refLine(-3, "#f472b6", "k⁻³ (enstrophy)");
    refLine(-5 / 3, "#60a5fa", "k⁻⁵ᐟ³ (energy)");
  }

  // data
  ctx.strokeStyle = "#34d399";
  ctx.lineWidth = 2;
  ctx.beginPath();
  let started = false;
  spec.k.forEach((k, i) => {
    const e = spec.E[i];
    if (e <= 0) return;
    const x = xs(k);
    const y = ys(e);
    if (!started) {
      ctx.moveTo(x, y);
      started = true;
    } else ctx.lineTo(x, y);
  });
  ctx.stroke();
  ctx.lineWidth = 1;
}

function drawHistory(c: HTMLCanvasElement | null, hist: Snap[]) {
  if (!c) return;
  const W = 640;
  const H = 180;
  if (c.width !== W) {
    c.width = W;
    c.height = H;
  }
  const ctx = c.getContext("2d");
  if (!ctx) return;
  const L = 44;
  const R = 12;
  const T = 12;
  const B = 24;
  const pw = W - L - R;
  const ph = H - T - B;
  ctx.fillStyle = "#020617";
  ctx.fillRect(0, 0, W, H);
  const yMin = 0;
  const yMax = 2;
  const y = (v: number) => T + ((yMax - Math.min(yMax, Math.max(yMin, v))) / (yMax - yMin)) * ph;
  ctx.font = "12px ui-monospace, monospace";
  ctx.fillStyle = "#94a3b8";
  ctx.strokeStyle = "rgba(148,163,184,0.15)";
  for (const v of [0, 0.5, 1, 1.5, 2]) {
    ctx.beginPath();
    ctx.moveTo(L, y(v));
    ctx.lineTo(W - R, y(v));
    ctx.stroke();
    ctx.fillText(v.toFixed(1), 8, y(v) + 4);
  }
  // balance = 1 reference
  ctx.strokeStyle = "rgba(226,232,240,0.5)";
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(L, y(1));
  ctx.lineTo(W - R, y(1));
  ctx.stroke();
  ctx.setLineDash([]);

  const plot = (key: "bal" | "zbal", color: string) => {
    if (hist.length < 2) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    hist.forEach((h, i) => {
      const x = L + (i / (hist.length - 1)) * pw;
      const yy = y(h[key]);
      if (i === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    });
    ctx.stroke();
    ctx.lineWidth = 1;
  };
  plot("bal", "#34d399");
  plot("zbal", "#f59e0b");

  ctx.fillStyle = "#34d399";
  ctx.fillText("energy balance ε_sink/ε_F", L + 8, T + 14);
  ctx.fillStyle = "#f59e0b";
  ctx.fillText("enstrophy balance η_sink/η_F", L + 240, T + 14);
}

/* ---------- UI bits ---------- */
function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3">
      <div className="text-[11px] uppercase tracking-wider text-slate-400">{label}</div>
      <div className="mt-1 font-mono text-lg text-slate-100">{value}</div>
      {hint && <div className="mt-0.5 text-[11px] text-slate-500">{hint}</div>}
    </div>
  );
}

function Slider(props: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <label className="block">
      <div className="flex justify-between text-sm text-slate-300">
        <span>{props.label}</span>
        <span className="font-mono text-slate-100">{props.value.toFixed(props.step < 0.1 ? 3 : props.step < 1 ? 2 : 1)}</span>
      </div>
      <input
        type="range"
        className="mt-1 w-full accent-emerald-400 disabled:opacity-40"
        min={props.min}
        max={props.max}
        step={props.step}
        value={props.value}
        disabled={props.disabled}
        onChange={(e) => props.onChange(Number(e.target.value))}
      />
    </label>
  );
}

const fmt = (v: number, d = 3) => (Number.isFinite(v) ? v.toExponential(d) : "—");
const fix = (v: number, d = 3) => (Number.isFinite(v) ? v.toFixed(d) : "—");

export default function App() {
  const [cfg, setCfg] = useState<AFSCConfig>({ ...DEFAULT_CONFIG });
  const [running, setRunning] = useState(true);
  const [perFrame, setPerFrame] = useState(1);
  const [diag, setDiag] = useState<Diagnostics | null>(null);
  const [slope, setSlope] = useState<number>(NaN);
  const [hist, setHist] = useState<Snap[]>([]);

  const solverRef = useRef<AFSCSolver | null>(null);
  const runningRef = useRef(running);
  const perFrameRef = useRef(perFrame);
  const kfRef = useRef(cfg.kf);
  const fieldRef = useRef<HTMLCanvasElement>(null);
  const specRef = useRef<HTMLCanvasElement>(null);
  const histRef = useRef<HTMLCanvasElement>(null);

  // rebuild the solver whenever the configuration changes
  useEffect(() => {
    solverRef.current = new AFSCSolver(cfg);
    kfRef.current = cfg.kf;
    setHist([]);
    setDiag(null);
  }, [cfg]);

  useEffect(() => {
    runningRef.current = running;
  }, [running]);

  useEffect(() => {
    perFrameRef.current = perFrame;
  }, [perFrame]);

  // animation loop: step the solver and redraw every few frames
  useEffect(() => {
    let raf = 0;
    let frame = 0;
    const loop = () => {
      const s = solverRef.current;
      if (s) {
        if (runningRef.current) s.run(perFrameRef.current);
        frame++;
        if (frame % 4 === 0) {
          drawField(fieldRef.current, s);
          drawSpectrum(specRef.current, s, kfRef.current);
          const d = s.diagnostics();
          const sp = s.spectrum();
          setDiag(d);
          setSlope(AFSCSolver.fitSlope(sp, 2 * kfRef.current, Math.floor(s.N / 6)));
          setHist((h) => {
            const next = [...h, { t: d.t, bal: d.balance, zbal: d.zBalance }];
            return next.length > 300 ? next.slice(next.length - 300) : next;
          });
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  useEffect(() => {
    drawHistory(histRef.current, hist);
  }, [hist]);

  const set = <K extends keyof AFSCConfig>(key: K, value: AFSCConfig[K]) =>
    setCfg((c) => ({ ...c, [key]: value }));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-6">
        <header className="mb-6">
          <div className="text-xs uppercase tracking-[0.3em] text-emerald-400">Turbulence Lab · AFSC</div>
          <h1 className="mt-1 text-2xl font-semibold md:text-3xl">自适应分数阶谱闭合（双平衡）二维湍流模拟</h1>
          <p className="mt-2 max-w-3xl text-sm text-slate-400">
            在周期域 [0, 2π]² 上求解 ω-ψ 形式的二维不可压缩 Navier–Stokes 方程，耗散采用分数阶算子 D(k)=A·k<sup>2α</sup>。
            闭合参数 A、α 由能量与拟能（enstrophy）两个守恒约束实时确定，并与理论谱斜率对照。
          </p>
        </header>

        <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
          {/* controls */}
          <aside className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
            <div className="flex gap-2">
              <button
                onClick={() => setRunning((r) => !r)}
                className="flex-1 rounded-lg bg-emerald-500 px-3 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400"
              >
                {running ? "暂停" : "继续"}
              </button>
              <button
                onClick={() => setCfg((c) => ({ ...c, seed: c.seed + 1 }))}
                className="flex-1 rounded-lg border border-slate-700 px-3 py-2 text-sm hover:bg-slate-800"
              >
                新随机场重置
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <label className="block">
                <div className="mb-1 text-slate-300">网格 N</div>
                <select
                  className="w-full rounded-md border border-slate-700 bg-slate-800 px-2 py-1.5"
                  value={cfg.N}
                  onChange={(e) => set("N", Number(e.target.value))}
                >
                  {N_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n} × {n}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <div className="mb-1 text-slate-300">强迫波数 k_f</div>
                <select
                  className="w-full rounded-md border border-slate-700 bg-slate-800 px-2 py-1.5"
                  value={cfg.kf}
                  onChange={(e) => set("kf", Number(e.target.value))}
                >
                  {KF_OPTIONS.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-3 py-2 text-sm">
              <span>
                <span className="font-medium">双平衡自适应闭合</span>
                <span className="block text-[11px] text-slate-500">
                  {cfg.adaptive ? "A 与 α 实时调节" : "固定 A 与 α（对照组）"}
                </span>
              </span>
              <input
                type="checkbox"
                className="h-4 w-4 accent-emerald-400"
                checked={cfg.adaptive}
                onChange={(e) => set("adaptive", e.target.checked)}
              />
            </label>

            <Slider label={cfg.adaptive ? "初始分数阶 α₀" : "分数阶 α"} value={cfg.alpha} min={0.5} max={4} step={0.1} onChange={(v) => set("alpha", v)} />
            <Slider label="初始闭合幅度 A₀" value={cfg.A0} min={1e-5} max={1e-2} step={1e-5} onChange={(v) => set("A0", v)} />
            <Slider label="大尺度摩擦 μ" value={cfg.mu} min={0} max={0.3} step={0.01} onChange={(v) => set("mu", v)} />
            <Slider label="强迫振幅 F₀" value={cfg.F0} min={0.2} max={3} step={0.1} onChange={(v) => set("F0", v)} />
            <Slider label="每帧时间步数" value={perFrame} min={1} max={4} step={1} onChange={(v) => setPerFrame(v)} />

            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3 text-[12px] leading-relaxed text-slate-400">
              <div className="mb-1 font-semibold text-slate-300">闭合方程</div>
              <div className="font-mono text-[11px] text-slate-300">
                ε_F − μS = A·Σk<sup>2α−2</sup>|ω̂|²
                <br />
                η_F − μZ = A·Σk<sup>2α</sup>|ω̂|²
                <br />
                ⇒ ⟨k²⟩<sub>α</sub> = η′/ε′
              </div>
              <div className="mt-2">
                能量守恒给出 A；拟能守恒给出 α。两式相除得到耗散谱的平均波数，使耗散恰好发生在拟能被移除的尺度。
              </div>
            </div>
          </aside>

          {/* visualisation */}
          <main className="space-y-5">
            <div className="grid gap-5 xl:grid-cols-2">
              <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-200">涡量场 ω(x, y)</span>
                  <span className="text-[11px] text-slate-500">红正 · 蓝负</span>
                </div>
                <canvas
                  ref={fieldRef}
                  className="aspect-square w-full rounded-lg bg-slate-950 [image-rendering:pixelated]"
                />
              </section>
              <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-200">能谱 E(k)（log–log）</span>
                  <span className="font-mono text-[12px] text-emerald-300">
                    拟合斜率 {fix(slope, 2)}
                  </span>
                </div>
                <canvas ref={specRef} className="w-full rounded-lg bg-slate-950" />
                <div className="mt-2 text-[11px] text-slate-500">
                  绿色阴影为拟合窗口 [2k_f, N/6]；虚线为理论参考斜率（在 k_f+1 处匹配）。
                </div>
              </section>
            </div>

            <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="时间 t" value={fix(diag?.t ?? 0, 2)} hint={`step ${diag?.step ?? 0}`} />
              <Stat label="动能 E" value={fix(diag?.E ?? 0, 4)} hint={`拟能 Z = ${fix(diag?.Z ?? 0, 3)}`} />
              <Stat label="闭合幅度 A" value={fmt(diag?.A ?? 0)} hint={`阶数 α = ${fix(diag?.alpha ?? 0, 3)}`} />
              <Stat label="最大速度" value={fix(diag?.umax ?? 0, 3)} hint={`dt = ${fmt(diag?.dt ?? 0, 2)}`} />
              <Stat label="能量注入 ε_F" value={fmt(diag?.epsF ?? 0)} hint={`耗散 ε_D = ${fmt(diag?.epsD ?? 0)}`} />
              <Stat label="能量平衡比" value={fix(diag?.balance ?? 0, 3)} hint="目标 = 1" />
              <Stat label="拟能注入 η_F" value={fmt(diag?.etaF ?? 0)} hint={`耗散 η_D = ${fmt(diag?.etaD ?? 0)}`} />
              <Stat label="拟能平衡比" value={fix(diag?.zBalance ?? 0, 3)} hint="目标 = 1" />
            </section>

            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
              <div className="mb-2 text-sm font-medium text-slate-200">守恒残差随时间演化</div>
              <canvas ref={histRef} className="w-full rounded-lg bg-slate-950" />
            </section>

            <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-5 text-sm leading-relaxed text-slate-300">
              <h2 className="mb-2 text-base font-semibold text-slate-100">算法要点与诚实说明</h2>
              <ul className="list-disc space-y-1.5 pl-5">
                <li>数值方法：伪谱空间离散、2/3 去混叠、SSP-RK3 显式推进；分数阶耗散用指数积分（Strang 分裂）精确处理，不受刚性限制。</li>
                <li>新意在于闭合：耗散同时满足能量与拟能两个守恒律，而不是只拟合一个经验系数。α 由 ⟨k²⟩<sub>α</sub> = η′/ε′ 确定。</li>
                <li>这是数值闭合方法，不是对 Navier–Stokes 光滑性或湍流的数学证明；谱斜率在有限分辨率下会受耗散区和有限 Reynolds 数影响，界面上的数值以实际计算为准。</li>
              </ul>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}
