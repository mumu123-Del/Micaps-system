import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function hashString(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRandom(seed: string): () => number {
  let s = hashString(seed) || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatCoord(lat: number, lon: number): string {
  const ns = lat >= 0 ? "N" : "S";
  const ew = lon >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(2)}°${ns}, ${Math.abs(lon).toFixed(2)}°${ew}`;
}

export function formatUsd(value: number): string {
  if (value >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${Math.round(value).toLocaleString("en-US")}`;
  return `$${value.toFixed(0)}`;
}

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export type SpcCategory = "NONE" | "TSTM" | "MRGL" | "SLGT" | "ENH" | "MDT" | "HIGH";

export const SPC_CATEGORIES: Record<
  SpcCategory,
  { code: SpcCategory; en: string; zh: string; bg: string; fg: string; border: string; level: number }
> = {
  NONE: { code: "NONE", en: "No Thunder", zh: "无明显雷暴", bg: "#1e293b", fg: "#cbd5e1", border: "#334155", level: 0 },
  TSTM: { code: "TSTM", en: "General Thunder", zh: "一般雷暴", bg: "#c1e9c1", fg: "#14532d", border: "#86efac", level: 1 },
  MRGL: { code: "MRGL", en: "Marginal", zh: "边缘风险", bg: "#66a366", fg: "#ffffff", border: "#4d8a4d", level: 2 },
  SLGT: { code: "SLGT", en: "Slight", zh: "轻微风险", bg: "#ffe066", fg: "#422006", border: "#eab308", level: 3 },
  ENH: { code: "ENH", en: "Enhanced", zh: "加强风险", bg: "#ffa366", fg: "#431407", border: "#f97316", level: 4 },
  MDT: { code: "MDT", en: "Moderate", zh: "中等风险", bg: "#e06666", fg: "#ffffff", border: "#dc2626", level: 5 },
  HIGH: { code: "HIGH", en: "High", zh: "高风险", bg: "#ee99ee", fg: "#4a044e", border: "#d946ef", level: 6 },
};

export function classifySpcFromProbs(tor: number, hail: number, wind: number, lt = 0): SpcCategory {
  if (tor >= 30 || hail >= 60 || wind >= 60) return "HIGH";
  if (tor >= 15 || hail >= 45 || wind >= 45) return "MDT";
  if (tor >= 10 || hail >= 30 || wind >= 30) return "ENH";
  if (tor >= 5 || hail >= 15 || wind >= 15) return "SLGT";
  if (tor >= 2 || hail >= 5 || wind >= 5) return "MRGL";
  if (lt >= 10 || tor >= 0.5 || hail >= 1 || wind >= 1) return "TSTM";
  return "NONE";
}

export function riskBandFromScore(score: number): {
  band: "LOW" | "MODERATE" | "HIGH" | "CRITICAL" | "EXTREME";
  zh: string;
  color: string;
} {
  if (score >= 82) return { band: "EXTREME", zh: "极高风险", color: "#d946ef" };
  if (score >= 68) return { band: "CRITICAL", zh: "严重风险", color: "#ef4444" };
  if (score >= 50) return { band: "HIGH", zh: "高风险", color: "#f97316" };
  if (score >= 30) return { band: "MODERATE", zh: "中等风险", color: "#eab308" };
  return { band: "LOW", zh: "低风险", color: "#22c55e" };
}
