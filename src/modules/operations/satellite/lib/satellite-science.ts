export type LutMode =
  | "vis_albedo"
  | "nir_veg"
  | "swir_ice"
  | "wv_upper"
  | "wv_mid"
  | "ir_dvorak_bd"
  | "ir_rbtop"
  | "ir_split"
  | "ir_co2"
  | "rgb_sandwich"
  | "rgb_truecolor"
  | "rgb_airmass";

export type DataFormatCode = "PNG_QUANT" | "GEOTIFF_L1B" | "NETCDF4_RAW";
export type NamingTemplateCode = "WMO_STD" | "BY_CHANNEL_DIR" | "BY_TIME_DIR";

export interface ColorStop {
  pos: number; // 0.0 (warm ocean / low cloud reflectance) -> 1.0 (coldest overshooting cloud top / highest reflectance)
  r: number;
  g: number;
  b: number;
  label?: string;
}

/**
 * Maps normalized radiance intensity [0..1] (0 = warm dark sea ~302K, 1 = extreme cold overshooting top ~184K)
 * to RGB [0..255] according to meteorological operational color tables (NSMC / JMA / NOAA NESDIS).
 */
export const LUT_STOPS: Record<LutMode, ColorStop[]> = {
  vis_albedo: [
    { pos: 0.0, r: 7, g: 13, b: 24, label: "5%" },
    { pos: 0.2, r: 42, g: 52, b: 68, label: "25%" },
    { pos: 0.5, r: 124, g: 138, b: 156, label: "55%" },
    { pos: 0.78, r: 208, g: 218, b: 230, label: "80%" },
    { pos: 1.0, r: 252, g: 254, b: 255, label: "98%" },
  ],
  nir_veg: [
    { pos: 0.0, r: 6, g: 18, b: 32, label: "4%" },
    { pos: 0.3, r: 34, g: 68, b: 84, label: "35%" },
    { pos: 0.65, r: 145, g: 178, b: 192, label: "70%" },
    { pos: 1.0, r: 246, g: 252, b: 255, label: "96%" },
  ],
  swir_ice: [
    { pos: 0.0, r: 10, g: 16, b: 34, label: "Water" },
    { pos: 0.35, r: 28, g: 88, b: 142, label: "Supercooled" },
    { pos: 0.68, r: 72, g: 196, b: 224, label: "Mixed Ice" },
    { pos: 0.88, r: 198, g: 244, b: 255, label: "Dense Cirrus" },
    { pos: 1.0, r: 255, g: 226, b: 168, label: "Small Ice" },
  ],
  wv_upper: [
    { pos: 0.0, r: 28, g: 16, b: 8, label: "265K Dry" },
    { pos: 0.22, r: 72, g: 46, b: 22, label: "250K" },
    { pos: 0.42, r: 18, g: 68, b: 118, label: "235K" },
    { pos: 0.64, r: 36, g: 158, b: 208, label: "220K Moist" },
    { pos: 0.82, r: 215, g: 246, b: 255, label: "205K" },
    { pos: 0.93, r: 162, g: 92, b: 235, label: "194K" },
    { pos: 1.0, r: 250, g: 215, b: 255, label: "185K Jet" },
  ],
  wv_mid: [
    { pos: 0.0, r: 42, g: 22, b: 10, label: "275K Dry" },
    { pos: 0.28, r: 96, g: 58, b: 24, label: "258K" },
    { pos: 0.52, r: 22, g: 106, b: 132, label: "240K" },
    { pos: 0.76, r: 98, g: 212, b: 218, label: "220K" },
    { pos: 0.92, r: 235, g: 252, b: 255, label: "202K" },
    { pos: 1.0, r: 118, g: 132, b: 248, label: "188K" },
  ],
  // Classic Dvorak BD / Color-Enhanced IR Window (302K -> 184K)
  ir_dvorak_bd: [
    { pos: 0.0, r: 12, g: 20, b: 36, label: "300K" },
    { pos: 0.22, r: 44, g: 68, b: 98, label: "280K" },
    { pos: 0.42, r: 30, g: 138, b: 168, label: "255K" },
    { pos: 0.56, r: 46, g: 196, b: 116, label: "238K" },
    { pos: 0.68, r: 238, g: 218, b: 56, label: "222K" },
    { pos: 0.78, r: 246, g: 124, b: 28, label: "210K" },
    { pos: 0.87, r: 220, g: 28, b: 38, label: "199K" },
    { pos: 0.94, r: 142, g: 22, b: 148, label: "191K" },
    { pos: 1.0, r: 250, g: 238, b: 255, label: "184K" },
  ],
  ir_rbtop: [
    { pos: 0.0, r: 15, g: 22, b: 34, label: "300K" },
    { pos: 0.35, r: 88, g: 102, b: 120, label: "265K" },
    { pos: 0.58, r: 175, g: 190, b: 205, label: "240K" },
    { pos: 0.72, r: 38, g: 185, b: 235, label: "222K" },
    { pos: 0.83, r: 250, g: 210, b: 42, label: "208K" },
    { pos: 0.91, r: 238, g: 42, b: 48, label: "196K" },
    { pos: 0.97, r: 168, g: 28, b: 185, label: "189K" },
    { pos: 1.0, r: 255, g: 255, b: 255, label: "183K" },
  ],
  ir_split: [
    { pos: 0.0, r: 16, g: 24, b: 42, label: "298K" },
    { pos: 0.32, r: 34, g: 82, b: 128, label: "268K" },
    { pos: 0.58, r: 78, g: 172, b: 164, label: "240K" },
    { pos: 0.78, r: 236, g: 176, b: 68, label: "214K" },
    { pos: 0.92, r: 214, g: 56, b: 72, label: "196K" },
    { pos: 1.0, r: 248, g: 218, b: 236, label: "186K" },
  ],
  ir_co2: [
    { pos: 0.0, r: 14, g: 18, b: 38, label: "272K" },
    { pos: 0.35, r: 46, g: 64, b: 138, label: "248K" },
    { pos: 0.65, r: 92, g: 158, b: 222, label: "224K" },
    { pos: 0.86, r: 224, g: 122, b: 188, label: "202K" },
    { pos: 1.0, r: 255, g: 236, b: 212, label: "190K" },
  ],
  rgb_sandwich: [
    { pos: 0.0, r: 9, g: 24, b: 48, label: "Sea" },
    { pos: 0.35, r: 112, g: 132, b: 152, label: "Low Cu" },
    { pos: 0.64, r: 94, g: 208, b: 176, label: "235K" },
    { pos: 0.78, r: 246, g: 216, b: 68, label: "215K" },
    { pos: 0.89, r: 238, g: 64, b: 44, label: "198K" },
    { pos: 0.96, r: 188, g: 38, b: 168, label: "190K" },
    { pos: 1.0, r: 255, g: 246, b: 255, label: "184K" },
  ],
  rgb_truecolor: [
    { pos: 0.0, r: 8, g: 28, b: 58, label: "Deep Sea" },
    { pos: 0.18, r: 24, g: 56, b: 92, label: "Shelf" },
    { pos: 0.45, r: 132, g: 152, b: 172, label: "Thin Cloud" },
    { pos: 0.75, r: 214, g: 226, b: 238, label: "Dense Cloud" },
    { pos: 1.0, r: 254, g: 253, b: 250, label: "Overshoot" },
  ],
  rgb_airmass: [
    { pos: 0.0, r: 78, g: 48, b: 22, label: "PV Dry" },
    { pos: 0.25, r: 32, g: 76, b: 44, label: "Tropical" },
    { pos: 0.52, r: 38, g: 74, b: 148, label: "Cold Air" },
    { pos: 0.78, r: 188, g: 206, b: 238, label: "Shield" },
    { pos: 1.0, r: 252, g: 248, b: 255, label: "Deep Cb" },
  ],
};

