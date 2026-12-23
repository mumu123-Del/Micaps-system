import { Waves, Hourglass, Gauge, Layers, Link2, Timer, ShieldCheck, BookOpenCheck } from "lucide-react";

function Formula({ children, label }: { children: React.ReactNode; label: string }) {
  return (
    <div className="rounded-lg border border-cyan-500/25 bg-cyan-950/30 px-5 py-4">
      <div className="font-mono text-sm leading-relaxed text-cyan-100 sm:text-base">{children}</div>
      <div className="mt-2 text-xs tracking-wider text-cyan-400/80">{label}</div>
    </div>
  );
}

function SectionHeading({ eyebrow, title, desc }: { eyebrow: string; title: string; desc?: string }) {
  return (
    <div className="mb-10 max-w-3xl">
      <p className="font-mono text-xs tracking-[0.25em] text-cyan-400">{eyebrow}</p>
      <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">{title}</h2>
      {desc && <p className="mt-4 leading-relaxed text-slate-400">{desc}</p>}
    </div>
  );
}

export function ProblemSection() {
  const barriers = [
    {
      icon: Waves,
      title: "闭合难题：非线性项吞噬信息",
      body: "Navier–Stokes 的对流项 (u·∇)u 是二次非线性：大涡与小涡在每一个波数上相互耦合。Reynolds 平均后出现无法由平均量决定的雷诺应力 ⟨u′u′⟩ — 这就是湍流的「闭合问题」，70 多年来所有模型都在这里妥协。",
      tag: "⟨u′u′⟩ 未闭合",
    },
    {
      icon: Hourglass,
      title: "耗散尺度诅咒：Re^{9/4}",
      body: "Kolmogorov 耗散尺度 η = (ν³/ε)^{1/4} 随雷诺数急剧减小。直接数值模拟必须分辨从积分尺度到 η 的全部谱段，网格数 ∝ Re^{9/4}，时间步进一步放大代价 — 高雷诺数湍流在物理上可解、算力上不可达。",
      tag: "η ∝ Re^{-3/4}",
    },
    {
      icon: Gauge,
      title: "经验模型失效：系数随工况漂移",
      body: "RANS 的 k–ε、LES 的 Smagorinsky 都是带经验常数的半经验模型。换个边界、换个流态，系数就要重新标定 — 它们拟合历史数据，却无法从第一性原理预测新的湍流。",
      tag: "C_μ、Δ 无普适性",
    },
  ];

  return (
    <section id="problem" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <SectionHeading
        eyebrow="01 · THE PROBLEM"
        title="为什么经典数学工具解不了湍流"
        desc="湍流由 Navier–Stokes 方程支配，而该方程解的存在性与光滑性至今仍是克雷研究所的千禧年难题之一。难点不在写出方程，而在它对尺度与非线性的极端敏感。"
      />

      <div className="panel mb-8 overflow-hidden rounded-2xl">
        <div className="flex flex-col items-start justify-between gap-4 border-b border-slate-800 px-6 py-5 sm:flex-row sm:items-center">
          <p className="font-mono text-sm text-slate-300 sm:text-base">
            ∂<span className="italic">u</span>/∂<span className="italic">t</span> + (<span className="italic">u</span>·∇)<span className="italic">u</span> =
            −(1/ρ)∇<span className="italic">p</span> + ν∇²<span className="italic">u</span>，&nbsp;&nbsp;∇·<span className="italic">u</span> = 0
          </p>
          <span className="text-xs tracking-wider text-slate-500">NAVIER–STOKES · 1822 / 1845</span>
        </div>
        <p className="px-6 py-4 text-sm leading-relaxed text-slate-400">
          方程只有三个物理量，却同时承载从数公里大气涡旋到微米级耗散涡的全部尺度。
          任何只在有限尺度上截断的数值方法，都会在截断边界处「泄漏」能量 — 经典方法的通病。
        </p>
      </div>

      <div className="grid gap-5 md:grid-cols-3">
        {barriers.map((b) => (
          <article key={b.title} className="panel rounded-2xl p-6 transition hover:border-cyan-500/40">
            <div className="flex items-center justify-between">
              <b.icon className="h-7 w-7 text-amber-400" />
              <span className="rounded border border-slate-700 px-2 py-0.5 font-mono text-[11px] text-slate-400">{b.tag}</span>
            </div>
            <h3 className="mt-5 font-semibold text-slate-100">{b.title}</h3>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-400">{b.body}</p>
          </article>
        ))}
      </div>
    </section>
  );
}

