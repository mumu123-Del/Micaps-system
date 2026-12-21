import { CHINA_LAND_BORDER, EAST_ASIA_OUTLINES, MAJOR_RIVERS } from './geoData';
import { longitudeNear } from './monitoringRegion';
import { ANNOTATION_META, WARNING_SEVERITY_META, WARNING_TYPE_LABELS } from './layers';
import {
  computeDerivedAt,
  getMultiAgencyTyphoonTracks,
  isDiagnosticField,
  isEnsembleField,
  makeRawPointReader,
  sampleAccumPrecipAt,
  sampleCustomScalarGridAt,
  sampleEnsembleFieldAt,
} from './diagnostics';
import { DEFAULT_LAYER_ORDER, DEFAULT_STYLE_CONFIG } from './layers';
import type {
  AnnotationKind,
  CrossSectionLine,
  CustomPointLayer,
  CustomScalarGrid,
  DataMode,
  GridEditOverride,
  LayerStateMap,
  LiveGridPayload,
  NwpModel,
  PaletteId,
  PressureLevel,
  RenderStyleConfig,
  ShadedField,
  StationObservation,
  SynopticAnnotation,
  WeatherWarningRecord,
} from './types';
import {
  bearingDeg,
  computeCloudCoverField,
  computeGeopotentialHeight,
  computeMslp,
  computeRadarDbz,
  computeRelativeHumidity,
  computeTemperature,
  computeWindUV,
  dbzToPrecip3h,
  detectPressureCenters,
  extractContourPolylines,
  generatePrimaryGrid,
  generateTempGrid,
  getAutoSynopticSystems,
  getLightningStrikes,
  getPrimaryContourLevels,
  getTempContourLevels,
  getTyphoonTrack,
  haversineKm,
  levelToHpa,
  polygonAreaKm2,
  precip3hToDbz,
  sampleIrRGBA,
  sampleLiveGridAt,
  sampleRadarRGBA,
  sampleShadedRGBA,
} from './weatherData';

const DOMAIN = { minLat: 12, maxLat: 58, minLon: 68, maxLon: 146 };

export type ProjectFn = (lat: number, lon: number) => { x: number; y: number };
export type UnprojectFn = (x: number, y: number) => { lat: number; lon: number };

// LRU-like small in-memory cache so panning & zooming stay 60fps
const rasterCache = new Map<string, HTMLCanvasElement>();
const MAX_RASTER_CACHE = 24;

function putRasterCache(key: string, canvas: HTMLCanvasElement) {
  if (rasterCache.size >= MAX_RASTER_CACHE) {
    const oldest = rasterCache.keys().next().value;
    if (oldest) rasterCache.delete(oldest);
  }
  rasterCache.set(key, canvas);
}

function getOffscreenRaster(
  type: 'shaded' | 'radar' | 'ir',
  hour: number,
  level: PressureLevel,
  model: NwpModel,
  shadedField: ShadedField,
  palette: PaletteId = 'standard',
  accumHours = 3
): HTMLCanvasElement {
  const key = `${type}|${hour}|${type === 'shaded' ? level : 's'}|${model}|${type === 'shaded' ? `${shadedField}:${palette}:${accumHours}` : ''}`;
  const hit = rasterCache.get(key);
  if (hit) return hit;

  const w = type === 'radar' ? 210 : type === 'ir' ? 168 : 148;
  const h = type === 'radar' ? 124 : type === 'ir' ? 100 : 88;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const img = ctx.createImageData(w, h);
  const data = img.data;
  const hpa = levelToHpa(level);

  for (let py = 0; py < h; py++) {
    // Row 0 = maxLat (north), Row h-1 = minLat (south)
    const lat = DOMAIN.maxLat - (py / (h - 1)) * (DOMAIN.maxLat - DOMAIN.minLat);
    for (let px = 0; px < w; px++) {
      const lon = DOMAIN.minLon + (px / (w - 1)) * (DOMAIN.maxLon - DOMAIN.minLon);
      let rgba: [number, number, number, number];
      if (type === 'radar') {
        rgba = sampleRadarRGBA(computeRadarDbz(lat, lon, hour, model));
      } else if (type === 'ir') {
        rgba = sampleIrRGBA(computeCloudCoverField(lat, lon, hour, model));
      } else {
        let val = 0;
        if (shadedField === 'temp') val = computeTemperature(lat, lon, hour, hpa, model);
        else if (shadedField === 'pressure_height') {
          val =
            level === 'surface'
              ? computeMslp(lat, lon, hour, model)
              : computeGeopotentialHeight(lat, lon, hour, hpa, model) / 10;
        } else if (shadedField === 'wind') {
          val = computeWindUV(lat, lon, hour, level, model).speed;
        } else if (shadedField === 'rh') {
          val = computeRelativeHumidity(lat, lon, hour, hpa, model);
        } else if (shadedField === 'precip') {
          val = sampleAccumPrecipAt(lat, lon, accumHours, 0, hour, model, null, false);
        }
        rgba = sampleShadedRGBA(val, shadedField, level, palette, accumHours);
      }
      const idx = (py * w + px) * 4;
      data[idx] = rgba[0];
      data[idx + 1] = rgba[1];
      data[idx + 2] = rgba[2];
      data[idx + 3] = rgba[3];
    }
  }
  ctx.putImageData(img, 0, 0);
  putRasterCache(key, off);
  return off;
}

// Draw equirectangular offscreen canvas into Web Mercator canvas via horizontal latitude slices (zero vertical drift!)
function getLiveDomain(grid: LiveGridPayload) {
  return {
    minLat: grid.lats[0],
    maxLat: grid.lats[grid.lats.length - 1],
    minLon: grid.lons[0],
    maxLon: grid.lons[grid.lons.length - 1],
  };
}

function getLiveOffscreenRaster(
  type: 'shaded' | 'radar' | 'ir',
  grid: LiveGridPayload,
  timeIdx: number,
  shadedField: ShadedField,
  surfaceGrid?: LiveGridPayload | null,
  palette: PaletteId = 'standard',
  accumHours = 3
): HTMLCanvasElement {
  const srcGrid = type === 'shaded' && shadedField !== 'precip' ? grid : surfaceGrid ?? grid;
  const dom = getLiveDomain(srcGrid);
  const key = `live|${type}|${srcGrid.model}|${srcGrid.level}|${srcGrid.fetchedAt}|${timeIdx}|${type === 'shaded' ? `${shadedField}:${palette}:${accumHours}` : ''}`;
  const hit = rasterCache.get(key);
  if (hit) return hit;

  const w = 156;
  const h = 94;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const img = ctx.createImageData(w, h);
  const data = img.data;
  for (let py = 0; py < h; py++) {
    const lat = dom.maxLat - (py / (h - 1)) * (dom.maxLat - dom.minLat);
    for (let px = 0; px < w; px++) {
      const lon = dom.minLon + (px / (w - 1)) * (dom.maxLon - dom.minLon);
      const s = sampleLiveGridAt(srcGrid, timeIdx, lat, lon);
      let rgba: [number, number, number, number];
      if (type === 'ir') {
        rgba = sampleIrRGBA(s.cloud * 0.92);
      } else if (type === 'radar') {
        rgba = sampleRadarRGBA(precip3hToDbz(s.precip));
      } else {
        let val = 0;
        if (shadedField === 'temp') val = s.temp;
        else if (shadedField === 'pressure_height') val = s.primary;
        else if (shadedField === 'wind') val = s.windSpeed;
        else if (shadedField === 'rh') val = s.rh;
        else if (shadedField === 'precip') val = sampleAccumPrecipAt(lat, lon, accumHours, timeIdx, timeIdx * 3, srcGrid.model, srcGrid, true);
        rgba = sampleShadedRGBA(val, shadedField, grid.level, palette, accumHours);
      }
      const idx = (py * w + px) * 4;
      data[idx] = rgba[0];
      data[idx + 1] = rgba[1];
      data[idx + 2] = rgba[2];
      data[idx + 3] = rgba[3];
    }
  }
  ctx.putImageData(img, 0, 0);
  putRasterCache(key, off);
  return off;
}

// Smooth bilinear upsample + 2-pass light 3x3 box blur for clean meteorological isolines on real synoptic grids
function upsampleAndSmoothLive(
  grid: LiveGridPayload,
  timeIdx: number,
  selector: 'primary' | 'temp'
): { lats: number[]; lons: number[]; values: number[][] } {
  const dom = getLiveDomain(grid);
  const rows = (grid.lats.length - 1) * 3 + 1;
  const cols = (grid.lons.length - 1) * 3 + 1;
  const lats: number[] = [];
  const lons: number[] = [];
  for (let r = 0; r < rows; r++) lats.push(dom.minLat + (r / (rows - 1)) * (dom.maxLat - dom.minLat));
  for (let c = 0; c < cols; c++) lons.push(dom.minLon + (c / (cols - 1)) * (dom.maxLon - dom.minLon));

  let cur: number[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      const s = sampleLiveGridAt(grid, timeIdx, lats[r], lons[c]);
      return selector === 'primary' ? s.primary : s.temp;
    })
  );

  for (let pass = 0; pass < 2; pass++) {
    const next: number[][] = cur.map((row) => [...row]);
    for (let r = 1; r < rows - 1; r++) {
      for (let c = 1; c < cols - 1; c++) {
        next[r][c] =
          (cur[r][c] * 4 +
            cur[r - 1][c] * 2 +
            cur[r + 1][c] * 2 +
            cur[r][c - 1] * 2 +
            cur[r][c + 1] * 2 +
            cur[r - 1][c - 1] +
            cur[r - 1][c + 1] +
            cur[r + 1][c - 1] +
            cur[r + 1][c + 1]) /
          16;
      }
    }
    cur = next;
  }

  return { lats, lons, values: cur };
}

