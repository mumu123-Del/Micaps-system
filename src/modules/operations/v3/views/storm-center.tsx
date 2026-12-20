"use client";
import { BusinessText } from '@/modules/operations/BusinessText';


import { useEffect, useMemo, useState } from "react";
import { ShieldAlert } from "lucide-react";
import {
  DEFAULT_RUN,
  formatRunLabel,
  getRegionDaySummary,
  MAX_DAYS,
  STORM_CENTER_SECTIONS,
} from "@/modules/operations/v3/lib/anvilcast";

import { StormChatBot } from "@/modules/operations/v3/components/StormChatBot";
import { OutlookViewer } from "@/modules/operations/v3/components/OutlookViewer";
import { CigCards, ProbBar, SpcBadge, SpcLegendBar } from "@/modules/operations/v3/components/SpcBadges";
import { WorldCoverageMap } from "@/modules/operations/v3/components/VectorOutlookMap";
import { cn } from "@/modules/operations/v3/lib/utils";

export default function StormCenterPage() {
  const [run, setRun] = useState(DEFAULT_RUN);
  const [runs, setRuns] = useState<string[]>([DEFAULT_RUN, "wn3/a/2026111200"]);
  const [demoDay, setDemoDay] = useState(1);
  const [demoHazard, setDemoHazard] = useState<"categorical" | "tornado" | "hail" | "wind">("categorical");
  const [demoRegion, setDemoRegion] = useState("usa");

  useEffect(() => {
    fetch("/api/operations/v3/anvilcast/latest")
      .then((r) => r.json())
      .then((d) => {
        if (d?.currentRun) setRun(d.currentRun);
        if (Array.isArray(d?.runs) && d.runs.length > 0) setRuns(d.runs.slice(0, 12));
      })
      .catch(() => {});
  }, []);

  const demoSummary = useMemo(() => getRegionDaySummary(run, demoRegion, demoDay), [run, demoRegion, demoDay]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 space-y-16">
      {/* HERO */}
      <section className="rounded-3xl border border-[var(--border-subtle)] bg-gradient-to-br from-[var(--bg-surface)] via-[var(--bg-surface)] to-sky-950/20 p-6 sm:p-10 space-y-6">
        <p className="text-xs font-mono uppercase tracking-widest text-sky-400"><BusinessText text="— 风暴中心 / 严重天气概率预报" /></p>
        <h1 className="font-display text-3xl sm:text-5xl font-bold leading-tight tracking-tight"><BusinessText text="龙卷风、冰雹和大风概率。" /><br />
          <span className="text-sky-400"><BusinessText text="提前 14 天。全球覆盖。" /></span>
        </h1>
        <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-[var(--text-secondary)]"><BusinessText text="采用风暴中心风格的概率展望，覆盖全球陆地，展望期长达第 14 天——其中数值摘要含合成演示，未在本系统验证校准或技巧。现在，你还可以直接问页面里的" /><strong><BusinessText text="风暴观察AI机器人🤖" /></strong>。
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
            <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse-dot" /><BusinessText text="实验性辅助资料 · 请以官方预警为准" /></div>
          <label className="inline-flex items-center gap-2 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-1 text-xs font-mono">
            <span className="text-[var(--text-muted)]"><BusinessText text="起报 RUN:" /></span>
            <select value={run} onChange={(e) => setRun(e.target.value)} className="bg-transparent font-semibold outline-none">
              {runs.map((r) => (
                <option key={r} value={r} className="bg-slate-900 text-white">
                  {formatRunLabel(r)}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid grid-cols-3 gap-4 max-w-lg pt-1">
          <div>
            <div className="font-display text-2xl font-bold"><BusinessText text="14 天" /></div>
            <div className="text-xs text-[var(--text-muted)]"><BusinessText text="最长预报时效" /></div>
          </div>
          <div>
            <div className="font-display text-2xl font-bold"><BusinessText text="全球" /></div>
            <div className="text-xs text-[var(--text-muted)]"><BusinessText text="覆盖范围 · 分灾害细节" /></div>
          </div>
          <div>
            <div className="font-display text-2xl font-bold"><BusinessText text="13 层" /></div>
            <div className="text-xs text-[var(--text-muted)]"><BusinessText text="龙卷 / 冰雹 / 大风 / 山洪等" /></div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2 pt-1 text-xs">
          {[

            ["#chat", "AI 机器人问答"],
            ["#sec-usa", "美国"],
            ["#sec-eas", "东亚"],
            ["#sec-sam", "南美洲"],
            ["#sec-aus", "澳大利亚"],
            ["#sec-nzl", "新西兰"],
            ["#sec-global", "全球"],
            ["#sec-eur", "欧洲"],
            ["#safety", "安全避险"],
          ].map(([href, label]) => (
            <a key={href} href={href} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3 py-1.5 hover:border-sky-400 transition-colors">
              {label}
            </a>
          ))}
        </div>
      </section>

      {/* AI CHATBOT (#chat) */}
      <section id="chat" className="scroll-mt-20 space-y-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-sky-400"><BusinessText text="和机器人聊聊。" /></p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1"><BusinessText text="风暴观察AI机器人🤖 问答" /></h2>
          <p className="text-sm text-[var(--text-muted)] mt-1"><BusinessText text="点一个现成问题，或者在输入框里自己打字。机器人会用中文回答，给出风暴中心格式的概率展望、风险等级（边缘 / 轻微 / 加强 / 中等 / 高风险）和安全提醒。" /></p>
        </div>
        <StormChatBot />
      </section>

      {/* INTERACTIVE 4-HAZARD DEMO */}
      <section className="space-y-4">
        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-sky-400"><BusinessText text="你会看到什么。" /></p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1"><BusinessText text="14 天展望 · 四种灾害自由切换" /></h2>
        </div>
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {[
                { id: "categorical", zh: "综合展望" },
                { id: "tornado", zh: "龙卷风" },
                { id: "hail", zh: "冰雹" },
                { id: "wind", zh: "大风" },
              ].map((h) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => setDemoHazard(h.id as typeof demoHazard)}
                  className={cn("rounded-lg border px-3 py-1.5 text-xs font-semibold", demoHazard === h.id ? "border-sky-400 bg-sky-500/20 text-sky-300" : "border-[var(--border-subtle)] text-[var(--text-secondary)]")}
                >
                  {h.zh}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap gap-1">
              {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDemoDay(d)}
                  className={cn("h-7 w-8 rounded border font-mono text-xs", demoDay === d ? "border-sky-400 bg-sky-500/20 text-sky-300 font-bold" : "border-[var(--border-subtle)] text-[var(--text-muted)]")}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-5 md:grid-cols-12">
            <div className="md:col-span-5 space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold">第 {demoDay}<BusinessText text="天展望" /></h3>
                <SpcBadge category={demoSummary.category} />
              </div>
              <ProbBar label="龙卷风概率" value={demoSummary.peaks.tornado.value} color="#ef4444" max={30} />
              <ProbBar label="冰雹概率" value={demoSummary.peaks.hail.value} color="#eab308" max={60} />
              <ProbBar label="大风概率" value={demoSummary.peaks.wind.value} color="#f97316" max={60} />
              <div className="text-xs font-mono text-[var(--text-muted)] pt-1"><BusinessText text="条件强度（CIG）：" /><strong className="text-amber-400">{demoSummary.cig}</strong>
              </div>
            </div>
            <div className="md:col-span-7 space-y-3">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-slate-950/70 p-4 font-mono text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
                {demoSummary.bulletinZh}
              </div>
              <SpcLegendBar />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                {[
                  { r: "usa", d: 1, label: "美国 · D1" },
                  { r: "eas", d: 2, label: "东亚 · D2" },
                  { r: "sam", d: 5, label: "南美 · D5" },
                  { r: "eur", d: 3, label: "欧洲 · D3" },
                ].map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    onClick={() => { setDemoRegion(c.r); setDemoDay(c.d); }}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 px-2.5 py-2 text-xs font-medium hover:border-sky-400"
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ALL 7 REGIONAL OUTLOOK SECTIONS (13 LAYERS EACH) */}
      <div className="space-y-14">
        {STORM_CENTER_SECTIONS.map((sec) => (
          <section key={sec.regionId} id={`sec-${sec.regionId}`} className="scroll-mt-20 space-y-3">
            <div>
              <p className="text-xs font-mono uppercase tracking-widest text-sky-400"><BusinessText text="展望图 ·" />{sec.regionId.toUpperCase()}
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold mt-0.5">{sec.badgeZh}</h2>
              <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1 max-w-3xl">{sec.descZh}</p>
            </div>
            <OutlookViewer
              run={run}
              regionId={sec.regionId}
              initialDay={sec.defaultDay}
              initialHazard={sec.defaultHazard}
              layerMode="13"
            />
          </section>
        ))}
      </div>

      {/* PROBLEM + CIG */}
      <section className="grid gap-8 lg:grid-cols-12 items-center rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 sm:p-8">
        <div className="lg:col-span-5 space-y-3">
          <p className="text-xs font-mono text-amber-400"><BusinessText text="问题所在。" /></p>
          <h2 className="font-display text-2xl font-bold"><BusinessText text="最好的强天气指导，只覆盖了一小部分地球。" /></h2>
          <div className="font-display text-5xl font-bold text-amber-400">~3%</div>
          <p className="text-xs text-[var(--text-muted)]"><BusinessText text="在风暴中心之前，全球陆地中能每天获得公开、分灾害概率预报的比例。" /></p>
        </div>
        <div className="lg:col-span-7">
          <WorldCoverageMap />
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold"><BusinessText text="条件强度（CIG）——不只是会不会发生，还有会有多严重" /></h2>
        <CigCards />
      </section>

      {/* SAFETY REMINDERS */}
      <section id="safety" className="scroll-mt-20 space-y-4">
        <div>
          <p className="text-xs font-mono text-sky-400"><BusinessText text="安全提醒。" /></p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold mt-1"><BusinessText text="强天气来了，这样保护自己" /></h2>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: "🌪️", title: "龙卷风", body: "立刻进入坚固建筑的最低层、远离窗户的内间（卫生间、楼梯间）；用厚毯或头盔护住头颈。不要躲在车里或桥洞下。" },
            { icon: "🧊", title: "冰雹", body: "留在室内、远离窗户和天窗；开车时找坚固遮蔽处停靠，不要停在桥下堵住交通；切勿站在树下。" },
            { icon: "💨", title: "破坏性大风", body: "提前固定院内杂物；强风来临时远离窗户、广告牌、树木和电线；不要在空旷地带和水上停留。" },
          ].map((s) => (
            <div key={s.title} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2">
              <div className="text-3xl">{s.icon}</div>
              <h3 className="font-display text-base font-bold">{s.title}</h3>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{s.body}</p>
            </div>
          ))}
        </div>
      </section>

      {/* DISCLAIMER */}
      <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-6 flex items-start gap-3">
        <ShieldAlert className="h-6 w-6 shrink-0 text-amber-400 mt-0.5" />
        <div className="space-y-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          <h3 className="font-display text-sm font-bold text-amber-400"><BusinessText text="免责声明 DISCLAIMER · 不能用于生命安全决策" /></h3>
          <p><BusinessText text="风暴中心与本页的风暴观察AI机器人都是独立的实验性系统，不能替代任何官方气象服务。美国以外地区的预报属于实验性质，存在外推不确定性。遇到强天气，请第一时间查看当地气象部门预警。" /></p>
          <p className="font-mono text-[10px] text-[var(--text-muted)]"><BusinessText text="ECMWF ERA5 (CC BY 4.0) · WeatherNext © 2024–2026 Google LLC · 实验性辅助资料 · 请以官方预警为准" /></p>
        </div>
      </section>
    </div>
  );
}