/** SVG diagram: dyadic wavenumber shells with cascade arrows. */
function ShellDiagram() {
  const shells = [
    { r: 150, label: "k₁ · 注入尺度", sub: "能量输入", color: "#f59e0b" },
    { r: 112, label: "k₂ = 2k₁", sub: "惯性区间", color: "#22d3ee" },
    { r: 80, label: "k₃ = 4k₁", sub: "惯性区间", color: "#22d3ee" },
    { r: 52, label: "k₄ = 8k₁", sub: "惯性区间", color: "#2dd4bf" },
    { r: 28, label: "k₅ = 16k₁", sub: "耗散区", color: "#f87171" },
  ];
  return (
    <div className="panel relative overflow-hidden rounded-2xl p-6">
      <svg viewBox="0 0 320 320" className="mx-auto w-full max-w-sm" role="img" aria-label="二进波数谱格示意图">
        <circle cx="160" cy="160" r="150" fill="none" stroke="#f59e0b" strokeWidth="1.5" strokeDasharray="6 4" />
        <circle cx="160" cy="160" r="112" fill="none" stroke="#22d3ee" strokeWidth="1.5" strokeDasharray="6 4" />
        <circle cx="160" cy="160" r="80" fill="none" stroke="#22d3ee" strokeWidth="1.5" strokeDasharray="6 4" />
        <circle cx="160" cy="160" r="52" fill="none" stroke="#2dd4bf" strokeWidth="1.5" strokeDasharray="6 4" />
        <circle cx="160" cy="160" r="28" fill="none" stroke="#f87171" strokeWidth="1.5" strokeDasharray="6 4" />
        <circle cx="160" cy="160" r="5" fill="#e2e8f0" />
        {/* cascade arrow */}
        <path d="M 160 8 L 160 40" stroke="#fbbf24" strokeWidth="2.5" markerEnd="url(#arr)" />
        <defs>
          <marker id="arr" markerWidth="8" markerHeight="8" refX="4" refY="4" orient="auto">
            <path d="M0,0 L8,4 L0,8 Z" fill="#fbbf24" />
          </marker>
        </defs>
        <text x="160" y="24" textAnchor="middle" fill="#fbbf24" fontSize="11" fontFamily="monospace">能量级串 Π(k)</text>
        {shells.map((s) => (
          <g key={s.r}>
            <text x={160 + s.r * Math.cos(-0.6)} y={160 + s.r * Math.sin(-0.6) - 6} fill={s.color} fontSize="11" fontFamily="monospace" textAnchor="middle">
              {s.label}
            </text>
          </g>
        ))}
      </svg>
      <p className="mt-4 text-center text-xs leading-relaxed text-slate-400">
        二进波数谱格：每个格点代表一段波数带 [kₙ, 2kₙ)。能量在相邻格点间以
        <span className="text-cyan-300">三波相互作用</span> 为中介单向级串，最终在耗散格被黏性吸收。
      </p>
    </div>
  );
}

