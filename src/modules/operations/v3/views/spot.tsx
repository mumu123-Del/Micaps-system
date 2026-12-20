"use client";
import { afterCommit } from '@/lib/afterCommit';
import { BusinessText } from '@/modules/operations/BusinessText';


import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck, Loader2, MapPin, Search, Trash2, Wind, Zap } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "@/modules/operations/v3/components/AppProvider";
import { SpcBadge } from "@/modules/operations/v3/components/SpcBadges";
import { formatCoord, type SpcCategory } from "@/modules/operations/v3/lib/utils";

interface SpotDay {
  day: number;
  date: string;
  tMax: number;
  tMin: number;
  rainMm: number;
  gustKmh: number;
  cape: number;
  tornado: number;
  hail: number;
  wind: number;
  lightning: number;
  category: SpcCategory;
}

interface SpotData {
  location: { name: string; lat: number; lon: number; elevationM: number };
  current?: { temperature_2m?: number; relative_humidity_2m?: number; wind_gusts_10m?: number; precipitation?: number };
  days: SpotDay[];
}

interface SavedLoc {
  id: number;
  name: string;
  country: string;
  lat: number;
  lon: number;
}

export default function SpotPage() {
  const { lang } = useApp();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Array<{ name: string; country: string; admin1?: string; lat: number; lon: number }>>([]);
  const [data, setData] = useState<SpotData | null>(null);
  const [loading, setLoading] = useState(false);
  const [watchlist, setWatchlist] = useState<SavedLoc[]>([]);
  const [saving, setSaving] = useState(false);

  const loadSpot = async (lat: number, lon: number, name: string) => {
    setLoading(true);
    setResults([]);
    try {
      const res = await fetch(`/api/operations/v3/spot?lat=${lat}&lon=${lon}&name=${encodeURIComponent(name)}`);
      const d = await res.json();
      if (d?.days) setData(d);
    } finally {
      setLoading(false);
    }
  };

  const loadWatchlist = async () => {
    const res = await fetch("/api/operations/v3/watchlist");
    const d = await res.json();
    if (Array.isArray(d.locations)) setWatchlist(d.locations);
  };

  useEffect(() => afterCommit(() => {
    loadSpot(35.47, -97.52, "Oklahoma City, USA");
    loadWatchlist();
  }), []);

  const search = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    const res = await fetch(`/api/operations/v3/spot?q=${encodeURIComponent(query.trim())}`);
    const d = await res.json();
    if (Array.isArray(d.results)) setResults(d.results);
  };

  const isSaved = data
    ? watchlist.some((w) => Math.abs(w.lat - data.location.lat) < 0.05 && Math.abs(w.lon - data.location.lon) < 0.05)
    : false;

  const saveCurrent = async () => {
    if (!data || isSaved || saving) return;
    setSaving(true);
    try {
      const parts = data.location.name.split(",");
      await fetch("/api/operations/v3/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: parts[0].trim(),
          country: parts.slice(1).join(",").trim(),
          lat: data.location.lat,
          lon: data.location.lon,
        }),
      });
      await loadWatchlist();
    } finally {
      setSaving(false);
    }
  };

  const removeLoc = async (id: number) => {
    await fetch(`/api/operations/v3/watchlist/${id}`, { method: "DELETE" });
    setWatchlist((prev) => prev.filter((w) => w.id !== id));
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 space-y-6">
      <div className="space-y-1.5">
        <p className="text-xs font-mono uppercase tracking-widest text-sky-400"><BusinessText text="单点天气诊断" /></p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold">
          <BusinessText text={lang === "zh" ? "全球任意点位 14 天强对流预报" : "14-Day Point Spot Forecast"} />
        </h1>
        <p className="text-sm text-[var(--text-muted)]">
          <BusinessText text={lang === "zh"
            ? "基于 Open-Meteo 实时 14 天 CAPE、阵风与降水要素，结合校准算法推演逐日龙卷、冰雹、大风与闪电概率。"
            : "Search any location on Earth for a 14-day severe-weather probability meteogram powered by live Open-Meteo ingredients."} />
        </p>
      </div>

      {/* Search + Watchlist */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-3">
          <form onSubmit={search} className="relative flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索城市（中文/英文）：上海、东京、Córdoba、Oklahoma City、Paris..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] pl-10 pr-4 py-2.5 text-sm outline-none focus:border-sky-400"
              />
            </div>
            <button type="submit" className="rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-sky-500"><BusinessText text="搜索" /></button>
          </form>

          {results.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
              {results.map((r, i) => (
                <button
                  key={`${r.lat}-${r.lon}-${i}`}
                  type="button"
                  onClick={() => loadSpot(r.lat, r.lon, `${r.name}${r.country ? `, ${r.country}` : ""}`)}
                  className="w-full flex items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-[var(--bg-subtle)]"
                >
                  <span>
                    <strong>{r.name}</strong>
                    <span className="ml-2 text-xs text-[var(--text-muted)]">{[r.admin1, r.country].filter(Boolean).join(", ")}</span>
                  </span>
                  <span className="font-mono text-xs text-[var(--text-muted)]">{formatCoord(r.lat, r.lon)}</span>
                </button>
              ))}
            </div>
          )}

          {loading && (
            <div className="flex items-center justify-center py-20 text-sm text-[var(--text-muted)] gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-sky-400" /><BusinessText text="正在获取 14 天大气要素…" /></div>
          )}

          {data && !loading && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-sky-400" />
                    <h2 className="font-display text-xl font-bold">{data.location.name}</h2>
                  </div>
                  <div className="text-xs font-mono text-[var(--text-muted)]">
                    {formatCoord(data.location.lat, data.location.lon)}<BusinessText text="· 海拔" />{data.location.elevationM} m
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-4 text-xs font-mono">
                    <span><BusinessText text="气温" /><strong className="text-[var(--text-primary)]">{data.current?.temperature_2m ?? "—"}<BusinessText text="°C" /></strong></span>
                    <span className="inline-flex items-center gap-1"><Wind className="h-3.5 w-3.5 text-orange-400" />{data.current?.wind_gusts_10m ?? "—"}<BusinessText text="km/h" /></span>
                    <span className="inline-flex items-center gap-1"><Zap className="h-3.5 w-3.5 text-sky-400" /><BusinessText text="降水" />{data.current?.precipitation ?? 0}<BusinessText text="mm" /></span>
                  </div>
                  <button
                    type="button"
                    onClick={saveCurrent}
                    disabled={isSaved || saving}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/10 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 disabled:opacity-60"
                  >
                    {isSaved ? <BookmarkCheck className="h-3.5 w-3.5" /> : <Bookmark className="h-3.5 w-3.5" />}
                    <BusinessText text={isSaved ? "已收藏" : "收藏点位"} />
                  </button>
                </div>
              </div>

              {/* 14-day SPC probability chart */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
                <h3 className="font-display text-sm font-bold"><BusinessText text="14 天分灾害概率曲线 (%)" /></h3>
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.days}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                      <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                      <YAxis tick={{ fontSize: 11, fill: "#94a3b8" }} unit="%" />
                      <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Area type="monotone" dataKey="tornado" name="龙卷风" stroke="#ef4444" fill="#ef4444" fillOpacity={0.2} strokeWidth={2} />
                      <Area type="monotone" dataKey="hail" name="冰雹" stroke="#eab308" fill="#eab308" fillOpacity={0.18} strokeWidth={2} />
                      <Area type="monotone" dataKey="wind" name="大风" stroke="#f97316" fill="#f97316" fillOpacity={0.15} strokeWidth={2} />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* CAPE & Gusts chart */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-3">
                <h3 className="font-display text-sm font-bold"><BusinessText text="对流有效位能 CAPE (J/kg) 与 降水 (mm)" /></h3>
                <div className="h-52 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.days}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                      <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} tick={{ fontSize: 11, fill: "#94a3b8" }} />
                      <YAxis yAxisId="left" tick={{ fontSize: 11, fill: "#94a3b8" }} />
                      <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11, fill: "#38bdf8" }} />
                      <Tooltip contentStyle={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar yAxisId="left" dataKey="cape" name="CAPE (J/kg)" fill="#a855f7" radius={[4, 4, 0, 0]} />
                      <Bar yAxisId="right" dataKey="rainMm" name="降水 (mm)" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Daily table */}
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 font-mono text-[var(--text-muted)]">
                    <tr>
                      <th className="px-3 py-2.5 text-left">日</th>
                      <th className="px-3 py-2.5 text-left"><BusinessText text="日期" /></th>
                      <th className="px-3 py-2.5 text-left"><BusinessText text="等级" /></th>
                      <th className="px-3 py-2.5 text-right"><BusinessText text="龙卷" /></th>
                      <th className="px-3 py-2.5 text-right"><BusinessText text="冰雹" /></th>
                      <th className="px-3 py-2.5 text-right"><BusinessText text="大风" /></th>
                      <th className="px-3 py-2.5 text-right"><BusinessText text="闪电" /></th>
                      <th className="px-3 py-2.5 text-right"><BusinessText text="CAPE" /></th>
                      <th className="px-3 py-2.5 text-right"><BusinessText text="阵风" /></th>
                      <th className="px-3 py-2.5 text-right"><BusinessText text="气温" /></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)] font-mono tabular-nums">
                    {data.days.map((d) => (
                      <tr key={d.day} className="hover:bg-[var(--bg-subtle)]/40">
                        <td className="px-3 py-2 font-bold">D{d.day}</td>
                        <td className="px-3 py-2 text-[var(--text-muted)]">{d.date}</td>
                        <td className="px-3 py-2"><SpcBadge category={d.category} compact /></td>
                        <td className="px-3 py-2 text-right text-red-400">{d.tornado}%</td>
                        <td className="px-3 py-2 text-right text-yellow-400">{d.hail}%</td>
                        <td className="px-3 py-2 text-right text-orange-400">{d.wind}%</td>
                        <td className="px-3 py-2 text-right text-sky-400">{d.lightning}%</td>
                        <td className="px-3 py-2 text-right">{d.cape}</td>
                        <td className="px-3 py-2 text-right">{d.gustKmh}<BusinessText text="km/h" /></td>
                        <td className="px-3 py-2 text-right">{d.tMin}–{d.tMax}<BusinessText text="°C" /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Watchlist sidebar */}
        <aside className="lg:col-span-4 space-y-3">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-bold"><BusinessText text="已收藏监测点位" /></h3>
              <span className="text-[11px] font-mono text-[var(--text-muted)]">{watchlist.length}</span>
            </div>
            <div className="space-y-2">
              {watchlist.map((w) => (
                <div
                  key={w.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 px-3 py-2"
                >
                  <button
                    type="button"
                    onClick={() => loadSpot(w.lat, w.lon, `${w.name}${w.country ? `, ${w.country}` : ""}`)}
                    className="text-left min-w-0 flex-1"
                  >
                    <div className="text-xs font-semibold truncate">{w.name}</div>
                    <div className="text-[10px] font-mono text-[var(--text-muted)] truncate">
                      {w.country} · {formatCoord(w.lat, w.lon)}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => removeLoc(w.id)}
                    className="p-1 text-[var(--text-muted)] hover:text-rose-400"
                    aria-label="Remove"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {watchlist.length === 0 && (
                <p className="text-xs text-[var(--text-muted)] py-4 text-center"><BusinessText text="暂无收藏，搜索城市后点击「收藏点位」。" /></p>
              )}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
