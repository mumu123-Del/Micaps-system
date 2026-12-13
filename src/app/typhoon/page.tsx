'use client';

import { useMemo, useState } from 'react';
import { LIVE_REFRESH, useLiveResource } from '@/lib/liveRefresh';
import Link from 'next/link';

type Track = { stem: string; start: string; n_point: number; n_member: number };
type FpaiStatus = { platform: 'online'; inference: 'online' | 'offline'; loadedModels: number | null };
type Point = { latitude: number; longitude: number; hour?: number; time?: string; wind_speed?: number; pressure?: number };
const legacy = 'http://127.0.0.1:8080';
const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
const format = (n: unknown) => finite(n) ? n.toFixed(1) : '—';

function pointsOf(value: unknown): Point[] {
  if (Array.isArray(value)) {
    if (value[0]?.track) return pointsOf(value[0].track);
    return value.filter((p): p is Point => p && finite(p.latitude) && Math.abs(p.latitude) <= 90 && finite(p.longitude));
  }
  if (value && typeof value === 'object') {
    if ('track' in value) return pointsOf(value.track);
    const members = Object.values(value).find(v => Array.isArray(v) && v[0]?.track);
    if (members) return pointsOf(members);
  }
  return [];
}

export default function TyphoonPage() {
  const [selection, setStem] = useState('');
  const [revision, refresh] = useState(0);
  const catalog = useLiveResource<Track[]>('/api/fpai/tracks', LIVE_REFRESH.archive, revision);
  const service = useLiveResource<FpaiStatus>('/api/fpai/status', LIVE_REFRESH.archive, revision);
  const tracks = catalog.data ?? [];
  const stem = tracks.some(t => t.stem === selection) ? selection : (tracks[0]?.stem ?? '');
  const detail = useLiveResource<unknown>(stem ? `/api/fpai/tracks?track=${encodeURIComponent(stem)}` : null, LIVE_REFRESH.archive, revision);
  const points = useMemo(() => pointsOf(detail.data), [detail.data]);
  const currentTrack = tracks.find(t => t.stem === stem);

  const plot = useMemo(() => {
    if (!points.length) return null;
    // Unwrap consecutive longitudes so tracks crossing 180° are not stretched across the plot.
    const longitudes: number[] = [];
    points.forEach((p, i) => {
      const last = longitudes[i - 1] ?? p.longitude;
      longitudes.push(last + (((p.longitude - last + 180) % 360 + 360) % 360 - 180));
    });
    const latitudes = points.map(p => p.latitude);
    const x0 = Math.min(...longitudes) - 0.5, x1 = Math.max(...longitudes) + 0.5;
    const y0 = Math.min(...latitudes) - 0.5, y1 = Math.max(...latitudes) + 0.5;
    return { x0, x1, y0, y1, xy: points.map((p, i) => ({
      x: 55 + 555 * (longitudes[i] - x0) / (x1 - x0),
      y: 215 - 185 * (p.latitude - y0) / (y1 - y0),
    })) };
  }, [points]);
  const wind = points.map(p => p.wind_speed).filter(finite);
  const pressure = points.map(p => p.pressure).filter(finite);
  const catalogMessage = catalog.error ? `${catalog.error}${catalog.data ? '；保留最近档案' : ''}` : catalog.loading ? '正在读取 FPAI 路径档案…' : '';

  return (
    <main className="min-h-screen bg-slate-950 px-5 py-8 text-slate-100 sm:px-10">
      <div className="mx-auto max-w-7xl">
        <Link href="/" className="text-sm text-sky-300 hover:underline">← 返回 Micaps system4.0</Link>
        <h1 className="mt-4 text-2xl font-semibold">FPAI-CFBT V8.2 台风预报业务台</h1>
        <p className="mt-2 text-sm text-slate-400">路径与强度档案 · 数据来自本机 FPAI 服务，不是官方实时台风公报。</p>
        <p role="status" className="mt-2 text-sm text-slate-300">{service.error ? '平台状态不可用，请检查本机 FPAI 服务。' : !service.data ? '正在检查平台和推理服务…' : service.data.inference === 'offline' ? '档案平台在线；推理服务离线，不能据此发起新预报。' : `档案平台与推理服务在线；已加载模型 ${service.data.loadedModels ?? '未知'}。在线状态不代表已完成预报。`}</p>
        <nav aria-label="原平台功能" className="my-5 flex flex-wrap gap-2 text-sm">
          <Link href="/typhoon/wind" className="rounded border border-sky-700 px-3 py-2 text-sky-200">模式10米风与阵风</Link>
          <Link href="/operations" className="rounded border border-sky-700 px-3 py-2 text-sky-200">六个业务平台</Link>
          {[["/cases", "个例管理"], ["/forecast", "预报触发"], ["/platform", "模型平台"], ["/weather", "气象仪表盘"], ["/evaluation", "误差评估"], ["/archive", "历史归档"]].map(([path, label]) =>
            <a key={path} href={`${legacy}${path}`} target="_blank" rel="noreferrer" className="rounded border border-slate-700 px-3 py-2 hover:border-sky-400">{label} ↗</a>
          )}
        </nav>
        <div className="flex flex-wrap items-center gap-3 border-y border-slate-800 py-4 text-sm">
          <label htmlFor="fpai-track">FPAI 路径档案</label>
          <select id="fpai-track" className="max-w-full rounded border border-slate-700 bg-slate-900 p-2" value={stem} onChange={e => setStem(e.target.value)} disabled={!tracks.length}>
            {!tracks.length && <option value="">无可选路径</option>}
            {tracks.map(t => <option key={t.stem} value={t.stem}>{t.stem} · {t.start} · {t.n_point} 点</option>)}
          </select>
          <button className="rounded border border-sky-700 px-3 py-2 text-sky-200" onClick={() => refresh(v => v + 1)}>刷新</button>
        </div>
        {catalogMessage && <p role="status" className="my-4 text-sm text-amber-300">{catalogMessage}</p>}
        {!catalogMessage && !tracks.length && <p className="my-4 text-sm">平台已连接，但没有可用的历史路径。</p>}
        {detail.error && <p role="alert" className="my-4 text-sm text-amber-300">{detail.error}{detail.data ? '；保留最近路径' : ''}</p>}
        {detail.loading && <p role="status" className="my-4 text-sm">正在读取所选路径…</p>}
        {detail.data != null && !points.length && <p className="my-4 text-sm">该记录没有有效经纬度点。</p>}
        {plot && <>
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <section className="rounded border border-slate-800 p-4">
              <h2 className="font-semibold">预报路径 · 经纬度示意</h2>
              <svg viewBox="0 0 630 252" className="w-full" role="img" aria-label="预报路径，经度为横轴、纬度为纵轴">
                <rect x="55" y="30" width="555" height="185" fill="none" stroke="#475569" />
                <g fill="#cbd5e1" fontSize="11"><text x="55" y="16">纬度 °</text><text x="8" y="35">{format(plot.y1)}</text><text x="8" y="215">{format(plot.y0)}</text><text x="55" y="234">{format(plot.x0)}</text><text x="610" y="234" textAnchor="end">{format(plot.x1)}</text><text x="310" y="248">展开经度 °</text></g>
                <polyline points={plot.xy.map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke="#38bdf8" strokeWidth="2" />
                {plot.xy.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={i === 0 ? 5 : 3} fill={i === 0 ? '#fbbf24' : '#7dd3fc'}><title>{`${points[i].time ?? ''} ${format(points[i].latitude)}°, ${format(points[i].longitude)}°`}</title></circle>)}
              </svg>
              <p className="text-xs text-slate-400">黄色为起点；横纵轴独立缩放，不用于测距。{(currentTrack?.n_member ?? 1) > 1 && '本图展示首个集合成员。'}</p>
            </section>
            <section className="rounded border border-slate-800 p-4">
              <h2 className="font-semibold">大风与强度概览</h2>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><div><dt>路径记录最大风速</dt><dd className="text-xl text-sky-200">{wind.length ? `${format(Math.max(...wind))} m/s` : '—'}</dd></div><div><dt>路径记录最低气压</dt><dd className="text-xl text-sky-200">{pressure.length ? `${format(Math.min(...pressure))} hPa` : '—'}</dd></div></dl>
              <p className="mt-4 text-sm text-slate-400">仅使用档案中的风速与气压。路径点不能反推阵风、风圈、落区或破坏等级；未生成大风破坏力地图。</p>
            </section>
          </div>
          <section className="mt-5 overflow-x-auto rounded border border-slate-800 p-4">
            <h2 className="mb-3 font-semibold">路径逐时效数据</h2>
            <table className="w-full text-left text-sm"><thead><tr>{['时效 (h)', '档案时间', '纬度 (°)', '经度 (°)', '风速 (m/s)', '气压 (hPa)'].map(h => <th key={h} className="p-2">{h}</th>)}</tr></thead>
              <tbody>{points.map((p, i) => <tr key={i} className="border-t border-slate-800">{[p.hour ?? '—', p.time ?? '—', format(p.latitude), format(p.longitude), format(p.wind_speed), format(p.pressure)].map((v, col) => <td key={col} className="p-2">{v}</td>)}</tr>)}</tbody>
            </table>
          </section>
        </>}
      </div>
    </main>
  );
}
