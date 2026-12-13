'use client';

import { useEffect, useRef, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import type * as Leaflet from 'leaflet';
import { CLOUD_FIELDS, CLOUD_STEPS, cloudAxes, type CloudField, type CloudGrid, type CloudStep } from '@/lib/cloudGrid';
import { REGION_PRESETS, NWP_MODELS } from '@/lib/layers';
import { useLiveResource } from '@/lib/liveRefresh';
import { longitudeNear } from '@/lib/monitoringRegion';
import type { CloudBaseSnapshot } from '@/lib/metarCloudBase';
import { RADAR_SITES, type RadarGrid, type RadarProduct, type RadarSite } from '@/lib/nexradGrid';
import type { LiveRadarPayload, NwpModel } from '@/lib/types';

type Product = 'cloud' | 'radar' | 'cloud-base' | 'nexrad';

const cloudLabels: Record<CloudField, string> = { cloud_cover_low: '低层云量', cloud_cover_mid: '中层云量', cloud_cover_high: '高层云量', cloud_cover: '综合云量' };
const radarZoom: Record<CloudStep, number> = { '1.0': 6, '0.5': 7, '0.25': 8, '0.10': 9 };
const initial = (v: string | null, max: number, fallback: number) => v !== null && Number.isFinite(+v) && Math.abs(+v) <= max ? +v : fallback;

const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
function beijingTime(value: string | number) {
  const ms = typeof value === 'number' ? value * 1000 : Date.parse(`${value.replace(/Z$/, '')}Z`);
  return Number.isFinite(ms) ? clock.format(ms) : '无效时次';
}

function Monitor() {
  const q = useSearchParams();
  const [center, setCenter] = useState<[number, number]>(() => [initial(q.get('lat'), 85, 22.7), initial(q.get('lon'), 180, 114.2)]);
  const [model, setModel] = useState<NwpModel>('OBS');
  const [mode, setMode] = useState<Product>('cloud');
  const [field, setField] = useState<CloudField>('cloud_cover');
  const [step, setStep] = useState<CloudStep>('0.25');
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [probe, setProbe] = useState('');
  const [version, setVersion] = useState(0);
  const [mapZoom, setMapZoom] = useState(7);
  const [airportCount, setAirportCount] = useState(0);
  const [mapAlert, setMapAlert] = useState('');
  const map = useRef<Leaflet.Map | null>(null);
  const lib = useRef<typeof Leaflet | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const start = useRef(center);
  const axes = cloudAxes(...center, step);
  const cloud = useLiveResource<CloudGrid>(mode === 'cloud' ? `/api/live/cloud?model=${model}&lat=${axes.centerLat}&lon=${axes.centerLon}&step=${step}` : null, 300_000);
  const radar = useLiveResource<LiveRadarPayload>(mode === 'radar' ? '/api/live/radar' : null, 300_000);
  const airport = useLiveResource<CloudBaseSnapshot>(mode === 'cloud-base' ? '/api/live/cloud-base' : null, 300_000);
  const airportData = airport.data;
  const [site, setSite] = useState<RadarSite>('TLX');
  const [radarProduct, setRadarProduct] = useState<RadarProduct>('N0G');
  const radarPositioned = useRef<RadarSite | null>(null);
  const radars = useLiveResource<RadarGrid>(mode === 'nexrad' ? `/api/live/nexrad?site=${site}&product=${radarProduct}&step=${step}` : null, 300_000);
  const numericRadar = radars.data;
  const frames = radar.data?.frames;
  const sample = cloud.data;
  const count = (mode === 'cloud' ? sample?.times.length : frames?.length) ?? 0;
  const t = Math.min(Math.max(0, count - 1), index);
  const frame = frames?.[t];
  const values = sample?.fields[field][t];

  useEffect(() => {
    let cancelled = false;
    void import('leaflet').then(L => {
      if (cancelled || !container.current) return;
      lib.current = L;
      const instance = L.map(container.current, { minZoom: 2, maxZoom: 12, worldCopyJump: true }).setView(start.current, 7);
      map.current = instance;
      L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap contributors &copy; CARTO' }).addTo(instance);
      instance.on('moveend', () => {
        const c = instance.wrapLatLng(instance.getCenter());
        setCenter([Math.max(-85, Math.min(85, c.lat)), c.lng]);
      });
      setVersion(v => v + 1);
    }).catch(() => { if (!cancelled) setMapAlert('无法初始化地图'); });
    return () => { cancelled = true; map.current?.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    if (!playing || count < 2) return;
    const timer = setInterval(() => { if (!document.hidden) setIndex(i => (i + 1) % count); }, 900);
    return () => clearInterval(timer);
  }, [playing, count]);

  useEffect(() => {
    const L = lib.current, m = map.current;
    if (!L || !m) return;
    if (mode === 'radar' && frame && /^\/v2\/radar\/[a-z0-9]+$/i.test(frame.path)) {
      const tiles = L.tileLayer(`https://tilecache.rainviewer.com${frame.path}/256/{z}/{x}/{y}/2/1_1.png`, { opacity: 0.78, maxNativeZoom: 7, attribution: 'RainViewer' }).addTo(m);
      tiles.on('tileerror', () => setMapAlert('部分雷达瓦片不可用；空白不代表无回波。'));
      return () => { tiles.remove(); };
    }
    if (mode !== 'cloud' || !sample || !values) return;
    const layer = L.layerGroup().addTo(m);
    const renderer = L.canvas({ padding: 0.3 });
    const half = Number(step) / 2;
    let p = 0;
    for (const lat of sample.lats) for (const lon of sample.lons) {
      const value = values[p++];
      const x = longitudeNear(lon, m.getCenter().lng);
      if (value == null) continue;
      const rect = L.rectangle([[lat - half, x - half], [lat + half, x + half]], { renderer, weight: 0.5, color: '#64748b', opacity: 0.45, fillColor: value > 65 ? '#e2e8f0' : value > 30 ? '#7dd3fc' : '#0369a1', fillOpacity: 0.12 + value * 0.007 }).addTo(layer);
      rect.on('click', () => setProbe(`${lat.toFixed(2)}°, ${lon.toFixed(2)}° · ${cloudLabels[field]} ${value}%`));
    }
    return () => { layer.remove(); renderer.remove(); };
  }, [version, mode, frame, sample, values, field, step]);

  useEffect(() => {
    const L = lib.current, m = map.current;
    if (mode !== 'nexrad' || !L || !m || !numericRadar) return;
    if (radarPositioned.current !== numericRadar.site) {
      radarPositioned.current = numericRadar.site;
      m.setView([numericRadar.lat, numericRadar.lon], 6);
    }
    const layer = L.layerGroup().addTo(m);
    const renderer = L.canvas({ padding: 0.2 });
    const half = Number(step) / 2;
    const velocity = numericRadar.product === 'N0G';
    let i = 0;
    for (const lat of numericRadar.lats) for (const lon of numericRadar.lons) {
      const value = numericRadar.values[i++];
      if (value == null) continue;
      const x = longitudeNear(lon, numericRadar.lon);
      const strength = Math.min(1, Math.abs(value) / 35);
      const color = velocity ? (Math.abs(value) < 0.5 ? '#e2e8f0' : value < 0 ? '#22c55e' : '#f43f5e') :
        value >= 50 ? '#e11d48' : value >= 35 ? '#f59e0b' : value >= 20 ? '#84cc16' : '#38bdf8';
      L.rectangle([[lat - half, x - half], [lat + half, x + half]], { renderer, stroke: false, fillColor: color, fillOpacity: velocity ? 0.35 + 0.6 * strength : 0.68 })
        .on('click', () => setProbe(`${numericRadar.site} · ${lat.toFixed(2)}°, ${lon.toFixed(2)}° · ${value} ${velocity ? 'm/s' : 'dBZ'}`)).addTo(layer);
    }
    return () => { layer.remove(); renderer.remove(); };
  }, [version, mode, numericRadar, step]);

  useEffect(() => {
    const L = lib.current, m = map.current;
    if (mode !== 'cloud-base' || !L || !m) return;
    const layer = L.layerGroup().addTo(m);
    const renderer = L.canvas({ padding: 0.25 });
    const draw = () => {
      const zoom = m.getZoom();
      setMapZoom(zoom);
      setProbe('');
      layer.clearLayers();
      const bounds = m.getBounds();
      const centerLng = m.getCenter().lng;
      let shown = 0;
      if (zoom >= 5) for (const report of airportData?.reports ?? []) {
        const point: Leaflet.LatLngTuple = [report.lat, longitudeNear(report.lon, centerLng)];
        if (!bounds.contains(point)) continue;
        const base = report.layers[0].baseFtAgl;
        const color = base < 1000 ? '#fb7185' : base < 3000 ? '#fbbf24' : '#38bdf8';
        const details = `${report.station} · 观测（北京）${beijingTime(report.observedAt)} · ${report.layers.map(l => `${l.cover} ${l.baseFtAgl} ft / ${Math.round(l.baseFtAgl * 0.3048)} m`).join('，')}（离地）`;
        const text = document.createElement('span');
        text.textContent = details;
        L.circleMarker(point, { renderer, radius: 6, color, fillColor: color, fillOpacity: 0.88, weight: 1 })
          .bindTooltip(report.station).bindPopup(text).on('click', () => setProbe(details)).addTo(layer);
        shown++;
      }
      setAirportCount(shown);
    };
    m.on('moveend', draw);
    const init = window.requestAnimationFrame(draw);
    return () => { window.cancelAnimationFrame(init); m.off('moveend', draw); layer.remove(); renderer.remove(); };
  }, [mode, airportData, version]);

  const changeStep = (next: CloudStep) => {
    setStep(next); setProbe(''); setMapAlert('');
    if (mode === 'radar') map.current?.setZoom(radarZoom[next]);
  };
  const control = 'rounded border border-slate-600 bg-slate-900 p-2 text-sm';
  return <main className="space-y-3 p-4 text-slate-100">
    <header className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-xl font-bold">全球云量与雷达监测</h1><Link href="/" className="text-sky-300 underline">返回工作台</Link></header>
    <div className="flex flex-wrap items-center gap-3">
      <label>产品 <select aria-label="产品" className={control} value={mode} onChange={e => { const next = e.target.value as Product; radarPositioned.current = null; setMode(next); setPlaying(false); setIndex(next === 'radar' ? 999 : 0); setProbe(''); setMapAlert(''); if (next === 'radar') map.current?.setZoom(radarZoom[step]); }}><option value="cloud">模式云量</option><option value="cloud-base">机场云底实况</option><option value="radar">RainViewer 雷达动画</option><option value="nexrad">NEXRAD 数值雷达</option></select></label>
      <label>区域 <select aria-label="区域" className={control} defaultValue="" onChange={e => { const r = REGION_PRESETS.find(p => p.id === e.target.value); if (r) { map.current?.flyTo(r.center, r.zoom); setProbe(''); setMapAlert(''); } }}><option value="" disabled>选择世界地区</option>{REGION_PRESETS.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}</select></label>
      {mode === 'cloud' && <><label>模式 <select aria-label="模式" className={control} value={model} onChange={e => { setModel(e.target.value as NwpModel); setIndex(0); setProbe(''); }}>{NWP_MODELS.map(m => <option key={m.id} value={m.id}>{m.id === 'OBS' ? 'NOAA GFS' : m.label}</option>)}</select></label>
      <label>云量层 <select aria-label="云量层" className={control} value={field} onChange={e => { setField(e.target.value as CloudField); setProbe(''); }}>{CLOUD_FIELDS.map(id => <option value={id} key={id}>{cloudLabels[id]}</option>)}</select></label></>}
      {mode === 'nexrad' && <><label>雷达站 <select aria-label="雷达站" className={control} value={site} onChange={e => { setSite(e.target.value as RadarSite); setProbe(''); }}>{Object.entries(RADAR_SITES).map(([id, name]) => <option key={id} value={id}>{id} {name}</option>)}</select></label>
      <label>雷达要素 <select aria-label="雷达要素" className={control} value={radarProduct} onChange={e => { setRadarProduct(e.target.value as RadarProduct); setProbe(''); }}><option value="N0G">径向速度（m/s）</option><option value="N0B">基础反射率（dBZ）</option></select></label></>}
      {mode !== 'cloud-base' && <label>{mode === 'radar' ? '显示档（非原生分辨率）' : '网格间距'} <select aria-label={mode === 'radar' ? '雷达显示档' : '采样间距'} className={control} value={step} onChange={e => changeStep(e.target.value as CloudStep)}>{CLOUD_STEPS.map(s => <option key={s} value={s}>{s}°</option>)}</select></label>}
    </div>
    <p className="text-sm text-slate-300">{mode === 'cloud' ? '地图中心附近 2°×2° 区域，移动地图切换。色阶：0% 深蓝 → 100% 浅灰，缺测透明。0.10° 档使用 0.25° 输入采样双线性插值，缺测不补，不提高模式原生精度。云底实测请切换到机场云底，高层云顶高度尚未接入。' : mode === 'cloud-base' ? 'NOAA AWC METAR 机场点观测。点击站点查看各层云底（英尺和米，均为离地高度）与该站观测时间。颜色按最低报告云底：红 < 1000 ft、黄 < 3000 ft、蓝 ≥ 3000 ft。未显示站点不代表晴空；不插值、不提供云顶。' : mode === 'nexrad' ? 'NOAA NEXRAD 单站实测，四档为极坐标观测向经纬网格的最近邻重采样。速度绿＝向站（负），红＝远离站（正），浅灰＝接近零；缺测、距离折叠和站外透明。无实测区域不推算速度。' : 'RainViewer 观测雷达动画。四档仅改变查看倍率；高倍使用原瓦片放大，不声称 0.10° 的原生雷达数据。覆盖不等于全球，空白不代表无回波。'}</p>
    {mode === 'nexrad' ? <p className="text-sm text-slate-300">{numericRadar ? `体扫开始（北京）${beijingTime(numericRadar.scanTime)} · 产品生成 ${beijingTime(numericRadar.productTime)} · 仰角 ${numericRadar.elevation}° · 原始距离库 ${numericRadar.gateKm} km、方位采样 ${numericRadar.azimuthMin}–${numericRadar.azimuthMax}° · 输出 ${step}° · 有效格点 ${numericRadar.values.filter(v => v != null).length}/${numericRadar.values.length}` : '暂无数值雷达时次'}</p> : mode === 'cloud-base' ? <p className="text-sm text-slate-300">{mapZoom < 5 ? '请放大地图查看机场站点。' : airportData ? `当前视野 ${airportCount} 个有云底报告的站点 · 快照抓取（北京）${beijingTime(airportData.fetchedAt)}` : '暂无机场云底快照'}</p> : <div className="flex flex-wrap items-center gap-3 text-sm">
      <button type="button" className={control} onClick={() => setPlaying(p => !p)} disabled={count < 2}>{playing ? '暂停' : '播放'}</button>
      <input aria-label="产品时次" type="range" min={0} max={Math.max(0, count - 1)} value={t} disabled={count < 2} onChange={e => { setIndex(+e.target.value); setProbe(''); }} />
      <span>{mode === 'cloud' && sample?.times[t] ? `有效时间（北京）：${beijingTime(sample.times[t])}` : frame ? `观测时间（北京）：${beijingTime(frame.time)}` : '暂无时次'}</span>
      {mode === 'cloud' && values && <span>{sample?.model} · {sample?.method === 'bilinear' ? '双线性插值' : '近邻采样'} · 有效格点 {values.filter(v => v != null).length}/{values.length}</span>}
    </div>}
    {mode === 'nexrad' && numericRadar && !numericRadar.values.some(v => v != null) && <p role="status" className="text-amber-300">本档没有采到有效距离库，可切换更细网格；空白不代表没有回波或风速为零。</p>}
    {(cloud.loading || radar.loading || airport.loading || radars.loading) && <p role="status">正在查询资料…</p>}
    {(cloud.error || radar.error || airport.error || radars.error || sample?.stale || radar.data?.stale || airportData?.stale || numericRadar?.stale || mapAlert) && <p role="status" className="text-amber-300">{cloud.error || radar.error || airport.error || radars.error || mapAlert || '数据更新失败，当前显示上次可用快照。'}</p>}
    <div ref={container} aria-label="云量与雷达地图" className="h-[64vh] min-h-[350px] rounded bg-slate-950" />
    {probe && <p className="text-sky-300">{probe}</p>}
  </main>;
}
export default function CloudRadarPage() { return <Suspense fallback={<p>正在加载监测页…</p>}><Monitor /></Suspense>; }
