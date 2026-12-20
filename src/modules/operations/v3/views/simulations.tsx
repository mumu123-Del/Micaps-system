"use client";
import { afterCommit } from '@/lib/afterCommit';
import { BusinessText } from '@/modules/operations/BusinessText';


import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { geoNaturalEarth1, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import worldAtlas from "world-atlas/countries-110m.json";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BookOpen, Compass, Magnet, Play, Rss, Search, Sun } from "lucide-react";
import {
  LEARN_GUIDES,
  SIMULATIONS_CATALOG,
  type MagnetometerStation,
  type SimCategory,
  type SimulationItem,
} from "@/modules/operations/v3/lib/simulations-data";
import type { EonetEvent, QuakeItem, SpaceWeatherData } from "@/modules/operations/v3/lib/live-feeds";
import { InteractiveSimCanvas } from "@/modules/operations/v3/components/InteractiveSimCanvas";
import { cn, seededRandom } from "@/modules/operations/v3/lib/utils";

const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>;
const countriesGeo = feature(topo, topo.objects.countries);

function SimulationsInner() {
  const sp = useSearchParams();
  const [tab, setTab] = useState<"sims" | "solar" | "magnetometer" | "feed" | "learn">("sims");
  const [cat, setCat] = useState<"ALL" | SimCategory>("ALL");
  const [search, setSearch] = useState("");
  const [activeSim, setActiveSim] = useState<SimulationItem>(SIMULATIONS_CATALOG[0]);
  const [sw, setSw] = useState<(SpaceWeatherData & { stations?: MagnetometerStation[] }) | null>(null);
  const [quakes, setQuakes] = useState<QuakeItem[]>([]);
  const [events, setEvents] = useState<EonetEvent[]>([]);
  const [selectedStation, setSelectedStation] = useState<MagnetometerStation | null>(null);
  const [magFilter, setMagFilter] = useState<"ALL" | "ELEVATED" | "ANOMALY">("ALL");

  useEffect(() => afterCommit(() => {
    const t = sp.get("tab");
    if (t === "solar" || t === "magnetometer" || t === "feed" || t === "learn" || t === "sims") setTab(t);
    fetch("/api/operations/v3/live/space-weather?mag=1")
      .then((r) => r.json())
      .then((d) => {
        setSw(d);
        if (Array.isArray(d.stations) && d.stations.length > 0) setSelectedStation(d.stations[0]);
      })
      .catch(() => {});
    fetch("/api/operations/v3/live/earthquakes?period=week&minMag=2.5")
      .then((r) => r.json())
      .then((d) => Array.isArray(d.quakes) && setQuakes(d.quakes))
      .catch(() => {});
    fetch("/api/operations/v3/live/events?limit=60")
      .then((r) => r.json())
      .then((d) => Array.isArray(d.events) && setEvents(d.events))
      .catch(() => {});
  }), [sp]);

  const filteredSims = useMemo(() => {
    return SIMULATIONS_CATALOG.filter((s) => {
      if (cat !== "ALL" && s.category !== cat) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return s.titleZh.includes(search) || s.titleEn.toLowerCase().includes(q) || s.descZh.includes(search);
      }
      return true;
    });
  }, [cat, search]);

  const { proj, pg } = useMemo(() => {
    const p = geoNaturalEarth1().scale(155).translate([440, 230]);
    return { proj: p, pg: geoPath(p) };
  }, []);

  const stations = sw?.stations ?? [];
  const filteredStations = stations.filter((s) => magFilter === "ALL" || (magFilter === "ELEVATED" ? s.status !== "NORMAL" : s.status === "ANOMALY"));

  const waveform = useMemo(() => {
    if (!selectedStation) return [];
    const rng = seededRandom(`wf:${selectedStation.code}:${selectedStation.zScore}`);
    return Array.from({ length: 48 }, (_, i) => ({
      t: `${String(Math.floor(i / 2)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`,
      nT: +(Math.sin(i * 0.25) * 6 + (rng() - 0.5) * 5 + (i > 34 ? selectedStation.deltaNt * ((i - 34) / 14) : 0)).toFixed(1),
    }));
  }, [selectedStation]);

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-mono uppercase tracking-widest text-sky-400"><BusinessText text="交互仿真 · 空间天气 · 地磁" /></p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold"><BusinessText text="30+ 实时交互模拟 · 空间天气与地磁监测" /></h1>
        </div>
        <div className="flex flex-wrap gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          {[
            { id: "sims", label: "32 模拟中心", icon: Compass },
            { id: "solar", label: "空间天气", icon: Sun },
            { id: "magnetometer", label: "156 磁力计", icon: Magnet },
            { id: "feed", label: "CyberBlog", icon: Rss },
            { id: "learn", label: "科学百科", icon: BookOpen },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id as typeof tab)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap",
                tab === t.id ? "bg-sky-600 text-white" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              )}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: 30+ SIMULATIONS */}
      {tab === "sims" && (
        <div className="space-y-6">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold">
                  {activeSim.titleZh} <span className="text-sm font-normal text-[var(--text-muted)]">· {activeSim.titleEn}</span>
                </h2>
                <p className="text-xs text-[var(--text-muted)]">{activeSim.descZh}</p>
              </div>
              <span className="rounded-full bg-sky-500/15 px-3 py-1 text-[11px] font-mono text-sky-400">
                {activeSim.source}
              </span>
            </div>
            <InteractiveSimCanvas mode={activeSim.mode} quakes={quakes} events={events} kp={sw?.currentKp ?? 2} />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(["ALL", "Earthquake", "Weather", "Space", "Data", "Art", "Games"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCat(c)}
                  className={cn("rounded-lg border px-3 py-1 text-xs font-medium", cat === c ? "border-sky-400 bg-sky-500/20 text-sky-300" : "border-[var(--border-subtle)] text-[var(--text-muted)]")}
                >
                  {c === "ALL" ? `全部 (${SIMULATIONS_CATALOG.length})` : c}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="搜索模拟..." className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-8 pr-3 py-1.5 text-xs outline-none focus:border-sky-400" />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {filteredSims.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => { setActiveSim(s); window.scrollTo({ top: 0, behavior: "smooth" }); }}
                className={cn(
                  "text-left rounded-xl border p-4 transition-all space-y-2",
                  activeSim.id === s.id ? "border-sky-400 bg-sky-500/10" : "border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-sky-400/50"
                )}
              >
                <div className="flex items-center justify-between text-[10px] font-mono">
                  <span className="text-sky-400">{s.category}</span>
                  {s.live && <span className="text-emerald-400"><BusinessText text="● LIVE" /></span>}
                </div>
                <div className="font-display text-sm font-bold">{s.titleZh}</div>
                <p className="text-[11px] text-[var(--text-muted)] leading-relaxed line-clamp-2">{s.descZh}</p>
                <div className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-400">
                  <Play className="h-3 w-3" /><BusinessText text="启动模拟" /></div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: SPACE WEATHER */}
      {tab === "solar" && sw && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {[
              { label: "行星 Kp 指数", val: `${sw.currentKp}`, sub: "0–9 标度", col: "text-sky-400" },
              { label: "地磁暴 G 等级", val: sw.gScale, sub: sw.gLabelZh, col: sw.currentKp >= 5 ? "text-rose-400" : "text-emerald-400" },
              { label: "太阳风速度", val: `${sw.solarWindSpeed} km/s`, sub: "DSCOVR 实时", col: "text-amber-400" },
              { label: "质子密度", val: `${sw.solarWindDensity} p/cm³`, sub: `Bz ${sw.bzNt} nT`, col: "text-purple-400" },
              { label: "极光最低磁纬", val: `${sw.auroraMinLat}°`, sub: "估算边界", col: "text-teal-400" },
            ].map((k) => (
              <div key={k.label} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                <div className="text-xs text-[var(--text-muted)]">{k.label}</div>
                <div className={`font-display text-2xl font-bold tabular-nums mt-1 ${k.col}`}>{k.val}</div>
                <div className="text-[11px] text-[var(--text-muted)]">{k.sub}</div>
              </div>
            ))}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h3 className="font-display text-base font-bold"><BusinessText text="NOAA SWPC 实时行星 Kp 指数序列" /></h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={sw.series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                    <XAxis dataKey="time" tick={{ fontSize: 10, fill: "#94a3b8" }} />
                    <YAxis domain={[0, 9]} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8 }} />
                    <Bar dataKey="kp" name="Kp" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h3 className="font-display text-base font-bold"><BusinessText text="基础设施影响矩阵" /></h3>
              <div className="space-y-2.5 text-xs">
                {[
                  { sys: "高压电网 / 变压器", risk: sw.currentKp >= 7 ? "高" : sw.currentKp >= 5 ? "中" : "低", note: "地磁感应电流 (GIC) 监测" },
                  { sys: "低轨卫星与姿态", risk: sw.currentKp >= 6 ? "高" : sw.currentKp >= 4 ? "中" : "低", note: "高层大气热膨胀阻力" },
                  { sys: "GNSS / GPS 导航", risk: sw.currentKp >= 6 ? "中" : "低", note: "电离层闪烁与定位误差" },
                  { sys: "高频短波通信 (HF)", risk: sw.currentKp >= 5 ? "中" : "低", note: "极区航线无线电吸收" },
                  { sys: "极光观赏概率", risk: sw.currentKp >= 5 ? "高" : "常背景", note: `磁纬 ≥ ${sw.auroraMinLat}° 可见` },
                ].map((r) => (
                  <div key={r.sys} className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 px-3 py-2.5">
                    <div>
                      <div className="font-semibold">{r.sys}</div>
                      <div className="text-[10px] text-[var(--text-muted)]">{r.note}</div>
                    </div>
                    <span className={cn("rounded px-2 py-0.5 font-mono text-[11px] font-bold", r.risk === "高" ? "bg-rose-500/20 text-rose-300" : r.risk === "中" ? "bg-amber-500/20 text-amber-300" : "bg-emerald-500/20 text-emerald-300")}>
                      {r.risk}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <InteractiveSimCanvas mode="magnetic-field" quakes={quakes} events={events} kp={sw.currentKp} />
        </div>
      )}

      {/* TAB 3: MAGNETOMETER 150+ STATIONS */}
      {tab === "magnetometer" && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 text-xs font-mono">
              <span><BusinessText text="总台站:" /><strong>{stations.length}</strong></span>
              <span className="text-rose-400"><BusinessText text="异常 ANOMALY:" /><strong>{stations.filter((s) => s.status === "ANOMALY").length}</strong></span>
              <span className="text-amber-400"><BusinessText text="偏高 ELEVATED:" /><strong>{stations.filter((s) => s.status === "ELEVATED").length}</strong></span>
            </div>
            <div className="flex gap-1.5">
              {(["ALL", "ELEVATED", "ANOMALY"] as const).map((f) => (
                <button key={f} type="button" onClick={() => setMagFilter(f)} className={cn("rounded-lg border px-2.5 py-1 text-xs font-mono", magFilter === f ? "border-sky-400 bg-sky-500/20 text-sky-300" : "border-[var(--border-subtle)] text-[var(--text-muted)]")}>
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[#070f1e] overflow-hidden">
            <svg viewBox="0 0 880 440" className="w-full h-auto block">
              <rect width={880} height={440} fill="#070f1e" />
              {countriesGeo.features.map((f, i) => (
                <path key={i} d={pg(f) ?? ""} fill="#16233a" stroke="#2c3e5a" strokeWidth={0.5} />
              ))}
              {filteredStations.map((s) => {
                const p = proj([s.lon, s.lat]);
                if (!p) return null;
                const col = s.status === "ANOMALY" ? "#ef4444" : s.status === "ELEVATED" ? "#f59e0b" : "#22c55e";
                return (
                  <circle
                    key={s.code}
                    cx={p[0]}
                    cy={p[1]}
                    r={s.status === "ANOMALY" ? 5 : 3.2}
                    fill={col}
                    stroke="#fff"
                    strokeWidth={selectedStation?.code === s.code ? 1.8 : 0.4}
                    className="cursor-pointer"
                    onClick={() => setSelectedStation(s)}
                  />
                );
              })}
            </svg>
          </div>

          {selectedStation && (
            <div className="grid gap-5 lg:grid-cols-12">
              <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold">
                    {selectedStation.code} · {selectedStation.name} ({selectedStation.country}<BusinessText text=") 24h ΔB 波形 (nT)" /></h3>
                  <span className="font-mono text-xs text-sky-400"><BusinessText text="Z =" />{selectedStation.zScore}σ</span>
                </div>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={waveform}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                      <XAxis dataKey="t" tick={{ fontSize: 10, fill: "#94a3b8" }} interval={7} />
                      <YAxis tick={{ fontSize: 10, fill: "#94a3b8" }} unit=" nT" />
                      <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8 }} />
                      <Line type="monotone" dataKey="nT" stroke="#38bdf8" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <div className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2 max-h-[280px] overflow-y-auto">
                <h3 className="font-display text-sm font-bold"><BusinessText text="高 Z-Score 异常台站排行" /></h3>
                {[...stations].sort((a, b) => b.zScore - a.zScore).slice(0, 12).map((s) => (
                  <button
                    key={s.code}
                    type="button"
                    onClick={() => setSelectedStation(s)}
                    className="w-full flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 px-3 py-1.5 text-xs hover:border-sky-400"
                  >
                    <span><strong className="font-mono">{s.code}</strong> · {s.name}</span>
                    <span className={cn("font-mono font-bold", s.status === "ANOMALY" ? "text-rose-400" : s.status === "ELEVATED" ? "text-amber-400" : "text-emerald-400")}>
                      {s.zScore}σ (<BusinessText text={s.deltaNt > 0 ? "+" : ""} />{s.deltaNt}<BusinessText text="nT)" /></span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CYBERBLOG LIVE FEED */}
      {tab === "feed" && (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <h3 className="font-display text-base font-bold"><BusinessText text="USGS 最新显著地震流" /></h3>
            <div className="space-y-2 max-h-[520px] overflow-y-auto">
              {quakes.slice(0, 20).map((q) => (
                <a key={q.id} href={q.url} target="_blank" rel="noreferrer" className="block rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3 hover:border-sky-400 text-xs">
                  <div className="flex justify-between font-mono">
                    <strong className={q.mag >= 5 ? "text-rose-400" : "text-amber-400"}>M{q.mag}</strong>
                    <span className="text-[var(--text-muted)]">{new Date(q.time).toLocaleString("zh-CN")}</span>
                  </div>
                  <div className="mt-1 font-medium">{q.place}</div>
                  <div className="text-[10px] text-[var(--text-muted)] font-mono"><BusinessText text="Depth" />{q.depthKm}<BusinessText text="km" /><BusinessText text={q.tsunami ? "· ⚠️ TSUNAMI" : ""} /></div>
                </a>
              ))}
            </div>
          </div>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <h3 className="font-display text-base font-bold"><BusinessText text="NASA EONET 全球自然灾害事件流" /></h3>
            <div className="space-y-2 max-h-[520px] overflow-y-auto">
              {events.slice(0, 20).map((e) => (
                <div key={e.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3 text-xs">
                  <div className="flex justify-between font-mono text-[10px]">
                    <span className="uppercase text-sky-400">{e.category}</span>
                    <span className="text-[var(--text-muted)]">{e.date.slice(0, 10)}</span>
                  </div>
                  <div className="mt-1 font-medium">{e.title}</div>
                  <div className="text-[10px] text-[var(--text-muted)] font-mono">{e.lat.toFixed(2)}°, {e.lon.toFixed(2)}°</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: LEARN */}
      {tab === "learn" && (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {LEARN_GUIDES.map((g) => (
            <div key={g.id} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <span className="text-[10px] font-mono uppercase text-sky-400">{g.category}</span>
                <h3 className="font-display text-base font-bold">{g.titleZh}</h3>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{g.summaryZh}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const found = SIMULATIONS_CATALOG.find((s) => s.mode === g.simMode);
                  if (found) setActiveSim(found);
                  setTab("sims");
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:underline self-start"
              >
                <Play className="h-3 w-3" /><BusinessText text="打开对应实时模拟 →" /></button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function SimulationsPage() {
  return (
    <Suspense fallback={<div className="p-12 text-center text-sm text-[var(--text-muted)]"><BusinessText text="Loading Simulations…" /></div>}>
      <SimulationsInner />
    </Suspense>
  );
}
