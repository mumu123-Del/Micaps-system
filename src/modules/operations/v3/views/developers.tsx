"use client";
import { afterCommit } from '@/lib/afterCommit';
import { BusinessText } from '@/modules/operations/BusinessText';


import { useEffect, useState } from "react";
import { Check, Copy, KeyRound, Loader2, Play, Plus, Power, Trash2 } from "lucide-react";
import { DATA_PACKAGES } from "@/modules/operations/v3/lib/geohazard";
import { cn } from "@/modules/operations/v3/lib/utils";

interface ApiKeyItem {
  id: number;
  name: string;
  keyPrefix: string;
  tier: string;
  dailyQuota: number;
  requestsToday: number;
  totalRequests: number;
  isActive: boolean;
  createdAt: string;
}

interface UsageLog {
  id: number;
  apiKeyId: number;
  endpoint: string;
  statusCode: number;
  latencyMs: number;
  createdAt: string;
}

const ENDPOINTS = [
  { method: "GET", path: "/api/operations/v3/v1/risk?lat=35.68&lon=139.69&value=680000&name=Tokyo", desc: "Brain 7 信号综合风险评分 + AAL/PML 经济损失测算" },
  { method: "GET", path: "/api/operations/v3/v1/forecast?region=usa&day=1", desc: "Anvilcast 最新一期指定区域与预报日峰值概率展望" },
  { method: "GET", path: "/api/operations/v3/v1/earthquakes?period=day", desc: "USGS 实时全球 M2.5+ 地震事件流 (day/week/month)" },
  { method: "GET", path: "/api/operations/v3/v1/space-weather", desc: "NOAA SWPC 实时 Kp 指数、G 等级与太阳风参数" },
  { method: "GET", path: "/api/operations/v3/v1/usage", desc: "查询当前 API 密钥今日剩余配额与累计调用量" },
];

const DEMO_KEY = '';

