import { useEffect, useRef } from "react";
import { ArrowDown, FlaskConical, Sigma, PlayCircle } from "lucide-react";

/** Lightweight swirling particle field for the hero backdrop. */
function HeroCanvas() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let w = 0, h = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    interface P { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; hue: number }
    const particles: P[] = [];
    const seed = () => {
      particles.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: 0, vy: 0,
        life: 0,
        maxLife: 160 + Math.random() * 220,
        hue: 180 + Math.random() * 25,
      });
    };
    for (let i = 0; i < 260; i++) seed();

    let t = 0;
    const flow = (x: number, y: number) => {
      // pseudo curl-noise from superposed sinusoids
      const a = Math.sin(x * 0.0022 + t * 0.0006) + 0.6 * Math.sin(y * 0.0031 - t * 0.0004);
      const b = Math.cos(y * 0.0026 + t * 0.0005) + 0.6 * Math.cos(x * 0.0018 + t * 0.0007);
      return { vx: a * 0.55, vy: b * 0.55 };
    };

    const draw = () => {
      t += 16;
      ctx.fillStyle = "rgba(5, 8, 12, 0.16)";
      ctx.fillRect(0, 0, w, h);
      ctx.lineWidth = 1;
      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        const f = flow(p.x, p.y);
        p.vx = p.vx * 0.92 + f.vx;
        p.vy = p.vy * 0.92 + f.vy;
        const nx = p.x + p.vx;
        const ny = p.y + p.vy;
        const alpha = Math.sin((Math.PI * p.life) / p.maxLife) * 0.55;
        ctx.strokeStyle = `hsla(${p.hue}, 90%, 65%, ${alpha})`;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(nx, ny);
        ctx.stroke();
        p.x = nx;
        p.y = ny;
        p.life += 1;
        if (p.life >= p.maxLife || p.x < -20 || p.x > w + 20 || p.y < -20 || p.y > h + 20) {
          particles.splice(i, 1);
          seed();
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full opacity-70" aria-hidden="true" />;
}

const stats = [
  { k: "全域质量守恒（实测）", v: "~3e-13", d: "Python 参考实现 128² / 256²，float64 相对漂移" },
  { k: "二维谱尾斜率（实测）", v: "−8.8", d: "128² 时间平均；Kraichnan 理论 −3 — 分辨率不足的直接证据" },
  { k: "成本标度（设计目标）", v: "∝ Re^(3/2)", d: "对比 DNS 的 Re^(9/4)，尚未验证" },
  { k: "闭合方式（理论）", v: "谱格锁相闭合", d: "仅含 1 个待标定常数 C_ν，尚未实现" },
];

export default function Hero() {
  return (
    <header className="relative overflow-hidden">
      <HeroCanvas />
      <div className="grid-bg absolute inset-0 opacity-40" aria-hidden="true" />
      <div className="relative mx-auto max-w-7xl px-4 pt-24 pb-20 sm:px-6 lg:px-8 lg:pt-32 lg:pb-28">
        <div className="max-w-4xl">
          <div className="mb-6 flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-cyan-500/40 bg-cyan-950/60 px-3 py-1 text-xs font-medium tracking-wider text-cyan-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-cyan-400" />
              新数学框架 · 2026
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1 text-xs text-slate-300">
              <Sigma className="h-3.5 w-3.5 text-amber-400" />
              TSLD — Turbulence Spectral-Lattice Dynamics
            </span>
          </div>

          <h1 className="font-display text-5xl font-bold leading-[1.08] tracking-tight text-slate-50 sm:text-6xl lg:text-7xl">
            湍流闭合，
            <span className="text-cyan-400">换一种数学。</span>
          </h1>
          <p className="mt-6 max-w-3xl text-lg leading-relaxed text-slate-300 sm:text-xl">
            经典数学工具在湍流面前步履维艰：非线性项让统计方程无法闭合，耗散尺度让直接数值模拟
            （DNS）的成本随 <span className="font-mono text-amber-300">Re^(9/4)</span> 爆炸。
            <span className="font-semibold text-slate-100">湍流谱格动力学（TSLD）</span> 把流场重构为
            二进波数谱格上的能量格点，提出三波转移核、相位锁相与多分辨率时间步进三件新工具。
            它是一个可检验、可证伪的研究框架原型，而非已被证明的解；下方实验室同时展示它的数值底座与尚未解决的难点。
          </p>

          <div className="mt-9 flex flex-wrap items-center gap-4">
            <a
              href="#lab"
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500 px-6 py-3 font-semibold text-slate-950 shadow-lg shadow-cyan-500/20 transition hover:bg-cyan-400"
            >
              <PlayCircle className="h-5 w-5" />
              进入模拟实验室
            </a>
            <a
              href="#theory"
              className="inline-flex items-center gap-2 rounded-lg border border-slate-600 bg-slate-900/70 px-6 py-3 font-semibold text-slate-100 transition hover:border-cyan-500 hover:text-cyan-300"
            >
              <FlaskConical className="h-5 w-5" />
              阅读数学理论
            </a>
          </div>

          <dl className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {stats.map((s) => (
              <div key={s.k} className="panel rounded-xl p-4 backdrop-blur-sm">
                <dt className="text-xs tracking-wider text-slate-400">{s.k}</dt>
                <dd className="mt-1.5 font-display text-2xl font-bold text-slate-50">{s.v}</dd>
                <dd className="mt-1 text-xs leading-relaxed text-slate-400">{s.d}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <a href="#problem" className="relative mx-auto mb-6 flex w-fit items-center gap-2 text-xs tracking-widest text-slate-400 hover:text-cyan-300">
        向下滚动
        <ArrowDown className="h-4 w-4 animate-bounce" />
      </a>
    </header>
  );
}
