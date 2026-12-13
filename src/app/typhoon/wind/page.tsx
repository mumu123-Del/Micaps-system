'use client';

import { useState } from 'react';
import { LIVE_REFRESH, useLiveResource } from '@/lib/liveRefresh';
import Link from 'next/link';
import { EAST_ASIA_OUTLINES } from '@/lib/geoData';
import type { LiveGridPayload, NwpModel } from '@/lib/types';
import { WIND_BANDS, windBand } from '@/lib/windBands';

const MODELS: { id: NwpModel; label: string }[] = [{id: 'OBS', label: 'NOAA GFS'}, {id: 'ECMWF', label: 'ECMWF IFS'}, {id: 'GRAPES', label: 'CMA-GFS / GRAPES'}];

export default function WindPage() {
  const [model, setModel] = useState<NwpModel>('OBS');
  const [time, setTime] = useState(0);
  const [kind, setKind] = useState<'wind' | 'gust'>('wind');
  const [forceRevision, setForceRevision] = useState(0);
  const { data, error, loading } = useLiveResource<LiveGridPayload>(`/api/live/grid?model=${model}&level=surface`, LIVE_REFRESH.weather, forceRevision);
  const timeIndex = Math.min(time, Math.max(0, (data?.times.length ?? 1) - 1));
  const values = data && (kind === 'wind' ? data.wind10mRaw : data.gust10mRaw)?.[timeIndex];
  const valid = (values ?? []).filter((v): v is number => windBand(v) !== null);
  const x = (lon: number) => 50 + (lon - 65) * (720 / 84);
  const y = (lat: number) => 30 + (58 - lat) * (400 / 48);

  return <main className="mx-auto max-w-5xl space-y-4 p-6 text-slate-100">
    <nav className="flex gap-4 text-sm text-sky-300"><Link href="/typhoon">← 台风预报业务台</Link><Link href="/operations">业务门户</Link></nav>
    <h1 className="text-2xl font-semibold">模式 10 米风与阵风</h1>
    <p className="text-sm text-slate-300">Open-Meteo 模式风场 · 陆海同图 · 仅显示采样点，不插值。不是莎莉嘉个例复现、官方大风预警、海浪预报或破坏等级图。</p>
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <label>模式 <select className="rounded border border-slate-700 bg-slate-900 p-2" value={model} onChange={e => { setTime(0); setModel(e.target.value as NwpModel); }}>{MODELS.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>
      <label>要素 <select className="rounded border border-slate-700 bg-slate-900 p-2" value={kind} onChange={e => setKind(e.target.value === 'gust' ? 'gust' : 'wind')}><option value="wind">10 米风速</option><option value="gust">10 米阵风</option></select></label>
      <label>预报时次 <select className="rounded border border-slate-700 bg-slate-900 p-2" value={timeIndex} disabled={!data?.times.length} onChange={e => setTime(Number(e.target.value))}>{data?.times.map((t, i) => <option key={t} value={i}>{t.replace('T', ' ')} UTC</option>)}</select></label>
      <button className="rounded border border-slate-700 px-3 py-2 text-sky-300" onClick={() => { setTime(0); setForceRevision(r => r + 1); }}>重新读取</button>
    </div>
    {loading && <p role="status" className="text-sm">正在读取数值预报网格…</p>}
    {error && <p role="alert" className="text-sm text-amber-300">读取失败：{error}{data && '；保留最近成功快照'}</p>}
    {data && <>
      <p className="text-sm text-slate-300">来源：{data.upstreamModel} · 拉取时间：{data.fetchedAt} · {data.stale ? '过期缓存' : data.cached ? '缓存' : '最新请求'} · 有效格点 {valid.length}/{data.lats.length * data.lons.length}{valid.length > 0 && ` · 采样点最大值 ${Math.max(...valid).toFixed(1)} m/s`}</p>
      {!valid.length && <p className="text-sm text-amber-300">该模式或时次没有此要素的有效网格值；未用零、平均风或路径风速替代。</p>}
      <svg viewBox="0 0 800 465" className="w-full rounded border border-slate-800 bg-slate-950" role="img" aria-label="东亚地面风场采样点，经度为横轴、纬度为纵轴">
        <defs><clipPath id="wind-map-domain"><rect x="50" y="30" width="720" height="400" /></clipPath></defs>
        <g clipPath="url(#wind-map-domain)">
          {[70, 80, 90, 100, 110, 120, 130, 140].map(lon => <path key={lon} d={`M${x(lon)} 30 V430`} stroke="#334155" />)}
          {[10, 20, 30, 40, 50].map(lat => <path key={lat} d={`M50 ${y(lat)} H770`} stroke="#334155" />)}
          {EAST_ASIA_OUTLINES.map((line, i) => <polyline key={i} fill="none" stroke="#94a3b8" points={line.map(([lat, lon]) => `${x(lon)},${y(lat)}`).join(' ')} />)}
          {data.lats.flatMap((lat, i) => data.lons.map((lon, j) => {
            const speed = values?.[i * data.lons.length + j];
            const band = windBand(speed);
            return <circle key={`${lat},${lon}`} cx={x(lon)} cy={y(lat)} r={band ? 5 : 3} fill={band?.color ?? 'none'} stroke={band ? '#0f172a' : '#64748b'}><title>{`${lat}°N ${lon}°E：${band && typeof speed === 'number' ? `${speed.toFixed(2)} m/s` : '缺测'}`}</title></circle>;
          }))}
        </g>
        <g fill="#cbd5e1" fontSize="12">{[70, 80, 90, 100, 110, 120, 130, 140].map(lon => <text key={lon} x={x(lon)} y="450" textAnchor="middle">{lon}°E</text>)}{[10, 20, 30, 40, 50].map(lat => <text key={lat} x="42" y={y(lat) + 4} textAnchor="end">{lat}°N</text>)}</g>
      </svg>
    </>}
    <section><h2 className="font-semibold">图例 · {kind === 'wind' ? '10 米风速分级' : '10 米阵风数值分段（不标风级）'}</h2><ul className="mt-2 flex flex-wrap gap-x-4 gap-y-2 text-sm">{WIND_BANDS.map((band, i) => <li key={band.min} className="flex items-center gap-2"><span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: band.color }} />{kind === 'wind' && `${band.label} · `}{i < WIND_BANDS.length - 1 ? `${band.min}–＜${WIND_BANDS[i + 1].min}` : `≥${band.min}`} m/s</li>)}<li>○ 缺测</li></ul></section>
    <p className="text-sm text-slate-400">采样间隔约 4° 纬度 × 6° 经度，不能解析台风眼墙、阵风峰值、精细风圈及近岸局地风。风级阈值为展示分档；阵风沿用同一套色阶，不按风级或灾损等级解释。</p>
  </main>;
}
