"use client";
import { BusinessText } from '@/modules/operations/BusinessText';


import { useMemo } from "react";
import { geoMercator, geoNaturalEarth1, geoPath, geoGraticule10 } from "d3-geo";
import { feature } from "topojson-client";
import type { Topology, GeometryCollection } from "topojson-specification";
import worldAtlas from "world-atlas/countries-110m.json";
import { HAZARD_BY_ID, REGION_BY_ID, type RegionDaySummary } from "@/modules/operations/v3/lib/anvilcast";
import { seededRandom, SPC_CATEGORIES } from "@/modules/operations/v3/lib/utils";
import { CigPatternDefs } from "./SpcBadges";

const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection }>;
const countriesGeo = feature(topo, topo.objects.countries);

export function VectorOutlookMap({
  regionId,
  hazard,
  summary,
  theme = "dark",
  className = "",
}: {
  regionId: string;
  hazard: string;
  summary: RegionDaySummary;
  theme?: "dark" | "light";
  className?: string;
}) {
  const region = REGION_BY_ID[regionId] ?? REGION_BY_ID.global;
  const haz = HAZARD_BY_ID[hazard] ?? HAZARD_BY_ID.categorical;
  const W = 900;
  const H = 520;

  const { pathGen, projection, graticulePath } = useMemo(() => {
    const proj =
      region.id === "global"
        ? geoNaturalEarth1().scale(160).translate([W / 2, H / 2 + 12])
        : geoMercator().center(region.center).scale(region.scale).translate([W / 2, H / 2]);
    const pg = geoPath(proj);
    return { pathGen: pg, projection: proj, graticulePath: pg(geoGraticule10()) ?? "" };
  }, [region]);

  const peakKey =
    hazard === "categorical" || hazard === "hazards" || hazard.startsWith("quarter_")
      ? "hail"
      : (hazard as keyof RegionDaySummary["peaks"]);
  const primaryPeak = summary.peaks[peakKey] ?? summary.peaks.hail;
  const secondaryPeak = summary.peaks.tornado;
  const tertiaryPeak = summary.peaks.wind;

  const contours = useMemo(() => {
    const rng = seededRandom(`vec:${summary.run}:${regionId}:${hazard}:${summary.day}`);
    const pts = [primaryPeak, secondaryPeak, tertiaryPeak];
    const isCat = hazard === "categorical" || hazard === "quarter_categorical";
    const catColors = [
      SPC_CATEGORIES.TSTM.bg,
      SPC_CATEGORIES.MRGL.bg,
      SPC_CATEGORIES.SLGT.bg,
      SPC_CATEGORIES.ENH.bg,
      SPC_CATEGORIES.MDT.bg,
      SPC_CATEGORIES.HIGH.bg,
    ];
    const maxLvl = SPC_CATEGORIES[summary.category].level;
    const blobs: Array<{ cx: number; cy: number; rx: number; ry: number; rot: number; fill: string; op: number; hatch?: string }> = [];

    pts.forEach((p, idx) => {
      const xy = projection([p.lon, p.lat]);
      if (!xy) return;
      const [cx, cy] = xy;
      const baseR = (idx === 0 ? 115 : idx === 1 ? 78 : 92) * (region.id === "global" ? 0.55 : 1);
      const rot = -28 + rng() * 56;
      if (isCat) {
        const rings = Math.max(1, Math.min(maxLvl, idx === 0 ? maxLvl : Math.max(1, maxLvl - idx)));
        for (let r = 0; r < rings; r++) {
          const frac = 1 - r * 0.19;
          blobs.push({
            cx,
            cy,
            rx: baseR * frac * (1.2 + rng() * 0.25),
            ry: baseR * frac * (0.7 + rng() * 0.2),
            rot,
            fill: catColors[Math.min(catColors.length - 1, r)],
            op: 0.72,
            hatch:
              idx === 0 && r === rings - 1 && summary.cig !== "NONE"
                ? `url(#cig-${summary.cig.toLowerCase()})`
                : undefined,
          });
        }
      } else {
        const intensity = Math.min(1, p.value / (hazard === "lightning" ? 95 : 45));
        const rings = intensity > 0.6 ? 4 : intensity > 0.25 ? 3 : 2;
        for (let r = 0; r < rings; r++) {
          const frac = 1 - r * 0.24;
          blobs.push({
            cx,
            cy,
            rx: baseR * frac * (1.15 + rng() * 0.3),
            ry: baseR * frac * (0.68 + rng() * 0.22),
            rot,
            fill: haz.color,
            op: 0.2 + r * 0.16,
            hatch:
              idx === 0 && r === rings - 1 && summary.cig !== "NONE" && intensity > 0.3
                ? `url(#cig-${summary.cig.toLowerCase()})`
                : undefined,
          });
        }
      }
    });
    return blobs;
  }, [summary, regionId, hazard, projection, primaryPeak, secondaryPeak, tertiaryPeak, haz.color, region.id]);

  const peakXY = projection([primaryPeak.lon, primaryPeak.lat]);
  const bg = theme === "dark" ? "#0b1220" : "#e8eef5";
  const land = theme === "dark" ? "#1b263b" : "#f8fafc";
  const stroke = theme === "dark" ? "#334155" : "#94a3b8";
  const grid = theme === "dark" ? "rgba(148,163,184,0.12)" : "rgba(71,85,105,0.14)";

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className={`w-full h-auto block select-none ${theme === "dark" ? "text-slate-950" : "text-slate-900"} ${className}`}
      role="img"
      aria-label={`${region.en} Day ${summary.day} ${haz.en} vector outlook`}
    >
      <CigPatternDefs />
      <rect width={W} height={H} fill={bg} />
      <path d={graticulePath} fill="none" stroke={grid} strokeWidth={0.7} />

      <g>
        {countriesGeo.features.map((f, i) => (
          <path
            key={String(f.id ?? i)}
            d={pathGen(f) ?? ""}
            fill={land}
            stroke={stroke}
            strokeWidth={0.6}
          />
        ))}
      </g>

      <g>
        {contours.map((b, i) => (
          <g key={i} transform={`rotate(${b.rot} ${b.cx} ${b.cy})`}>
            <ellipse
              cx={b.cx}
              cy={b.cy}
              rx={b.rx}
              ry={b.ry}
              fill={b.fill}
              fillOpacity={b.op}
              stroke={theme === "dark" ? "rgba(15,23,42,0.45)" : "rgba(15,23,42,0.3)"}
              strokeWidth={1}
            />
            {b.hatch && <ellipse cx={b.cx} cy={b.cy} rx={b.rx} ry={b.ry} fill={b.hatch} />}
          </g>
        ))}
      </g>

      {/* Re-stroke coastlines above translucent contours */}
      <g pointerEvents="none">
        {countriesGeo.features.map((f, i) => (
          <path
            key={`s-${String(f.id ?? i)}`}
            d={pathGen(f) ?? ""}
            fill="none"
            stroke={stroke}
            strokeWidth={0.45}
            strokeOpacity={0.65}
          />
        ))}
      </g>

      {peakXY && (
        <g transform={`translate(${peakXY[0]}, ${peakXY[1]})`}>
          <circle r={6} fill="#ef4444" stroke="#ffffff" strokeWidth={2} />
          <rect x={10} y={-14} width={118} height={24} rx={5} fill="rgba(15,23,42,0.88)" stroke="rgba(148,163,184,0.35)" />
          <text x={18} y={2} fill="#f8fafc" fontSize={11} fontFamily="monospace" fontWeight={700}><BusinessText text="PEAK" />{primaryPeak.value}% {haz.abbr}
          </text>
        </g>
      )}

      <g transform="translate(14, 16)">
        <rect width={285} height={28} rx={6} fill="rgba(15,23,42,0.82)" stroke="rgba(148,163,184,0.28)" />
        <text x={12} y={18} fill="#e2e8f0" fontSize={11.5} fontFamily="monospace" fontWeight={600}><BusinessText text="VECTOR SPC ·" />{region.en.toUpperCase()}<BusinessText text="· D" />{String(summary.day).padStart(2, "0")} · {haz.abbr}
        </text>
      </g>
    </svg>
  );
}

export function WorldCoverageMap() {
  const W = 720;
  const H = 360;
  const proj = useMemo(() => geoNaturalEarth1().scale(132).translate([W / 2, H / 2 + 10]), []);
  const pg = useMemo(() => geoPath(proj), [proj]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded-xl border border-[var(--border-subtle)] bg-[#0b1220]">
      <path d={pg(geoGraticule10()) ?? ""} fill="none" stroke="rgba(148,163,184,0.1)" strokeWidth={0.6} />
      {countriesGeo.features.map((f, i) => {
        const isUsa = String(f.id) === "840";
        return (
          <path
            key={String(f.id ?? i)}
            d={pg(f) ?? ""}
            fill={isUsa ? "#f59e0b" : "#0284c7"}
            fillOpacity={isUsa ? 0.92 : 0.42}
            stroke="#0f172a"
            strokeWidth={0.6}
          />
        );
      })}
    </svg>
  );
}