export default function DevelopersPage() {
  const [keys, setKeys] = useState<ApiKeyItem[]>([]);
  const [logs, setLogs] = useState<UsageLog[]>([]);
  const [name, setName] = useState("");
  const [tier, setTier] = useState<"trial" | "underwriting" | "enterprise">("underwriting");
  const [newRawKey, setNewRawKey] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [tryKey, setTryKey] = useState(DEMO_KEY);
  const [tryUrl, setTryUrl] = useState(ENDPOINTS[0].path);
  const [tryLoading, setTryLoading] = useState(false);
  const [tryResp, setTryResp] = useState<string>("");

  const load = async () => {
    const res = await fetch("/api/operations/v3/keys");
    const d = await res.json();
    if (Array.isArray(d.keys)) setKeys(d.keys);
    if (Array.isArray(d.logs)) setLogs(d.logs);
  };

  useEffect(() => afterCommit(() => {
    load();
  }), []);

  const createKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const res = await fetch("/api/operations/v3/keys", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), tier }),
    });
    const d = await res.json();
    if (d.rawKey) {
      setNewRawKey(d.rawKey);
      setTryKey(d.rawKey);
      setName("");
      await load();
    }
  };

  const toggleKey = async (k: ApiKeyItem) => {
    await fetch(`/api/operations/v3/keys/${k.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !k.isActive }),
    });
    await load();
  };

  const deleteKey = async (id: number) => {
    await fetch(`/api/operations/v3/keys/${id}`, { method: "DELETE" });
    await load();
  };

  const runTry = async () => {
    setTryLoading(true);
    setTryResp("");
    try {
      const res = await fetch(tryUrl, { headers: { "x-api-key": tryKey } });
      const json = await res.json();
      setTryResp(`HTTP ${res.status}\n` + JSON.stringify(json, null, 2));
      await load();
    } catch (err) {
      setTryResp(String(err));
    } finally {
      setTryLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-6 space-y-10">
      <div className="space-y-1.5">
        <p className="text-xs font-mono uppercase tracking-widest text-sky-400"><BusinessText text="Developer Portal · REST API &amp; Data Packages" /></p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold"><BusinessText text="开发者 API 文档与密钥管理" /></h1>
        <p className="text-sm text-[var(--text-muted)]"><BusinessText text="创建真实 API 密钥，程序化调用 7 信号风险引擎、14 天强天气展望、USGS 地震与 NOAA 空间天气流，实时记录配额与调用日志。" /></p>
      </div>

      {/* API Keys CRUD + Try-It */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-6 space-y-4">
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
            <h2 className="font-display text-base font-bold flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-sky-400" /><BusinessText text="创建 API 密钥" /></h2>
            <form onSubmit={createKey} className="flex flex-wrap gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="密钥名称（如：生产核保服务）"
                className="flex-1 min-w-[160px] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 text-xs outline-none focus:border-sky-400"
                required
              />
              <select
                value={tier}
                onChange={(e) => setTier(e.target.value as typeof tier)}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 text-xs outline-none"
              >
                <option value="trial" className="bg-slate-900"><BusinessText text="Trial (200/day)" /></option>
                <option value="underwriting" className="bg-slate-900"><BusinessText text="Underwriting (1,000/day)" /></option>
                <option value="enterprise" className="bg-slate-900"><BusinessText text="Enterprise (20,000/day)" /></option>
              </select>
              <button type="submit" className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500">
                <Plus className="h-3.5 w-3.5" /><BusinessText text="签发" /></button>
            </form>

            {newRawKey && (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-1.5">
                <div className="text-[11px] text-emerald-300 font-semibold"><BusinessText text="新密钥已生成（仅显示一次，请妥善保存）：" /></div>
                <div className="flex items-center justify-between gap-2 font-mono text-xs break-all">
                  <span>{newRawKey}</span>
                  <button
                    type="button"
                    onClick={() => { navigator.clipboard.writeText(newRawKey); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
                    className="shrink-0 rounded bg-emerald-600/30 p-1.5"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2">
              {keys.map((k) => {
                const pct = Math.min(100, (k.requestsToday / k.dailyQuota) * 100);
                return (
                  <div key={k.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-semibold">{k.name}</div>
                        <div className="text-[10px] font-mono text-[var(--text-muted)]">
                          {k.keyPrefix} · {k.tier.toUpperCase()}<BusinessText text="· 累计" />{k.totalRequests} 次
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => toggleKey(k)} className={cn("rounded p-1.5 border", k.isActive ? "border-emerald-500/30 text-emerald-400" : "border-slate-500/30 text-slate-500")} title={k.isActive ? "停用" : "启用"}>
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        <button type="button" onClick={() => deleteKey(k.id)} className="rounded p-1.5 border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-rose-400" title="删除">
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between text-[10px] font-mono text-[var(--text-muted)]">
                        <span><BusinessText text="今日配额" /></span>
                        <span>{k.requestsToday} / {k.dailyQuota}</span>
                      </div>
                      <div className="h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                        <div className="h-full bg-sky-500 rounded-full" style={{ width: `${Math.max(1, pct)}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-2">
            <h3 className="font-display text-sm font-bold"><BusinessText text="最近调用日志" /></h3>
            <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border-subtle)] text-[11px] font-mono">
              {logs.map((l) => (
                <div key={l.id} className="flex items-center justify-between py-1.5">
                  <span className="truncate">{l.endpoint}</span>
                  <span className={l.statusCode === 200 ? "text-emerald-400" : "text-rose-400"}>
                    {l.statusCode} · {l.latencyMs}<BusinessText text="ms" /></span>
                </div>
              ))}
              {logs.length === 0 && <div className="py-4 text-center text-[var(--text-muted)]"><BusinessText text="暂无调用记录，使用右侧控制台发起测试。" /></div>}
            </div>
          </div>
        </div>

        {/* Live Try-It Console */}
        <div className="lg:col-span-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 space-y-4">
          <h2 className="font-display text-base font-bold"><BusinessText text="交互式 API 测试控制台" /></h2>
          <div className="space-y-2">
            <label className="block text-[11px] font-mono text-[var(--text-muted)]"><BusinessText text="x-api-key（已预填公开演示密钥）" /></label>
            <input
              value={tryKey}
              onChange={(e) => setTryKey(e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 font-mono text-xs outline-none focus:border-sky-400"
            />
          </div>
          <div className="space-y-1.5">
            {ENDPOINTS.map((ep) => (
              <button
                key={ep.path}
                type="button"
                onClick={() => setTryUrl(ep.path)}
                className={cn(
                  "w-full text-left rounded-lg border px-3 py-2 text-xs transition-colors",
                  tryUrl === ep.path ? "border-sky-400 bg-sky-500/10" : "border-[var(--border-subtle)] bg-[var(--bg-subtle)]/30"
                )}
              >
                <div className="font-mono text-[11px] text-sky-400">{ep.method} {ep.path}</div>
                <div className="text-[11px] text-[var(--text-muted)]">{ep.desc}</div>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={tryUrl}
              onChange={(e) => setTryUrl(e.target.value)}
              className="flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-3 py-2 font-mono text-xs outline-none focus:border-sky-400"
            />
            <button
              type="button"
              onClick={runTry}
              disabled={tryLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {tryLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}<BusinessText text="发送请求" /></button>
          </div>
          <pre className="h-72 overflow-auto rounded-xl border border-white/10 bg-slate-950 p-3 font-mono text-[11px] text-emerald-300 leading-relaxed">
            {tryResp || "// 点击「发送请求」查看实时 JSON 响应..."}
          </pre>
        </div>
      </div>

      {/* Data Packages (Pandita) */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-bold"><BusinessText text="数据套餐 · Data Packages" /></h2>
        <div className="grid gap-4 lg:grid-cols-3">
          {DATA_PACKAGES.map((pkg) => (
            <div key={pkg.badge} className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <span className="inline-block rounded-full bg-sky-500/15 px-2.5 py-0.5 text-[10px] font-mono text-sky-400">
                  {pkg.badge}
                </span>
                <div>
                  <h3 className="font-display text-xl font-bold">{pkg.titleZh}</h3>
                  <p className="text-xs text-[var(--text-muted)]">{pkg.subtitleZh}</p>
                </div>
                <div className="font-mono text-sm font-bold text-amber-400">{pkg.quota} · {pkg.priceZh}</div>
                <ul className="space-y-2 text-xs text-[var(--text-secondary)]">
                  {pkg.features.map((f) => (
                    <li key={f} className="flex items-start gap-2">
                      <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400 mt-0.5" />
                      <span>{f}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTier(pkg.tier);
                  setName(`${pkg.titleEn} Key`);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className="w-full rounded-xl border border-sky-400/40 bg-sky-500/10 py-2.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20"
              ><BusinessText text="立即签发此档位测试密钥 →" /></button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
