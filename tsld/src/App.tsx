import { useEffect, useState } from "react";
import { Menu, X, Sigma, ExternalLink, Wind } from "lucide-react";
import Hero from "./components/Hero";
import { ProblemSection, TheorySection } from "./components/Theory";
import Simulator from "./components/Simulator";
import Comparison from "./components/Comparison";
import CodeShowcase from "./components/CodeShowcase";
import UploadGuide from "./components/UploadGuide";

const NAV = [
  { href: "#problem", label: "难题" },
  { href: "#theory", label: "理论" },
  { href: "#lab", label: "模拟实验室" },
  { href: "#compare", label: "对比" },
  { href: "#code", label: "源码" },
  { href: "#deploy", label: "部署" },
];

function Nav() {
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return (
    <nav
      className={`fixed inset-x-0 top-0 z-50 transition ${
        scrolled ? "border-b border-slate-800 bg-[#05080c]/90 backdrop-blur" : "bg-transparent"
      }`}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
        <a href="#top" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500 text-slate-950">
            <Sigma className="h-5 w-5" />
          </span>
          <span className="leading-tight">
            <span className="block font-display font-bold tracking-wide text-slate-50">
              TSLD <span className="text-cyan-400">湍流谱格动力学</span>
            </span>
            <span className="block font-mono text-[10px] tracking-wider text-slate-500">
              TURBULENCE SPECTRAL-LATTICE DYNAMICS
            </span>
          </span>
        </a>
        <div className="hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              className="rounded-md px-3.5 py-2 text-sm text-slate-300 transition hover:bg-slate-800/60 hover:text-cyan-300"
            >
              {n.label}
            </a>
          ))}
          <a
            href="https://github.com/mumu123-Del/Micaps-system"
            target="_blank"
            rel="noreferrer"
            className="ml-3 inline-flex items-center gap-2 rounded-md border border-slate-700 px-3.5 py-2 text-sm text-slate-200 transition hover:border-cyan-500 hover:text-cyan-300"
          >
            <ExternalLink className="h-4 w-4" /> Micaps-system
          </a>
        </div>
        <button
          onClick={() => setOpen((o) => !o)}
          className="rounded-md border border-slate-700 p-2 text-slate-200 lg:hidden"
          aria-label="菜单"
        >
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <div className="border-t border-slate-800 bg-[#05080c]/95 px-4 py-3 lg:hidden">
          {NAV.map((n) => (
            <a
              key={n.href}
              href={n.href}
              onClick={() => setOpen(false)}
              className="block rounded-md px-3 py-2.5 text-sm text-slate-200 hover:bg-slate-800/60 hover:text-cyan-300"
            >
              {n.label}
            </a>
          ))}
        </div>
      )}
    </nav>
  );
}

export default function App() {
  return (
    <div id="top" className="min-h-screen bg-[#05080c] text-slate-200">
      <Nav />
      <Hero />
      <main>
        <ProblemSection />
        <TheorySection />
        <Simulator />
        <Comparison />
        <CodeShowcase />
        <UploadGuide />
      </main>
      <footer className="border-t border-slate-800">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-cyan-500 text-slate-950">
                <Wind className="h-5 w-5" />
              </span>
              <div>
                <p className="font-display font-semibold text-slate-100">
                  TSLD · 湍流谱格动力学
                </p>
                <p className="text-xs text-slate-500">
                  为 Micaps-system 气象工作台而研制的湍流数学框架原型 · MIT 许可
                </p>
              </div>
            </div>
            <p className="max-w-xl text-xs leading-relaxed text-slate-500">
              本站求解器为浏览器内实时运行的 D2Q9 格子玻尔兹曼实现；Python 参考实现位于
              <span className="font-mono text-slate-400"> public/algorithm/tsld.py</span>。
              湍流仍是开放科学问题 — TSLD 提出可检验的数学结构，而非宣称已「完美解决」；
              欢迎在仓库中质疑、复现与改进。
            </p>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/70 pt-5 text-xs text-slate-600">
            <span>© 2026 TSLD 项目组 · 与 CMA 官方 MICAPS 系统无关</span>
            <span className="font-mono">ω = Σ aₙ·Φₙ · kₙ = 2ⁿ·k₀ · 二维前向级串 E(k) ∝ k^(−3)</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
