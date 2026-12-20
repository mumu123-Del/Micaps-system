"use client";
import { BusinessText } from '@/modules/operations/BusinessText';


import { useEffect, useRef, useState } from "react";
import { Bot, Loader2, Send, Trash2, User } from "lucide-react";
import { SpcBadge } from "./SpcBadges";
import type { SpcCategory } from "@/modules/operations/v3/lib/utils";

interface Msg {
  id: number;
  role: "user" | "assistant";
  content: string;
  metaJson?: {
    category?: SpcCategory;
    tag?: string;
    probs?: { tornado: number; hail: number; wind: number; lightning: number };
  } | null;
  createdAt?: string;
}

const QUICK_QUESTIONS = [
  { q: "今天龙卷风风险怎么样？", sub: "查看第 1 天龙卷风概率与风险等级", icon: "🌪️" },
  { q: "冰雹概率是多少？", sub: "含大冰雹（2 英寸+）信号说明", icon: "🧊" },
  { q: "大风会很强吗？", sub: "破坏性大风概率与阵风提醒", icon: "💨" },
  { q: "未来14天展望怎么样？", sub: "逐日风险走势一览", icon: "🗓️" },
  { q: "东亚今天有强对流吗？", sub: "中国东部与日本列岛展望", icon: "🌏" },
  { q: "全球最强信号在哪里？", sub: "定位全球峰值概率与坐标", icon: "🌐" },
  { q: "什么是CIG条件强度？", sub: "点纹 / 斜线纹 / 交叉线纹解读", icon: "📐" },
  { q: "今天全球地震和地磁暴情况？", sub: "实时 USGS 地震与 NOAA Kp", icon: "⚡" },
  { q: "遇到龙卷风怎么避险？", sub: "强天气安全防护提醒", icon: "🛡️" },
];

function renderSimpleMarkdown(text: string) {
  const parts = text.split(/```([\s\S]*?)```/g);
  return parts.map((part, idx) => {
    if (idx % 2 === 1) {
      return (
        <pre key={idx} className="my-2 overflow-x-auto rounded-lg bg-slate-950/80 p-3 font-mono text-[11px] leading-relaxed text-sky-200 border border-white/10">
          {part.trim()}
        </pre>
      );
    }
    return (
      <div key={idx} className="whitespace-pre-wrap leading-relaxed">
        {part.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g).map((seg, i) => {
          if (seg.startsWith("**") && seg.endsWith("**")) {
            return <strong key={i} className="font-semibold text-[var(--text-primary)]">{seg.slice(2, -2)}</strong>;
          }
          if (seg.startsWith("`") && seg.endsWith("`")) {
            return <code key={i} className="rounded bg-sky-500/15 px-1 py-0.5 font-mono text-[11px] text-sky-300">{seg.slice(1, -1)}</code>;
          }
          if (seg.startsWith("*") && seg.endsWith("*")) {
            return <em key={i} className="text-[var(--text-muted)] not-italic text-[11px]">{seg.slice(1, -1)}</em>;
          }
          return <span key={i}>{seg}</span>;
        })}
      </div>
    );
  });
}

