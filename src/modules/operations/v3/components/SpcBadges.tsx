"use client";
import { BusinessText } from '@/modules/operations/BusinessText';


import { PROB_LEGEND } from "@/modules/operations/v3/lib/anvilcast";
import { cn, SPC_CATEGORIES, type SpcCategory } from "@/modules/operations/v3/lib/utils";

export function SpcBadge({
  category,
  lang = "zh",
  compact = false,
}: {
  category: SpcCategory;
  lang?: import("../../BusinessLanguage").BusinessLanguage;
  compact?: boolean;
}) {
  const c = SPC_CATEGORIES[category] ?? SPC_CATEGORIES.NONE;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded font-mono font-bold tracking-wide border whitespace-nowrap",
        compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-0.5 text-xs"
      )}
      style={{ backgroundColor: c.bg, color: c.fg, borderColor: c.border }}
    >
      <span>{c.code}</span>
      {!compact && <span className="font-sans font-semibold">{lang === "zh" ? c.zh : c.en}</span>}
    </span>
  );
}

export function ProbBar({
  label,
  value,
  color,
  max = 60,
  sub,
}: {
  label: string;
  value: number;
  color: string;
  max?: number;
  sub?: string;
}) {
  const pct = Math.min(100, Math.max(2, (value / max) * 100));
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="text-[var(--text-secondary)] font-medium">{label}</span>
        <span className="font-mono font-bold tabular-nums text-[var(--text-primary)]">{value}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
        <div
          className="h-full rounded-full transition-all duration-300"
          style={{ width: `${pct}%`, backgroundColor: color }}
        />
      </div>
      {sub && <div className="text-[11px] text-[var(--text-muted)] truncate">{sub}</div>}
    </div>
  );
}

export function CigPatternDefs() {
  return (
    <defs>
      <pattern id="cig-notable" width="10" height="10" patternUnits="userSpaceOnUse">
        <circle cx="3" cy="3" r="1.1" fill="currentColor" opacity="0.7" />
        <circle cx="8" cy="8" r="1.1" fill="currentColor" opacity="0.7" />
      </pattern>
      <pattern id="cig-significant" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="8" stroke="currentColor" strokeWidth="1.8" opacity="0.75" />
      </pattern>
      <pattern id="cig-extreme" width="8" height="8" patternUnits="userSpaceOnUse">
        <path d="M0 0L8 8M8 0L0 8" stroke="currentColor" strokeWidth="1.3" opacity="0.85" />
      </pattern>
    </defs>
  );
}

export function CigCards({ lang = "zh" }: { lang?: import("../../BusinessLanguage").BusinessLanguage }) {
  const items = [
    {
      id: "notable",
      titleZh: "一般 · Notable",
      titleEn: "Notable",
      descZh: "稀疏点纹。强度略高于气候平均水平。",
      descEn: "Sparse dotting. Intensity a tick above climatology.",
      bg: "#ffe066",
      pattern: "url(#cig-notable)",
    },
    {
      id: "significant",
      titleZh: "显著 · Significant",
      titleEn: "Significant",
      descZh: "斜线纹。EF2+ 龙卷风、2″+ 冰雹、65kt+ 大风信号。",
      descEn: "Diagonal hatching. EF2+ tornado, 2″+ hail, 65kt+ wind signals.",
      bg: "#ffa366",
      pattern: "url(#cig-significant)",
    },
    {
      id: "extreme",
      titleZh: "极端 · Extreme",
      titleEn: "Extreme",
      descZh: "交叉线纹。高端配置——强对流爆发级环境。",
      descEn: "Cross-hatching. High-end setups — outbreak-level environments.",
      bg: "#e06666",
      pattern: "url(#cig-extreme)",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {items.map((it) => (
        <div
          key={it.id}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 flex items-start gap-3.5"
        >
          <svg className="h-14 w-14 shrink-0 rounded-lg border border-black/15 text-slate-900" viewBox="0 0 56 56">
            <CigPatternDefs />
            <rect width="56" height="56" fill={it.bg} />
            <rect width="56" height="56" fill={it.pattern} />
          </svg>
          <div className="space-y-1">
            <div className="font-display text-sm font-bold">{lang === "zh" ? it.titleZh : it.titleEn}</div>
            <p className="text-xs leading-relaxed text-[var(--text-muted)]">
              {lang === "zh" ? it.descZh : it.descEn}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

export function SpcLegendBar({ lang = "zh" }: { lang?: import("../../BusinessLanguage").BusinessLanguage }) {
  const cats: SpcCategory[] = ["TSTM", "MRGL", "SLGT", "ENH", "MDT", "HIGH"];
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px]">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[var(--text-muted)] mr-1"><BusinessText text={lang === "zh" ? "综合分级:" : "CAT:"} /></span>
        {cats.map((k) => (
          <SpcBadge key={k} category={k} lang={lang} compact />
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="font-mono text-[var(--text-muted)] mr-1"><BusinessText text={lang === "zh" ? "概率:" : "PROB:"} /></span>
        {PROB_LEGEND.slice()
          .reverse()
          .map((p) => (
            <span key={p.pct} className="inline-flex items-center gap-1 font-mono text-[10px]">
              <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: p.color }} />
              {p.pct}
            </span>
          ))}
      </div>
    </div>
  );
}
