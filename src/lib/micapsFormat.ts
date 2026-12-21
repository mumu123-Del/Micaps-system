import type {
  AnnotationKind,
  CustomPointLayer,
  CustomScalarGrid,
  PressureLevel,
  StationObservation,
  SynopticAnnotation,
} from './types';

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function parseDateParts(isoOrDate: string) {
  const d = new Date(isoOrDate.includes('T') ? (isoOrDate.endsWith('Z') ? isoOrDate : `${isoOrDate}:00Z`) : `${isoOrDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return { yy: 25, mm: 5, dd: 18, hh: 8 };
  return {
    yy: d.getUTCFullYear() % 100,
    mm: d.getUTCMonth() + 1,
    dd: d.getUTCDate(),
    hh: d.getUTCHours(),
  };
}

// Export authentic MICAPS Diamond 1 (地面全要素填图)
export function exportDiamond1(
  stations: StationObservation[],
  title: string,
  validTimeIso: string
): string {
  const { yy, mm, dd, hh } = parseDateParts(validTimeIso);
  const lines = [
    `diamond 1 ${title.replace(/\s+/g, '_')}`,
    `${yy} ${mm} ${dd} ${hh} ${stations.length}`,
  ];
  for (const s of stations) {
    // WMO_ID Lon Lat Alt Grade Cloud WindDir WindSpd MSLP dP3 PastW1 PastW2 Precip LowC LowCH LowCB Vis CurW Dewp dT24 T2m
    const row = [
      s.id,
      s.lon.toFixed(2),
      s.lat.toFixed(2),
      s.altitude,
      1,
      s.cloudCover,
      s.windDirection,
      s.windSpeed.toFixed(1),
      s.pressure.toFixed(1),
      s.pressureTendency.toFixed(1),
      9999,
      9999,
      s.precipitation3h.toFixed(1),
      9999,
      9999,
      9999,
      s.visibility.toFixed(1),
      s.weatherCode,
      s.dewpoint.toFixed(1),
      9999,
      s.temperature.toFixed(1),
      9999,
      9999,
      9999,
      9999,
      9999,
    ].join(' ');
    lines.push(row);
  }
  return lines.join('\n') + '\n';
}

// Export authentic MICAPS Diamond 4 (等经纬度规则格点场)
export function exportDiamond4(opts: {
  title: string;
  validTimeIso: string;
  forecastHour: number;
  level: PressureLevel;
  lats: number[];
  lons: number[];
  values: number[]; // row-major
  contourStep?: number;
}): string {
  const { yy, mm, dd, hh } = parseDateParts(opts.validTimeIso);
  const nLat = opts.lats.length;
  const nLon = opts.lons.length;
  const startLon = opts.lons[0];
  const endLon = opts.lons[nLon - 1];
  const dLon = nLon > 1 ? (endLon - startLon) / (nLon - 1) : 1;
  const startLat = opts.lats[0];
  const endLat = opts.lats[nLat - 1];
  const dLat = nLat > 1 ? (endLat - startLat) / (nLat - 1) : 1;
  const minV = Math.floor(Math.min(...opts.values));
  const maxV = Math.ceil(Math.max(...opts.values));
  const step = opts.contourStep ?? (maxV - minV > 40 ? 4 : 2);
  const lvlNum = opts.level === 'surface' ? 0 : Number(opts.level);

  const lines = [
    `diamond 4 ${opts.title.replace(/\s+/g, '_')}`,
    `${yy} ${mm} ${dd} ${hh} ${opts.forecastHour} ${lvlNum}`,
    `${dLon.toFixed(2)} ${dLat.toFixed(2)} ${startLon.toFixed(2)} ${endLon.toFixed(2)} ${startLat.toFixed(2)} ${endLat.toFixed(2)}`,
    `${nLon} ${nLat} ${step} ${minV} ${maxV} 1.0 0.0`,
  ];

  for (let r = 0; r < nLat; r++) {
    const rowVals: string[] = [];
    for (let c = 0; c < nLon; c++) {
      rowVals.push((opts.values[r * nLon + c] ?? 0).toFixed(2).padStart(8));
    }
    lines.push(rowVals.join(' '));
  }
  return lines.join('\n') + '\n';
}

const KIND_TO_D14_CODE: Partial<Record<AnnotationKind, number>> = {
  'cold-front': 2,
  'warm-front': 3,
  'occluded-front': 4,
  'stationary-front': 5,
  trough: 1,
  ridge: 6,
  'shear-line': 7,
  jet: 8,
  'typhoon-track': 9,
};

const D14_CODE_TO_KIND: Record<number, AnnotationKind> = {
  1: 'trough',
  2: 'cold-front',
  3: 'warm-front',
  4: 'occluded-front',
  5: 'stationary-front',
  6: 'ridge',
  7: 'shear-line',
  8: 'jet',
  9: 'typhoon-track',
};

// Export MICAPS Diamond 14 (交互式天气系统分析图形)
export function exportDiamond14(
  annotations: SynopticAnnotation[],
  title: string,
  validTimeIso: string,
  forecastHour: number
): string {
  const { yy, mm, dd, hh } = parseDateParts(validTimeIso);
  const lineSyms = annotations.filter((a) => KIND_TO_D14_CODE[a.kind] && a.points.length >= 2);
  const zones = annotations.filter((a) => a.kind === 'zone' && a.points.length >= 3);
  const pointSyms = annotations.filter((a) => a.points.length === 1);

  const out: string[] = [
    `diamond 14 ${title.replace(/\s+/g, '_')}`,
    `${yy} ${mm} ${dd} ${hh} ${forecastHour}`,
    `LINES: ${zones.length}`,
  ];
  for (const z of zones) {
    out.push(`2 ${z.points.length} ${(z.label || '落区').replace(/\s+/g, '_')}`);
    out.push(z.points.map(([la, lo]) => `${lo.toFixed(2)} ${la.toFixed(2)} 0`).join(' '));
  }

  out.push(`LINES_SYMBOL: ${lineSyms.length}`);
  for (const l of lineSyms) {
    const code = KIND_TO_D14_CODE[l.kind] ?? 1;
    out.push(`${code} 2 ${l.points.length}`);
    out.push(l.points.map(([la, lo]) => `${lo.toFixed(2)} ${la.toFixed(2)} 0`).join(' '));
    out.push(`NoLabel 0`);
  }

  out.push(`SYMBOLS: ${pointSyms.length}`);
  for (const p of pointSyms) {
    const [la, lo] = p.points[0];
    const typeCode = p.kind === 'high' ? 60 : p.kind === 'low' ? 61 : p.kind === 'warm-center' ? 62 : p.kind === 'cold-center' ? 63 : 48;
    out.push(`${typeCode} ${lo.toFixed(2)} ${la.toFixed(2)} 1 ${(p.label || p.kind).replace(/\s+/g, '_')}`);
  }
  out.push('CLOSED_CONTOURS: 0');
  out.push('STATION_SITUATION');
  out.push('WEATHER_REGION: 0');
  out.push('FILLAREA: 0');
  return out.join('\n') + '\n';
}

export function exportAnnotationsGeoJson(annotations: SynopticAnnotation[]): string {
  const fc = {
    type: 'FeatureCollection',
    generator: 'Micaps system4.0',
    exportedAt: new Date().toISOString(),
    features: annotations.map((a) => {
      if (a.points.length === 1) {
        return {
          type: 'Feature',
          properties: { id: a.id, kind: a.kind, label: a.label ?? '', level: a.level ?? 'all' },
          geometry: { type: 'Point', coordinates: [a.points[0][1], a.points[0][0]] },
        };
      }
      if (a.kind === 'zone' && a.points.length >= 3) {
        const ring = [...a.points, a.points[0]].map(([la, lo]) => [lo, la]);
        return {
          type: 'Feature',
          properties: {
            id: a.id,
            kind: a.kind,
            label: a.label ?? '落区',
            zoneCategory: a.zoneCategory ?? 'rain',
            color: a.color,
            fillColor: a.fillColor,
            level: a.level ?? 'all',
          },
          geometry: { type: 'Polygon', coordinates: [ring] },
        };
      }
      return {
        type: 'Feature',
        properties: { id: a.id, kind: a.kind, label: a.label ?? '', level: a.level ?? 'all' },
        geometry: { type: 'LineString', coordinates: a.points.map(([la, lo]) => [lo, la]) },
      };
    }),
  };
  return JSON.stringify(fc, null, 2);
}

export type ParsedMicapsResult =
  | { type: 'grid'; grid: CustomScalarGrid }
  | { type: 'points'; layer: CustomPointLayer }
  | { type: 'annotations'; annotations: SynopticAnnotation[]; summary: string };

// Parse MICAPS Diamond 1 / 3 / 4 / 14, CSV (id,name,lat,lon,value), or GeoJSON
export function parseMeteorologicalFile(rawText: string, filename = 'imported.000'): ParsedMicapsResult {
  const trimmed = rawText.trim();
  if (!trimmed) throw new Error('文件内容为空');

  // GeoJSON
  if (trimmed.startsWith('{')) {
    const obj = JSON.parse(trimmed) as {
      type?: string;
      features?: Array<{
        properties?: Record<string, unknown>;
        geometry?: { type?: string; coordinates?: unknown };
      }>;
    };
    if (obj.type !== 'FeatureCollection' || !Array.isArray(obj.features)) {
      throw new Error('仅支持 FeatureCollection 格式 GeoJSON');
    }
    const annotations: SynopticAnnotation[] = [];
    for (const f of obj.features) {
      const g = f.geometry;
      const pr = f.properties ?? {};
      const label = typeof pr.label === 'string' ? pr.label : typeof pr.name === 'string' ? pr.name : undefined;
      if (!g) continue;
      if (g.type === 'Point' && Array.isArray(g.coordinates) && g.coordinates.length >= 2) {
        const kind = (typeof pr.kind === 'string' ? pr.kind : 'text') as AnnotationKind;
        annotations.push({
          id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          kind,
          points: [[Number(g.coordinates[1]), Number(g.coordinates[0])]],
          label: label || 'GeoJSON点',
          level: 'all',
          createdAt: new Date().toISOString(),
        });
      } else if (g.type === 'LineString' && Array.isArray(g.coordinates)) {
        const pts = (g.coordinates as number[][]).map((c) => [Number(c[1]), Number(c[0])] as [number, number]);
        const kind = (typeof pr.kind === 'string' ? pr.kind : 'trough') as AnnotationKind;
        if (pts.length >= 2) {
          annotations.push({
            id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind,
            points: pts,
            label,
            level: 'all',
            createdAt: new Date().toISOString(),
          });
        }
      } else if (g.type === 'Polygon' && Array.isArray(g.coordinates) && Array.isArray(g.coordinates[0])) {
        const ring = (g.coordinates[0] as number[][]).map((c) => [Number(c[1]), Number(c[0])] as [number, number]);
        if (ring.length >= 3) {
          annotations.push({
            id: `imp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            kind: 'zone',
            points: ring,
            label: label || '导入落区',
            level: 'all',
            color: typeof pr.color === 'string' ? pr.color : '#38bdf8',
            fillColor: typeof pr.fillColor === 'string' ? pr.fillColor : 'rgba(56,189,248,0.2)',
            createdAt: new Date().toISOString(),
          });
        }
      }
    }
    return { type: 'annotations', annotations, summary: `GeoJSON (${annotations.length} 个图形要素)` };
  }

  // MICAPS Diamond header: "diamond <type> <title>"
  const headerMatch = trimmed.match(/^diamond\s+(\d+)\s*([^\r\n]*)/i);
  if (headerMatch) {
    const dtype = Number(headerMatch[1]);
    const title = headerMatch[2]?.trim() || filename;
    const afterHeader = trimmed.slice(headerMatch[0].length).trim();

    if (dtype === 4 || dtype === 11) {
      const tokens = afterHeader.split(/\s+/).map(Number);
      if (tokens.length < 14 || !tokens.every(Number.isFinite)) throw new Error('格点头或数据含无效字段');
      // tokens: yy mm dd hh fh level | dLon dLat sLon eLon sLat eLat | nLon nLat step min max smooth bold
      const dLon = tokens[6];
      const dLat = tokens[7];
      const sLon = tokens[8];
      const sLat = tokens[10];
      const nLon = tokens[12], nLat = tokens[13], count = nLon*nLat;
      const start = dtype===11 ? 14 : 19;
      if (![nLon,nLat].every(Number.isInteger) || nLon<2 || nLat<2 || count>1000000 || !dLon || !dLat || tokens.length !== start+count*(dtype===11?2:1)) throw Error('请核对格点尺寸和数据量，最多 100 万格点');
      const step = dtype===4 ? tokens[14] : 0;
      const u=tokens.slice(start,start+count);
      const wind=dtype===11 ? {u,v:tokens.slice(start+count)} : undefined;
      const dataVals=wind ? u.map((x,i)=>Math.hypot(x,wind.v[i])) : u;
      const lats = Array.from({ length: nLat }, (_, i) => Math.round((sLat + i * dLat) * 1000) / 1000);
      const lons = Array.from({ length: nLon }, (_, i) => Math.round((sLon + i * dLon) * 1000) / 1000);
      return {
        type: 'grid',
        grid: {
          id: `d${dtype}-${Date.now()}`,
          title,
          sourceFormat: `MICAPS Diamond ${dtype} (${nLon}×${nLat})`,
          unit: wind ? 'm/s' : '',
          wind,
          lats,
          lons,
          values: dataVals,
          contourStep: step > 0 ? step : undefined,
          createdAt: new Date().toISOString(),
        },
      };
    }

    if (dtype === 17) {
      const [count,...rows]=afterHeader.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
      const coordinate=(raw:string)=>{
        if(raw.includes('.'))return Number(raw);
        const n=Math.abs(Number(raw));
        return n%100>=60 ? NaN : Math.sign(+raw)*(Math.floor(n/100)+(n%100)/60);
      };
      const points=rows.map(row=>{
        const [id,y,x,alt,,,name]=row.split(/\s+/);
        const lat=coordinate(y||'invalid'),lon=coordinate(x||'invalid');
        if(![lat,lon,+alt].every(Number.isFinite) || Math.abs(lat)>90 || Math.abs(lon)>360) throw Error('无效的 Diamond 17 站点');
        return {id,name:name||id,lat,lon,value:+alt};
      });
      if (!points.length || +count!==points.length) throw Error('站数不匹配');
      return {type:'points',layer:{id:`d17-${Date.now()}`,title,sourceFormat:'MICAPS Diamond 17',unit:'m',points,createdAt:new Date().toISOString()}};
    }
    if (dtype === 1 || dtype === 3) {
      const lines = afterHeader.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const points: CustomPointLayer['points'] = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(/\s+/);
        if (cols.length < 5) continue;
        const id = cols[0];
        const lon = Number(cols[1]);
        const lat = Number(cols[2]);
        const val = dtype === 1 ? Number(cols[20] ?? cols[8] ?? cols[4]) : Number(cols[4]);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(val) || Math.abs(val) >= 9990) continue;
        points.push({
          id,
          lat,
          lon,
          value: Math.round(val * 10) / 10,
          extra: dtype === 1 && cols[8] ? `P=${cols[8]}` : undefined,
        });
      }
      if (points.length === 0) throw new Error(`未在 MICAPS 第${dtype}类文件中解析到有效站点记录`);
      return {
        type: 'points',
        layer: {
          id: `d${dtype}-${Date.now()}`,
          title,
          sourceFormat: `MICAPS Diamond ${dtype} (${points.length}站)`,
          unit: dtype === 1 ? '℃' : '',
          points,
          createdAt: new Date().toISOString(),
        },
      };
    }

    if (dtype === 14) {
      const lines = afterHeader.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      const annotations: SynopticAnnotation[] = [];
      let i = 0;
      while (i < lines.length) {
        const line = lines[i];
        if (line.startsWith('LINES_SYMBOL:')) {
          const count = Number(line.split(':')[1]?.trim() || 0);
          i++;
          for (let k = 0; k < count && i < lines.length; k++) {
            const head = lines[i++]?.split(/\s+/);
            const code = Number(head?.[0] || 1);
            const ptCount = Number(head?.[2] || 0);
            const nums: number[] = [];
            while (nums.length < ptCount * 3 && i < lines.length) {
              nums.push(...lines[i++].split(/\s+/).map(Number));
            }
            if (lines[i]?.startsWith('NoLabel') || lines[i]?.startsWith('Label')) i++;
            const pts: [number, number][] = [];
            for (let p = 0; p + 1 < nums.length && pts.length < ptCount; p += 3) {
              pts.push([nums[p + 1], nums[p]]);
            }
            if (pts.length >= 2) {
              annotations.push({
                id: `d14-l-${Date.now()}-${k}`,
                kind: D14_CODE_TO_KIND[code] ?? 'trough',
                points: pts,
                level: 'all',
                createdAt: new Date().toISOString(),
              });
            }
          }
          continue;
        }
        if (line.startsWith('LINES:')) {
          const count = Number(line.split(':')[1]?.trim() || 0);
          i++;
          for (let k = 0; k < count && i < lines.length; k++) {
            const head = lines[i++]?.split(/\s+/);
            const ptCount = Number(head?.[1] || 0);
            const label = head?.[2] || '落区';
            const nums: number[] = [];
            while (nums.length < ptCount * 3 && i < lines.length) {
              nums.push(...lines[i++].split(/\s+/).map(Number));
            }
            const pts: [number, number][] = [];
            for (let p = 0; p + 1 < nums.length && pts.length < ptCount; p += 3) {
              pts.push([nums[p + 1], nums[p]]);
            }
            if (pts.length >= 3) {
              annotations.push({
                id: `d14-z-${Date.now()}-${k}`,
                kind: 'zone',
                points: pts,
                label,
                color: '#38bdf8',
                fillColor: 'rgba(56,189,248,0.2)',
                level: 'all',
                createdAt: new Date().toISOString(),
              });
            }
          }
          continue;
        }
        if (line.startsWith('SYMBOLS:')) {
          const count = Number(line.split(':')[1]?.trim() || 0);
          i++;
          for (let k = 0; k < count && i < lines.length; k++) {
            const parts = lines[i++].split(/\s+/);
            const code = Number(parts[0]);
            const lon = Number(parts[1]);
            const lat = Number(parts[2]);
            const label = parts.slice(4).join(' ') || undefined;
            if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
            const kind: AnnotationKind =
              code === 60 ? 'high' : code === 61 ? 'low' : code === 62 ? 'warm-center' : code === 63 ? 'cold-center' : 'text';
            annotations.push({
              id: `d14-s-${Date.now()}-${k}`,
              kind,
              points: [[lat, lon]],
              label,
              level: 'all',
              createdAt: new Date().toISOString(),
            });
          }
          continue;
        }
        i++;
      }
      return { type: 'annotations', annotations, summary: `MICAPS Diamond 14 (${annotations.length} 个天气系统)` };
    }

    throw new Error(`暂不支持 MICAPS 第 ${dtype} 类格式，目前支持 Diamond 1 / 3 / 4 / 11 / 14 / 17、CSV 与 GeoJSON`);
  }

  // Fallback CSV: id,name,lat,lon,value OR lat,lon,value
  const lines = trimmed.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const points: CustomPointLayer['points'] = [];
  for (let i = 0; i < lines.length; i++) {
    const parts = lines[i].split(/[,\t;]+/).map((s) => s.trim());
    if (i === 0 && Number.isNaN(Number(parts[0])) && parts.some((p) => /lat|lon|纬|经/i.test(p))) continue;
    if (parts.length >= 5) {
      const lat = Number(parts[2]);
      const lon = Number(parts[3]);
      const val = Number(parts[4]);
      if (Number.isFinite(lat) && Number.isFinite(lon) && Number.isFinite(val)) {
        points.push({ id: parts[0], name: parts[1], lat, lon, value: val });
      }
    } else if (parts.length >= 3) {
      const lat = Number(parts[0]);
      const lon = Number(parts[1]);
      const val = Number(parts[2]);
      if (Number.isFinite(lat) && Number.isFinite(lon) && Number.isFinite(val)) {
        points.push({ id: `P${pad2(i + 1)}`, lat, lon, value: val });
      }
    }
  }
  if (points.length === 0) {
    throw new Error('无法识别文件格式。请导入 MICAPS Diamond 1/3/4/11/14/17、CSV (id,name,lat,lon,value) 或 GeoJSON 文件');
  }
  return {
    type: 'points',
    layer: {
      id: `csv-${Date.now()}`,
      title: filename,
      sourceFormat: `CSV 观测表 (${points.length}点)`,
      unit: '',
      points,
      createdAt: new Date().toISOString(),
    },
  };
}

