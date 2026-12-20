"use client";
import { afterCommit } from '@/lib/afterCommit';
import { BusinessText } from '@/modules/operations/BusinessText';


import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Bell,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  Globe2,
  Loader2,
  MapPin,
  Plus,
  Printer,
  Shield,
  Trash2,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  DEEP_DIVE_CAPITALS,
  HIGH_RISK_CITIES,
  INDUSTRY_USE_CASES,
  SPAIN_PARCELS,
  type SignalScore,
  type SpainParcelPreset,
} from "@/modules/operations/v3/lib/geohazard";
import { cn, formatCoord, formatUsd, riskBandFromScore } from "@/modules/operations/v3/lib/utils";
import { EarthGlobe } from "@/modules/operations/v3/components/EarthGlobe";
import type { EonetEvent, QuakeItem } from "@/modules/operations/v3/lib/live-feeds";

interface ReportRecord {
  id: number;
  reportType: string;
  role: string;
  locationName: string;
  country: string;
  cadastralRef?: string | null;
  lat: number;
  lon: number;
  propertyValueUsd: number;
  compositeScore: number;
  riskBand: string;
  signalsJson: SignalScore[];
  economicJson: {
    propertyValueUsd: number;
    aalUsd: number;
    aalRatePct: number;
    pml100Usd: number;
    pml250Usd: number;
    suggestedPremiumUsd: number;
    confidencePct: number;
  };
  narrative: string;
  sourcesJson: string[];
  rawAnnexJson: {
    nearbyQuakes?: Array<{ mag: number; distKm: number; depthKm: number; place: string; time: number }>;
    nearestVolcano?: { name: string; distKm: number; status: string };
    spainParcel?: SpainParcelPreset | null;
    elevationM?: number;
    aqi?: { aqi: number; pm25: number };
    spaceWeather?: { kp: number; gScale: string };
  };
  createdAt: string;
}

interface AssetRow {
  id: number;
  name: string;
  address: string;
  country: string;
  assetType: string;
  lat: number;
  lon: number;
  insuredValueUsd: number;
  alertThreshold: number;
  lastScore: number;
  lastRiskBand: string;
}

interface AlertRow {
  id: number;
  severity: string;
  category: string;
  title: string;
  description: string;
  source: string;
  isRead: boolean;
  createdAt: string;
}