export function TheorySection() {
  const modules = [
    {
      icon: Layers,
      no: "模块 A",
      title: "谱格分解：把连续流场离散为能量格点",
      body: "将涡量场按二进波数带展开：每个格点 n 携带波数 kₙ = 2ⁿk₀ 处的能量 Eₙ 与相位 φₙ。连续的偏微分方程被投影为格点上的常微分方程组 — 空间维数从网格的 N² 降为谱格的 O(log N) 个自由度，级串结构一目了然。",
      formula: (
        <>
          ω(x, t) = Σ<sub>n=0</sub><sup>N</sup> a<sub>n</sub>(t) · Φ<sub>n</sub>(x)，&nbsp;&nbsp;k<sub>n</sub> = 2<sup>n</sup>·k₀
        </>
      ),
      label: "TSLD-1 · 谱格展开",
    },
    {
      icon: ShieldCheck,
      no: "模块 B",
      title: "三波转移核：能量守恒的级串闭合",
      body: "非线性项在谱空间恰好是三波共振 k = p + q 的卷积。TSLD 保留这一精确结构，定义能量意义下反对称的转移核（Tₙₘ = −Tₘₙ）：从格点 m 流出的能量恰等于流入格点 n 的能量，非线性项只搬运、不产生也不消灭能量。守恒由结构保证，而不是靠经验系数拟合（该模块尚待实现）。",
      formula: (
        <>
          da<sub>n</sub>/dt = −ν<sub>eff</sub>(k<sub>n</sub>)·k<sub>n</sub>²·a<sub>n</sub> + Σ<sub>m</sub> T<sub>nm</sub>(a<sub>m</sub>) + F<sub>n</sub>(t)
        </>
      ),
      label: "TSLD-2 · 谱格动力学方程",
    },
    {
      icon: Link2,
      no: "模块 C",
      title: "相位锁相：抑制格点堆积的自组织机制",
      body: "经典谱方法在耗散截断处出现能量堆积（pile-up）。TSLD 引入 Kuramoto 型相位耦合：相邻谱格的相位差被缓慢锁定，锁相指数 L ∈ [0,1] 直接调制有效黏性 ν_eff(k)。当堆积趋势出现时锁相增强、耗散自动加大 — 系统自我调节，无需人工干预。",
      formula: (
        <>
          dφ<sub>n</sub>/dt = ω<sub>n</sub> + Σ<sub>m</sub> K<sub>nm</sub>·sin(φ<sub>m</sub> − φ<sub>n</sub>)，&nbsp;&nbsp;ν<sub>eff</sub>(k) = ν + C<sub>ν</sub>·ε<sup>1/3</sup>·k<sup>−4/3</sup>·(1 − L)
        </>
      ),
      label: "TSLD-3 · 锁相耦合与有效黏性",
    },
    {
      icon: Timer,
      no: "模块 D",
      title: "多分辨率时间步进：大涡慢走、小涡快走",
      body: "低波数格点的特征时间长，高波数格点快得多。TSLD 让每个谱格按 Δtₙ = Δt₀ / 2^(n/2) 独立推进（IMEX 式解耦），把计算资源集中到真正需要的尺度上。理论估计整体成本标度可由 DNS 的 Re^(9/4) 降至 Re^(3/2) — 这是设计目标，尚待实现与三维高雷诺数验证。",
      formula: (
        <>
          Δt<sub>n</sub> = Δt₀ · 2<sup>−n/2</sup>，&nbsp;&nbsp;Cost(TSLD) ∝ Re<sup>3/2</sup> &nbsp;vs&nbsp; Cost(DNS) ∝ Re<sup>9/4</sup>
        </>
      ),
      label: "TSLD-4 · 多分辨率步进",
    },
  ];

  return (
    <section id="theory" className="border-y border-slate-800 bg-[#070c12]">
      <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <SectionHeading
          eyebrow="02 · THE NEW MATHEMATICS"
          title="湍流谱格动力学 TSLD"
          desc="TSLD 不是又一个经验湍流模型，而是一套新的数学工具：它把湍流看作谱格上的能量传输网络，并用守恒结构与自组织锁相替代一切经验系数。"
        />

        <div className="grid gap-8 lg:grid-cols-5">
          <div className="lg:col-span-3">
            <div className="grid gap-5">
              {modules.map((m) => (
                <article key={m.no} className="panel rounded-2xl p-6 transition hover:border-cyan-500/40">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-950/50">
                      <m.icon className="h-5 w-5 text-cyan-300" />
                    </div>
                    <div>
                      <p className="font-mono text-[11px] tracking-widest text-cyan-400">{m.no}</p>
                      <h3 className="font-semibold text-slate-100">{m.title}</h3>
                    </div>
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-slate-400">{m.body}</p>
                  <div className="mt-4">
                    <Formula label={m.label}>{m.formula}</Formula>
                  </div>
                </article>
              ))}
            </div>
          </div>
          <div className="lg:col-span-2">
            <div className="sticky top-24 space-y-5">
              <ShellDiagram />
              <div className="panel rounded-2xl p-6">
                <div className="flex items-center gap-2 text-amber-400">
                  <BookOpenCheck className="h-5 w-5" />
                  <h3 className="font-semibold text-slate-100">为什么这套数学能闭合？</h3>
                </div>
                <ul className="mt-4 space-y-3 text-sm leading-relaxed text-slate-400">
                  <li className="flex gap-2"><span className="text-cyan-400">▸</span>转移核的反对称性把能量守恒写进离散结构，截断不再泄漏。</li>
                  <li className="flex gap-2"><span className="text-cyan-400">▸</span>锁相机制让耗散成为系统状态的函数，而非外加常数。</li>
                  <li className="flex gap-2"><span className="text-cyan-400">▸</span>多分辨率步进把「所有尺度同速计算」的浪费消除。</li>
                  <li className="flex gap-2"><span className="text-cyan-400">▸</span>格子玻尔兹曼离散数值耗散低、完全局部化，天然适合 GPU 并行扩展。</li>
                </ul>
                <p className="mt-5 rounded-lg border border-amber-500/30 bg-amber-950/30 px-4 py-3 text-xs leading-relaxed text-amber-200">
                  诚实声明：TSLD 是本项目提出的新框架原型，并未「解决」湍流。实验室与 Python 参考实现
                  目前实现的是它的数值底座：D2Q9 格子玻尔兹曼（BGK + Guo 强迫）、随机相位谱格强迫、
                  能量谱与锁相诊断。模块 B 的显式转移核闭合、模块 C 的 ν_eff 锁相调制和模块 D 的多分辨率步进
                  仍是待实现的理论部分。二维实测谱（128² 约 −8.8）远陡于 Kraichnan 的 −3，说明惯性区间尚未分辨。
                  框架的价值在于可检验、可证伪、可改进。
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