export function sampleLut(mode: LutMode, tRaw: number): [number, number, number] {
  const stops = LUT_STOPS[mode] ?? LUT_STOPS.ir_dvorak_bd;
  const t = Math.max(0, Math.min(1, tRaw));

  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (t >= a.pos && t <= b.pos) {
      const f = (t - a.pos) / Math.max(0.0001, b.pos - a.pos);
      if (mode === "rgb_sandwich") {
        // Blend high-frequency visible cloud texture shading with warm/cold IR LUT
        const tex = 0.72 + 0.34 * t;
        return [
          Math.min(255, Math.round((a.r + (b.r - a.r) * f) * tex)),
          Math.min(255, Math.round((a.g + (b.g - a.g) * f) * tex)),
          Math.min(255, Math.round((a.b + (b.b - a.b) * f) * tex)),
        ];
      }
      return [
        Math.round(a.r + (b.r - a.r) * f),
        Math.round(a.g + (b.g - a.g) * f),
        Math.round(a.b + (b.b - a.b) * f),
      ];
    }
  }
  const last = stops[stops.length - 1];
  return [last.r, last.g, last.b];
}

export function buildPrecomputedLut256(mode: LutMode): Uint8ClampedArray {
  const lut = new Uint8ClampedArray(256 * 3);
  for (let i = 0; i < 256; i++) {
    const [r, g, b] = sampleLut(mode, i / 255);
    lut[i * 3] = r;
    lut[i * 3 + 1] = g;
    lut[i * 3 + 2] = b;
  }
  return lut;
}