export function StormChatBot({ sessionId = "default" }: { sessionId?: string }) {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const nextLocalId = useRef(-2);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch(`/api/operations/v3/chat?sessionId=${encodeURIComponent(sessionId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.messages)) setMessages(d.messages);
      })
      .catch(() => {});
  }, [sessionId]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading]);

  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || loading) return;
    setInput("");
    setLoading(true);
    const tempId = nextLocalId.current;
    nextLocalId.current -= 2;
    setMessages((prev) => [...prev, { id: tempId, role: "user", content }]);
    try {
      const res = await fetch("/api/operations/v3/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId, message: content }),
      });
      const data = await res.json();
      if (data.user && data.assistant) {
        setMessages((prev) => [...prev.filter((m) => m.id !== tempId), data.user, data.assistant]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: tempId + 1, role: "assistant", content: "网络请求失败，请稍后重试。" },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const clearHistory = async () => {
    await fetch(`/api/operations/v3/chat?sessionId=${encodeURIComponent(sessionId)}`, { method: "DELETE" });
    setMessages([]);
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      <div className="lg:col-span-4 space-y-2.5">
        <div className="text-xs font-mono uppercase tracking-wider text-[var(--text-muted)]"><BusinessText text="你可以这样问" /></div>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-1">
          {QUICK_QUESTIONS.map((item) => (
            <button
              key={item.q}
              type="button"
              onClick={() => send(item.q)}
              className="text-left rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 hover:border-sky-400/50 hover:bg-sky-500/5 transition-colors"
            >
              <div className="text-xs font-semibold text-[var(--text-primary)]">
                {item.icon} {item.q}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-0.5">{item.sub}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="lg:col-span-8 flex flex-col rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden h-[560px]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-500/20 text-sky-400">
              <Bot className="h-4 w-4" />
            </span>
            <div>
              <div className="text-sm font-display font-bold flex items-center gap-2"><BusinessText text="风暴观察AI机器人 🤖" /><span className="inline-flex items-center gap-1 text-[10px] font-mono text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse-dot" /><BusinessText text="在线" /></span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)]"><BusinessText text="风暴中心格式概率展望 · 实时 USGS / NOAA 数据联动 · 记录已持久化" /></div>
            </div>
          </div>
          <button
            type="button"
            onClick={clearHistory}
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-1 text-[11px] text-[var(--text-muted)] hover:text-rose-400"
            title="清空对话"
          >
            <Trash2 className="h-3.5 w-3.5" /><BusinessText text="清空" /></button>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && (
            <div className="text-center text-xs text-[var(--text-muted)] py-12"><BusinessText text="点击左侧快捷问题，或在下方输入任意地区/灾害问题开始对话。" /></div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={`flex gap-2.5 ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              {m.role === "assistant" && (
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-sky-400">
                  <Bot className="h-3.5 w-3.5" />
                </span>
              )}
              <div
                className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] ${
                  m.role === "user"
                    ? "bg-sky-600 text-white rounded-br-sm"
                    : "bg-[var(--bg-subtle)] text-[var(--text-secondary)] border border-[var(--border-subtle)] rounded-bl-sm"
                }`}
              >
                {m.role === "assistant" && m.metaJson?.category && (
                  <div className="mb-2 flex items-center gap-2">
                    <SpcBadge category={m.metaJson.category} compact />
                    {m.metaJson.tag && (
                      <span className="text-[10px] font-mono text-[var(--text-muted)]">{m.metaJson.tag}</span>
                    )}
                  </div>
                )}
                {renderSimpleMarkdown(m.content)}
                {m.role === "assistant" && m.metaJson?.probs && (
                  <div className="mt-2.5 grid grid-cols-4 gap-1.5 border-t border-[var(--border-subtle)] pt-2 text-center font-mono text-[10px]">
                    <div className="rounded bg-red-500/10 py-1 text-red-400"><BusinessText text="龙卷" />{m.metaJson.probs.tornado}%</div>
                    <div className="rounded bg-yellow-500/10 py-1 text-yellow-400"><BusinessText text="冰雹" />{m.metaJson.probs.hail}%</div>
                    <div className="rounded bg-orange-500/10 py-1 text-orange-400"><BusinessText text="大风" />{m.metaJson.probs.wind}%</div>
                    <div className="rounded bg-sky-500/10 py-1 text-sky-400"><BusinessText text="闪电" />{m.metaJson.probs.lightning}%</div>
                  </div>
                )}
              </div>
              {m.role === "user" && (
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-700 text-slate-200">
                  <User className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
          ))}
          {loading && (
            <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" /><BusinessText text="风暴观察AI机器人正在检索最新展望与实时观测…" /></div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
          className="flex items-center gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3"
        >
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="输入问题，例如：南美洲第5天冰雹风险？或 今天全球地震情况？"
            className="flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2 text-sm outline-none focus:border-sky-400"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-sky-600 px-4 text-sm font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" /><BusinessText text="发送" /></button>
        </form>
        <div className="px-4 py-1.5 text-[10px] text-[var(--text-muted)] bg-[var(--bg-subtle)]/60 border-t border-[var(--border-subtle)]"><BusinessText text="提示：机器人基于最新展望与公开实时观测作答，不是官方预警。真实天气请以官方预警为准。｜ 实验性辅助资料 · 请以官方预警为准" /></div>
      </div>
    </div>
  );
}