function GeohazardInner() {
  const sp = useSearchParams();
  const [tab, setTab] = useState<"report" | "spain" | "global" | "portfolio">("report");
  const [query, setQuery] = useState(sp.get("q") || "");
  const [propValue, setPropValue] = useState(sp.get("value") || "");
  const [role, setRole] = useState<"underwriter" | "policyholder">("underwriter");
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [activeReport, setActiveReport] = useState<ReportRecord | null>(null);
  const [savedReports, setSavedReports] = useState<ReportRecord[]>([]);

  const [selectedParcel, setSelectedParcel] = useState<SpainParcelPreset>(SPAIN_PARCELS[0]);
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [alerts, setAlerts] = useState<AlertRow[]>([]);
  const [newAsset, setNewAsset] = useState({ name: "", address: "", insuredValueUsd: "2500000", assetType: "commercial", alertThreshold: "60" });
  const [addingAsset, setAddingAsset] = useState(false);

  const [quakes, setQuakes] = useState<QuakeItem[]>([]);
  const [events, setEvents] = useState<EonetEvent[]>([]);

  const loadAll = async () => {
    const [rRes, aRes, alRes] = await Promise.all([
      fetch("/api/operations/v3/geohazard/report").then((r) => r.json()).catch(() => ({ reports: [] })),
      fetch("/api/operations/v3/portfolio").then((r) => r.json()).catch(() => ({ assets: [] })),
      fetch("/api/operations/v3/alerts").then((r) => r.json()).catch(() => ({ alerts: [] })),
    ]);
    if (Array.isArray(rRes.reports)) {
      setSavedReports(rRes.reports);
      if (!activeReport && rRes.reports[0]) setActiveReport(rRes.reports[0]);
    }
    if (Array.isArray(aRes.assets)) setAssets(aRes.assets);
    if (Array.isArray(alRes.alerts)) setAlerts(alRes.alerts);
  };

  useEffect(() => afterCommit(() => {
    const t = sp.get("tab");
    if (t === "spain" || t === "global" || t === "portfolio" || t === "report") setTab(t);
    loadAll();
    fetch("/api/operations/v3/live/earthquakes?period=week&minMag=2.5").then((r) => r.json()).then((d) => Array.isArray(d.quakes) && setQuakes(d.quakes)).catch(() => {});
    fetch("/api/operations/v3/live/events?limit=60").then((r) => r.json()).then((d) => Array.isArray(d.events) && setEvents(d.events)).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  const generateReport = async (opts?: {
    query?: string;
    lat?: number;
    lon?: number;
    locationName?: string;
    country?: string;
    value?: number;
    reportType?: "global" | "spain" | "forensic";
    cadastralRef?: string;
  }) => {
    setGenerating(true);
    setError("");
    try {
      const res = await fetch("/api/operations/v3/geohazard/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: opts?.query ?? query,
          lat: opts?.lat,
          lon: opts?.lon,
          locationName: opts?.locationName,
          country: opts?.country,
          propertyValueUsd: opts?.value ?? (propValue ? Number(propValue) : undefined),
          role,
          reportType: opts?.reportType ?? (role === "policyholder" ? "forensic" : "global"),
          cadastralRef: opts?.cadastralRef,
          save: true,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || "生成失败");
      setActiveReport(d.report);
      setSavedReports((prev) => [d.report, ...prev]);
      setTab("report");
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
    } finally {
      setGenerating(false);
    }
  };

  useEffect(() => afterCommit(() => {
    const q = sp.get("q");
    if (q) {
      generateReport({ query: q, value: sp.get("value") ? Number(sp.get("value")) : undefined });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);

  const deleteReport = async (id: number) => {
    await fetch(`/api/operations/v3/geohazard/report/${id}`, { method: "DELETE" });
    setSavedReports((prev) => prev.filter((r) => r.id !== id));
    if (activeReport?.id === id) setActiveReport(null);
  };

  const downloadJson = (r: ReportRecord) => {
    const blob = new Blob([JSON.stringify(r, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `geohazard-report-${r.id}-${r.locationName.replace(/[^a-z0-9]/gi, "_")}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const addAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAsset.name || !newAsset.address) return;
    setAddingAsset(true);
    try {
      const res = await fetch("/api/operations/v3/portfolio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newAsset.name,
          address: newAsset.address,
          assetType: newAsset.assetType,
          insuredValueUsd: Number(newAsset.insuredValueUsd) || 1000000,
          alertThreshold: Number(newAsset.alertThreshold) || 65,
        }),
      });
      if (res.ok) {
        setNewAsset({ name: "", address: "", insuredValueUsd: "2500000", assetType: "commercial", alertThreshold: "60" });
        await loadAll();
      }
    } finally {
      setAddingAsset(false);
    }
  };

  const removeAsset = async (id: number) => {
    await fetch(`/api/operations/v3/portfolio/${id}`, { method: "DELETE" });
    setAssets((prev) => prev.filter((a) => a.id !== id));
  };

  const markAllRead = async () => {
    await fetch("/api/operations/v3/alerts", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ markAll: true }) });
    setAlerts((prev) => prev.map((a) => ({ ...a, isRead: true })));
  };

  const totalTiv = assets.reduce((s, a) => s + a.insuredValueUsd, 0);
  const avgScore = assets.length ? Math.round(assets.reduce((s, a) => s + a.lastScore, 0) / assets.length) : 0;
  const highRiskCount = assets.filter((a) => a.lastScore >= a.alertThreshold).length;
  const unreadAlerts = alerts.filter((a) => !a.isRead).length;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between no-print">
        <div className="space-y-1.5">
          <p className="text-xs font-mono uppercase tracking-widest text-sky-400"><BusinessText text="七项指标灾害辅助评估" /></p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold"><BusinessText text="地灾风险报告 · 核保与资产组合情报" /></h1>
          <p className="text-sm text-[var(--text-muted)]"><BusinessText text="融合 USGS · NASA EONET · NOAA SWPC · Open-Meteo GloFAS/CAMS 实时数据，为核保人与投保人生成可导出的独立风险评估报告。" /></p>
        </div>
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          {[
            { id: "report", label: "7信号报告引擎", icon: FileText },
            { id: "spain", label: "西班牙地籍报告", icon: MapPin },
            { id: "global", label: "全球 242 国/城市", icon: Globe2 },
            { id: "portfolio", label: `资产组合 (${assets.length})`, icon: Building2 },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap",
                tab === t.id ? "bg-sky-600 text-white" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              )}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: 7-SIGNAL REPORT GENERATOR */}
      {tab === "report" && (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-5">
            <form
              onSubmit={(e) => { e.preventDefault(); generateReport(); }}
              className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4 no-print"
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRole("underwriter")}
                  className={cn("rounded-lg px-3 py-1.5 text-xs font-semibold border", role === "underwriter" ? "border-sky-400 bg-sky-500/15 text-sky-300" : "border-[var(--border-subtle)] text-[var(--text-muted)]")}
                ><BusinessText text="📋 核保人模式 · Risk Scoring" /></button>
                <button
                  type="button"
                  onClick={() => setRole("policyholder")}
                  className={cn("rounded-lg px-3 py-1.5 text-xs font-semibold border", role === "policyholder" ? "border-amber-400 bg-amber-500/15 text-amber-300" : "border-[var(--border-subtle)] text-[var(--text-muted)]")}
                ><BusinessText text="📜 投保人取证 · Evidence for Appeals" /></button>
              </div>
              <div className="grid gap-3 sm:grid-cols-12">
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="输入任意城市或地址（如 Tokyo, Naples, 上海, San Francisco）"
                  className="sm:col-span-6 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-sky-400"
                />
                <input
                  value={propValue}
                  onChange={(e) => setPropValue(e.target.value)}
                  type="number"
                  placeholder="保额/房产估值 USD（默认 350,000）"
                  className="sm:col-span-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3.5 py-2.5 text-sm outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  disabled={generating}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : "生成"}
                </button>
              </div>
              {error && <p className="text-xs text-rose-400">{error}</p>}
            </form>

            {activeReport && (() => {
              const band = riskBandFromScore(activeReport.compositeScore);
              return (
                <article className="print-surface rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 space-y-6">
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-[11px] font-mono text-sky-400 uppercase">
                        <span>{activeReport.reportType === "spain" ? "INFORME ESPAÑA" : activeReport.role === "policyholder" ? "FORENSIC EVIDENCE REPORT" : "UNDERWRITING RISK REPORT"}</span>
                        <span>#{activeReport.id}</span>
                      </div>
                      <h2 className="font-display text-2xl font-bold">{activeReport.locationName}</h2>
                      <p className="text-xs font-mono text-[var(--text-muted)]">
                        {formatCoord(activeReport.lat, activeReport.lon)}<BusinessText text="· 标的估值" />{formatUsd(activeReport.propertyValueUsd)}
                        {activeReport.cadastralRef && ` · 地籍号 ${activeReport.cadastralRef}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="font-display text-4xl font-bold tabular-nums" style={{ color: band.color }}>
                          {activeReport.compositeScore}
                          <span className="text-sm text-[var(--text-muted)]">/100</span>
                        </div>
                        <div className="text-xs font-mono font-bold" style={{ color: band.color }}>
                          {band.band} · {band.zh}
                        </div>
                      </div>
                      <div className="flex flex-col gap-1.5 no-print">
                        <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs hover:border-sky-400">
                          <Printer className="h-3.5 w-3.5" /><BusinessText text="导出 PDF" /></button>
                        <button type="button" onClick={() => downloadJson(activeReport)} className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs hover:border-sky-400">
                          <Download className="h-3.5 w-3.5" /><BusinessText text="JSON 附件" /></button>
                      </div>
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-[var(--text-secondary)] rounded-xl bg-[var(--bg-subtle)]/50 p-4 border border-[var(--border-subtle)]">
                    {activeReport.narrative}
                  </p>

                  {/* Economic impact KPIs */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {[
                      { label: "年均预期损失 AAL", val: formatUsd(activeReport.economicJson.aalUsd), sub: `${activeReport.economicJson.aalRatePct}% / yr` },
                      { label: "PML-100 (百年一遇)", val: formatUsd(activeReport.economicJson.pml100Usd), sub: "1% AEP" },
                      { label: "PML-250 (250年一遇)", val: formatUsd(activeReport.economicJson.pml250Usd), sub: "0.4% AEP" },
                      { label: "参考年保费估算", val: formatUsd(activeReport.economicJson.suggestedPremiumUsd), sub: `置信度 ${activeReport.economicJson.confidencePct}%` },
                    ].map((k) => (
                      <div key={k.label} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3">
                        <div className="text-[11px] text-[var(--text-muted)]">{k.label}</div>
                        <div className="font-display text-lg font-bold tabular-nums mt-0.5">{k.val}</div>
                        <div className="text-[10px] font-mono text-sky-400">{k.sub}</div>
                      </div>
                    ))}
                  </div>

                  {/* Radar + 7-signal bars */}
                  <div className="grid gap-5 md:grid-cols-2 items-center">
                    <div className="h-64 w-full">
                      <ResponsiveContainer width="100%" height="100%">
                        <RadarChart data={activeReport.signalsJson}>
                          <PolarGrid stroke="rgba(148,163,184,0.22)" />
                          <PolarAngleAxis dataKey="zh" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                          <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 9, fill: "#64748b" }} />
                          <Radar dataKey="score" stroke="#38bdf8" fill="#38bdf8" fillOpacity={0.32} strokeWidth={2} />
                          <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                        </RadarChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="space-y-2.5">
                      {activeReport.signalsJson.map((s) => {
                        const sb = riskBandFromScore(s.score);
                        return (
                          <div key={s.id} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-medium">{s.zh} <span className="text-[10px] text-[var(--text-muted)]">({Math.round(s.weight * 100)}%)</span></span>
                              <span className="font-mono font-bold tabular-nums" style={{ color: sb.color }}>{s.score}/100</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-[var(--bg-subtle)] overflow-hidden">
                              <div className="h-full rounded-full" style={{ width: `${s.score}%`, backgroundColor: sb.color }} />
                            </div>
                            <div className="flex justify-between text-[10px] text-[var(--text-muted)]">
                              <span>{s.metric}</span>
                              <span className="font-mono">{s.source}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Nearby earthquakes annex */}
                  {activeReport.rawAnnexJson?.nearbyQuakes && activeReport.rawAnnexJson.nearbyQuakes.length > 0 && (
                    <div className="space-y-2">
                      <h3 className="font-display text-sm font-bold"><BusinessText text="近 30 天 500 km 内 USGS 地震记录" /></h3>
                      <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
                        <table className="w-full text-xs">
                          <thead className="bg-[var(--bg-subtle)]/50 text-[var(--text-muted)] font-mono">
                            <tr>
                              <th className="px-3 py-2 text-left"><BusinessText text="震级" /></th>
                              <th className="px-3 py-2 text-left"><BusinessText text="位置" /></th>
                              <th className="px-3 py-2 text-right"><BusinessText text="距离" /></th>
                              <th className="px-3 py-2 text-right"><BusinessText text="深度" /></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--border-subtle)]">
                            {activeReport.rawAnnexJson.nearbyQuakes.slice(0, 6).map((q, i) => (
                              <tr key={i}>
                                <td className="px-3 py-1.5 font-mono font-bold text-amber-400">M{q.mag}</td>
                                <td className="px-3 py-1.5">{q.place}</td>
                                <td className="px-3 py-1.5 text-right font-mono">{q.distKm}<BusinessText text="km" /></td>
                                <td className="px-3 py-1.5 text-right font-mono">{q.depthKm}<BusinessText text="km" /></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  <div className="border-t border-[var(--border-subtle)] pt-3 text-[10px] font-mono text-[var(--text-muted)]"><BusinessText text="官方数据引用：" />{activeReport.sourcesJson.join(" · ")}
                  </div>
                </article>
              );
            })()}
          </div>

          {/* Saved reports sidebar + 3D globe */}
          <aside className="lg:col-span-4 space-y-5 no-print">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[#060b16] p-2">
              <EarthGlobe quakes={quakes} events={events} height={260} />
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold"><BusinessText text="历史生成报告" /></h3>
                <span className="text-[11px] font-mono text-[var(--text-muted)]">{savedReports.length}</span>
              </div>
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                {savedReports.map((r) => {
                  const b = riskBandFromScore(r.compositeScore);
                  return (
                    <div
                      key={r.id}
                      className={cn(
                        "flex items-center justify-between gap-2 rounded-xl border px-3 py-2",
                        activeReport?.id === r.id ? "border-sky-400 bg-sky-500/10" : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40"
                      )}
                    >
                      <button type="button" onClick={() => setActiveReport(r)} className="text-left min-w-0 flex-1">
                        <div className="text-xs font-semibold truncate">{r.locationName}</div>
                        <div className="text-[10px] font-mono text-[var(--text-muted)]">
                          <BusinessText text={r.role === "policyholder" ? "取证" : "核保"} /> · {formatUsd(r.propertyValueUsd)}
                        </div>
                      </button>
                      <span className="font-mono text-xs font-bold tabular-nums" style={{ color: b.color }}>{r.compositeScore}</span>
                      <button type="button" onClick={() => deleteReport(r.id)} className="text-[var(--text-muted)] hover:text-rose-400">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* TAB 2: SPAIN CADASTRAL PARCEL REPORT */}
      {tab === "spain" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { k: "40+", v: "每地块指标" },
              { k: "7", v: "官方数据源 (SNCZI/IGN/IGME/AEMET)" },
              { k: "T10–T500", v: "洪水重现期水深" },
              { k: "PDF", v: "一键打印/存档" },
            ].map((s) => (
              <div key={s.k} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="font-display text-2xl font-bold text-sky-400">{s.k}</div>
                <div className="text-xs text-[var(--text-muted)]">{s.v}</div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {SPAIN_PARCELS.map((p) => (
              <button
                key={p.ref}
                type="button"
                onClick={() => setSelectedParcel(p)}
                className={cn(
                  "rounded-xl border px-3.5 py-2 text-left text-xs transition-colors",
                  selectedParcel.ref === p.ref ? "border-sky-400 bg-sky-500/15" : "border-[var(--border-subtle)] bg-[var(--bg-surface)]"
                )}
              >
                <div className="font-semibold">🇪🇸 {p.zh}</div>
                <div className="font-mono text-[10px] text-[var(--text-muted)]">{p.ref}</div>
              </button>
            ))}
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold">{selectedParcel.city} · {selectedParcel.zh}</h2>
                  <p className="text-xs font-mono text-[var(--text-muted)]"><BusinessText text="Ref. Catastral:" />{selectedParcel.ref}<BusinessText text="· 流域:" />{selectedParcel.basin} · {formatCoord(selectedParcel.lat, selectedParcel.lon)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => generateReport({ reportType: "spain", cadastralRef: selectedParcel.ref, value: 420000 })}
                  className="rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-sky-500 whitespace-nowrap"
                ><BusinessText text="生成完整存档报告" /></button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-4 space-y-1.5">
                  <div className="text-xs font-bold text-sky-400"><BusinessText text="🌊 洪水暴露 · SNCZI" /></div>
                  <div className="text-xs"><BusinessText text="优先行洪区 (ZFP)：" /><strong className={selectedParcel.zfp ? "text-rose-400" : "text-emerald-400"}><BusinessText text={selectedParcel.zfp ? "是（禁止新建住宅）" : "否"} /></strong></div>
                  <div className="text-xs font-mono"><BusinessText text="T10:" />{selectedParcel.floodDepthM.t10}<BusinessText text="m · T50:" />{selectedParcel.floodDepthM.t50}<BusinessText text="m · T100:" />{selectedParcel.floodDepthM.t100}<BusinessText text="m · T500:" />{selectedParcel.floodDepthM.t500}m</div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-4 space-y-1.5">
                  <div className="text-xs font-bold text-amber-400"><BusinessText text="🌎 地震规范 · IGN" /></div>
                  <div className="text-xs"><BusinessText text="NCSE-02 基本加速度 ab：" /><strong>{selectedParcel.ncse02Ab} g</strong></div>
                  <div className="text-xs"><BusinessText text="2015 危险性图 PGA：" /><strong>{selectedParcel.pga2015} g</strong></div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-4 space-y-1.5">
                  <div className="text-xs font-bold text-orange-400"><BusinessText text="⛰️ 地质岩性 · IGME (1:50,000)" /></div>
                  <div className="text-xs">{selectedParcel.lithology}</div>
                  <div className="text-xs"><BusinessText text="膨胀黏土：" /><strong>{selectedParcel.expansiveClay}</strong><BusinessText text="· 岩溶：" /><strong><BusinessText text={selectedParcel.karst ? "是" : "否"} /></strong><BusinessText text="· 沉降：" /><strong>{selectedParcel.subsidenceMmYr}<BusinessText text="mm/yr" /></strong></div>
                </div>
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-4 space-y-1.5">
                  <div className="text-xs font-bold text-emerald-400"><BusinessText text="🌡️ 气候基准 · AEMET / ERA5" /></div>
                  <div className="text-xs"><BusinessText text="年均温" /><strong>{selectedParcel.meanTempC}<BusinessText text="°C" /></strong><BusinessText text="· 年降水" /><strong>{selectedParcel.annualRainMm}<BusinessText text="mm" /></strong></div>
                  <div className="text-xs"><BusinessText text="雷暴日" /><strong>{selectedParcel.stormDaysYr}<BusinessText text="天/年" /></strong><BusinessText text="· 冰雹日" /><strong>{selectedParcel.hailDaysYr}<BusinessText text="天/年" /></strong></div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h3 className="font-display text-sm font-bold"><BusinessText text="各重现期预测淹没水深 (m)" /></h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={[
                      { rp: "T10", depth: selectedParcel.floodDepthM.t10 },
                      { rp: "T50", depth: selectedParcel.floodDepthM.t50 },
                      { rp: "T100", depth: selectedParcel.floodDepthM.t100 },
                      { rp: "T500", depth: selectedParcel.floodDepthM.t500 },
                    ]}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                    <XAxis dataKey="rp" tick={{ fontSize: 12, fill: "#94a3b8" }} />
                    <YAxis unit="m" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8 }} />
                    <Bar dataKey="depth" name="水深 (m)" fill="#38bdf8" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: GLOBAL 242 COUNTRIES & 12 HIGH-RISK CITIES */}
      {tab === "global" && (
        <div className="space-y-8">
          <div className="space-y-3">
            <h2 className="font-display text-xl font-bold"><BusinessText text="深度接入首都（官方国家级数据源）" /></h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {DEEP_DIVE_CAPITALS.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  onClick={() => generateReport({ lat: c.lat, lon: c.lon, locationName: c.name, value: 480000 })}
                  className="text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 hover:border-sky-400/50 transition-colors space-y-1.5"
                >
                  <div className="font-display text-sm font-bold">{c.flag} {c.zh}</div>
                  <p className="text-xs text-[var(--text-muted)]">{c.descZh}</p>
                  <div className="text-[10px] font-mono text-sky-400">{c.source}<BusinessText text="→ 生成报告" /></div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-xl font-bold"><BusinessText text="全球 12 大高风险城市情报（点击即时生成）" /></h2>
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {HIGH_RISK_CITIES.map((c) => (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => generateReport({ lat: c.lat, lon: c.lon, locationName: `${c.name}, ${c.country}`, country: c.country, value: c.avgPropertyUsd })}
                  className="text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 hover:border-sky-400/50 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display text-sm font-bold">{c.zh}</span>
                    <span className={cn("rounded px-1.5 py-0.5 text-[10px] font-mono font-bold", c.tier === "EXTREME" ? "bg-fuchsia-500/20 text-fuchsia-300" : c.tier === "CRITICAL" ? "bg-red-500/20 text-red-300" : "bg-orange-500/20 text-orange-300")}>
                      {c.tier}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--text-secondary)]">{c.primaryRiskZh}</div>
                  <div className="text-[10px] font-mono text-[var(--text-muted)]">{c.agency}<BusinessText text="· 均价" />{formatUsd(c.avgPropertyUsd)}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <h2 className="font-display text-xl font-bold"><BusinessText text="10 大行业应用场景" /></h2>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {INDUSTRY_USE_CASES.map((u) => (
                <div key={u.en} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
                  <Shield className="h-4 w-4 text-sky-400" />
                  <div className="font-display text-sm font-bold">{u.zh}</div>
                  <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">{u.descZh}</p>
                  <div className="flex gap-1">
                    {u.tags.map((tg) => (
                      <span key={tg} className="rounded bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">{tg}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PORTFOLIO MONITORING & ALERTS */}
      {tab === "portfolio" && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { label: "总保额 TIV", val: formatUsd(totalTiv), col: "text-sky-400" },
              { label: "组合平均风险分", val: `${avgScore}/100`, col: "text-amber-400" },
              { label: "超阈值高风险资产", val: `${highRiskCount} / ${assets.length}`, col: "text-rose-400" },
              { label: "未读实时告警", val: `${unreadAlerts}`, col: "text-emerald-400" },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="text-xs text-[var(--text-muted)]">{k.label}</div>
                <div className={`font-display text-2xl font-bold tabular-nums mt-1 ${k.col}`}>{k.val}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-8 space-y-4">
              <form onSubmit={addAsset} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 grid gap-2.5 sm:grid-cols-12">
                <input value={newAsset.name} onChange={(e) => setNewAsset({ ...newAsset, name: e.target.value })} placeholder="资产名称（如：大阪物流园）" className="sm:col-span-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 text-xs outline-none focus:border-sky-400" required />
                <input value={newAsset.address} onChange={(e) => setNewAsset({ ...newAsset, address: e.target.value })} placeholder="城市/地址（自动地理编码）" className="sm:col-span-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 text-xs outline-none focus:border-sky-400" required />
                <input value={newAsset.insuredValueUsd} onChange={(e) => setNewAsset({ ...newAsset, insuredValueUsd: e.target.value })} type="number" placeholder="保额 USD" className="sm:col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 text-xs outline-none focus:border-sky-400" required />
                <input value={newAsset.alertThreshold} onChange={(e) => setNewAsset({ ...newAsset, alertThreshold: e.target.value })} type="number" placeholder="告警阈值" className="sm:col-span-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 text-xs outline-none focus:border-sky-400" />
                <button type="submit" disabled={addingAsset} className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50">
                  {addingAsset ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <><Plus className="h-3.5 w-3.5" /><BusinessText text="添加" /></>}
                </button>
              </form>

              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 font-mono text-[var(--text-muted)]">
                    <tr>
                      <th className="px-3 py-2.5 text-left"><BusinessText text="资产" /></th>
                      <th className="px-3 py-2.5 text-left"><BusinessText text="位置" /></th>
                      <th className="px-3 py-2.5 text-right"><BusinessText text="保额" /></th>
                      <th className="px-3 py-2.5 text-right"><BusinessText text="阈值" /></th>
                      <th className="px-3 py-2.5 text-right"><BusinessText text="Brain 分" /></th>
                      <th className="px-3 py-2.5 text-right"><BusinessText text="操作" /></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {assets.map((a) => {
                      const b = riskBandFromScore(a.lastScore);
                      return (
                        <tr key={a.id} className="hover:bg-[var(--bg-subtle)]/40">
                          <td className="px-3 py-2.5 font-semibold">{a.name}</td>
                          <td className="px-3 py-2.5 text-[var(--text-muted)]">{a.address}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">{formatUsd(a.insuredValueUsd)}</td>
                          <td className="px-3 py-2.5 text-right font-mono tabular-nums">{a.alertThreshold}</td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold tabular-nums" style={{ color: b.color }}>{a.lastScore} ({b.band})</td>
                          <td className="px-3 py-2.5 text-right">
                            <button type="button" onClick={() => removeAsset(a.id)} className="text-[var(--text-muted)] hover:text-rose-400">
                              <Trash2 className="h-3.5 w-3.5 inline" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold flex items-center gap-1.5">
                  <Bell className="h-4 w-4 text-amber-400" /><BusinessText text="实时告警流" /></h3>
                <button type="button" onClick={markAllRead} className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:underline">
                  <CheckCircle2 className="h-3 w-3" /><BusinessText text="全部已读" /></button>
              </div>
              <div className="space-y-2 max-h-[420px] overflow-y-auto">
                {alerts.map((al) => (
                  <div key={al.id} className={cn("rounded-xl border p-3 space-y-1", al.isRead ? "border-[var(--border-subtle)] opacity-65" : "border-amber-500/30 bg-amber-500/5")}>
                    <div className="flex items-center justify-between text-[10px] font-mono">
                      <span className={al.severity === "CRITICAL" ? "text-rose-400 font-bold" : "text-amber-400 font-bold"}>{al.severity}</span>
                      <span className="text-[var(--text-muted)]">{al.source}</span>
                    </div>
                    <div className="text-xs font-semibold">{al.title}</div>
                    <p className="text-[11px] text-[var(--text-muted)] leading-relaxed">{al.description}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GeohazardPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-[var(--text-muted)]"><BusinessText text="Loading Geohazard Intelligence…" /></div>}>
      <GeohazardInner />
    </Suspense>
  );
}