export const SAMPLE_DIAMOND_4 = `diamond 4 Sample_24h_Rain_Forecast_mm
26 12 09 08 24 0
4.0 4.0 102.0 126.0 22.0 38.0
7 5 10 0 120 1.0 0.0
   2.0    5.0   12.0   18.0   14.0    6.0    1.0
   6.0   18.0   38.0   56.0   42.0   19.0    5.0
   9.0   28.0   68.0  112.0   84.0   36.0   10.0
   4.0   15.0   34.0   58.0   46.0   22.0    7.0
   1.0    3.0    8.0   14.0   12.0    6.0    2.0
`;

export const SAMPLE_DIAMOND_14 = `diamond 14 Sample_Synoptic_Analysis
26 12 09 08 0
LINES: 1
2 5 暴雨重点关注区
111.5 29.0 0 116.8 29.2 0 118.2 31.4 0 114.6 32.3 0 111.0 30.8 0
LINES_SYMBOL: 2
2 2 4
119.5 39.2 0 116.0 35.4 0 112.2 31.6 0 108.4 27.8 0
7 2 3
107.2 30.4 0 112.6 30.8 0 118.5 31.2 0
SYMBOLS: 2
60 98.5 44.8 1 H_1044
61 120.2 39.8 1 L_1006
`;

export const SAMPLE_DIAMOND_3 = `diamond 3 Sample_AWS_24h_Rain_mm
26 12 09 08 1 0 10 25 50 100 0 10
A1001 114.28 30.58 24 68.4
A1002 115.05 30.22 31 94.2
A1003 115.98 29.71 42 118.5
A1004 117.27 31.86 35 52.6
A1005 118.78 32.04 18 41.0
A1006 112.93 28.23 58 63.8
A1007 113.12 29.37 37 82.1
A1008 117.18 29.29 65 76.9
A1009 120.15 30.28 29 33.4
A1010 111.29 30.69 128 27.5
`;

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
