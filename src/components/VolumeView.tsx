'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { z } from 'zod';
import { createRenderer, volumeSchema } from '@/lib/volume';
import { standard, rgba, pluginTables, encodeTable, paletteSchema, type Palette } from '@/lib/idvPalette';
import { analyses, derive, type Analysis } from '@/lib/volumeAnalysis';
const view = z.object({
  palette: paletteSchema.optional(),
  yaw: z.number().min(-180).max(180),
  tilt: z.number().min(-90).max(90),
  cut: z.number().min(0).max(1),
  density: z.number().min(1).max(30),
  surface: z.boolean(),
});
export const sceneSchema = z.object({ version: z.literal(1), data: volumeSchema, view });
export type Scene = z.infer<typeof sceneSchema>;
export const initialView = { yaw: 32, tilt: 26, cut: 0.5, density: 7, surface: false };
export function VolumeView({
  scene,
  close,
  template,
}: {
  scene: Scene;
  close: () => void;
  template?: ReturnType<typeof import('@/lib/xidvTemplate').readTemplate> | null;
}) {
  const [data, setData] = useState(scene.data);
  const [analysis, setAnalysis] = useState<Analysis>('raw'),
    [analysisError, setAnalysisError] = useState('');
  const [slice, setSlice] = useState(0);
  const stats = useMemo(() => {
    const count = data.width * data.height;
    let n = 0,
      sum = 0,
      low = Infinity,
      high = -Infinity;
    for (const value of data.values.slice(slice * count, (slice + 1) * count))
      if (value !== null) {
        n++;
        sum += value;
        low = Math.min(low, value);
        high = Math.max(high, value);
      }
    return n
      ? `${n}/${count} 有效 · 最小 ${low.toFixed(2)} · 格点均值 ${(sum / n).toFixed(2)} · 最大 ${high.toFixed(2)} ${data.unit}`
      : '本层无有效数据';
  }, [data, slice]);
  const [controls, set] = useState(scene.view);
  const [tables, setTables] = useState<Palette[]>([]),
    [error, setError] = useState('');
  const { yaw, tilt, cut, density, surface, palette = standard } = controls;
  const canvas = useRef<HTMLCanvasElement>(null),
    dialog = useRef<HTMLDialogElement>(null);
  const renderer = useRef<ReturnType<typeof createRenderer> | null>(null);
  const [min, max] = useMemo(() => {
    let lo = Infinity,
      hi = -Infinity;
    for (const v of data.values)
      if (v !== null) {
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
    return [lo, hi];
  }, [data]);
  useEffect(() => {
    dialog.current?.showModal();
    const target = canvas.current!;
    function fail(message: string) {
      target.hidden = true;
      target.nextElementSibling!.textContent = message;
    }
    const lost = () => fail('图形上下文已丢失，请重新打开场景');
    target.addEventListener('webglcontextlost', lost);
    try {
      renderer.current = createRenderer(target, data, min, max);
    } catch (e) {
      fail(String(e));
    }
    return () => {
      target.removeEventListener('webglcontextlost', lost);
      renderer.current?.dispose();
      renderer.current = null;
    };
  }, [data, min, max]);
  const [zoom, setZoom] = useState(1),
    [detailStatus, setDetailStatus] = useState('');
  const [revision, refresh] = useState(0);
  const tx = Math.floor(((yaw + 270) % 360) / 15),
    ty = Math.min(11, Math.floor((90 - tilt) / 15));
  const fine = zoom >= 2 && data.globe && analysis === 'raw' && !!data.source;
  useEffect(() => {
    const r = renderer.current;
    if (!r) return;
    r.refine(null, 0, 0);
    const source = data.source;
    if (!source || !fine) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setDetailStatus('正在精细化…');
        const q = new URLSearchParams({
          run: source.run,
          field: source.key,
          lead: String(source.lead),
          mode: data.vertical === 'isobaric' ? 'pressure' : 'height',
          tile: `${tx}-${ty}`,
        });
        const res = await fetch('/api/idv/volume?' + q, {
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(42000)]),
        });
        if (!res.ok) throw Error();
        const v = volumeSchema.parse(await res.json());
        if (abort.signal.aborted) return;
        if (
          v.valid !== data.valid ||
          v.unit !== data.unit ||
          v.levels.join() !== data.levels.join() ||
          v.field !== data.field
        )
          throw Error();
        r.refine(v, tx * 15, 75 - ty * 15);
        setDetailStatus(v.projection + ' · 统计仍按总览');
        refresh((i) => i + 1);
      } catch {
        if (!abort.signal.aborted) setDetailStatus('精细块不可用，保留总览');
      }
    }, 500);
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [data, fine, tx, ty]);
  useEffect(() => {
    renderer.current?.draw(yaw, tilt, cut, density, surface, palette, zoom);
  }, [yaw, tilt, cut, density, surface, palette, data, zoom, revision]);
  function save() {
    const a = document.createElement('a');
    a.download = 'micaps.volume.json';
    a.href = URL.createObjectURL(
      new Blob([JSON.stringify({ ...scene, data, view: controls })], { type: 'application/json' }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  return createPortal(
    <dialog
      ref={dialog}
      aria-label="三维格点"
      onCancel={close}
      className="m-auto max-h-[94vh] w-[min(94vw,860px)] overflow-auto rounded border border-slate-500 bg-slate-900 p-4 text-sm text-slate-100 backdrop:bg-black/60"
    >
      <button className="float-right p-1" onClick={close}>
        关闭 ×
      </button>
      <h2 className="text-lg">
        {data.field} · {data.valid || '无时间轴'}
      </h2>
      <p>
        {data.projection} · {data.width} × {data.height} × {data.levels.length} ·
        {data.vertical === 'isobaric'
          ? '41 个原生等压层 · 等索引显示 · 地下遮罩'
          : data.vertical === 'geopotential'
            ? '位势高度 · 250 gpm 插值 · 地下遮罩 · 纵横比非等距'
            : '文件索引空间，垂直等间距（非真实高度）'}
      </p>
      <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
        <div>
          <canvas ref={canvas} width="512" height="512" className="w-full" aria-label="体场绘图区" />
          <p role="alert" />
          <div
            style={{
              height: 8,
              background: `linear-gradient(90deg,${palette.channels[0].map((_, i) => `rgba(${rgba(palette, i).join(',')})`).join(',')})`,
            }}
          />
          <details>
            <summary>色表 · {palette.name}</summary>
            <label>
              导入 IDV 色表
              <input
                type="file"
                accept=".xml,.xidvct,.jar,.zip"
                title="IDV 色表 XML 或包含 colortables.xml 的插件包"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = '';
                  if (!f) return;
                  try {
                    if (f.size > 2097152) throw Error();
                    const { palettes: list, skipped } = await pluginTables(f);
                    setTables(list);
                    set((c) => ({ ...c, palette: list[0] }));
                    setError(skipped ? `跳过 ${skipped} 个不支持的编码色表。` : '');
                  } catch {
                    setError('仅支持 2 MiB 内的 IDV RGB/RGBA 数值色表。');
                  }
                }}
              />
            </label>
            {error && <p role="alert">{error}</p>}
            {tables.map((p, i) => (
              <button key={i} onClick={() => set({ ...controls, palette: p })}>
                {p.name}
              </button>
            ))}
            <button
              onClick={() =>
                set({
                  ...controls,
                  palette: { name: palette.name, channels: palette.channels.map((c) => [...c].reverse()) },
                })
              }
            >
              反转色表
            </button>
            <button
              onClick={() => {
                const a = document.createElement('a');
                a.download = 'micaps-colortables.xml';
                a.href = URL.createObjectURL(new Blob([encodeTable(palette)], { type: 'application/xml' }));
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 5000);
              }}
            >
              导出 IDV 色表
            </button>
          </details>
          <div className="flex justify-between">
            <span>{min}</span>
            <span>{data.unit}</span>
            <span>{max}</span>
          </div>
        </div>
        <div className="space-y-3 py-3">
          <button className="bg-sky-800 p-2" onClick={() => set({ ...controls, surface: !surface })}>
            {surface ? '切换体渲染' : '切换等值面'}
          </button>
          <p>
            {surface ? '等值面' : '体渲染下限'}：{Number((min + cut * (max - min)).toPrecision(6))}{' '}
            {data.unit}
          </p>
          {(
            [
              ['cut', '阈值', 0, 1, 0.001],
              ['yaw', '水平旋转', -180, 180, 1],
              ['tilt', '仰角', -90, 90, 1],
              ['density', '体密度', 1, 30, 1],
            ] as const
          ).map(([key, label, lo, hi, step]) => (
            <label key={key} className="block">
              {label} · {controls[key]}
              <input
                className="block w-full"
                type="range"
                disabled={surface && key === 'density'}
                min={lo}
                max={hi}
                step={step}
                value={controls[key]}
                onChange={(e) => set({ ...controls, [key]: Number(e.target.value) })}
              />
            </label>
          ))}
          <p>
            底 → 顶：{data.levels[0]} → {data.levels.at(-1)} {data.levelUnit}；
            {data.vertical ? 'X 向东，Y 向北。' : 'X/Y 按文件顺序。水平抽样、'}8
            位量化，仅作可视化。缺测透明，未穿越阈值时无等值面。
          </p>
          <label>
            分层统计
            <select className="bg-slate-800" value={slice} onChange={(e) => setSlice(Number(e.target.value))}>
              {data.levels.map((level, i) => (
                <option key={i} value={i}>
                  {level} {data.levelUnit}
                </option>
              ))}
            </select>
          </label>
          <label>
            格点分析
            <select
              className="bg-slate-800"
              value={analysis}
              onChange={(e) => {
                const k = e.target.value as Analysis;
                try {
                  setData(derive(scene.data, k));
                  setAnalysis(k);
                  setAnalysisError('');
                } catch {
                  setAnalysisError('当前网格没有足够有效邻点或高度轴无效');
                }
              }}
            >
              {Object.entries(analyses).map(([k, label]) => (
                <option
                  key={k}
                  value={k}
                  disabled={k === 'gradient' && scene.data.vertical !== 'geopotential'}
                >
                  {label}
                </option>
              ))}
            </select>
          </label>
          {analysisError && <p role="alert">{analysisError}</p>}
          {data.globe && (
            <label>
              球体缩放 ×{zoom}
              <input
                type="range"
                min={1}
                max={10}
                step={0.5}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
              />
              {fine ? detailStatus : '原始场放大至 2 倍自动加载中心块'}
            </label>
          )}
          <p aria-live="polite">{stats}</p>
          <button className="mr-3" onClick={() => set(initialView)}>
            重置
          </button>
          {template && (
            <button
              disabled={!surface || analysis !== 'raw'}
              onClick={() => {
                const a = document.createElement('a');
                a.download = 'micaps-view.xidv';
                a.href = URL.createObjectURL(
                  new Blob([template.exportXml(yaw, tilt, min + cut * (max - min))], {
                    type: 'application/xml',
                  }),
                );
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 5000);
              }}
            >
              导出可信模板副本（仅视角与等值面值）
            </button>
          )}
          <button onClick={save}>保存场景（含数据）</button>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