function getDerivedOrEnsembleRaster(opts: {
  field: ShadedField;
  useLive: boolean;
  liveGrid: LiveGridPayload | null;
  liveTi: number;
  hour: number;
  level: PressureLevel;
  model: NwpModel;
  palette: PaletteId;
  members: { gfs?: LiveGridPayload | null; ec?: LiveGridPayload | null; grapes?: LiveGridPayload | null };
  sfcMembers: { gfs?: LiveGridPayload | null; ec?: LiveGridPayload | null; grapes?: LiveGridPayload | null };
}): HTMLCanvasElement {
  const { field, useLive, liveGrid, liveTi, hour, level, model, palette, members, sfcMembers } = opts;
  const dom = useLive && liveGrid ? getLiveDomain(liveGrid) : DOMAIN;
  const sig = isEnsembleField(field)
    ? `${members.gfs?.fetchedAt ?? ''}|${members.ec?.fetchedAt ?? ''}|${members.grapes?.fetchedAt ?? ''}|${sfcMembers.gfs?.fetchedAt ?? ''}|${sfcMembers.ec?.fetchedAt ?? ''}|${sfcMembers.grapes?.fetchedAt ?? ''}`
    : liveGrid?.fetchedAt ?? 'demo';
  const key = `drv|${useLive ? 'L' : 'D'}|${field}|${level}|${model}|${useLive ? liveTi : hour}|${palette}|${sig}`;
  const hit = rasterCache.get(key);
  if (hit) return hit;

  const w = 112;
  const h = 68;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return off;

  const img = ctx.createImageData(w, h);
  const data = img.data;
  const reader = isDiagnosticField(field)
    ? makeRawPointReader({ useLive, liveGrid, liveTi, hour, level, model })
    : null;
  const dDeg = useLive ? 2.2 : 1.3;

  for (let py = 0; py < h; py++) {
    const lat = dom.maxLat - (py / (h - 1)) * (dom.maxLat - dom.minLat);
    for (let px = 0; px < w; px++) {
      const lon = dom.minLon + (px / (w - 1)) * (dom.maxLon - dom.minLon);
      let val = 0;
      if (reader) {
        const d = computeDerivedAt(lat, lon, level, reader, dDeg);
        if (field === 'vorticity') val = d.vorticity;
        else if (field === 'divergence') val = d.divergence;
        else if (field === 'temp_adv') val = d.tempAdv;
        else if (field === 'theta_se') val = d.thetaSe;
        else if (field === 'specific_humidity') val = d.specificHumidity;
        else if (field === 'moisture_flux') val = d.moistureFlux;
        else if (field === 'moisture_div') val = d.moistureDiv;
      } else {
        val = sampleEnsembleFieldAt(field, lat, lon, level, liveTi, hour, useLive, members, sfcMembers);
      }
      const rgba = sampleShadedRGBA(val, field, level, palette);
      const idx = (py * w + px) * 4;
      data[idx] = rgba[0];
      data[idx + 1] = rgba[1];
      data[idx + 2] = rgba[2];
      data[idx + 3] = rgba[3];
    }
  }
  ctx.putImageData(img, 0, 0);
  putRasterCache(key, off);
  return off;
}

function getCustomGridRaster(grid: CustomScalarGrid, palette: PaletteId): { canvas: HTMLCanvasElement; min: number; max: number } {
  const min = grid.values.reduce((m,v)=>v<m?v:m,Infinity);
  const max = grid.values.reduce((m,v)=>v>m?v:m,-Infinity);
  const key = `custom|${grid.id}|${palette}`;
  const hit = rasterCache.get(key);
  if (hit) return { canvas: hit, min, max };

  const latMin = Math.min(grid.lats[0], grid.lats[grid.lats.length - 1]);
  const latMax = Math.max(grid.lats[0], grid.lats[grid.lats.length - 1]);
  const lonMin = Math.min(grid.lons[0], grid.lons[grid.lons.length - 1]);
  const lonMax = Math.max(grid.lons[0], grid.lons[grid.lons.length - 1]);
  const w = 132;
  const h = 84;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d');
  if (!ctx) return { canvas: off, min, max };

  const img = ctx.createImageData(w, h);
  for (let py = 0; py < h; py++) {
    const lat = latMax - (py / (h - 1)) * (latMax - latMin);
    for (let px = 0; px < w; px++) {
      const lon = lonMin + (px / (w - 1)) * (lonMax - lonMin);
      const val = sampleCustomScalarGridAt(grid, lat, lon);
      const idx = (py * w + px) * 4;
      if (!Number.isFinite(val) || val === null) continue;
      const rgba = sampleShadedRGBA(val, 'custom_grid', 'surface', palette, 3, {
        min,
        max,
        title: grid.title,
        unit: grid.unit,
      });
      img.data[idx] = rgba[0];
      img.data[idx + 1] = rgba[1];
      img.data[idx + 2] = rgba[2];
      img.data[idx + 3] = 205;
    }
  }
  ctx.putImageData(img, 0, 0);
  putRasterCache(key, off);
  return { canvas: off, min, max };
}

function getLiveContourBundle(
  grid: LiveGridPayload,
  timeIdx: number,
  customStep?: number | null,
  isoStep = 4
): ContourBundle {
  const key = `live|${grid.model}|${grid.level}|${grid.fetchedAt}|${timeIdx}|${customStep ?? 'auto'}|${isoStep}`;
  const hit = contourCache.get(key);
  if (hit) return hit;

  const pGrid = upsampleAndSmoothLive(grid, timeIdx, 'primary');
  const pMeta = getPrimaryContourLevels(grid.level, true, customStep);
  const primary = pMeta.levels.map((lv) => ({
    level: lv,
    isHighlight: lv === pMeta.highlightLevel,
    lines: extractContourPolylines(pGrid.values, pGrid.lats, pGrid.lons, lv),
  }));
  const centers = detectPressureCenters(pGrid, 4);

  const tGrid = upsampleAndSmoothLive(grid, timeIdx, 'temp');
  const tLevels = getTempContourLevels(grid.level, isoStep);
  const isotherms = tLevels.map((lv) => ({
    level: lv,
    lines: extractContourPolylines(tGrid.values, tGrid.lats, tGrid.lons, lv),
  }));

  if (contourCache.size >= 36) {
    const oldest = contourCache.keys().next().value;
    if (oldest) contourCache.delete(oldest);
  }
  const bundle = { primary, centers, isotherms };
  contourCache.set(key, bundle);
  return bundle;
}

// Draw equirectangular offscreen canvas into Web Mercator canvas via horizontal latitude slices (zero vertical drift!)
function drawMercatorSlicedRaster(
  ctx: CanvasRenderingContext2D,
  off: HTMLCanvasElement,
  project: ProjectFn,
  opacity: number,
  dom: { minLat: number; maxLat: number; minLon: number; maxLon: number } = DOMAIN
) {
  const strips = 24;
  const pLeft = project(dom.minLat, dom.minLon);
  const pRight = project(dom.minLat, dom.maxLon);
  const dx = pLeft.x;
  const dw = pRight.x - pLeft.x;
  if (dw <= 1) return;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const latSpan = dom.maxLat - dom.minLat;
  const sh = off.height / strips;

  for (let i = 0; i < strips; i++) {
    const latTop = dom.maxLat - (i / strips) * latSpan;
    const latBot = dom.maxLat - ((i + 1) / strips) * latSpan;
    const yTop = project(latTop, dom.minLon).y;
    const yBot = project(latBot, dom.minLon).y;
    const dh = yBot - yTop;
    if (dh <= 0) continue;
    ctx.drawImage(off, 0, i * sh, off.width, sh + 0.5, dx, yTop, dw, dh + 0.6);
  }
  ctx.restore();
}

// Cache primary contour geometry & pressure centers keyed by (hour, level, model)
interface ContourBundle {
  primary: { level: number; isHighlight: boolean; lines: [number, number][][] }[];
  centers: { kind: 'H' | 'L'; lat: number; lon: number; value: number }[];
  isotherms: { level: number; lines: [number, number][][] }[];
}
const contourCache = new Map<string, ContourBundle>();

function getContourBundle(
  hour: number,
  level: PressureLevel,
  model: NwpModel,
  customStep?: number | null,
  isoStep = 4
): ContourBundle {
  const key = `${hour}|${level}|${model}|${customStep ?? 'auto'}|${isoStep}`;
  const hit = contourCache.get(key);
  if (hit) return hit;

  const pGrid = generatePrimaryGrid(hour, level, model, 1.35);
  const pMeta = getPrimaryContourLevels(level, false, customStep);
  const primary = pMeta.levels.map((lv) => ({
    level: lv,
    isHighlight: lv === pMeta.highlightLevel,
    lines: extractContourPolylines(pGrid.values, pGrid.lats, pGrid.lons, lv),
  }));
  const centers = detectPressureCenters(pGrid, 3);

  const tGrid = generateTempGrid(hour, level, model, 1.8);
  const tLevels = getTempContourLevels(level, isoStep);
  const isotherms = tLevels.map((lv) => ({
    level: lv,
    lines: extractContourPolylines(tGrid.values, tGrid.lats, tGrid.lons, lv),
  }));

  if (contourCache.size >= 30) {
    const oldest = contourCache.keys().next().value;
    if (oldest) contourCache.delete(oldest);
  }
  const bundle = { primary, centers, isotherms };
  contourCache.set(key, bundle);
  return bundle;
}

