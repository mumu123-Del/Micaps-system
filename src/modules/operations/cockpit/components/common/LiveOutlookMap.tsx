import { useLayoutEffect } from 'react';
import { afterCommit } from '@/lib/afterCommit';
import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { omFetchJson } from '../../utils/geo';
import { CAT_META, HAZARD_LEGENDS, catFromProb } from '../../data/anvilcast';

export interface LiveOutlookProps {
  bbox: [number, number, number, number]; // [minLat, maxLat, minLon, maxLon]
  hazard: string;
  day: number; // 1..14
  theme?: 'dark' | 'light';
  height?: number;
  label?: string;
  onPointClick?: (lat: number, lon: number) => void;
}

interface GridCell {
  lat: number;
  lon: number;
  cape: number;
  gust: number;
  wind: number;
  precip: number;
  snow: number;
  cloud: number;
  vis: number;
  wcode: number;
  tMax: number;
  tMin: number;
  rh: number;
}

function probForHazard(hazard: string, c: GridCell): number {
  const tor = Math.min(0.45, (c.cape > 800 && c.gust > 45 ? 0.04 : 0) + Math.max(0, (c.cape - 500) / 15000) + Math.max(0, (c.gust - 55) / 350));
  const hail = Math.min(0.60, (c.cape > 600 ? (c.cape - 400) / 9000 : 0) + (c.precip > 8 ? 0.04 : 0));
  const wind = Math.min(0.75, Math.max(0, (c.gust - 35) / 140) + (c.cape > 1000 ? 0.05 : 0));
  const ltg = Math.min(0.95, Math.max(0, (c.cape - 80) / 1800) + ([95, 96, 99].includes(c.wcode) ? 0.35 : 0));

  switch (hazard) {
    case 'tornado': return tor;
    case 'hail': return hail;
    case 'wind': return wind;
    case 'lightning': return ltg;
    case 'flash_flood': return Math.min(0.9, Math.max(0, (c.precip - 10) / 90));
    case 'heavy_rain': return Math.min(0.95, c.precip / 45);
    case 'snow': return Math.min(0.95, c.snow / 10);
    case 'freezing_rain': return c.tMin <= 0.5 && c.tMax >= -2 && c.precip >= 1 ? Math.min(0.8, 0.15 + c.precip * 0.05) : 0;
    case 'gusts': return Math.min(0.95, Math.max(0, (c.gust - 45) / 80));
    case 'fog': return c.rh > 85 && c.wind < 14 ? Math.min(0.9, (c.rh - 80) / 22) : Math.max(0, (c.rh - 90) / 25);
    case 'low_cloud': return Math.min(0.95, c.cloud / 100);
    case 'low_visibility': return Math.min(0.95, Math.max(0, (8000 - c.vis) / 8000));
    case 'categorical':
    default:
      return Math.max(tor, hail, wind, ltg * 0.15);
  }
}

function colorForHazard(hazard: string, c: GridCell): [number, number, number, number] {
  if (hazard === 'categorical') {
    const tor = probForHazard('tornado', c);
    const hail = probForHazard('hail', c);
    const wind = probForHazard('wind', c);
    const ltg = probForHazard('lightning', c);
    const cat = catFromProb(tor, hail, wind, ltg);
    const hex = CAT_META[cat].color;
    if (cat === 'none') return [0, 0, 0, 0];
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 168];
  }
  const p = probForHazard(hazard, c);
  const stops = HAZARD_LEGENDS[hazard] || HAZARD_LEGENDS.wind;
  const minThreshold = parseFloat(stops[0].pct) / 100;
  if (p < minThreshold) return [0, 0, 0, 0];
  let chosen = stops[0].color;
  for (const s of stops) {
    if (p >= parseFloat(s.pct) / 100) chosen = s.color;
  }
  const n = parseInt(chosen.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 170];
}