export function radianceToTbbKelvin(normIntensity: number, minTbbK: number): number {
  const seaSurfaceK = 301.8;
  // Nonlinear Stefan-Boltzmann-like radiance mapping
  const curved = Math.pow(Math.max(0, Math.min(1, normIntensity)), 0.86);
  return Number((seaSurfaceK - curved * (seaSurfaceK - minTbbK)).toFixed(1));
}

export function kelvinToCelsius(k: number): number {
  return Number((k - 273.15).toFixed(1));
}

export function getFormatExtension(format: DataFormatCode): string {
  switch (format) {
    case "PNG_QUANT":
      return "svg";
    case "GEOTIFF_L1B":
      return "geo-demo.svg";
    case "NETCDF4_RAW":
      return "demo.json";
  }
}

export function getFormatLabel(format: DataFormatCode): string {
  switch (format) {
    case "PNG_QUANT":
      return "色表示例 SVG";
    case "GEOTIFF_L1B":
      return "等经纬投影栅格包 (GeoTIFF + TFW)";
    case "NETCDF4_RAW":
      return "L1B定标亮温科研包 (NetCDF4/JSON)";
  }
}

export function buildArchiveRelativePath(params: {
  frameUid: string;
  channelKey: string;
  obsTimeIso: string;
  namingTemplate: NamingTemplateCode;
  ext: string;
}): string {
  const { frameUid, channelKey, obsTimeIso, namingTemplate, ext } = params;
  const compactUtc = obsTimeIso.replace(/[-:]/g, "").slice(0, 13) + "00Z";
  if (namingTemplate === "BY_CHANNEL_DIR") {
    return `${channelKey}/${frameUid}.${ext}`;
  }
  if (namingTemplate === "BY_TIME_DIR") {
    return `${compactUtc}/${channelKey}_${frameUid}.${ext}`;
  }
  return `${frameUid}.${ext}`;
}

/**
 * Simplified East Asia & Western North Pacific Coastline Polylines [lon, lat][]
 * Covers China Coast, Hainan, Taiwan, Luzon/Philippines, Vietnam, Korea, Kyushu/Ryukyu/Japan.
 */
export const WPAC_COASTLINES: Array<Array<[number, number]>> = [
  // Mainland China Southeast & South Coast + Vietnam
  [
    [105.8, 18.0],
    [106.6, 20.8],
    [108.0, 21.5],
    [109.1, 21.4],
    [109.9, 20.2],
    [110.4, 21.2],
    [112.0, 21.8],
    [113.6, 22.2],
    [114.3, 22.6],
    [116.6, 23.3],
    [118.1, 24.5],
    [119.5, 25.9],
    [120.4, 27.6],
    [121.6, 29.9],
    [121.9, 30.9],
    [121.5, 31.8],
    [120.3, 34.2],
    [119.4, 35.1],
    [122.4, 37.4],
    [121.1, 37.8],
  ],
  // Hainan Island
  [
    [108.6, 19.1],
    [109.5, 19.9],
    [110.9, 20.0],
    [110.5, 18.8],
    [109.5, 18.2],
    [108.7, 18.5],
    [108.6, 19.1],
  ],
  // Taiwan Island
  [
    [120.1, 23.1],
    [120.9, 24.8],
    [121.9, 25.1],
    [121.6, 23.9],
    [120.9, 21.9],
    [120.3, 22.6],
    [120.1, 23.1],
  ],
  // Luzon & Northern Philippines
  [
    [120.5, 18.5],
    [122.2, 18.3],
    [122.4, 16.5],
    [121.8, 14.6],
    [123.8, 13.5],
    [124.1, 12.6],
    [121.9, 13.6],
    [120.9, 14.5],
    [119.9, 15.8],
    [120.4, 17.5],
    [120.5, 18.5],
  ],
  // Mindanao / Visayas sketch
  [
    [125.0, 11.2],
    [126.2, 9.2],
    [126.5, 7.1],
    [125.2, 6.0],
    [123.5, 7.8],
    [124.2, 9.8],
    [125.0, 11.2],
  ],
  // Korean Peninsula
  [
    [126.2, 37.6],
    [126.5, 34.4],
    [129.1, 35.1],
    [129.4, 37.0],
    [128.2, 38.6],
  ],
  // Kyushu & Honshu Japan
  [
    [130.2, 31.3],
    [131.6, 32.5],
    [131.0, 33.9],
    [129.7, 33.2],
    [130.2, 31.3],
  ],
  [
    [131.0, 34.1],
    [134.2, 34.6],
    [136.9, 34.7],
    [139.8, 35.4],
    [140.9, 35.8],
    [141.6, 38.3],
    [140.7, 40.8],
  ],
];