// WMO Northern Hemisphere standard wind barb
export function drawWindBarb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  directionDeg: number,
  speedMs: number,
  strokeColor: string,
  haloColor: string,
  staffLen = 22
) {
  ctx.save();
  ctx.translate(x, y);

  if (speedMs < 0.8) {
    ctx.strokeStyle = haloColor;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.arc(0, 0, 7.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.rotate((directionDeg * Math.PI) / 180);

  // Convert m/s to knots (1 m/s = 1.94384 kt) or CMA 2/4/20 m/s equivalent (~5/10/50 kt)
  const knots = speedMs * 1.94384;
  let rem = Math.max(5, Math.round(knots / 5) * 5);
  const drawPass = (isHalo: boolean) => {
    ctx.strokeStyle = isHalo ? haloColor : strokeColor;
    ctx.fillStyle = isHalo ? haloColor : strokeColor;
    ctx.lineWidth = isHalo ? 3.0 : 1.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(0, -staffLen);
    ctx.stroke();

    let left = rem;
    let posY = -staffLen;

    // 50 kt pennant (triangle pointing to local +x = NH low pressure left)
    while (left >= 50 && posY < -7) {
      ctx.beginPath();
      ctx.moveTo(0, posY);
      ctx.lineTo(8.5, posY + 1.5);
      ctx.lineTo(0, posY + 4.8);
      ctx.closePath();
      ctx.fill();
      if (isHalo) ctx.stroke();
      posY += 6.2;
      left -= 50;
    }

    // 10 kt full barb
    while (left >= 10 && posY < -6) {
      ctx.beginPath();
      ctx.moveTo(0, posY);
      ctx.lineTo(8.2, posY - 2.4);
      ctx.stroke();
      posY += 3.5;
      left -= 10;
    }

    // 5 kt half barb (inset slightly if sole feather)
    if (left >= 5) {
      const yStart = posY === -staffLen ? posY + 3.2 : posY;
      ctx.beginPath();
      ctx.moveTo(0, yStart);
      ctx.lineTo(4.6, yStart - 1.4);
      ctx.stroke();
    }
  };

  drawPass(true);
  drawPass(false);
  ctx.restore();
}

function drawCloudDisk(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  oktas: number,
  isLight: boolean,
  isSounding: boolean,
  isSelected: boolean
) {
  const r = isSelected ? 5.6 : 4.2;
  const fg = isLight ? '#0f172a' : '#f1f5f9';
  const bg = isLight ? '#ffffff' : '#0b1220';

  ctx.save();
  if (isSelected) {
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r + 4.5, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = bg;
  ctx.strokeStyle = isSelected ? '#f59e0b' : fg;
  ctx.lineWidth = isSounding ? 1.5 : 1.15;

  if (isSounding) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.arc(x, y, r - 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (oktas > 0) {
    ctx.fillStyle = fg;
    ctx.beginPath();
    if (oktas >= 8) {
      ctx.arc(x, y, r - 0.5, 0, Math.PI * 2);
    } else {
      ctx.moveTo(x, y);
      ctx.arc(x, y, r - 0.6, -Math.PI / 2, -Math.PI / 2 + (oktas / 8) * Math.PI * 2);
      ctx.closePath();
    }
    ctx.fill();
  }
  ctx.restore();
}

function drawWeatherGlyph(ctx: CanvasRenderingContext2D, x: number, y: number, code: number, isLight: boolean) {
  if (code < 10) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 1.3;
  if (code >= 95) {
    // Thunderstorm bolt 'R'
    ctx.strokeStyle = isLight ? '#b91c1c' : '#fbbf24';
    ctx.beginPath();
    ctx.moveTo(x + 1, y - 4);
    ctx.lineTo(x - 2.5, y + 0.3);
    ctx.lineTo(x + 1, y + 0.3);
    ctx.lineTo(x - 1.8, y + 4.5);
    ctx.stroke();
  } else if (code >= 70) {
    // Snow star
    ctx.strokeStyle = isLight ? '#0369a1' : '#bae6fd';
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(x - Math.cos(a) * 3.2, y - Math.sin(a) * 3.2);
      ctx.lineTo(x + Math.cos(a) * 3.2, y + Math.sin(a) * 3.2);
      ctx.stroke();
    }
  } else if (code >= 51) {
    // Rain dots (1, 2, or 3 dots)
    ctx.fillStyle = isLight ? '#059669' : '#34d399';
    const dots = code >= 63 ? 3 : code >= 61 ? 2 : 1;
    const offsets = dots === 3 ? [[0, -2.5], [-2.5, 2], [2.5, 2]] : dots === 2 ? [[-2.1, 0], [2.1, 0]] : [[0, 0]];
    for (const [ox, oy] of offsets) {
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, 1.55, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (code === 45 || code === 10) {
    // Fog / mist horizontal bars
    ctx.strokeStyle = isLight ? '#92400e' : '#fcd34d';
    const rows = code === 45 ? [-2.5, 0, 2.5] : [-1.4, 1.4];
    for (const ry of rows) {
      ctx.beginPath();
      ctx.moveTo(x - 3.6, y + ry);
      ctx.lineTo(x + 3.6, y + ry);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawTextWithHalo(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  fill: string,
  halo: string,
  lineWidth = 2.8
) {
  ctx.strokeStyle = halo;
  ctx.lineWidth = lineWidth;
  ctx.lineJoin = 'round';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

// Draw synoptic vector feature (cold/warm/occluded/stationary front, trough, ridge, jet, H/L/W/C/text)
export function drawSynopticFeature(
  ctx: CanvasRenderingContext2D,
  kind: AnnotationKind,
  pts: { x: number; y: number }[],
  isLight: boolean,
  label?: string,
  isSelected = false,
  isDraft = false,
  customColors?: { color?: string; fillColor?: string }
) {
  if (pts.length === 0) return;
  const meta = ANNOTATION_META[kind];
  const halo = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(6,10,18,0.88)';

  ctx.save();
  if (isDraft) ctx.globalAlpha = 0.88;

  if (meta.isPoint) {
    const p = pts[0];
    if (kind === 'text') {
      const txt = label || meta.defaultText || '注记';
      ctx.font = '600 11px "PingFang SC", "Microsoft YaHei", sans-serif';
      const w = ctx.measureText(txt).width + 12;
      ctx.fillStyle = isLight ? 'rgba(255,251,235,0.94)' : 'rgba(13,20,36,0.88)';
      ctx.strokeStyle = isSelected ? '#f59e0b' : 'rgba(245,158,11,0.75)';
      ctx.lineWidth = isSelected ? 2 : 1.1;
      ctx.beginPath();
      ctx.roundRect(p.x - w / 2, p.y - 11, w, 22, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isLight ? '#92400e' : '#fef08a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(txt, p.x, p.y);
    } else {
      const txt = label || meta.defaultText || 'H';
      const parts = txt.split(' ');
      const letter = parts[0];
      const sub = parts.slice(1).join(' ');
      const color =
        kind === 'high'
          ? isLight ? '#1d4ed8' : '#38bdf8'
          : kind === 'low'
            ? isLight ? '#b91c1c' : '#f87171'
            : kind === 'warm-center'
              ? '#fb923c'
              : '#60a5fa';
      ctx.font = '800 22px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawTextWithHalo(ctx, letter, p.x, p.y, color, halo, 4.5);
      if (sub) {
        ctx.font = '700 10px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
        drawTextWithHalo(ctx, sub, p.x, p.y + 15, color, halo, 3.2);
      }
      if (isSelected) {
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (pts.length < 2) {
    ctx.fillStyle = meta.color;
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Sample arc-length evenly for front teeth
  const sampled: { x: number; y: number; nx: number; ny: number; tx: number; ty: number; dist: number }[] = [];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (segLen < 0.5) continue;
    const steps = Math.max(1, Math.ceil(segLen / 4));
    const tx = (b.x - a.x) / segLen;
    const ty = (b.y - a.y) / segLen;
    // Left normal in screen coordinates (facing SE for NE->SW cold front points toward warm air!)
    const nx = -ty;
    const ny = tx;
    for (let s = 0; s < steps; s++) {
      const f = s / steps;
      sampled.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, nx, ny, tx, ty, dist: total + segLen * f });
    }
    total += segLen;
  }

  const tracePath = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length - 1; i++) {
      const mx = (pts[i].x + pts[i + 1].x) * 0.5;
      const my = (pts[i].y + pts[i + 1].y) * 0.5;
      ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
    }
    ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y);
  };

  if (isSelected) {
    tracePath();
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  if (kind === 'zone') {
    const stroke = customColors?.color || meta.color;
    const fill = customColors?.fillColor || 'rgba(168, 85, 247, 0.22)';
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    if (pts.length >= 3) {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = halo;
    ctx.lineWidth = 3.8;
    ctx.stroke();
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.setLineDash(isDraft ? [5, 4] : [8, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    if (label && pts.length >= 3) {
      const cx = pts.reduce((a, b) => a + b.x, 0) / pts.length;
      const cy = pts.reduce((a, b) => a + b.y, 0) / pts.length;
      ctx.font = '700 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(label).width + 14;
      ctx.fillStyle = isLight ? 'rgba(255,255,255,0.92)' : 'rgba(9,15,28,0.88)';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(cx - tw / 2, cy - 10, tw, 20, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isLight ? '#0f172a' : '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cy + 0.5);
    }
    if (isDraft) {
      for (const p of pts) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 3.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }

  if (kind === 'shear-line') {
    // Classic MICAPS brown/amber broken parallel double-bar shear line
    const col = isLight ? '#92400e' : '#f59e0b';
    ctx.lineCap = 'butt';
    for (let d = 0; d < total; d += 18) {
      const p1 = sampled.find((q) => q.dist >= d);
      const p2 = sampled.find((q) => q.dist >= Math.min(total - 1, d + 11));
      if (!p1 || !p2) continue;
      for (const off of [-2.4, 2.4]) {
        ctx.strokeStyle = halo;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(p1.x + p1.nx * off, p1.y + p1.ny * off);
        ctx.lineTo(p2.x + p2.nx * off, p2.y + p2.ny * off);
        ctx.stroke();
        ctx.strokeStyle = col;
        ctx.lineWidth = 1.65;
        ctx.stroke();
      }
    }
  } else if (kind === 'typhoon-track') {
    const col = '#f43f5e';
    ctx.beginPath();
    pts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    ctx.strokeStyle = halo;
    ctx.lineWidth = 4.5;
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    pts.forEach((pt, idx) => {
      ctx.fillStyle = idx === 0 ? col : '#0b1222';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, idx === 0 ? 5.2 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '700 9.5px ui-monospace, "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      drawTextWithHalo(ctx, idx === 0 ? '主观00h' : `+${idx * 12}h`, pt.x + 7, pt.y, '#fecdd3', halo, 2.8);
    });
  } else if (kind === 'trough') {
    tracePath();
    ctx.strokeStyle = halo;
    ctx.lineWidth = 4.6;
    ctx.setLineDash([10, 6]);
    ctx.stroke();
    ctx.strokeStyle = isLight ? '#b45309' : '#fbbf24';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (kind === 'ridge') {
    tracePath();
    ctx.strokeStyle = halo;
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.strokeStyle = isLight ? '#be123c' : '#fb7185';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Cross ticks along ridge line (classic CMA double-mark style)
    ctx.lineWidth = 1.6;
    for (let d = 16; d < total - 12; d += 22) {
      const p = sampled.find((q) => q.dist >= d);
      if (!p) continue;
      ctx.beginPath();
      ctx.moveTo(p.x - p.nx * 5, p.y - p.ny * 5);
      ctx.lineTo(p.x + p.nx * 5, p.y + p.ny * 5);
      ctx.stroke();
    }
  } else if (kind === 'jet') {
    tracePath();
    ctx.strokeStyle = halo;
    ctx.lineWidth = 5.4;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = isLight ? '#047857' : '#34d399';
    ctx.lineWidth = 3.0;
    ctx.stroke();
    // Arrowhead at end
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    const ang = Math.atan2(last.y - prev.y, last.x - prev.x);
    ctx.fillStyle = isLight ? '#047857' : '#34d399';
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(last.x - 13 * Math.cos(ang - 0.42), last.y - 13 * Math.sin(ang - 0.42));
    ctx.lineTo(last.x - 9 * Math.cos(ang), last.y - 9 * Math.sin(ang));
    ctx.lineTo(last.x - 13 * Math.cos(ang + 0.42), last.y - 13 * Math.sin(ang + 0.42));
    ctx.closePath();
    ctx.fill();
  } else {
    // Meteorological fronts with halo + backbone + alternating pips
    const strokeCol =
      kind === 'cold-front'
        ? isLight ? '#0284c7' : '#38bdf8'
        : kind === 'warm-front'
          ? isLight ? '#dc2626' : '#f87171'
          : kind === 'occluded-front'
            ? isLight ? '#7e22ce' : '#c084fc'
            : isLight ? '#4f46e5' : '#818cf8';

    tracePath();
    ctx.strokeStyle = halo;
    ctx.lineWidth = 4.4;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.4;
    ctx.stroke();

    const spacing = 24;
    let pipIdx = 0;
    for (let d = 14; d < total - 10; d += spacing) {
      const p = sampled.find((q) => q.dist >= d);
      if (!p) continue;
      // Warm front arcs W->E; pointing north is left normal (-ty, tx) ->Wait: tx=1,ty=0 -> (-0, 1) is SOUTH.
      // So flip normal to (ty, -tx) for warm front so bumps point NORTH into cool air!
      const side =
        kind === 'stationary-front'
          ? pipIdx % 2 === 0 ? -1 : 1
          : -1;
      const drawTri =
        kind === 'cold-front' ||
        ((kind === 'occluded-front' || kind === 'stationary-front') && pipIdx % 2 === 0);

      const pipColor =
        kind === 'stationary-front'
          ? drawTri
            ? isLight ? '#0284c7' : '#38bdf8'
            : isLight ? '#dc2626' : '#f87171'
          : strokeCol;

      ctx.fillStyle = pipColor;
      ctx.strokeStyle = halo;
      ctx.lineWidth = 0.8;

      if (drawTri) {
        const halfBase = 5.4;
        const height = 8.4 * side;
        ctx.beginPath();
        ctx.moveTo(p.x - p.tx * halfBase, p.y - p.ty * halfBase);
        ctx.lineTo(p.x + p.nx * height, p.y + p.ny * height);
        ctx.lineTo(p.x + p.tx * halfBase, p.y + p.ty * halfBase);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        const rad = 5.0;
        const baseAngle = Math.atan2(p.ty, p.tx);
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, baseAngle, baseAngle + Math.PI, side < 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      pipIdx++;
    }
  }

  if (label && pts.length >= 2) {
    const mid = pts[Math.floor(pts.length / 2)];
    ctx.font = '600 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    drawTextWithHalo(ctx, label, mid.x, mid.y - 9, meta.color, halo, 3);
  }

  if (isDraft) {
    for (const p of pts) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = meta.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

export interface RenderSceneParams {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  zoom: number;
  bounds: { north: number; south: number; east: number; west: number };
  project: ProjectFn;
  hour: number;
  level: PressureLevel;
  model: NwpModel;
  shadedField: ShadedField;
  isLight: boolean;
  layers: LayerStateMap;
  stations: StationObservation[];
  selectedStationId: string | null;
  hoveredStationId: string | null;
  annotations: SynopticAnnotation[];
  selectedAnnotationId: string | null;
  warnings: WeatherWarningRecord[];
  draftKind?: AnnotationKind | null;
  draftPoints?: [number, number][];
  measureMode?: 'distance' | 'area' | 'cross-section' | null;
  measurePoints?: [number, number][];
  cursorLatLon?: [number, number] | null;
  activeCrossSection?: CrossSectionLine | null;
  boxZoomRect?: { x1: number; y1: number; x2: number; y2: number } | null;
  dataMode?: DataMode;
  liveGrid?: LiveGridPayload | null;
  liveSurfaceGrid?: LiveGridPayload | null;
  liveCompareGfs?: LiveGridPayload | null;
  liveCompareEcmwf?: LiveGridPayload | null;
  liveCompareGrapes?: LiveGridPayload | null;
  liveSurfaceGfs?: LiveGridPayload | null;
  liveSurfaceEcmwf?: LiveGridPayload | null;
  liveSurfaceGrapes?: LiveGridPayload | null;
  liveOverlayWindGrid?: LiveGridPayload | null;
  liveTimeIdx?: number;
  hasLiveRadarTiles?: boolean;
  styleConfig?: RenderStyleConfig;
  layerOrder?: string[];
  paintWeatherLayer?: (id:string)=>void;
  customGrid?: CustomScalarGrid | null;
  customPointLayer?: CustomPointLayer | null;
  activeGridEdit?: GridEditOverride | null;
  brushRadiusKm?: number | null;
}

export function renderWeatherScene(p: RenderSceneParams) {
  const { ctx, width, height, zoom, bounds, project, hour, level, model, shadedField, isLight, layers } = p;
  ctx.clearRect(0, 0, width, height);

  const useLive = p.dataMode === 'live' && Boolean(p.liveGrid);
  const liveGrid = p.liveGrid ?? null;
  const liveSfc = level === 'surface' ? liveGrid : p.liveSurfaceGrid ?? null;
  const liveTi = p.liveTimeIdx ?? 0;
  const activeDom = useLive && liveGrid ? getLiveDomain(liveGrid) : DOMAIN;

  const isOn = (id: string) => Boolean(layers[id]?.visible);
  const alpha = (id: string) => layers[id]?.opacity ?? 1;
  const halo = isLight ? 'rgba(255,255,255,0.9)' : 'rgba(6,10,18,0.88)';

  const style = p.styleConfig ?? DEFAULT_STYLE_CONFIG;
  const palette = style.palette;
  const accumHours = style.precipAccumHours;
  const lwMul = style.contourLineWidth;
  const ensMembers = {
    gfs: p.liveCompareGfs ?? (model === 'OBS' ? liveGrid : null),
    ec: p.liveCompareEcmwf ?? (model === 'ECMWF' ? liveGrid : null),
    grapes: p.liveCompareGrapes ?? (model === 'GRAPES' ? liveGrid : null),
  };
  const ensSfcMembers = {
    gfs: p.liveSurfaceGfs ?? (model === 'OBS' ? liveSfc : null),
    ec: p.liveSurfaceEcmwf ?? (model === 'ECMWF' ? liveSfc : null),
    grapes: p.liveSurfaceGrapes ?? (model === 'GRAPES' ? liveSfc : null),
  };

  // Helper painters for layer-orderable rendering
  const paintShadedField = () => {
    if (!isOn('shaded-field') || shadedField === 'none' || shadedField === 'custom_grid') return;
    if (isDiagnosticField(shadedField) || isEnsembleField(shadedField)) {
      if (p.dataMode === 'live' && !liveGrid) return;
      const off = getDerivedOrEnsembleRaster({
        field: shadedField,
        useLive,
        liveGrid,
        liveTi,
        hour,
        level,
        model,
        palette,
        members: ensMembers,
        sfcMembers: ensSfcMembers,
      });
      drawMercatorSlicedRaster(ctx, off, project, alpha('shaded-field'), activeDom);
      return;
    }
    if (useLive && liveGrid) {
      if (shadedField !== 'precip' || liveSfc?.precip) {
        const off = getLiveOffscreenRaster('shaded', liveGrid, liveTi, shadedField, liveSfc, palette, accumHours);
        drawMercatorSlicedRaster(ctx, off, project, alpha('shaded-field'), activeDom);
      }
    } else if (p.dataMode !== 'live') {
      const off = getOffscreenRaster('shaded', hour, level, model, shadedField, palette, accumHours);
      drawMercatorSlicedRaster(ctx, off, project, alpha('shaded-field'));
    }
  };

  const paintCustomLayer = () => {
    if (!isOn('custom-layer')) return;
    if (p.customGrid) {
      const cg = p.customGrid;
      const dom = {
        minLat: Math.min(cg.lats[0], cg.lats[cg.lats.length - 1]),
        maxLat: Math.max(cg.lats[0], cg.lats[cg.lats.length - 1]),
        minLon: Math.min(cg.lons[0], cg.lons[cg.lons.length - 1]),
        maxLon: Math.max(cg.lons[0], cg.lons[cg.lons.length - 1]),
      };
      const { canvas,min,max } = getCustomGridRaster(cg, palette);
      drawMercatorSlicedRaster(ctx, canvas, project, alpha('custom-layer'), dom);
      ctx.save();
      ctx.globalAlpha=alpha('custom-layer');
      const nx=cg.lons.length,ny=cg.lats.length;
      if (max>min && cg.contourStep && cg.contourStep>0) {
        const stride=Math.max(1,Math.ceil(Math.max(nx,ny)/128));
        const xs=cg.lons.filter((_,i)=>i%stride===0),ys=cg.lats.filter((_,i)=>i%stride===0);
        const rows=ys.map((_,j)=>xs.map((_,i)=>cg.values[(j*nx+i)*stride]));
        const step=Math.max(cg.contourStep,(max-min)/12);
        ctx.strokeStyle='#f8fafc';ctx.lineWidth=1;
        for(let k=0;k<13;k++){
          const level=(Math.ceil(min/step)+k)*step;
          if(level>=max)break;
          for(const line of extractContourPolylines(rows,ys,xs,level)){
            ctx.beginPath();line.forEach(([lat,lon],i)=>{const pt=project(lat,lon);if(i)ctx.lineTo(pt.x,pt.y);else ctx.moveTo(pt.x,pt.y)});ctx.stroke();
          }
        }
      }
      if(cg.wind){
        for(let j=0;j<ny;j+=Math.ceil(ny/18))for(let i=0;i<nx;i+=Math.ceil(nx/26)){
          const n=j*nx+i,pt=project(cg.lats[j],cg.lons[i]);
          if(Number.isFinite(cg.values[n])) drawWindBarb(ctx,pt.x,pt.y,(360+Math.atan2(-cg.wind.u[n],-cg.wind.v[n])*180/Math.PI)%360,cg.values[n],'white',halo,18);
        }
      }
      ctx.restore();
      // Draw subtle bounding box & title tag
      const tl = project(dom.maxLat, dom.minLon);
      const br = project(dom.minLat, dom.maxLon);
      ctx.save();
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
      ctx.setLineDash([]);
      ctx.font = '600 10px "PingFang SC", "Microsoft YaHei", sans-serif';
      drawTextWithHalo(ctx, `导入/分析: ${cg.title}`, tl.x + 6, tl.y + 13, '#fbcfe8', halo, 2.8);
      ctx.restore();
    }
    if (p.customPointLayer) {
      const pl = p.customPointLayer;
      ctx.save();
      ctx.globalAlpha = alpha('custom-layer');
      ctx.font = '700 9.5px ui-monospace, "JetBrains Mono", monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      for (const pt of pl.points) {
        const s = project(pt.lat, pt.lon);
        if (s.x < -10 || s.x > width + 10 || s.y < -10 || s.y > height + 10) continue;
        ctx.fillStyle = '#f472b6';
        ctx.strokeStyle = halo;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const txt = `${pt.name ? pt.name + ' ' : ''}${pt.value}${pl.unit}`;
        drawTextWithHalo(ctx, txt, s.x + 6, s.y, '#fbcfe8', halo, 2.8);
      }
      ctx.restore();
    }
  };

  // Paint shaded field respecting relative position above/below custom-layer via layerOrder check
  const order = p.layerOrder ?? DEFAULT_LAYER_ORDER;
  // Scalar weather layers share the base-raster ordering; annotations and stations stay on top.
  for(const id of order) {
    if(id==='shaded-field')paintShadedField();
    else if(id==='custom-layer')paintCustomLayer();
    else if(id.startsWith('weather-'))p.paintWeatherLayer?.(id);
  }

  // The inherited IR placeholder was model cloud cover, not satellite radiance.
  // Real imagery is supplied by the workstation's GIBS tile layers; no substitution in live mode.
  if (isOn('satellite-ir') && p.dataMode !== 'live') {
    const off = getOffscreenRaster('ir', hour, level, model, shadedField);
    drawMercatorSlicedRaster(ctx, off, project, alpha('satellite-ir'));
  }

  // Precipitation-derived demo reflectivity must never masquerade as observed radar.
  if (isOn('radar-cref') && p.dataMode !== 'live') {
    const off = getOffscreenRaster('radar', hour, level, model, shadedField);
    drawMercatorSlicedRaster(ctx, off, project, alpha('radar-cref'));
  }

  // 4. Crisp reference coastlines, China boundary & major rivers
  if (isOn('coastline')) {
    ctx.save();
    ctx.globalAlpha = alpha('coastline');
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Rivers
    ctx.strokeStyle = isLight ? 'rgba(14,116,144,0.32)' : 'rgba(56,189,248,0.22)';
    ctx.lineWidth = 1;
    for (const river of MAJOR_RIVERS) {
      ctx.beginPath();
      river.forEach(([lat, lon], idx) => {
        const pt = project(lat, lon);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }

    // Coastlines
    ctx.strokeStyle = isLight ? 'rgba(51,65,85,0.72)' : 'rgba(148,163,184,0.48)';
    ctx.lineWidth = zoom >= 5 ? 1.35 : 1.05;
    for (const poly of EAST_ASIA_OUTLINES) {
      ctx.beginPath();
      poly.forEach(([lat, lon], idx) => {
        const pt = project(lat, lon);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();
    }

    // Land reference boundary
    ctx.strokeStyle = isLight ? 'rgba(71,85,105,0.58)' : 'rgba(203,213,225,0.38)';
    ctx.lineWidth = zoom >= 5 ? 1.25 : 1.0;
    ctx.setLineDash([5, 3]);
    ctx.beginPath();
    CHINA_LAND_BORDER.forEach(([lat, lon], idx) => {
      const pt = project(lat, lon);
      if (idx === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 5. Graticule & edge coordinate labels
  if (isOn('grid-lines')) {
    ctx.save();
    const step = zoom >= 7 ? 2 : zoom >= 5 ? 5 : 10;
    ctx.strokeStyle = isLight
      ? `rgba(51, 65, 85, ${0.22 * alpha('grid-lines') * 2})`
      : `rgba(56, 189, 248, ${0.28 * alpha('grid-lines')})`;
    ctx.lineWidth = 0.75;
    ctx.setLineDash([3, 4]);
    ctx.font = '500 9.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';

    const startLat = Math.ceil(Math.max(-80, bounds.south) / step) * step;
    const endLat = Math.floor(Math.min(80, bounds.north) / step) * step;
    for (let lat = startLat; lat <= endLat; lat += step) {
      const p1 = project(lat, bounds.west);
      const p2 = project(lat, bounds.east);
      ctx.beginPath();
      ctx.moveTo(0, p1.y);
      ctx.lineTo(width, p2.y);
      ctx.stroke();
    }

    const startLon = Math.ceil(Math.max(-180, bounds.west) / step) * step;
    const endLon = Math.floor(Math.min(180, bounds.east) / step) * step;
    for (let lon = startLon; lon <= endLon; lon += step) {
      const p1 = project(bounds.south, lon);
      const p2 = project(bounds.north, lon);
      ctx.beginPath();
      ctx.moveTo(p1.x, 0);
      ctx.lineTo(p2.x, height);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Edge ticks
    ctx.fillStyle = isLight ? 'rgba(30,41,59,0.72)' : 'rgba(148,184,218,0.72)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    for (let lat = startLat; lat <= endLat; lat += step) {
      const y = project(lat, bounds.west).y;
      if (y > 26 && y < height - 48) {
        drawTextWithHalo(ctx, `${lat}°N`, 6, y, ctx.fillStyle as string, halo, 2.5);
      }
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let lon = startLon; lon <= endLon; lon += step) {
      const x = project(bounds.north, lon).x;
      if (x > 46 && x < width - 190) {
        drawTextWithHalo(ctx, `${lon}°E`, x, 5, ctx.fillStyle as string, halo, 2.5);
      }
    }
    ctx.restore();
  }

  // 6. Active weather warning polygons
  if (isOn('warnings')) {
    ctx.save();
    ctx.globalAlpha = alpha('warnings');
    for (const w of p.warnings) {
      if (!w.active || w.polygon.length < 3) continue;
      const sev = WARNING_SEVERITY_META[w.severity];
      if (!sev) continue;
      const centerLon = longitudeNear(w.centerLon, (p.bounds.west + p.bounds.east) / 2);
      ctx.beginPath();
      w.polygon.forEach(([lat, lon], idx) => {
        const pt = project(lat, longitudeNear(lon, centerLon));
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.closePath();
      ctx.fillStyle = sev.bg;
      ctx.fill();
      ctx.strokeStyle = sev.border;
      ctx.lineWidth = 1.65;
      ctx.setLineDash([6, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      const cp = project(w.centerLat, centerLon);
      if (cp.x > 0 && cp.x < width && cp.y > 0 && cp.y < height) {
        const badge = `${WARNING_TYPE_LABELS[w.warningType]}${sev.label.replace('预警', '')}`;
        ctx.font = '700 10px "PingFang SC", "Microsoft YaHei", sans-serif';
        const tw = ctx.measureText(badge).width + 12;
        ctx.fillStyle = 'rgba(7, 11, 20, 0.86)';
        ctx.strokeStyle = sev.border;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(cp.x - tw / 2, cp.y - 9, tw, 18, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = sev.text;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badge, cp.x, cp.y + 0.5);
      }
    }
    ctx.restore();
  }

  // 7. RK2 Synoptic wind streamlines
  if (isOn('streamlines') && (p.dataMode !== 'live' || liveGrid)) {
    ctx.save();
    ctx.globalAlpha = alpha('streamlines');
    const streamColor = isLight ? '#0f766e' : '#2dd4bf';
    ctx.strokeStyle = streamColor;
    ctx.fillStyle = streamColor;
    ctx.lineWidth = 1.05;
    const seedStep = zoom >= 5 ? 3.2 : 4.6;
    const ds = 0.55;
    const maxSteps = 20;

    for (let sLat = 16; sLat <= 53; sLat += seedStep) {
      if (sLat < bounds.south - 4 || sLat > bounds.north + 4) continue;
      for (let sLon = 72; sLon <= 142; sLon += seedStep) {
        if (sLon < bounds.west - 4 || sLon > bounds.east + 4) continue;
        let lat = sLat;
        let lon = sLon;
        const trail: { x: number; y: number }[] = [project(lat, lon)];
        const readWind = (la: number, lo: number) => {
          if (useLive && liveGrid) {
            const s = sampleLiveGridAt(liveGrid, liveTi, la, lo);
            return { u: s.u, v: s.v, speed: s.windSpeed };
          }
          return computeWindUV(la, lo, hour, level, model);
        };
        for (let k = 0; k < maxSteps; k++) {
          const w1 = readWind(lat, lon);
          if (w1.speed < 0.9) break;
          const cos1 = Math.max(0.25, Math.cos((lat * Math.PI) / 180));
          const midLat = lat + (w1.v / w1.speed) * ds * 0.5;
          const midLon = lon + ((w1.u / w1.speed) * ds * 0.5) / cos1;
          const w2 = readWind(midLat, midLon);
          if (w2.speed < 0.9) break;
          lat += (w2.v / w2.speed) * ds;
          lon += ((w2.u / w2.speed) * ds) / cos1;
          if (lat < activeDom.minLat || lat > activeDom.maxLat || lon < activeDom.minLon || lon > activeDom.maxLon) break;
          trail.push(project(lat, lon));
        }
        if (trail.length < 4) continue;
        ctx.beginPath();
        ctx.moveTo(trail[0].x, trail[0].y);
        for (let i = 1; i < trail.length; i++) ctx.lineTo(trail[i].x, trail[i].y);
        ctx.stroke();

        // Midpoint directional arrow
        const mIdx = Math.floor(trail.length * 0.55);
        const a = trail[mIdx - 1];
        const b = trail[mIdx];
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - 5.5 * Math.cos(ang - 0.52), b.y - 5.5 * Math.sin(ang - 0.52));
        ctx.lineTo(b.x - 5.5 * Math.cos(ang + 0.52), b.y - 5.5 * Math.sin(ang + 0.52));
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 7b. Grid wind barbs (current pressure level)
  if (isOn('grid-wind-barbs') && (p.dataMode !== 'live' || liveGrid)) {
    ctx.save();
    ctx.globalAlpha = alpha('grid-wind-barbs');
    const col = isLight ? '#0369a1' : '#a5f3fc';
    const latStep = zoom >= 6 ? 2 : zoom >= 5 ? 3 : 4;
    const lonStep = zoom >= 6 ? 2.5 : zoom >= 5 ? 4 : 6;
    for (let la = activeDom.minLat + 2; la <= activeDom.maxLat - 1; la += latStep) {
      if (la < bounds.south - 2 || la > bounds.north + 2) continue;
      for (let lo = activeDom.minLon + 2; lo <= activeDom.maxLon - 1; lo += lonStep) {
        if (lo < bounds.west - 2 || lo > bounds.east + 2) continue;
        const pt = project(la, lo);
        const w =
          useLive && liveGrid
            ? sampleLiveGridAt(liveGrid, liveTi, la, lo)
            : (() => {
                const cw = computeWindUV(la, lo, hour, level, model);
                return { windDir: cw.dir, windSpeed: cw.speed };
              })();
        drawWindBarb(ctx, pt.x, pt.y, w.windDir, w.windSpeed, col, halo, 18);
      }
    }
    ctx.restore();
  }

  // 7c. Cross-level wind barb overlay (e.g. classic 500hPa height + 850hPa wind chart!)
  if (isOn('overlay-wind-level')) {
    const ovLvl = style.overlayWindLevel;
    const ovGrid = p.liveOverlayWindGrid ?? null;
    if (p.dataMode !== 'live' || ovGrid) {
      ctx.save();
      ctx.globalAlpha = alpha('overlay-wind-level');
      const col = isLight ? '#047857' : '#4ade80';
      const latStep = zoom >= 6 ? 2 : zoom >= 5 ? 3.5 : 4.5;
      const lonStep = zoom >= 6 ? 2.5 : zoom >= 5 ? 4.5 : 6;
      for (let la = activeDom.minLat + 2; la <= activeDom.maxLat - 1; la += latStep) {
        if (la < bounds.south - 2 || la > bounds.north + 2) continue;
        for (let lo = activeDom.minLon + 2; lo <= activeDom.maxLon - 1; lo += lonStep) {
          if (lo < bounds.west - 2 || lo > bounds.east + 2) continue;
          const pt = project(la, lo);
          const w =
            p.dataMode === 'live' && ovGrid
              ? sampleLiveGridAt(ovGrid, liveTi, la, lo)
              : (() => {
                  const cw = computeWindUV(la, lo, hour, ovLvl, model);
                  return { windDir: cw.dir, windSpeed: cw.speed };
                })();
          drawWindBarb(ctx, pt.x, pt.y, w.windDir, w.windSpeed, col, halo, 19);
        }
      }
      // Subtle unobtrusive badge tag inside bottom-right above compass
      ctx.font = '700 9.5px ui-monospace, "JetBrains Mono", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'bottom';
      drawTextWithHalo(ctx, `叠风: ${ovLvl}hPa`, width - 50, height - 12, col, halo, 2.8);
      ctx.restore();
    }
  }

  // 7d. Grid point numeric values (auto-shown when Smart Grid Editor is active so forecaster sees exact editable nodes!)
  const showEditNodes = Boolean(p.activeGridEdit);
  if (isOn('grid-values') || showEditNodes) {
    const gEdit = p.activeGridEdit;
    ctx.save();
    ctx.globalAlpha = showEditNodes ? 0.95 : alpha('grid-values');
    ctx.font = '600 9px ui-monospace, "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (gEdit) {
      const cols = gEdit.lons.length;
      for (let r = 0; r < gEdit.lats.length; r++) {
        const la = gEdit.lats[r];
        if (la < bounds.south - 2 || la > bounds.north + 2) continue;
        for (let c = 0; c < cols; c++) {
          const lo = gEdit.lons[c];
          if (lo < bounds.west - 2 || lo > bounds.east + 2) continue;
          const idx = r * cols + c;
          const v = gEdit.values[idx];
          const delta = v - gEdit.baseline[idx];
          const modified = Math.abs(delta) >= 0.05;
          const pt = project(la, lo);
          if (modified) {
            ctx.fillStyle = delta > 0 ? 'rgba(249,115,22,0.28)' : 'rgba(56,189,248,0.28)';
            ctx.beginPath();
            ctx.arc(pt.x, pt.y, 12, 0, Math.PI * 2);
            ctx.fill();
          }
          const txt = gEdit.field === 'rh' ? `${Math.round(v)}` : v.toFixed(1);
          const col = modified ? (delta > 0 ? '#fdba74' : '#7dd3fc') : isLight ? '#334155' : 'rgba(226,232,240,0.78)';
          drawTextWithHalo(ctx, txt, pt.x, pt.y, col, halo, 2.5);
        }
      }
    } else if (useLive && liveGrid) {
      const cols = liveGrid.lons.length;
      const stride = zoom >= 5 ? 1 : 2;
      const arr =
        shadedField === 'temp'
          ? liveGrid.temp[liveTi]
          : shadedField === 'wind'
            ? liveGrid.windSpeed[liveTi]
            : shadedField === 'rh'
              ? liveGrid.rh[liveTi]
              : liveGrid.primary[liveTi];
      for (let r = 0; r < liveGrid.lats.length; r += stride) {
        for (let c = 0; c < cols; c += stride) {
          const la = liveGrid.lats[r];
          const lo = liveGrid.lons[c];
          if (la < bounds.south || la > bounds.north || lo < bounds.west || lo > bounds.east) continue;
          const pt = project(la, lo);
          const v = arr?.[r * cols + c] ?? 0;
          drawTextWithHalo(ctx, v.toFixed(shadedField === 'rh' ? 0 : 1), pt.x, pt.y, isLight ? '#1e293b' : '#e2e8f0', halo, 2.5);
        }
      }
    } else if (p.dataMode !== 'live') {
      const hpa = levelToHpa(level);
      const step = zoom >= 5 ? 4 : 6;
      for (let la = DOMAIN.minLat + 2; la <= DOMAIN.maxLat - 2; la += step) {
        for (let lo = DOMAIN.minLon + 2; lo <= DOMAIN.maxLon - 2; lo += step) {
          const pt = project(la, lo);
          const v =
            shadedField === 'temp'
              ? computeTemperature(la, lo, hour, hpa, model)
              : level === 'surface'
                ? computeMslp(la, lo, hour, model)
                : computeGeopotentialHeight(la, lo, hour, hpa, model) / 10;
          drawTextWithHalo(ctx, v.toFixed(0), pt.x, pt.y, isLight ? '#1e293b' : '#e2e8f0', halo, 2.4);
        }
      }
    }
    ctx.restore();
  }

  const bundle = useLive && liveGrid
    ? getLiveContourBundle(liveGrid, liveTi, style.contourInterval, style.isothermInterval)
    : p.dataMode === 'live'
      ? { primary: [], centers: [], isotherms: [] }
      : getContourBundle(hour, level, model, style.contourInterval, style.isothermInterval);

  // Helper to draw labeled isoline set
  const drawIsolineSet = (
    items: { level: number; isHighlight?: boolean; lines: [number, number][][] }[],
    opts: {
      colorFor: (lv: number, hi?: boolean) => string;
      widthFor: (lv: number, hi?: boolean) => number;
      dashFor?: (lv: number, hi?: boolean) => number[];
      formatLabel: (lv: number) => string;
      opacity: number;
      labelStridePx: number;
      glowHighlight?: boolean;
    }
  ) => {
    ctx.save();
    ctx.globalAlpha = opts.opacity;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const labelBoxes: { x: number; y: number }[] = [];

    for (const item of items) {
      const col = opts.colorFor(item.level, item.isHighlight);
      const lw = opts.widthFor(item.level, item.isHighlight);
      const dash = opts.dashFor ? opts.dashFor(item.level, item.isHighlight) : [];

      for (const poly of item.lines) {
        const sPts = poly.map(([lat, lon]) => project(lat, lon));
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.setLineDash(dash);
        if (opts.glowHighlight && item.isHighlight && !isLight) {
          ctx.shadowColor = col;
          ctx.shadowBlur = 7;
        } else {
          ctx.shadowBlur = 0;
        }
        ctx.beginPath();
        ctx.moveTo(sPts[0].x, sPts[0].y);
        for (let i = 1; i < sPts.length; i++) ctx.lineTo(sPts[i].x, sPts[i].y);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.setLineDash([]);

        // Pill-backed contour value labels
        let accum = opts.labelStridePx * 0.45;
        const labelStr = opts.formatLabel(item.level);
        ctx.font = item.isHighlight
          ? '700 10.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace'
          : '600 9.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
        for (let i = 1; i < sPts.length - 1; i++) {
          accum += Math.hypot(sPts[i].x - sPts[i - 1].x, sPts[i].y - sPts[i - 1].y);
          if (accum < opts.labelStridePx) continue;
          accum = 0;
          const pt = sPts[i];
          if (pt.x < 34 || pt.x > width - 34 || pt.y < 24 || pt.y > height - 34) continue;
          if (labelBoxes.some((b) => Math.hypot(b.x - pt.x, b.y - pt.y) < 52)) continue;
          labelBoxes.push(pt);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          drawTextWithHalo(ctx, labelStr, pt.x, pt.y, col, halo, 3.8);
        }
      }
    }
    ctx.restore();
  };

  // 8. Isotherms (warm crimson dashed, cold azure dashed, 0°C violet solid)
  if (isOn('isotherm')) {
    drawIsolineSet(bundle.isotherms, {
      colorFor: (lv) =>
        lv === 0
          ? isLight ? '#7e22ce' : '#c084fc'
          : lv > 0
            ? isLight ? '#dc2626' : '#fb7185'
            : isLight ? '#2563eb' : '#60a5fa',
      widthFor: (lv) => (lv === 0 ? 1.65 : 1.05),
      dashFor: (lv) => (lv === 0 ? [] : [5, 4]),
      formatLabel: (lv) => `${lv}°`,
      opacity: alpha('isotherm'),
      labelStridePx: 290,
    });
  }

  // 9. Primary Isobars (surface, hPa) or Geopotential Height contours (upper-air, dagpm)
  if (isOn('contour-primary')) {
    const isMajor = (lv: number) => (level === 'surface' ? Math.abs(lv % (useLive ? 8 : 5)) < 0.01 : true);
    drawIsolineSet(bundle.primary, {
      colorFor: (lv, hi) => {
        if (hi && level === '500') return '#f59e0b'; // Iconic 588 WPSH ridge line!
        if (hi) return isLight ? '#0284c7' : '#38bdf8';
        if (level === 'surface') {
          return isLight
            ? isMajor(lv) ? '#0f172a' : 'rgba(15,23,42,0.52)'
            : isMajor(lv) ? '#e2e8f0' : 'rgba(203,213,225,0.5)';
        }
        return isLight ? '#1d4ed8' : '#7dd3fc';
      },
      widthFor: (lv, hi) => (hi ? 2.6 : isMajor(lv) ? 1.35 : 0.8) * lwMul,
      formatLabel: (lv) => (Number.isInteger(lv) ? String(lv) : lv.toFixed(1)),
      opacity: alpha('contour-primary'),
      labelStridePx: zoom >= 5 ? 210 : 250,
      glowHighlight: true,
    });
  }

  // 10. Multi-model NWP overlay comparisons (ECMWF & CMA-GFS/GRAPES)
  if (isOn('nwp-ecmwf-compare')) {
    const ec =
      p.dataMode === 'live'
        ? p.liveCompareEcmwf
          ? getLiveContourBundle(p.liveCompareEcmwf, liveTi)
          : null
        : getContourBundle(hour, level, 'ECMWF');
    if (ec) {
      drawIsolineSet(
        ec.primary.filter((c) => (level === 'surface' ? Math.abs(c.level % (useLive ? 4 : 5)) < 0.01 : true)),
        {
          colorFor: (_lv, hi) => (hi ? '#0ea5e9' : '#38bdf8'),
          widthFor: (_lv, hi) => (hi ? 2.1 : 1.15),
          dashFor: () => [7, 4],
          formatLabel: (lv) => `E${Math.round(lv)}`,
          opacity: alpha('nwp-ecmwf-compare'),
          labelStridePx: 340,
        }
      );
    }
  }
  if (isOn('nwp-grapes-compare')) {
    const gr =
      p.dataMode === 'live'
        ? p.liveCompareGrapes
          ? getLiveContourBundle(p.liveCompareGrapes, liveTi)
          : null
        : getContourBundle(hour, level, 'GRAPES');
    if (gr) {
      drawIsolineSet(
        gr.primary.filter((c) => (level === 'surface' ? Math.abs(c.level % (useLive ? 4 : 5)) < 0.01 : true)),
        {
          colorFor: (_lv, hi) => (hi ? '#10b981' : '#34d399'),
          widthFor: (_lv, hi) => (hi ? 2.1 : 1.15),
          dashFor: () => [3, 3],
          formatLabel: (lv) => `G${Math.round(lv)}`,
          opacity: alpha('nwp-grapes-compare'),
          labelStridePx: 360,
        }
      );
    }
  }

  // 11. Objective auto-detected fronts / upper-air troughs & ridges (demo exercise cyclone only)
  if (isOn('auto-fronts') && p.dataMode !== 'live') {
    const sys = getAutoSynopticSystems(hour, level, model);
    ctx.save();
    ctx.globalAlpha = alpha('auto-fronts');
    for (const f of sys) {
      const sPts = f.points.map(([lat, lon]) => project(lat, lon));
      drawSynopticFeature(ctx, f.kind, sPts, isLight, f.label, false, false);
    }
    ctx.restore();
  }

  // 12. High / Low Pressure Centers (H / L with central values)
  if (isOn('pressure-centers')) {
    ctx.save();
    ctx.globalAlpha = alpha('pressure-centers');
    for (const c of bundle.centers) {
      const pt = project(c.lat, c.lon);
      if (pt.x < 10 || pt.x > width - 10 || pt.y < 10 || pt.y > height - 10) continue;
      const col = c.kind === 'H' ? (isLight ? '#1d4ed8' : '#38bdf8') : isLight ? '#dc2626' : '#f87171';
      ctx.font = '800 21px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      drawTextWithHalo(ctx, c.kind, pt.x, pt.y - 4, col, halo, 4.5);
      ctx.font = '700 10.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
      drawTextWithHalo(ctx, String(c.value), pt.x, pt.y + 12, col, halo, 3.5);
    }
    ctx.restore();
  }

  // 13. Cloud-to-ground Lightning strikes (real convective stations in live mode)
  if (isOn('lightning')) {
    const strikes =
      p.dataMode === 'live'
        ? p.stations
            .filter((s) => s.weatherCode >= 95 || s.precipitation3h >= 12)
            .map((s, idx) => ({ lat: s.lat, lon: s.lon, polarity: (idx % 3 === 0 ? '+' : '-') as '+' | '-', intensity: 50 }))
        : getLightningStrikes(hour, model);
    ctx.save();
    ctx.globalAlpha = alpha('lightning');
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (const st of strikes) {
      const pt = project(st.lat, st.lon);
      if (pt.x < 0 || pt.x > width || pt.y < 0 || pt.y > height) continue;
      ctx.strokeStyle = st.polarity === '+' ? '#facc15' : '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(pt.x - 3.5, pt.y);
      ctx.lineTo(pt.x + 3.5, pt.y);
      if (st.polarity === '+') {
        ctx.moveTo(pt.x, pt.y - 3.5);
        ctx.lineTo(pt.x, pt.y + 3.5);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  // 14. Typhoon Track, 7/10-Beaufort wind radii & 72h forecast probability cone (demo exercise scenario only)
  if (isOn('typhoon') && p.dataMode !== 'live') {
    const ty = getTyphoonTrack(hour, model);
    ctx.save();
    ctx.globalAlpha = alpha('typhoon');
    const kmToPx = (lat: number, km: number) => {
      const p1 = project(lat, ty.current.lon);
      const p2 = project(lat + km / 111.32, ty.current.lon);
      return Math.abs(p1.y - p2.y);
    };

    const forecastPts = [ty.current, ...ty.points.filter((pt) => pt.hourOffset > hour)];
    // Probability circles
    for (let i = 1; i < forecastPts.length; i++) {
      const fp = forecastPts[i];
      const sc = project(fp.lat, fp.lon);
      const rad = kmToPx(fp.lat, fp.coneKm);
      ctx.fillStyle = 'rgba(244, 114, 182, 0.08)';
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.48)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(sc.x, sc.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Past solid track
    const pastPts = [...ty.points.filter((pt) => pt.hourOffset < hour), ty.current];
    if (pastPts.length >= 2) {
      ctx.strokeStyle = '#ec4899';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      pastPts.forEach((pt, idx) => {
        const s = project(pt.lat, pt.lon);
        if (idx === 0) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      });
      ctx.stroke();
    }

    // Multi-agency forecast track comparison (CMA / JMA / JTWC / ECMWF)
    if (style.showMultiAgencyTyphoon) {
      const agencies = getMultiAgencyTyphoonTracks(hour);
      for (const ag of agencies) {
        ctx.strokeStyle = ag.color;
        ctx.lineWidth = ag.agency === 'CMA' ? 2.2 : 1.5;
        ctx.setLineDash(ag.dash);
        ctx.beginPath();
        ag.points.forEach((pt, idx) => {
          const s = project(pt.lat, pt.lon);
          if (idx === 0) ctx.moveTo(s.x, s.y);
          else ctx.lineTo(s.x, s.y);
        });
        ctx.stroke();
        ctx.setLineDash([]);
        const end = ag.points[ag.points.length - 1];
        const es = project(end.lat, end.lon);
        ctx.fillStyle = ag.color;
        ctx.beginPath();
        ctx.arc(es.x, es.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.font = '700 8.5px ui-monospace, "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        drawTextWithHalo(ctx, ag.agency, es.x + 5, es.y, ag.color, halo, 2.5);
      }
    } else if (forecastPts.length >= 2) {
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      forecastPts.forEach((pt, idx) => {
        const s = project(pt.lat, pt.lon);
        if (idx === 0) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Dots & lead-time ticks
    for (const pt of ty.points) {
      const s = project(pt.lat, pt.lon);
      if (pt.hourOffset === hour) continue;
      ctx.fillStyle = pt.hourOffset < hour ? '#ec4899' : '#fb923c';
      ctx.strokeStyle = halo;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      const lead = pt.hourOffset - hour;
      if (lead === 24 || lead === 48 || lead === 72) {
        ctx.font = '600 9.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        drawTextWithHalo(ctx, `+${lead}h`, s.x + 6, s.y, '#fed7aa', halo, 2.8);
      }
    }

    // Current typhoon wind radii & spiral icon
    const curS = project(ty.current.lat, ty.current.lon);
    const r7 = kmToPx(ty.current.lat, ty.current.r7Km);
    const r10 = kmToPx(ty.current.lat, ty.current.r10Km);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.11)';
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.72)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(curS.x, curS.y, r7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (r10 > 2) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
      ctx.beginPath();
      ctx.arc(curS.x, curS.y, r10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Spiral mark
    ctx.save();
    ctx.translate(curS.x, curS.y);
    ctx.fillStyle = '#f43f5e';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(4, -5, 6.5, Math.PI * 0.72, Math.PI * 1.48);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-4, 5, 6.5, -Math.PI * 0.28, Math.PI * 0.48);
    ctx.stroke();
    ctx.restore();

    // Label callout
    const tag = `${ty.code} ${ty.nameCn} ${ty.current.catLabel} ${ty.current.pressure}hPa`;
    ctx.font = '700 10px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(tag).width + 12;
    ctx.fillStyle = 'rgba(13, 20, 36, 0.9)';
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(curS.x + 12, curS.y - 24, tw, 19, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fecdd3';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, curS.x + 18, curS.y - 14.5);
    ctx.restore();
  }

  // 15. User-drawn interactive synoptic annotations (persisted in PostgreSQL)
  if (isOn('user-annotations')) {
    ctx.save();
    ctx.globalAlpha = alpha('user-annotations');
    for (const ann of p.annotations) {
      if (ann.level && ann.level !== 'all' && ann.level !== level) continue;
      const sPts = ann.points.map(([lat, lon]) => project(lat, lon));
      drawSynopticFeature(ctx, ann.kind, sPts, isLight, ann.label, ann.id === p.selectedAnnotationId, false, {
        color: ann.color,
        fillColor: ann.fillColor,
      });
    }
    ctx.restore();
  }

  // 16. Standard WMO SYNOP / TEMP Station Models with collision thinning
  const showModel = isOn('station-model');
  const showLabel = isOn('station-label');
  const showId = isOn('station-id');
  const showPrecip = isOn('station-precip');

  if (showModel || showLabel || showId || showPrecip) {
    const minDist = zoom >= 7 ? 20 : zoom >= 6 ? 34 : zoom >= 5 ? 50 : zoom >= 4 ? 66 : 90;
    const placed: { x: number; y: number }[] = [];

    // Prioritize selected, hovered, favorite, then sounding hubs
    const ordered = [...p.stations].sort((a, b) => {
      const score = (s: StationObservation) =>
        (s.id === p.selectedStationId ? 1000 : 0) +
        (s.id === p.hoveredStationId ? 500 : 0) +
        (s.isFavorite ? 100 : 0) +
        (s.hasSounding ? 20 : 0);
      return score(b) - score(a);
    });

    const isUpper = level !== 'surface';
    const barbColor = isLight ? '#0f172a' : '#f1f5f9';
    const tempColor = isLight ? '#b91c1c' : '#fca5a5';
    const dewpColor = isLight ? '#047857' : '#67e8f9';
    const pressColor = isLight ? '#0f172a' : '#f8fafc';
    const nameColor = isLight ? '#1e293b' : '#fde68a';

    ctx.save();
    for (const st of ordered) {
      if (isUpper && !st.hasSounding && st.id !== p.selectedStationId) continue;
      const pt = project(st.lat, st.lon);
      if (pt.x < -30 || pt.x > width + 30 || pt.y < -30 || pt.y > height + 30) continue;

      const isForce = st.id === p.selectedStationId || st.id === p.hoveredStationId;
      const collides = !isForce && placed.some((q) => Math.abs(q.x - pt.x) < minDist && Math.abs(q.y - pt.y) < minDist * 0.78);
      if (collides) {
        // Draw tiny subtle dot so forecaster knows station is clickable on zoom
        ctx.fillStyle = isLight ? 'rgba(30,41,59,0.35)' : 'rgba(203,213,225,0.32)';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      placed.push(pt);

      if (showModel) {
        const wDir = isUpper ? st.levelWindDir : st.windDirection;
        const wSpd = isUpper ? st.levelWindSpeed : st.windSpeed;
        drawWindBarb(ctx, pt.x, pt.y, wDir, wSpd, barbColor, halo, zoom >= 5 ? 24 : 20);
        drawCloudDisk(ctx, pt.x, pt.y, isUpper ? 8 : st.cloudCover, isLight, st.hasSounding, isForce);

        ctx.font = '600 9.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
        ctx.textBaseline = 'middle';

        const tVal = isUpper ? st.levelTemp : st.temperature;
        ctx.textAlign = 'right';
        drawTextWithHalo(ctx, String(Math.round(tVal)), pt.x - 7, pt.y - 7.5, tempColor, halo, 2.8);

        const bottomLeft = isUpper
          ? `${Math.max(0, Math.round(st.levelTemp - st.levelDewpoint))}`
          : String(Math.round(st.dewpoint));
        drawTextWithHalo(ctx, bottomLeft, pt.x - 7, pt.y + 8, dewpColor, halo, 2.8);

        ctx.textAlign = 'left';
        const topRight = isUpper
          ? String(Math.round(st.levelHeight / 10))
          : String(Math.round(st.pressure * 10)).slice(-3);
        ctx.font = '700 9.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
        drawTextWithHalo(ctx, topRight, pt.x + 7, pt.y - 7.5, pressColor, halo, 2.8);

        if (!isUpper) {
          const dp = st.pressureTendency;
          const dpTxt = `${dp >= 0 ? '+' : ''}${Math.round(dp * 10)}`;
          const dpCol = dp > 0.2 ? (isLight ? '#047857' : '#34d399') : dp < -0.2 ? (isLight ? '#b91c1c' : '#fb923c') : isLight ? '#475569' : '#94a3b8';
          ctx.font = '600 8.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
          drawTextWithHalo(ctx, dpTxt, pt.x + 7, pt.y + 8, dpCol, halo, 2.6);
          drawWeatherGlyph(ctx, pt.x - 14.5, pt.y, st.weatherCode, isLight);
        }
      } else {
        drawCloudDisk(ctx, pt.x, pt.y, 0, isLight, st.hasSounding, isForce);
      }

      if (showLabel) {
        ctx.font = isForce
          ? '700 10.5px "PingFang SC", "Microsoft YaHei", sans-serif'
          : '500 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        drawTextWithHalo(ctx, st.name, pt.x, pt.y + (showModel ? 13.5 : 7), nameColor, halo, 2.8);
      }

      if (showId && zoom >= 4) {
        ctx.font = '500 8.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        drawTextWithHalo(ctx, st.id, pt.x, pt.y + (showLabel ? 25 : 14), isLight ? '#475569' : '#94a3b8', halo, 2.4);
      }

      if (showPrecip && st.precipitation3h >= 0.2) {
        ctx.font = '700 9.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        drawTextWithHalo(
          ctx,
          `${st.precipitation3h.toFixed(1)}`,
          pt.x,
          pt.y - (showModel ? 14 : 8),
          st.precipitation3h >= 15 ? '#e879f9' : st.precipitation3h >= 5 ? '#38bdf8' : '#34d399',
          halo,
          3
        );
      }
    }
    ctx.restore();
  }

  // 17. Active Cross-Section transect anchor line
  if (p.activeCrossSection) {
    const a = project(p.activeCrossSection.start[0], p.activeCrossSection.start[1]);
    const b = project(p.activeCrossSection.end[0], p.activeCrossSection.end[1]);
    ctx.save();
    ctx.strokeStyle = halo;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([8, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const [pt, tag] of [[a, 'A'], [b, 'B']] as const) {
      ctx.fillStyle = '#f59e0b';
      ctx.strokeStyle = '#060a12';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#060a12';
      ctx.font = '800 10px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, pt.x, pt.y + 0.5);
    }
    ctx.restore();
  }

  // 18. In-progress draft drawing preview
  if (p.draftKind && p.draftPoints && p.draftPoints.length > 0) {
    const allPts = p.cursorLatLon ? [...p.draftPoints, p.cursorLatLon] : p.draftPoints;
    const sPts = allPts.map(([lat, lon]) => project(lat, lon));
    drawSynopticFeature(ctx, p.draftKind, sPts, isLight, undefined, false, true);
  }

  // 19. Measurement / cross-section live preview
  if (p.measureMode && p.measurePoints && p.measurePoints.length > 0) {
    const allLatLon = p.cursorLatLon ? [...p.measurePoints, p.cursorLatLon] : p.measurePoints;
    const sPts = allLatLon.map(([lat, lon]) => project(lat, lon));
    ctx.save();
    ctx.strokeStyle = p.measureMode === 'cross-section' ? '#f59e0b' : '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    sPts.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
    if (p.measureMode === 'area' && sPts.length >= 3) {
      ctx.closePath();
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.fill();
    }
    ctx.stroke();
    ctx.setLineDash([]);

    let totalKm = 0;
    for (let i = 0; i < sPts.length; i++) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = p.measureMode === 'cross-section' ? '#f59e0b' : '#0284c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sPts[i].x, sPts[i].y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      if (i > 0) {
        const seg = haversineKm(allLatLon[i - 1], allLatLon[i]);
        totalKm += seg;
        const midX = (sPts[i - 1].x + sPts[i].x) * 0.5;
        const midY = (sPts[i - 1].y + sPts[i].y) * 0.5;
        if (seg > 15 && p.measureMode !== 'area') {
          const brg = Math.round(bearingDeg(allLatLon[i - 1], allLatLon[i]));
          ctx.font = '600 10px ui-monospace, "JetBrains Mono", Menlo, Consolas, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'bottom';
          drawTextWithHalo(ctx, `${Math.round(seg)} km · ${brg}°`, midX, midY - 6, '#e0f2fe', halo, 3.2);
        }
      }
    }

    const lastS = sPts[sPts.length - 1];
    let summary = '';
    if (p.measureMode === 'distance' && totalKm > 0) {
      summary = `总计 ${Math.round(totalKm).toLocaleString()} km (${Math.round(totalKm * 0.539957)} nm)`;
    } else if (p.measureMode === 'area' && allLatLon.length >= 3) {
      const area = polygonAreaKm2(allLatLon);
      summary = `面积 ${Math.round(area).toLocaleString()} km²`;
    } else if (p.measureMode === 'cross-section' && totalKm > 0) {
      summary = `剖面长度 ${Math.round(totalKm).toLocaleString()} km（单击确定终点）`;
    }
    if (summary) {
      ctx.font = '700 10.5px ui-monospace, "JetBrains Mono", Menlo, Consolas, "PingFang SC", sans-serif';
      const tw = ctx.measureText(summary).width + 14;
      ctx.fillStyle = 'rgba(7, 11, 20, 0.92)';
      ctx.strokeStyle = p.measureMode === 'cross-section' ? '#f59e0b' : '#38bdf8';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(lastS.x + 10, lastS.y - 24, tw, 20, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(summary, lastS.x + 17, lastS.y - 14);
    }
    ctx.restore();
  }

  // 19b. Smart Grid Editor brush footprint preview ring
  if (p.brushRadiusKm && p.brushRadiusKm > 0 && p.cursorLatLon) {
    const c = project(p.cursorLatLon[0], p.cursorLatLon[1]);
    const edge = project(p.cursorLatLon[0] + p.brushRadiusKm / 111.32, p.cursorLatLon[1]);
    const rPx = Math.abs(c.y - edge.y);
    ctx.save();
    ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(c.x, c.y, rPx, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(c.x, c.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 20. Box-zoom drag rectangle
  if (p.boxZoomRect) {
    const { x1, y1, x2, y2 } = p.boxZoomRect;
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 3]);
    ctx.fillRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    ctx.restore();
  }
}

// Hit test distance from screen point to polyline/point annotation
export function hitTestAnnotation(
  clickX: number,
  clickY: number,
  annotations: SynopticAnnotation[],
  level: PressureLevel,
  project: ProjectFn,
  threshold = 14
): SynopticAnnotation | null {
  const distSeg = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) => {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    if (len2 < 0.01) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  };

  for (let i = annotations.length - 1; i >= 0; i--) {
    const ann = annotations[i];
    if (ann.level && ann.level !== 'all' && ann.level !== level) continue;
    const pts = ann.points.map(([lat, lon]) => project(lat, lon));
    if (pts.length === 1) {
      if (Math.hypot(clickX - pts[0].x, clickY - pts[0].y) <= Math.max(threshold, 22)) return ann;
    } else {
      const segCount = ann.kind === 'zone' ? pts.length : pts.length - 1;
      for (let j = 0; j < segCount; j++) {
        const a = pts[j];
        const b = pts[(j + 1) % pts.length];
        if (distSeg(clickX, clickY, a.x, a.y, b.x, b.y) <= threshold) {
          return ann;
        }
      }
      if (ann.kind === 'zone' && pts.length >= 3) {
        // Point-in-polygon ray cast
        let inside = false;
        for (let a = 0, b = pts.length - 1; a < pts.length; b = a++) {
          const xi = pts[a].x, yi = pts[a].y;
          const xj = pts[b].x, yj = pts[b].y;
          const intersect = yi > clickY !== yj > clickY && clickX < ((xj - xi) * (clickY - yi)) / (yj - yi || 1e-6) + xi;
          if (intersect) inside = !inside;
        }
        if (inside) return ann;
      }
    }
  }
  return null;
}
