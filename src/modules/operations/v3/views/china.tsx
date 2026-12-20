"use client";
import { afterCommit } from '@/lib/afterCommit';
import { BusinessText } from '@/modules/operations/BusinessText';


import { useEffect, useMemo, useState } from "react";
import { geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import worldAtlas from "world-atlas/countries-110m.json";
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { BookOpen, Flame, Loader2, Mountain, RefreshCw, Waves, Wind } from "lucide-react";
import { aqiColor, HAZARD_ENCYCLOPEDIA, type TyphoonRecord } from "@/modules/operations/v3/lib/china-data";
import { cn } from "@/modules/operations/v3/lib/utils";

const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>;
const countriesGeo = feature(topo, topo.objects.countries);

interface ChinaPayload {
  updatedAt: string;
  live: Record<string, boolean>;
  regions: Array<{
    code: string; zh: string; en: string; lat: number; lon: number; susceptibility: number;
    tempC: number; currentRain: number; rain7d: number; humidity: number;
    landslideScore: number; landslideBand: string; landslideZh: string; landslideColor: string;
    heatwave: boolean; drought: boolean; monsoonSignal: number;
  }>;
  aqiStations: Array<{
    zh: string; en: string; lat: number; lon: number;
    aqi: number; pm25: number; pm10: number; o3: number; no2: number; so2: number; co: number;
  }>;
  rivers: Array<{
    id: string; zh: string; en: string; riverZh: string; lat: number; lon: number;
    tier: "MAJOR" | "MINOR"; warningM3s: number; color: string;
    dates: string[]; values: number[]; currentM3s: number; peakM3s: number; pctOfWarning: number;
  }>;
  quakes: Array<{ id: string; mag: number; place: string; time: number; lat: number; lon: number; depthKm: number; tsunami: boolean }>;
  hotspots: Array<{ id: string; title: string; lat: number; lon: number; frpMw: number; confidence: string; brightnessK: number; source: string }>;
  typhoons: TyphoonRecord[];
}

export default function ChinaMonitorPage() {
  const [now, setNow] = useState(Date.now);
  const [data, setData] = useState<ChinaPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [layer, setLayer] = useState<"all" | "seismic" | "aqi" | "rivers" | "typhoon" | "landslide" | "fire" | "temp">("all");
  const [selectedCity, setSelectedCity] = useState<string>("北京");
  const [selectedTyphoon, setSelectedTyphoon] = useState<string>("yagi-2024");
  const [encycId, setEncycId] = useState<string>("aqi");

  const load = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/operations/v3/live/china");
      const d = await res.json();
      if (d?.regions) { setNow(Date.now()); setData(d); }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => afterCommit(() => {
    load();
  }), []);

  const { proj, pg } = useMemo(() => {
    const p = geoMercator().center([106, 35]).scale(680).translate([450, 275]);
    return { proj: p, pg: geoPath(p) };
  }, []);

  const majorChart = useMemo(() => {
    if (!data) return [];
    const major = data.rivers.filter((r) => r.tier === "MAJOR");
    const dates = major[0]?.dates ?? [];
    return dates.map((dt, i) => {
      const row: Record<string, string | number> = { date: dt };
      major.forEach((r) => { row[r.zh] = r.values[i] ?? 0; });
      return row;
    });
  }, [data]);

  const minorChart = useMemo(() => {
    if (!data) return [];
    const minor = data.rivers.filter((r) => r.tier === "MINOR");
    const dates = minor[0]?.dates ?? [];
    return dates.map((dt, i) => {
      const row: Record<string, string | number> = { date: dt };
      minor.forEach((r) => { row[r.zh] = r.values[i] ?? 0; });
      return row;
    });
  }, [data]);

  const quakeScatter = useMemo(() => {
    if (!data) return [];

    return data.quakes.map((q) => ({
      daysAgo: +((now - q.time) / 86400_000).toFixed(1),
      mag: q.mag,
      depth: q.depthKm,
      place: q.place,
    }));
  }, [data, now]);

  const activeAqi = data?.aqiStations.find((c) => c.zh === selectedCity) ?? data?.aqiStations[0];
  const activeTyphoon = data?.typhoons.find((t) => t.id === selectedTyphoon) ?? data?.typhoons[0];
  const activeEncyc = HAZARD_ENCYCLOPEDIA.find((e) => e.id === encycId) ?? HAZARD_ENCYCLOPEDIA[0];

  const show = (k: typeof layer) => layer === "all" || layer === k;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-mono uppercase tracking-widest text-sky-400"><BusinessText text="中国灾害监测" /></p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold"><BusinessText text="中国 34 省级行政区 · 实时多灾种监测" /></h1>
          <p className="text-sm text-[var(--text-muted)]"><BusinessText text="USGS 地震 · Open-Meteo GloFAS 12 大河流 · CAMS 25 城空气质量 · IBTrACS 台风档案 · 实时滑坡临近预报 · NASA 野火热源" /></p>
        </div>
        <button
          type="button"
          onClick={load}
          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-xs font-medium hover:border-sky-400 self-start"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} /><BusinessText text="刷新实时数据" /></button>
      </div>

      {/* 6 KPI badges */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
        {[
          { k: "34", v: "监测省区" },
          { k: "12", v: "主要河流站" },
          { k: "25", v: "AQI 城市" },
          { k: "7", v: "地图图层" },
          { k: "2008–25", v: "台风档案" },
          { k: data ? `${data.quakes.length}` : "LIVE", v: "30天地震" },
        ].map((s) => (
          <div key={s.v} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-center">
            <div className="font-display text-xl font-bold text-sky-400 tabular-nums">{s.k}</div>
            <div className="text-[11px] text-[var(--text-muted)]">{s.v}</div>
          </div>
        ))}
      </div>

      {loading && !data ? (
        <div className="flex items-center justify-center py-24 gap-2 text-sm text-[var(--text-muted)]">
          <Loader2 className="h-5 w-5 animate-spin text-sky-400" /><BusinessText text="正在批量获取 34 省气象、25 城 AQI、12 河流与 USGS 地震…" /></div>
      ) : data && (
        <>
          {/* 7-Layer Interactive Map */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold"><BusinessText text="7 图层交互式中国灾害态势图" /></h2>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: "all", label: "全部叠加" },
                  { id: "seismic", label: "地震" },
                  { id: "aqi", label: "AQI" },
                  { id: "rivers", label: "河流" },
                  { id: "typhoon", label: "台风路径" },
                  { id: "landslide", label: "滑坡" },
                  { id: "fire", label: "野火" },
                  { id: "temp", label: "气温" },
                ].map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setLayer(l.id as typeof layer)}
                    className={cn(
                      "rounded-md border px-2.5 py-1 text-xs font-medium",
                      layer === l.id ? "border-sky-400 bg-sky-500/20 text-sky-300" : "border-[var(--border-subtle)] text-[var(--text-muted)]"
                    )}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[#08101f]">
              <svg viewBox="0 0 900 540" className="w-full h-auto block">
                <rect width={900} height={540} fill="#08101f" />
                {countriesGeo.features.map((f, i) => {
                  const id = String(f.id);
                  const isCn = id === "156" || id === "158";
                  return (
                    <path
                      key={id + i}
                      d={pg(f) ?? ""}
                      fill={isCn ? "#17263f" : "#0f192b"}
                      stroke={isCn ? "#38bdf8" : "#263449"}
                      strokeWidth={isCn ? 0.9 : 0.45}
                      strokeOpacity={isCn ? 0.65 : 0.6}
                    />
                  );
                })}

                {/* Typhoon track */}
                {show("typhoon") && activeTyphoon && (() => {
                  const pts = activeTyphoon.track.map((c) => proj(c)).filter(Boolean) as Array<[number, number]>;
                  const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0]},${p[1]}`).join(" ");
                  return (
                    <g>
                      <path d={d} fill="none" stroke={activeTyphoon.color} strokeWidth={2.6} strokeDasharray="6 3" />
                      {pts.map((p, i) => (
                        <circle key={i} cx={p[0]} cy={p[1]} r={4} fill={activeTyphoon.color} stroke="#fff" strokeWidth={1} />
                      ))}
                    </g>
                  );
                })()}

                {/* Temp / Landslide province dots */}
                {(show("temp") || show("landslide")) && data.regions.map((r) => {
                  const p = proj([r.lon, r.lat]);
                  if (!p) return null;
                  const col = layer === "landslide" ? r.landslideColor : r.tempC >= 30 ? "#ef4444" : r.tempC >= 20 ? "#f59e0b" : r.tempC >= 10 ? "#22c55e" : "#38bdf8";
                  return (
                    <g key={r.code}>
                      <circle cx={p[0]} cy={p[1]} r={layer === "landslide" ? Math.max(4, Math.min(14, r.landslideScore * 0.45)) : 4.5} fill={col} fillOpacity={0.75} />
                      <text x={p[0] + 6} y={p[1] + 3} fill="#cbd5e1" fontSize={8.5} fontFamily="sans-serif">
                        {r.zh}{layer === "temp" ? ` ${r.tempC}°` : ""}
                      </text>
                    </g>
                  );
                })}

                {/* Rivers */}
                {show("rivers") && data.rivers.map((rv) => {
                  const p = proj([rv.lon, rv.lat]);
                  if (!p) return null;
                  return <rect key={rv.id} x={p[0] - 4} y={p[1] - 4} width={8} height={8} rx={2} fill="#0ea5e9" stroke="#e0f2fe" strokeWidth={1} />;
                })}

                {/* AQI */}
                {show("aqi") && data.aqiStations.map((c) => {
                  const p = proj([c.lon, c.lat]);
                  if (!p) return null;
                  const ac = aqiColor(c.aqi);
                  return (
                    <g key={c.en} onClick={() => setSelectedCity(c.zh)} className="cursor-pointer">
                      <circle cx={p[0]} cy={p[1]} r={11} fill={ac.color} fillOpacity={0.22} />
                      <circle cx={p[0]} cy={p[1]} r={5} fill={ac.color} stroke="#0f172a" strokeWidth={1} />
                    </g>
                  );
                })}

                {/* Wildfires */}
                {show("fire") && data.hotspots.map((h) => {
                  const p = proj([h.lon, h.lat]);
                  if (!p) return null;
                  return <polygon key={h.id} points={`${p[0]},${p[1] - 6} ${p[0] + 5},${p[1] + 4} ${p[0] - 5},${p[1] + 4}`} fill="#fb923c" stroke="#fff" strokeWidth={0.7} />;
                })}

                {/* Earthquakes */}
                {show("seismic") && data.quakes.slice(0, 120).map((q) => {
                  const p = proj([q.lon, q.lat]);
                  if (!p) return null;
                  const r = Math.max(3, (q.mag - 1.8) * 2.8);
                  return (
                    <circle key={q.id} cx={p[0]} cy={p[1]} r={r} fill={q.mag >= 5 ? "#ef4444" : "#facc15"} fillOpacity={0.72} stroke="#fff" strokeWidth={0.6} />
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Seismic Scatter + Typhoon Tracker */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h3 className="font-display text-base font-bold"><BusinessText text="🌐 30 天地震时间-震级散点图 (USGS M2.5+)" /></h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                    <XAxis type="number" dataKey="daysAgo" name="距今" unit="天" reversed tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <YAxis type="number" dataKey="mag" name="震级" domain={[2, "auto"]} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <ZAxis type="number" dataKey="depth" range={[40, 220]} name="深度km" />
                    <Tooltip cursor={{ strokeDasharray: "3 3" }} contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                    <Scatter data={quakeScatter} fill="#f59e0b" />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Wind className="h-4 w-4 text-sky-400" /><BusinessText text="🌀 西北太平洋台风档案 (IBTrACS · CMA 分级)" /></h3>
              <div className="overflow-x-auto max-h-64">
                <table className="w-full text-xs">
                  <thead className="text-[var(--text-muted)] font-mono border-b border-[var(--border-subtle)]">
                    <tr>
                      <th className="py-1.5 text-left"><BusinessText text="台风" /></th>
                      <th className="py-1.5 text-left"><BusinessText text="年份" /></th>
                      <th className="py-1.5 text-left"><BusinessText text="CMA" /></th>
                      <th className="py-1.5 text-right"><BusinessText text="风速" /></th>
                      <th className="py-1.5 text-right"><BusinessText text="气压" /></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {data.typhoons.map((ty) => (
                      <tr
                        key={ty.id}
                        onClick={() => { setSelectedTyphoon(ty.id); setLayer("typhoon"); }}
                        className={cn("cursor-pointer hover:bg-[var(--bg-subtle)]/50", selectedTyphoon === ty.id && "bg-sky-500/10")}
                      >
                        <td className="py-2 font-semibold">
                          <span className="inline-block h-2 w-2 rounded-full mr-1.5" style={{ backgroundColor: ty.color }} />
                          {ty.nameZh} <span className="text-[var(--text-muted)] font-normal">{ty.nameEn}</span>
                        </td>
                        <td className="py-2 font-mono">{ty.year}</td>
                        <td className="py-2 font-mono text-fuchsia-400">{ty.cmaCat}</td>
                        <td className="py-2 text-right font-mono">{ty.maxWindKmh}<BusinessText text="km/h" /></td>
                        <td className="py-2 text-right font-mono">{ty.minPressureHpa}<BusinessText text="hPa" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* 12 Rivers MAJOR & MINOR */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Waves className="h-4 w-4 text-sky-400" /><BusinessText text="12 大河流 7 天流量预报 · MAJOR (m³/s)" /></h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={majorChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {data.rivers.filter((r) => r.tier === "MAJOR").map((r) => (
                      <Line key={r.id} type="monotone" dataKey={r.zh} stroke={r.color} strokeWidth={2} dot={false} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Waves className="h-4 w-4 text-amber-400" /><BusinessText text="12 大河流 7 天流量预报 · MINOR (m³/s)" /></h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={minorChart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} />
                    <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    {data.rivers.filter((r) => r.tier === "MINOR").map((r) => (
                      <Line key={r.id} type="monotone" dataKey={r.zh} stroke={r.color} strokeWidth={2} dot={false} />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </section>

          {/* 25-City AQI Heatmap */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h3 className="font-display text-base font-bold"><BusinessText text="🌫️ 25 城实时空气质量热力矩阵 (Copernicus CAMS)" /></h3>
            <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-5 gap-2">
              {data.aqiStations.map((c) => {
                const ac = aqiColor(c.aqi);
                return (
                  <button
                    key={c.en}
                    type="button"
                    onClick={() => setSelectedCity(c.zh)}
                    className={cn(
                      "rounded-xl border p-2.5 text-left transition-all",
                      selectedCity === c.zh ? "border-sky-400 ring-1 ring-sky-400/50" : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40"
                    )}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold">{c.zh}</span>
                      <span className="font-mono font-bold tabular-nums" style={{ color: ac.color }}>{c.aqi}</span>
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] mt-0.5"><BusinessText text="PM2.5" />{c.pm25} · {ac.labelZh}</div>
                  </button>
                );
              })}
            </div>
            {activeAqi && (
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3 text-center">
                {[
                  ["PM2.5", `${activeAqi.pm25} μg/m³`],
                  ["PM10", `${activeAqi.pm10} μg/m³`],
                  ["O₃", `${activeAqi.o3} μg/m³`],
                  ["NO₂", `${activeAqi.no2} μg/m³`],
                  ["SO₂", `${activeAqi.so2} μg/m³`],
                  ["CO", `${activeAqi.co} μg/m³`],
                ].map(([k, v]) => (
                  <div key={k}>
                    <div className="text-[10px] font-mono text-[var(--text-muted)]">{activeAqi.zh} · {k}</div>
                    <div className="font-mono text-xs font-bold">{v}</div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Landslide Nowcast + Wildfire Hotspots */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="lg:col-span-7 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Mountain className="h-4 w-4 text-amber-400" /><BusinessText text="实时滑坡临近预报（Top 10 省区）" /></h3>
              <p className="text-[11px] font-mono text-[var(--text-muted)]"><BusinessText text="公式：(当前降雨 × 6 + 7天累计降雨 × 0.5) × 地形易发性系数" /></p>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="text-[var(--text-muted)] font-mono border-b border-[var(--border-subtle)]">
                    <tr>
                      <th className="py-1.5 text-left"><BusinessText text="省区" /></th>
                      <th className="py-1.5 text-right"><BusinessText text="易发系数" /></th>
                      <th className="py-1.5 text-right"><BusinessText text="当前雨" /></th>
                      <th className="py-1.5 text-right"><BusinessText text="7天雨" /></th>
                      <th className="py-1.5 text-right"><BusinessText text="风险指数" /></th>
                      <th className="py-1.5 text-right"><BusinessText text="等级" /></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] font-mono tabular-nums">
                    {[...data.regions].sort((a, b) => b.landslideScore - a.landslideScore).slice(0, 10).map((r) => (
                      <tr key={r.code}>
                        <td className="py-1.5 font-sans font-semibold">{r.zh}</td>
                        <td className="py-1.5 text-right">{r.susceptibility.toFixed(2)}</td>
                        <td className="py-1.5 text-right">{r.currentRain}<BusinessText text="mm" /></td>
                        <td className="py-1.5 text-right">{r.rain7d}<BusinessText text="mm" /></td>
                        <td className="py-1.5 text-right font-bold">{r.landslideScore}</td>
                        <td className="py-1.5 text-right font-bold" style={{ color: r.landslideColor }}>{r.landslideBand}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Flame className="h-4 w-4 text-orange-400" /><BusinessText text="野火热源监测 (NASA FIRMS / EONET)" /></h3>
              <div className="space-y-2">
                {data.hotspots.map((h) => (
                  <div key={h.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-semibold">{h.title}</div>
                      <div className="text-[10px] font-mono text-[var(--text-muted)]">
                        {h.lat.toFixed(2)}<BusinessText text="°N," />{h.lon.toFixed(2)}<BusinessText text="°E ·" />{h.brightnessK}<BusinessText text="K ·" />{h.confidence}
                      </div>
                    </div>
                    <div className="text-right font-mono">
                      <div className="font-bold text-orange-400">{h.frpMw}<BusinessText text="MW" /></div>
                      <div className="text-[9px] text-[var(--text-muted)]">{h.source}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 34-Region Temp × Rain Matrix */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <h3 className="font-display text-base font-bold"><BusinessText text="🌡️ 34 省区 气温 × 7 天累计降水矩阵" /></h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2">
              {data.regions.map((r) => {
                const bg = r.tempC >= 30 ? "border-red-500/40 bg-red-500/10" : r.tempC >= 20 ? "border-amber-500/30 bg-amber-500/10" : r.tempC >= 8 ? "border-emerald-500/30 bg-emerald-500/10" : "border-sky-500/30 bg-sky-500/10";
                return (
                  <div key={r.code} className={`rounded-xl border p-2.5 text-xs ${bg}`}>
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{r.zh}</span>
                      <span className="font-mono font-bold tabular-nums">{r.tempC}°</span>
                    </div>
                    <div className="text-[10px] font-mono text-[var(--text-muted)] mt-1"><BusinessText text="7d雨" />{r.rain7d}<BusinessText text="mm" /></div>
                    <div className="text-[9px] mt-0.5">
                      {r.heatwave ? <span className="text-red-400"><BusinessText text="高温预警" /></span> : r.drought ? <span className="text-amber-400"><BusinessText text="偏干" /></span> : <span className="text-sky-400"><BusinessText text="季风" />{r.monsoonSignal}</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Hazard Encyclopedia */}
          <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
            <h3 className="font-display text-base font-bold flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-sky-400" /><BusinessText text="灾害科普百科（点击词条查看）" /></h3>
            <div className="flex flex-wrap gap-2">
              {HAZARD_ENCYCLOPEDIA.map((e) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => setEncycId(e.id)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    encycId === e.id ? "border-sky-400 bg-sky-500/20 text-sky-300" : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 text-[var(--text-secondary)]"
                  )}
                >
                  {e.chipZh}
                </button>
              ))}
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-4 space-y-1">
              <div className="flex items-center justify-between">
                <strong className="text-sm font-display">{activeEncyc.chipZh}</strong>
                <span className="text-[10px] font-mono text-sky-400">{activeEncyc.source}</span>
              </div>
              <p className="text-xs leading-relaxed text-[var(--text-secondary)]">{activeEncyc.bodyZh}</p>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
