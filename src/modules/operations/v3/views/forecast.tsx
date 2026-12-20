"use client";
import { afterCommit } from '@/lib/afterCommit';
import { BusinessText } from '@/modules/operations/BusinessText';


import { useEffect, useMemo, useState } from "react";
import { Calendar, Globe2, RefreshCw } from "lucide-react";
import {
  DEFAULT_RUN,
  formatRunLabel,
  getRegionDaySummary,
  getRunModel,
  REGIONS,
} from "@/modules/operations/v3/lib/anvilcast";
import { useApp } from "@/modules/operations/v3/components/AppProvider";
import { OutlookViewer } from "@/modules/operations/v3/components/OutlookViewer";
import { CigCards, SpcBadge } from "@/modules/operations/v3/components/SpcBadges";
import { cn } from "@/modules/operations/v3/lib/utils";

const GROUPS = [
  { id: "global", zh: "全球", en: "Global" },
  { id: "americas", zh: "美洲", en: "Americas" },
  { id: "europe", zh: "欧洲/中东", en: "Europe & ME" },
  { id: "africa", zh: "非洲", en: "Africa" },
  { id: "apac", zh: "亚太", en: "Asia-Pacific" },
] as const;

export default function ForecastPage() {
  const { lang } = useApp();
  const [runs, setRuns] = useState<string[]>([DEFAULT_RUN, "wn3/a/2026111200"]);
  const [run, setRun] = useState(DEFAULT_RUN);
  const [regionId, setRegionId] = useState("usa");
  const [group, setGroup] = useState<string>("all");
  const [updatedAt, setUpdatedAt] = useState<string>("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadLatest = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/operations/v3/anvilcast/latest");
      if (!res.ok) throw new Error('资料服务暂不可用');
      const d = await res.json();
      setError(d.source === 'fallback' ? '当前清单为示例回退，请核对时次。' : '');
      if (Array.isArray(d.runs) && d.runs.length > 0) setRuns(d.runs);
      if (d.currentRun) setRun(d.currentRun);
      if (d.updatedAt) setUpdatedAt(d.updatedAt);
    } catch {
      setError('资料更新失败，保留上次清单；不得视为最新预报。');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => afterCommit(() => {
    loadLatest();
  }), []);

  const visibleRegions = useMemo(
    () => (group === "all" ? REGIONS : REGIONS.filter((r) => r.group === group)),
    [group]
  );

  const snapshot = useMemo(
    () =>
      ["global", "usa", "eas", "eur", "sam", "aus", "nzl", "ind", "afr", "bra", "fra", "ita"].map((id) => ({
        region: REGIONS.find((r) => r.id === id)!,
        summary: getRegionDaySummary(run, id, 1),
      })),
    [run]
  );

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 space-y-8">
      {error && <p role="status" className="text-amber-300">{error}</p>}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-mono uppercase tracking-widest text-sky-400"><BusinessText text="多时效强天气资料检索" /></p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight">
            <BusinessText text={lang === "zh" ? "全球 14 天强对流概率展望" : "Global 14-Day Severe Weather Outlooks"} />
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            <BusinessText text={lang === "zh"
              ? "26 大陆地区域 · 18 种图层（核心 6 + 试验 8 + 集合偏强 25% 离散度 4）· 0.25° 网格 · 自动回退矢量 SPC 渲染。"
              : "26 regions · 18 layers (6 core + 8 trial + 4 ensemble spread) · 0.25° grid · Seamless vector SPC fallback."} />
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs">
            <Calendar className="h-3.5 w-3.5 text-sky-400" />
            <span className="text-[var(--text-muted)] font-mono"><BusinessText text="RUN:" /></span>
            <select
              value={run}
              onChange={(e) => setRun(e.target.value)}
              className="bg-transparent font-mono font-semibold outline-none"
            >
              {runs.map((r) => (
                <option key={r} value={r} className="bg-slate-900 text-white">
                  {getRunModel(r)} · {formatRunLabel(r)}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            onClick={loadLatest}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs hover:border-sky-400"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            <BusinessText text={lang === "zh" ? "同步最新" : "Refresh"} />
          </button>
        </div>
      </div>

      {updatedAt && (
        <div className="text-[11px] font-mono text-[var(--text-muted)] -mt-5"><BusinessText text="Latest manifest updated:" />{updatedAt.replace("T", " ").slice(0, 19)}<BusinessText text="UTC" /></div>
      )}

      {/* Region picker */}
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]">
            <Globe2 className="h-3.5 w-3.5 text-sky-400" />
            <BusinessText text={lang === "zh" ? "选择区域 (26)" : "Select Region (26)"} />
          </span>
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setGroup("all")}
              className={cn("rounded-md px-2 py-0.5 text-[11px]", group === "all" ? "bg-sky-500/20 text-sky-300" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]")}
            >
              <BusinessText text={lang === "zh" ? "全部" : "All"} />
            </button>
            {GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setGroup(g.id)}
                className={cn("rounded-md px-2 py-0.5 text-[11px]", group === g.id ? "bg-sky-500/20 text-sky-300" : "text-[var(--text-muted)] hover:text-[var(--text-primary)]")}
              >
                {lang === "zh" ? g.zh : g.en}
              </button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {visibleRegions.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRegionId(r.id)}
              className={cn(
                "rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors",
                regionId === r.id
                  ? "border-sky-400 bg-sky-500/20 text-sky-300"
                  : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              )}
            >
              {lang === "zh" ? r.zh : r.en}
              <span className="ml-1 text-[10px] font-mono opacity-60">{r.code.toUpperCase()}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Main Viewer */}
      <OutlookViewer key={`${regionId}-${run}`} run={run} regionId={regionId} layerMode="all" showTitle />

      {/* Multi-region Day 1 quick snapshot */}
      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold">
          <BusinessText text={lang === "zh" ? "全球重点区域 · 第 1 天速览" : "Global Key Regions · Day 1 Snapshot"} />
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {snapshot.map(({ region, summary }) => (
            <button
              key={region.id}
              type="button"
              onClick={() => {
                setRegionId(region.id);
                window.scrollTo({ top: 0, behavior: "smooth" });
              }}
              className="text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 hover:border-sky-400/50 transition-colors space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-display text-sm font-bold">{lang === "zh" ? region.zh : region.en}</span>
                <SpcBadge category={summary.category} compact />
              </div>
              <div className="grid grid-cols-3 gap-1 text-[11px] font-mono tabular-nums text-[var(--text-muted)]">
                <span><BusinessText text="TOR" /><strong className="text-red-400">{summary.peaks.tornado.value}%</strong></span>
                <span><BusinessText text="HAIL" /><strong className="text-yellow-400">{summary.peaks.hail.value}%</strong></span>
                <span><BusinessText text="WIND" /><strong className="text-orange-400">{summary.peaks.wind.value}%</strong></span>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-bold">
          <BusinessText text={lang === "zh" ? "条件强度等级（CIG）纹理说明" : "Conditional Intensity Groups (CIG)"} />
        </h2>
        <CigCards lang={lang} />
      </section>
    </div>
  );
}
