'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';

const REGIONS = {
  china: { label: '中国及周边', center: [34, 105], zoom: 4, bounds: [15, 55, 72, 138] },
  japan: { label: '日本', center: [37, 138], zoom: 5, bounds: [24, 47, 122, 150] },
  europe: { label: '欧洲', center: [50, 15], zoom: 4, bounds: [34, 72, -25, 43] },
  spain: { label: '西班牙及周边', center: [40, -4], zoom: 6, bounds: [35, 45, -11, 5] },
} as const;
type Region = keyof typeof REGIONS;
type Quake = { id: string; lat: number; lon: number; mag: number; place: string; time: number };
type Snapshot = { events: Quake[]; fetchedAt: number };

function parseFeed(data: unknown): Quake[] {
  if (!data || typeof data !== 'object' || !('features' in data) || !Array.isArray(data.features)) throw new Error('Invalid USGS feed');
  return data.features.flatMap(feature => {
    const [lon, lat] = Array.isArray(feature?.geometry?.coordinates) ? feature.geometry.coordinates : [];
    const { mag, place, time } = feature?.properties ?? {};
    if (typeof feature?.id !== 'string' || typeof place !== 'string' || ![lon, lat, mag, time].every(Number.isFinite) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return [];
    return [{ id: feature.id, lat, lon, mag, place, time }];
  });
}

const date = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Shanghai' });

export default function RegionalMonitorPage() {
  const [region, setRegion] = useState<Region>('china');
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [error, setError] = useState(false);
  const [mapError, setMapError] = useState(false);
  const [map, setMap] = useState<{ L: typeof Leaflet; instance: Leaflet.Map }>();
  const host = useRef<HTMLDivElement>(null);
  const current = REGIONS[region];
  const [south, north, west, east] = current.bounds;
  const visible = snapshot?.events.filter(q => q.lat >= south && q.lat <= north && q.lon >= west && q.lon <= east).sort((a, b) => b.time - a.time);

  useEffect(() => {
    let cancelled = false;
    let instance: Leaflet.Map | undefined;
    void import('leaflet').then(L => {
      if (cancelled || !host.current) return;
      instance = L.map(host.current, { minZoom: 2, maxZoom: 12 });
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap contributors © CARTO' }).addTo(instance);
      setMap({ L, instance });
    }).catch(() => { if (!cancelled) setMapError(true); });
    return () => { cancelled = true; instance?.remove(); };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const refresh = async () => {
      try {
        const res = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_week.geojson', { cache: 'no-store', signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]) });
        if (!res.ok) throw new Error(`USGS HTTP ${res.status}`);
        const events = parseFeed(await res.json());
        if (!controller.signal.aborted) { setSnapshot({ events, fetchedAt: Date.now() }); setError(false); }
      } catch { if (!controller.signal.aborted) setError(true); }
      finally { if (!controller.signal.aborted) timer = setTimeout(() => void refresh(), 300_000); }
    };
    void refresh();
    return () => { controller.abort(); clearTimeout(timer); };
  }, []);

  useEffect(() => { map?.instance.setView([...current.center], current.zoom); }, [map, current]);
  useEffect(() => {
    if (!map || !snapshot) return;
    const { L, instance } = map;
    const layer = L.layerGroup().addTo(instance);
    for (const q of snapshot.events) {
      if (q.lat < south || q.lat > north || q.lon < west || q.lon > east) continue;
      const details = document.createElement('span');
      details.textContent = `M${q.mag.toFixed(1)} · ${q.place} · ${date.format(q.time)}（北京）`;
      L.circleMarker([q.lat, q.lon], { radius: Math.min(14, Math.max(4, q.mag * 2)), color: q.mag >= 5 ? '#fb7185' : '#38bdf8', fillOpacity: 0.65 }).bindPopup(details).addTo(layer);
    }
    return () => { layer.remove(); };
  }, [map, snapshot, south, north, west, east]);

  return <main className="mx-auto max-w-screen-xl space-y-4 bg-slate-950 p-4 text-slate-100">
    <header className="flex flex-wrap items-center justify-between gap-3"><h1 className="text-2xl font-bold">雷神 · 世界区域监测</h1><Link href="/" className="text-sky-300 underline">返回首页</Link></header>
    <div className="flex flex-wrap items-center gap-3"><label>区域 <select value={region} aria-label="区域" onChange={e => setRegion(e.target.value as Region)} className="rounded border border-slate-600 bg-slate-900 p-2">{Object.entries(REGIONS).map(([id, info]) => <option key={id} value={id}>{info.label}</option>)}</select></label>
      <span>{visible ? `${visible.length} 条区域记录 · 抓取 ${date.format(snapshot!.fetchedAt)}（北京）` : error ? '暂无资料' : '正在获取资料…'}</span></div>
    <p className="text-sm text-slate-300">USGS 最近七天地震目录。未显示不代表当地无事件；不是本地官方预警或灾害评估。</p>
    {error && <p role="status" className="text-amber-300">USGS 更新失败。{snapshot && '保留上次可用快照。'}</p>}
    {mapError && <p role="status" className="text-amber-300">地图初始化失败；仍可查看下方事件。</p>}
    <div ref={host} aria-label="区域地震地图" className="h-[52vh] min-h-72 rounded bg-slate-900" />
    {visible && <section><h2 className="font-semibold">近期事件（最多 12 条）</h2>{visible.length ? <ul className="space-y-1">{visible.slice(0, 12).map(q => <li key={q.id}>M{q.mag.toFixed(1)} · {q.place} · {date.format(q.time)}（北京）</li>)}</ul> : <p>当前目录无匹配记录。</p>}</section>}
  </main>;
}
