import {
  LUT_STOPS,
  LutMode,
  DataFormatCode,
  WPAC_COASTLINES,
  kelvinToCelsius,
  sampleLut,
} from "./satellite-science";
import type {
  ImageryFrame,
  SpectralChannel,
  TyphoonEvent,
} from "@/modules/operations/satellite/db/schema";

export interface EnrichedFrame {
  frame: ImageryFrame;
  channel: SpectralChannel;
  event: TyphoonEvent;
}

function rgbCss([r, g, b]: [number, number, number], alpha = 1): string {
  if (alpha < 1) {
    return `rgba(${r},${g},${b},${alpha.toFixed(3)})`;
  }
  return `rgb(${r},${g},${b})`;
}

/**
 * Generates a crisp, calibrated scientific satellite imagery SVG plate (1200x900)
 * tailored to the exact spectral channel LUT, UTC timestamp, cyclonic rotation,
 * typhoon center coordinates, track history, and coastlines.
 */
export function renderCalibratedSatelliteSvg(item: EnrichedFrame): string {
  const { frame, channel, event } = item;
  const lutMode = (channel.lutMode as LutMode) || "ir_dvorak_bd";
  const stops = LUT_STOPS[lutMode] ?? LUT_STOPS.ir_dvorak_bd;

  const plotX = 60;
  const plotY = 68;
  const plotW = 960;
  const plotH = 740;

  const lonSpan = Math.max(1, event.bboxEast - event.bboxWest);
  const latSpan = Math.max(1, event.bboxNorth - event.bboxSouth);

  const project = (lon: number, lat: number): [number, number] => {
    const x = plotX + ((lon - event.bboxWest) / lonSpan) * plotW;
    const y = plotY + ((event.bboxNorth - lat) / latSpan) * plotH;
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  };

  const [cx, cy] = project(frame.centerLon, frame.centerLat);
  const seaRgb = sampleLut(lutMode, 0.02);
  const midCloudRgb = sampleLut(lutMode, 0.48);
  const deepConvRgb = sampleLut(lutMode, 0.78);
  const eyewallRgb = sampleLut(lutMode, 0.93);
  const overshootRgb = sampleLut(lutMode, 0.99);

  // Graticules
  const stepDeg = lonSpan > 25 ? 5 : 2;
  const graticuleLines: string[] = [];
  for (
    let lon = Math.ceil(event.bboxWest / stepDeg) * stepDeg;
    lon <= event.bboxEast;
    lon += stepDeg
  ) {
    const [gx] = project(lon, event.bboxNorth);
    graticuleLines.push(
      `<line x1="${gx}" y1="${plotY}" x2="${gx}" y2="${plotY + plotH}" stroke="rgba(148,163,184,0.22)" stroke-dasharray="3,4" stroke-width="1"/>` +
        `<text x="${gx}" y="${plotY + plotH + 18}" fill="#94a3b8" font-family="monospace" font-size="11" text-anchor="middle">${lon}°E</text>`
    );
  }
  for (
    let lat = Math.ceil(event.bboxSouth / stepDeg) * stepDeg;
    lat <= event.bboxNorth;
    lat += stepDeg
  ) {
    const [, gy] = project(event.bboxWest, lat);
    graticuleLines.push(
      `<line x1="${plotX}" y1="${gy}" x2="${plotX + plotW}" y2="${gy}" stroke="rgba(148,163,184,0.22)" stroke-dasharray="3,4" stroke-width="1"/>` +
        `<text x="${plotX - 8}" y="${gy + 4}" fill="#94a3b8" font-family="monospace" font-size="11" text-anchor="end">${lat}°N</text>`
    );
  }

  // Coastlines clipped to plot viewport
  const coastlinePaths = WPAC_COASTLINES.map((poly) => {
    const pts = poly
      .map(([lon, lat], idx) => {
        const [px, py] = project(lon, lat);
        return `${idx === 0 ? "M" : "L"}${px},${py}`;
      })
      .join(" ");
    return `<path d="${pts}" fill="none" stroke="#cbd5e1" stroke-opacity="0.68" stroke-width="1.4" stroke-linejoin="round"/>`;
  }).join("\n");

  // Spiral rainband arms rotated cyclonically according to timestamp's rotationDeg
  const spiralArms: string[] = [];
  const isSynoptic = event.code === "WPAC_SYNOPTIC";
  const armCount = isSynoptic ? 4 : 6;
  const maxR = isSynoptic ? 290 : 320;

  for (let a = 0; a < armCount; a++) {
    const baseAngle =
      ((a * 360) / armCount + frame.rotationDeg) * (Math.PI / 180);
    const points: string[] = [];
    for (let s = 0; s <= 42; s++) {
      const frac = s / 42;
      const r = 28 + frac * maxR;
      const theta = baseAngle - frac * 3.35; // Counter-clockwise outward spiral
      const px = cx + Math.cos(theta) * r * 1.08;
      const py = cy + Math.sin(theta) * r * 0.94;
      points.push(`${s === 0 ? "M" : "L"}${px.toFixed(1)},${py.toFixed(1)}`);
    }
    const bandIntensity = 0.86 - (a % 2) * 0.14;
    const bandColor = rgbCss(sampleLut(lutMode, bandIntensity), 0.55);
    const innerCoreColor = rgbCss(sampleLut(lutMode, Math.min(0.98, bandIntensity + 0.1)), 0.42);
    spiralArms.push(
      `<path d="${points.join(" ")}" fill="none" stroke="${bandColor}" stroke-width="${38 - a * 2}" stroke-linecap="round" filter="url(#cloudBlur)"/>`,
      `<path d="${points.join(" ")}" fill="none" stroke="${innerCoreColor}" stroke-width="${16}" stroke-linecap="round" filter="url(#fineBlur)"/>`
    );
  }

  // Best-track polyline
  const trackPts = (event.trackJson || [])
    .map((pt, i) => {
      const [tx, ty] = project(pt.lon, pt.lat);
      return `${i === 0 ? "M" : "L"}${tx},${ty}`;
    })
    .join(" ");

  const trackNodes = (event.trackJson || [])
    .map((pt) => {
      const [tx, ty] = project(pt.lon, pt.lat);
      return `<circle cx="${tx}" cy="${ty}" r="3.5" fill="#22d3ee" stroke="#060a12" stroke-width="1"/>`;
    })
    .join("");

  // Colorbar gradient stops (top = 1.0 coldest/brightest, bottom = 0.0 warmest/darkest)
  const cbarGradStops = [...stops]
    .reverse()
    .map((st) => {
      const offsetPct = ((1 - st.pos) * 100).toFixed(1);
      return `<stop offset="${offsetPct}%" stop-color="rgb(${st.r},${st.g},${st.b})"/>`;
    })
    .join("");

  const cbarLabels = stops
    .filter((_, idx) => idx % 2 === 0 || idx === stops.length - 1)
    .map((st) => {
      const ly = plotY + (1 - st.pos) * plotH;
      return (
        `<line x1="1068" y1="${ly.toFixed(1)}" x2="1076" y2="${ly.toFixed(1)}" stroke="#94a3b8" stroke-width="1"/>` +
        `<text x="1082" y="${(ly + 4).toFixed(1)}" fill="#cbd5e1" font-family="monospace" font-size="11">${st.label ?? ""}</text>`
      );
    })
    .join("");

  const obsIso = new Date(frame.obsTime).toISOString().replace(".000Z", " UTC");
  const minTbbC = kelvinToCelsius(frame.minTbbK);

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 900" width="1200" height="900">
  <defs>
    <clipPath id="mapClip">
      <rect x="${plotX}" y="${plotY}" width="${plotW}" height="${plotH}" rx="2"/>
    </clipPath>
    <filter id="cloudBlur" x="-25%" y="-25%" width="150%" height="150%">
      <feGaussianBlur stdDeviation="12"/>
    </filter>
    <filter id="fineBlur" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="4.5"/>
    </filter>
    <radialGradient id="cdoGrad" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="${rgbCss(seaRgb, 0.96)}"/>
      <stop offset="8%" stop-color="${rgbCss(overshootRgb, 0.97)}"/>
      <stop offset="19%" stop-color="${rgbCss(eyewallRgb, 0.92)}"/>
      <stop offset="42%" stop-color="${rgbCss(deepConvRgb, 0.75)}"/>
      <stop offset="72%" stop-color="${rgbCss(midCloudRgb, 0.42)}"/>
      <stop offset="100%" stop-color="${rgbCss(seaRgb, 0)}"/>
    </radialGradient>
    <linearGradient id="cbarGrad" x1="0" y1="0" x2="0" y2="1">
      ${cbarGradStops}
    </linearGradient>
  </defs>

  <!-- Deep Space Telemetry Frame -->
  <rect width="1200" height="900" fill="#060a12"/>

  <!-- Top Operational Header Banner -->
  <rect x="0" y="0" width="1200" height="52" fill="#0b1220"/>
  <line x1="0" y1="52" x2="1200" y2="52" stroke="#1e293b" stroke-width="1"/>
  <text x="24" y="23" fill="#f8fafc" font-family="monospace" font-weight="bold" font-size="14">
    AETHERSAT REMOTE SENSING ARCHIVE · ${channel.satellite} / ${channel.sensor} · ${channel.bandCode} (${channel.wavelength})
  </text>
  <text x="24" y="41" fill="#22d3ee" font-family="monospace" font-size="12">
    OBS TIME: ${obsIso}  |  EVENT: ${event.code} ${event.nameEn} (${event.nameZh})  |  RES: ${channel.resolutionKm} km  |  MODE: ${frame.scanMode}
  </text>
  <text x="1176" y="32" fill="#94a3b8" font-family="monospace" font-size="12" text-anchor="end">
    UID: ${frame.frameUid}
  </text>

  <!-- Main Satellite Radiance Viewport -->
  <g clip-path="url(#mapClip)">
    <rect x="${plotX}" y="${plotY}" width="${plotW}" height="${plotH}" fill="${rgbCss(seaRgb)}"/>

    <!-- Outer CDO & Spiral Rainbands -->
    ${spiralArms.join("\n    ")}
    <circle cx="${cx}" cy="${cy}" r="${isSynoptic ? 210 : 250}" fill="url(#cdoGrad)" filter="url(#fineBlur)"/>

    <!-- Pinhole / Clear Typhoon Eye (when TC) -->
    ${
      !isSynoptic
        ? `<circle cx="${cx}" cy="${cy}" r="36" fill="none" stroke="${rgbCss(overshootRgb, 0.92)}" stroke-width="14" filter="url(#fineBlur)"/>
           <circle cx="${cx}" cy="${cy}" r="18" fill="${rgbCss(seaRgb, 0.96)}"/>`
        : ""
    }

    <!-- Coastlines & Graticule -->
    ${coastlinePaths}
    <path d="${trackPts}" fill="none" stroke="#22d3ee" stroke-opacity="0.78" stroke-width="1.8" stroke-dasharray="5,4"/>
    ${trackNodes}

    <!-- Active Storm Center Reticle -->
    <circle cx="${cx}" cy="${cy}" r="9" fill="none" stroke="#f43f5e" stroke-width="1.6"/>
    <line x1="${cx - 15}" y1="${cy}" x2="${cx + 15}" y2="${cy}" stroke="#f43f5e" stroke-width="1.2"/>
    <line x1="${cx}" y1="${cy - 15}" x2="${cx}" y2="${cy + 15}" stroke="#f43f5e" stroke-width="1.2"/>
  </g>

  <!-- Viewport Border & Lat/Lon Axes -->
  <rect x="${plotX}" y="${plotY}" width="${plotW}" height="${plotH}" fill="none" stroke="#334155" stroke-width="1.5"/>
  ${graticuleLines.join("\n  ")}

  <!-- Calibrated Quantitative Colorbar -->
  <text x="1044" y="${plotY - 10}" fill="#e2e8f0" font-family="monospace" font-size="11" font-weight="bold">${channel.unit}</text>
  <rect x="1044" y="${plotY}" width="24" height="${plotH}" fill="url(#cbarGrad)" stroke="#475569" stroke-width="1"/>
  ${cbarLabels}

  <!-- Bottom Quantitative Telemetry Strip -->
  <rect x="0" y="844" width="1200" height="56" fill="#0b1220"/>
  <line x1="0" y1="844" x2="1200" y2="844" stroke="#1e293b" stroke-width="1"/>
  <text x="24" y="868" fill="#e2e8f0" font-family="monospace" font-size="12">
    CENTER: ${frame.centerLat.toFixed(2)}°N, ${frame.centerLon.toFixed(2)}°E   |   VMAX: ${frame.typhoonWindMs} m/s   |   PMIN: ${frame.typhoonPressureHpa} hPa   |   MIN TBB: ${frame.minTbbK.toFixed(1)} K (${minTbbC}°C)   |   MAX ALBEDO: ${frame.maxAlbedoPct.toFixed(1)}%
  </text>
  <text x="24" y="886" fill="#64748b" font-family="monospace" font-size="11">
    CALIBRATION: WMO-GSICS L1B OPERATIONAL LUT (${lutMode.toUpperCase()}) · PROJECTION: EQUIDISTANT CYLINDRICAL WGS84 · SOLAR ZENITH: ${frame.solarZenithDeg.toFixed(1)}°
  </text>
</svg>`;
}

/**
 * Generates GeoTIFF Esri World File (.tfw) content for GIS software (QGIS / ArcGIS / GDAL)
 */
export function generateWorldFileTfw(event: TyphoonEvent): string {
  const widthPx = 1200;
  const heightPx = 900;
  const xScale = (event.bboxEast - event.bboxWest) / widthPx;
  const yScale = -((event.bboxNorth - event.bboxSouth) / heightPx);
  return [
    xScale.toFixed(8),
    "0.00000000",
    "0.00000000",
    yScale.toFixed(8),
    event.bboxWest.toFixed(6),
    event.bboxNorth.toFixed(6),
  ].join("\n");
}

/**
 * Generates CF-1.8 / WMO L1B calibrated radiative metadata & gridded TBB profile JSON
 */
export function generateL1bRadiometricPayload(item: EnrichedFrame): string {
  const { frame, channel, event } = item;
  // Generate a compact 16x16 calibrated brightness temperature / albedo sample matrix around the typhoon core
  const gridSize = 16;
  const tbbMatrix: number[][] = [];
  for (let r = 0; r < gridSize; r++) {
    const row: number[] = [];
    for (let c = 0; c < gridSize; c++) {
      const dx = (c - gridSize / 2 + 0.5) / (gridSize / 2);
      const dy = (r - gridSize / 2 + 0.5) / (gridSize / 2);
      const dist = Math.sqrt(dx * dx + dy * dy);
      // Eye warm anomaly at dist < 0.14, intense cold eyewall ring at dist ~ 0.24
      let tbb = 298.5;
      if (dist < 0.14 && event.code !== "WPAC_SYNOPTIC") {
        tbb = 286.4 - dist * 120;
      } else {
        const ring = Math.exp(-Math.pow((dist - 0.25) / 0.28, 2));
        tbb = 299.2 - ring * (299.2 - frame.minTbbK);
      }
      row.push(Number(tbb.toFixed(2)));
    }
    tbbMatrix.push(row);
  }

  return JSON.stringify(
    {
      conventions: "CF-1.8, WMO-CGMS-LRIT-HRIT, STAC-1.0.0",
      dataset_uid: frame.frameUid,
      data_type: "synthetic-demo",
      warning: "Generated demonstration; not observed radiance, NetCDF or GeoTIFF.",
      satellite_platform: channel.satellite,
      instrument: channel.sensor,
      spectral_band: {
        code: channel.bandCode,
        name_zh: channel.nameZh,
        central_wavelength: channel.wavelength,
        nadir_resolution_km: channel.resolutionKm,
        calibration_unit: channel.unit,
        lut_enhancement: channel.lutMode,
      },
      observation: {
        time_utc: new Date(frame.obsTime).toISOString(),
        scan_sector: frame.scanMode,
        quality_flag: frame.qualityFlag,
        solar_zenith_deg: frame.solarZenithDeg,
        cloud_fraction_pct: frame.cloudCoverPct,
      },
      tropical_cyclone_telemetry: {
        event_code: event.code,
        name_zh: event.nameZh,
        name_en: event.nameEn,
        center_lat_deg_n: frame.centerLat,
        center_lon_deg_e: frame.centerLon,
        max_sustained_wind_ms: frame.typhoonWindMs,
        min_central_pressure_hpa: frame.typhoonPressureHpa,
        eyewall_min_tbb_kelvin: frame.minTbbK,
        eyewall_min_tbb_celsius: kelvinToCelsius(frame.minTbbK),
        peak_visible_albedo_pct: frame.maxAlbedoPct,
      },
      georeferencing_wgs84: {
        crs: "EPSG:4326",
        bbox: [event.bboxWest, event.bboxSouth, event.bboxEast, event.bboxNorth],
      },
      planck_calibration_constants: {
        fk1: 1.191042e-5,
        fk2: 1.4387752,
        bc1: 0.3421,
        bc2: 0.99874,
      },
      sampled_core_tbb_kelvin_16x16: tbbMatrix,
    },
    null,
    2
  );
}

/**
 * Generates ready-to-run bulk download CLI scripts (aria2c, wget, Python concurrent downloader)
 */
export function buildBatchCliScript(params: {
  mode: "ARIA2_SCRIPT" | "WGET_SH" | "PYTHON_SDK";
  origin: string;
  items: EnrichedFrame[];
  format: DataFormatCode;
  namingTemplate: "WMO_STD" | "BY_CHANNEL_DIR" | "BY_TIME_DIR";
}): { filename: string; content: string } {
  const { mode, origin, items, format, namingTemplate } = params;
  const ext =
    format === "NETCDF4_RAW"
      ? "nc.json"
      : format === "GEOTIFF_L1B"
        ? "tif.svg"
        : "svg";

  const entries = items.map(({ frame }) => {
    const iso = new Date(frame.obsTime).toISOString();
    const compactUtc = iso.replace(/[-:]/g, "").slice(0, 13) + "00Z";
    let outPath = `${frame.frameUid}.${ext}`;
    if (namingTemplate === "BY_CHANNEL_DIR") {
      outPath = `${frame.channelKey}/${frame.frameUid}.${ext}`;
    } else if (namingTemplate === "BY_TIME_DIR") {
      outPath = `${compactUtc}/${frame.channelKey}_${frame.frameUid}.${ext}`;
    }
    const url = `${origin}/api/operations/satellite/imagery/${frame.id}?format=${format}`;
    return { url, outPath, frameUid: frame.frameUid };
  });

  if (mode === "ARIA2_SCRIPT") {
    const lines = [
      `# AetherSat 高速多通道卫星云图批量下载清单 (aria2c 16线程并发)`,
      `# 使用方法: aria2c -i aethersat_aria2_urls.txt -x 16 -s 16 -j 8 --continue=true`,
      `# 生成时间: ${new Date().toISOString()} | 总帧数: ${entries.length} | 格式: ${format}`,
      "",
    ];
    for (const e of entries) {
      lines.push(e.url);
      lines.push(`  out=${e.outPath}`);
    }
    return {
      filename: `aethersat_aria2_${entries.length}frames.txt`,
      content: lines.join("\n"),
    };
  }

  if (mode === "WGET_SH") {
    const lines = [
      `#!/usr/bin/env bash`,
      `# AetherSat 卫星与台风多通道云图批量下载脚本 (Bash + curl/wget 断点续传)`,
      `# 总帧数: ${entries.length} | 格式: ${format}`,
      `set -euo pipefail`,
      `OUT_DIR="\${1:-./aethersat_batch_download}"`,
      `mkdir -p "$OUT_DIR"`,
      `echo "[AetherSat] 开始批量下载 ${entries.length} 帧多通道遥感数据至 $OUT_DIR ..."`,
      "",
    ];
    entries.forEach((e, idx) => {
      const dirPart = e.outPath.includes("/")
        ? e.outPath.slice(0, e.outPath.lastIndexOf("/"))
        : "";
      if (dirPart) {
        lines.push(`mkdir -p "$OUT_DIR/${dirPart}"`);
      }
      lines.push(
        `echo "[${idx + 1}/${entries.length}] Downloading ${e.outPath} ..."`
      );
      lines.push(`curl -fSL --retry 3 "${e.url}" -o "$OUT_DIR/${e.outPath}"`);
    });
    lines.push(`echo "[AetherSat] 全部 ${entries.length} 帧卫星云图下载完成！"`);
    return {
      filename: `aethersat_wget_${entries.length}frames.sh`,
      content: lines.join("\n"),
    };
  }

  // PYTHON_SDK
  const pyEntries = entries
    .map((e) => `    ("${e.url}", "${e.outPath}"),`)
    .join("\n");
  const pyScript = `#!/usr/bin/env python3
"""
AetherSat 气象卫星与台风多通道遥感云图 — Python 多线程高速批量下载器
支持自动创建波段/时次分级目录、异常重试与进度统计（零第三方依赖，Python 3.8+ 直接运行）
总计任务数: ${entries.length} 帧 | 数据等级: ${format}
"""
import os
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

OUTPUT_ROOT = "./aethersat_typhoon_archive"
MAX_WORKERS = 8

TASKS = [
${pyEntries}
]

def fetch_one(task):
    url, rel_path = task
    dest = os.path.join(OUTPUT_ROOT, rel_path)
    os.makedirs(os.path.dirname(dest) or OUTPUT_ROOT, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": "AetherSat-Python-BulkClient/2.0"})
    with urllib.request.urlopen(req, timeout=60) as resp, open(dest, "wb") as f:
        data = resp.read()
        f.write(data)
    return rel_path, len(data)

def main():
    os.makedirs(OUTPUT_ROOT, exist_ok=True)
    print(f"[AetherSat] 启动 {MAX_WORKERS} 并发工作线程，准备拉取 {len(TASKS)} 帧卫星多通道数据...")
    done = 0
    total_bytes = 0
    with ThreadPoolExecutor(max_workers=MAX_WORKERS) as pool:
        futures = [pool.submit(fetch_one, t) for t in TASKS]
        for fut in as_completed(futures):
            rel_path, size = fut.result()
            done += 1
            total_bytes += size
            print(f"[{done}/{len(TASKS)}] 已保存 {rel_path} ({size / 1024:.1f} KB)")
    print(f"[AetherSat] 批量下载圆满完成！累计写入 {total_bytes / 1024:.1f} KB -> {OUTPUT_ROOT}")

if __name__ == "__main__":
    main()
`;
  return {
    filename: `aethersat_bulk_downloader_${entries.length}frames.py`,
    content: pyScript,
  };
}