export const LiveOutlookMap: React.FC<LiveOutlookProps> = ({
  bbox, hazard, day, theme = 'dark', height = 430, label, onPointClick,
}) => {
  const elRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const overlayRef = useRef<L.ImageOverlay | null>(null);
  const [grid, setGrid] = useState<{ lats: number[]; lons: number[]; cells: GridCell[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [hoverText, setHoverText] = useState('');
  const clickCbRef = useRef(onPointClick);
  useLayoutEffect(() => { clickCbRef.current = onPointClick; });

  const [minLat, maxLat, minLon, maxLon] = bbox;
  const clampedMinLat = Math.max(-62, minLat);
  const clampedMaxLat = Math.min(72, maxLat);
  const clampedMinLon = Math.max(-175, minLon);
  const clampedMaxLon = Math.min(175, maxLon);
  const apiDayIdx = Math.min(13, Math.max(0, day - 1));

  useEffect(() => {
    if (!elRef.current || mapRef.current) return;
    const map = L.map(elRef.current, { preferCanvas: true, worldCopyJump: true, scrollWheelZoom: false });
    map.fitBounds([[clampedMinLat, clampedMinLon], [clampedMaxLat, clampedMaxLon]], { padding: [8, 8] });
    const tileUrl = theme === 'dark'
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
      : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}';
    tileRef.current = L.tileLayer(tileUrl, { attribution: '© Esri · Open-Meteo Live', maxZoom: 14 }).addTo(map);
    map.on('click', (e) => {
      clickCbRef.current?.(e.latlng.lat, e.latlng.lng);
    });
    mapRef.current = map;
    const t = window.setTimeout(() => map.invalidateSize(), 200);
    return () => {
      window.clearTimeout(t);
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) map.removeLayer(tileRef.current);
    const tileUrl = theme === 'dark'
      ? 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}'
      : 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}';
    tileRef.current = L.tileLayer(tileUrl, { attribution: '© Esri · Open-Meteo Live', maxZoom: 14 }).addTo(map);
    tileRef.current.bringToBack();
  }, [theme]);

  useEffect(() => {
    mapRef.current?.fitBounds([[clampedMinLat, clampedMinLon], [clampedMaxLat, clampedMaxLon]], { padding: [8, 8] });
  }, [clampedMinLat, clampedMaxLat, clampedMinLon, clampedMaxLon]);

  useEffect(() => afterCommit(() => {
    let active = true;
    setLoading(true);
    setErr('');
    const nx = 8, ny = 6;
    const lats: number[] = [];
    const lons: number[] = [];
    for (let j = 0; j < ny; j++) lats.push(Number((clampedMinLat + ((clampedMaxLat - clampedMinLat) * j) / (ny - 1)).toFixed(2)));
    for (let i = 0; i < nx; i++) lons.push(Number((clampedMinLon + ((clampedMaxLon - clampedMinLon) * i) / (nx - 1)).toFixed(2)));

    const pLats: number[] = [];
    const pLons: number[] = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { pLats.push(lats[j]); pLons.push(lons[i]); }

    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${pLats.join(',')}&longitude=${pLons.join(',')}` +
      `&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,snowfall_sum,wind_speed_10m_max,wind_gusts_10m_max` +
      `&hourly=cape,cloud_cover,visibility,relative_humidity_2m&forecast_days=14&timezone=UTC`;

    omFetchJson(url, 900_000)
      .then((json) => {
        if (!active) return;
        const arr: any[] = Array.isArray(json) ? json : [json];
        const cells: GridCell[] = arr.map((item, idx) => {
          const j = Math.floor(idx / nx);
          const i = idx % nx;
          const hStart = apiDayIdx * 24;
          const hEnd = hStart + 24;
          const sliceMax = (k: string) => {
            const list: number[] = (item.hourly?.[k] || []).slice(hStart, hEnd).filter((x: any) => typeof x === 'number');
            return list.length ? Math.max(...list) : 0;
          };
          const sliceMin = (k: string) => {
            const list: number[] = (item.hourly?.[k] || []).slice(hStart, hEnd).filter((x: any) => typeof x === 'number');
            return list.length ? Math.min(...list) : 10000;
          };
          return {
            lat: lats[j],
            lon: lons[i],
            cape: sliceMax('cape'),
            gust: item.daily?.wind_gusts_10m_max?.[apiDayIdx] ?? 0,
            wind: item.daily?.wind_speed_10m_max?.[apiDayIdx] ?? 0,
            precip: item.daily?.precipitation_sum?.[apiDayIdx] ?? 0,
            snow: item.daily?.snowfall_sum?.[apiDayIdx] ?? 0,
            cloud: sliceMax('cloud_cover'),
            vis: sliceMin('visibility'),
            wcode: item.daily?.weather_code?.[apiDayIdx] ?? 0,
            tMax: item.daily?.temperature_2m_max?.[apiDayIdx] ?? 10,
            tMin: item.daily?.temperature_2m_min?.[apiDayIdx] ?? 0,
            rh: sliceMax('relative_humidity_2m'),
          };
        });
        setGrid({ lats, lons, cells });
        setLoading(false);
      })
      .catch((e) => {
        if (!active) return;
        setErr(e?.message || 'Live outlook load failed');
        setLoading(false);
      });
    return () => { active = false; };
  }), [clampedMinLat, clampedMaxLat, clampedMinLon, clampedMaxLon, apiDayIdx]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !grid) return;
    const { lats, lons, cells } = grid;
    const nx = lons.length, ny = lats.length;
    const W = 280, H = 180;
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(W, H);

    const bilerp = (getter: (c: GridCell) => number, fx: number, fy: number) => {
      const ix = Math.min(nx - 2, Math.max(0, Math.floor(fx)));
      const iy = Math.min(ny - 2, Math.max(0, Math.floor(fy)));
      const tx = fx - ix, ty = fy - iy;
      const c00 = getter(cells[iy * nx + ix]);
      const c10 = getter(cells[iy * nx + ix + 1]);
      const c01 = getter(cells[(iy + 1) * nx + ix]);
      const c11 = getter(cells[(iy + 1) * nx + ix + 1]);
      return (c00 * (1 - tx) + c10 * tx) * (1 - ty) + (c01 * (1 - tx) + c11 * tx) * ty;
    };

    for (let y = 0; y < H; y++) {
      const fy = ((H - 1 - y) / (H - 1)) * (ny - 1);
      for (let x = 0; x < W; x++) {
        const fx = (x / (W - 1)) * (nx - 1);
        const fake: GridCell = {
          lat: 0, lon: 0,
          cape: bilerp((c) => c.cape, fx, fy),
          gust: bilerp((c) => c.gust, fx, fy),
          wind: bilerp((c) => c.wind, fx, fy),
          precip: bilerp((c) => c.precip, fx, fy),
          snow: bilerp((c) => c.snow, fx, fy),
          cloud: bilerp((c) => c.cloud, fx, fy),
          vis: bilerp((c) => c.vis, fx, fy),
          wcode: bilerp((c) => ([95, 96, 99].includes(c.wcode) ? 95 : 0), fx, fy) > 40 ? 95 : 0,
          tMax: bilerp((c) => c.tMax, fx, fy),
          tMin: bilerp((c) => c.tMin, fx, fy),
          rh: bilerp((c) => c.rh, fx, fy),
        };
        const [r, g, b, a] = colorForHazard(hazard, fake);
        const o = (y * W + x) * 4;
        img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = a;
      }
    }
    ctx.putImageData(img, 0, 0);
    const url = cv.toDataURL('image/png');
    const bounds = L.latLngBounds([[clampedMinLat, clampedMinLon], [clampedMaxLat, clampedMaxLon]]);
    if (overlayRef.current) {
      overlayRef.current.setUrl(url);
      overlayRef.current.setBounds(bounds);
    } else {
      overlayRef.current = L.imageOverlay(url, bounds, { opacity: 0.85, interactive: false }).addTo(map);
    }

    const onMove = (e: L.LeafletMouseEvent) => {
      const fx = ((e.latlng.lng - clampedMinLon) / Math.max(0.1, clampedMaxLon - clampedMinLon)) * (nx - 1);
      const fy = ((e.latlng.lat - clampedMinLat) / Math.max(0.1, clampedMaxLat - clampedMinLat)) * (ny - 1);
      if (fx < 0 || fx > nx - 1 || fy < 0 || fy > ny - 1) { setHoverText(''); return; }
      const ix = Math.round(fx), iy = Math.round(fy);
      const cell = cells[iy * nx + ix];
      if (!cell) return;
      const p = Math.round(probForHazard(hazard, cell) * 100);
      setHoverText(`${e.latlng.lat.toFixed(1)}°, ${e.latlng.lng.toFixed(1)}° · Est. ${p}% · CAPE ${Math.round(cell.cape)} J/kg · Gust ${Math.round(cell.gust)} km/h · Rain ${cell.precip.toFixed(1)} mm`);
    };
    map.on('mousemove', onMove);
    return () => { map.off('mousemove', onMove); };
  }, [grid, hazard, clampedMinLat, clampedMaxLat, clampedMinLon, clampedMaxLon]);

  return (
    <div style={{ position: 'relative', borderRadius: 10, overflow: 'hidden', border: '1px solid rgba(111,213,154,0.35)' }}>
      <div ref={elRef} style={{ width: '100%', height, background: theme === 'dark' ? '#12161a' : '#efede5' }} />
      <div style={{
        position: 'absolute', top: 8, left: 8, zIndex: 500,
        background: 'rgba(12,16,20,0.88)', color: '#6fd59a', border: '1px solid rgba(111,213,154,0.45)',
        borderRadius: 6, padding: '4px 9px', fontSize: 11, fontFamily: 'JetBrains Mono, monospace',
      }}>
        {loading ? '⏳ Computing live Open-Meteo grid…' : err ? `⚠ ${err}` : `LIVE Open-Meteo · ${label || hazard.toUpperCase()} · Day ${day}`}
      </div>
      {hoverText && (
        <div style={{
          position: 'absolute', bottom: 8, left: 8, right: 8, zIndex: 500,
          background: 'rgba(12,16,20,0.88)', color: '#eef1f4', borderRadius: 6,
          padding: '5px 9px', fontSize: 11, fontFamily: 'JetBrains Mono, monospace',
          pointerEvents: 'none',
        }}>
          {hoverText}
        </div>
      )}
    </div>
  );
};
