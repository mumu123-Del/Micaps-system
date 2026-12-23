import { Check, X, Minus, TrendingDown, ShieldCheck, Zap, Scale } from "lucide-react";

const rows = [
  {
    name: "DNS 直接数值模拟",
    en: "Direct Numerical Simulation",
    grid: "∝ Re^{9/4}",
    closure: "无（全尺度分辨）",
    coef: "无经验系数",
    range: "Re ≤ 10³（实验室级）",
    verdict: "物理上最忠实，算力上不可扩展",
    marks: ["check", "check", "x", "minus"] as const,
  },
  {
    name: "LES 大涡模拟",
    en: "Large Eddy Simulation",
    grid: "∝ Re^{3/2}（近似）",
    closure: "亚格子模型（Smagorinsky）",
    coef: "C_s 经验常数",
    range: "工程常用，精度受模型制约",
    verdict: "主流工程折中，亚格子仍靠猜",
    marks: ["check", "minus", "minus", "minus"] as const,
  },
  {
    name: "RANS 雷诺平均",
    en: "Reynolds-Averaged Navier–Stokes",
    grid: "∝ Re^{1/2}（粗网格）",
    closure: "雷诺应力模型（k–ε 等）",
    coef: "多组经验常数",
    range: "定常工程估算",
    verdict: "便宜，但对分离流/非定常失真",
    marks: ["check", "x", "x", "minus"] as const,
  },
  {
    name: "TSLD 湍流谱格动力学（原型）",
    en: "Turbulence Spectral-Lattice Dynamics",
    grid: "∝ Re^{3/2}（设计目标）",
    closure: "三波转移核 + 锁相闭合（理论，未实现）",
    coef: "1 个待标定常数 C_ν",
    range: "已运行：二维 128²–256²；目标 Re 10³–10⁶",
    verdict: "守恒结构 + 自组织耗散调节；验证尚未完成",
    marks: ["check", "minus", "check", "check"] as const,
    highlight: true,
  },
];

const markIcon = (m: (typeof rows)[number]["marks"][number]) =>
  m === "check" ? (
    <Check className="mx-auto h-4 w-4 text-teal-400" />
  ) : m === "minus" ? (
    <Minus className="mx-auto h-4 w-4 text-amber-400" />
  ) : (
    <X className="mx-auto h-4 w-4 text-rose-400" />
  );

const costBars = [
  { label: "DNS", exponent: "9/4", width: "100%", note: "耗散尺度全分辨" },
  { label: "TSLD", exponent: "3/2", width: "58%", note: "多分辨率步进 + 谱格降维", highlight: true },
  { label: "LES", exponent: "~3/2", width: "58%", note: "亚格子模型经验闭合" },
  { label: "RANS", exponent: "1/2", width: "28%", note: "粗网格 + 经验应力模型" },
];

export default function Comparison() {
  return (
    <section id="compare" className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
      <div className="mb-10 max-w-3xl">
        <p className="font-mono text-xs tracking-[0.25em] text-cyan-400">04 · BENCHMARK</p>
        <h2 className="mt-3 font-display text-3xl font-bold tracking-tight text-slate-50 sm:text-4xl">
          TSLD 站在哪些维度上更优？
        </h2>
        <p className="mt-4 leading-relaxed text-slate-400">
          判断一套湍流工具好不好，只看四件事：成本标度、闭合是否靠经验、守恒性、适用雷诺数。
          TSLD 的设计目标，是在不牺牲守恒的前提下，把成本标度压到 LES 的量级。
        </p>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-slate-800">
        <table className="w-full min-w-[860px] text-sm">
          <thead>
            <tr className="border-b border-slate-800 bg-slate-900/60 text-left text-xs tracking-wider text-slate-400">
              <th className="px-5 py-3.5">方法</th>
              <th className="px-5 py-3.5">成本标度</th>
              <th className="px-5 py-3.5">闭合方式</th>
              <th className="px-5 py-3.5">经验系数</th>
              <th className="px-5 py-3.5">适用范围</th>
              <th className="px-5 py-3.5 text-center">能量守恒</th>
              <th className="px-5 py-3.5 text-center">谱精度</th>
              <th className="px-5 py-5 text-center">自调节</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr
                key={r.name}
                className={`border-b border-slate-800/70 align-top last:border-0 ${
                  r.highlight ? "bg-cyan-950/40" : "hover:bg-slate-900/40"
                }`}
              >
                <td className="px-5 py-4">
                  <p className={`font-semibold ${r.highlight ? "text-cyan-200" : "text-slate-100"}`}>{r.name}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">{r.en}</p>
                  <p className="mt-2 text-xs leading-relaxed text-slate-400">{r.verdict}</p>
                </td>
                <td className="px-5 py-4 font-mono text-slate-200">{r.grid}</td>
                <td className="px-5 py-4 text-slate-300">{r.closure}</td>
                <td className="px-5 py-4 text-slate-300">{r.coef}</td>
                <td className="px-5 py-4 text-slate-300">{r.range}</td>
                <td className="px-5 py-4">{markIcon(r.marks[0])}</td>
                <td className="px-5 py-4">{markIcon(r.marks[1])}</td>
                <td className="px-5 py-4">{markIcon(r.marks[2])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <div className="panel rounded-2xl p-6 lg:col-span-3">
          <div className="mb-5 flex items-center gap-2 text-sm font-semibold text-slate-100">
            <TrendingDown className="h-4 w-4 text-cyan-400" />
            计算成本随雷诺数增长的标度
          </div>
          <div className="space-y-4">
            {costBars.map((b) => (
              <div key={b.label}>
                <div className="mb-1 flex items-baseline justify-between text-sm">
                  <span className={b.highlight ? "font-semibold text-cyan-200" : "text-slate-200"}>
                    {b.label} <span className="font-mono text-xs text-slate-400">∝ Re^{b.exponent}</span>
                  </span>
                  <span className="text-xs text-slate-500">{b.note}</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full ${b.highlight ? "bg-cyan-400" : "bg-slate-500"}`}
                    style={{ width: b.width }}
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-5 text-xs leading-relaxed text-slate-500">
            按标度律估算：Re 从 10³ 升到 10⁶ 时，DNS 成本放大约 10^6.75 倍，而 TSLD 的设计目标约 10^4.5 倍。
            若这一目标在三维验证中成立，差距将超过两个数量级；目前它仍是有待检验的设计目标。
          </p>
        </div>

        <div className="space-y-6 lg:col-span-2">
          <div className="panel rounded-2xl p-6">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <ShieldCheck className="h-4 w-4 text-teal-400" />
              三个结构性保证
            </div>
            <ul className="mt-4 space-y-3 text-sm leading-relaxed text-slate-400">
              <li className="flex gap-2"><Zap className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />转移核反对称 → 惯性区间能量严格守恒（离散层面）。</li>
              <li className="flex gap-2"><Scale className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />锁相调制 ν_eff → 耗散随系统状态自适应，不堆积、不泄漏。</li>
              <li className="flex gap-2"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-400" />格子玻尔兹曼数值耗散低 → 谱尾主要由物理黏性决定，可证伪。</li>
            </ul>
          </div>
          <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-6">
            <p className="text-sm font-semibold text-amber-200">潜在研究方向（与 Micaps 气象工作台结合）</p>
            <p className="mt-2 text-sm leading-relaxed text-amber-100/80">
              大气边界层湍流、台风边界层风场、强对流中小尺度脉动诊断 — 在完成三维化、闭合模块实现与观测检验之后，
              TSLD 才有望作为格点风场的湍流诊断模块。当前原型不能用于业务预报或预警。
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
