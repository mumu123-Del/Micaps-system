'use client';
import { useEffect, useRef, useState } from 'react';
import { VolumeView, initialView, sceneSchema, type Scene } from './VolumeView';
import { RemoteCatalog } from './RemoteCatalog';
import { visibilityEditor, type readTemplate, readWorkspace } from '@/lib/xidvTemplate';
import { products, leads } from '@/lib/ucarProducts';
import type { ArchiveGrid } from '@/lib/archiveGrid';
type Catalog = {
  variables: {
    id: string;
    name: string;
    unit: string;
    times: string[];
    levels: number[];
    levelUnit: string;
  }[];
};
export function LocalGridChooser({ onGrid }: { onGrid: (grid: ArchiveGrid | null) => void }) {
  const [file, setFile] = useState<File | null>(null),
    [catalog, setCatalog] = useState<Catalog | null>(null);
  const [field, setField] = useState(''),
    [time, setTime] = useState('0'),
    [level, setLevel] = useState('0');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const [product, setProduct] = useState('temperature'),
    [lead, setLead] = useState('0');
  const [col, setCol] = useState('east'),
    [row, setRow] = useState('4'),
    [mode, setMode] = useState('height');
  const [run, setRun] = useState('latest'),
    [runs, setRuns] = useState<string[]>([]);
  const sequence = useRef(0);
  const variable = catalog?.variables.find((v) => v.id === field);
  const [editor, setEditor] = useState<ReturnType<typeof visibilityEditor> | null>(null),
    [flags, setFlags] = useState<boolean[]>([]);
  const [pair, setPair] = useState(''),
    [live, setLive] = useState(''),
    [utc, setUtc] = useState<number>(),
    [status, setStatus] = useState('');
  const commands = useRef<string[]>([]);
  const [properties, setProperties] = useState<{
    matrix: number[];
    rows: { index: number; name: string; colors: string[] }[];
  }>();
  const pending = useRef(new Map<number, boolean>());
  useEffect(() => {
    if (!live || !editor) return;
    const [port, token] = live.split(':');
    const abort = new AbortController();
    let timer: number;
    const sync = async () => {
      try {
        const changes = new Map(pending.current);
        const body =
          (commands.current.shift() ?? 'read') +
          '\n' +
          editor.layers.map(({ id }, i) => (changes.has(i) ? Number(changes.get(i)) : '?') + id).join('\n');
        const r = await fetch(`http://127.0.0.1:${port}/sync`, {
          method: 'POST',
          headers: { 'X-Micaps-Pair': token },
          credentials: 'omit',
          redirect: 'error',
          body,
          signal: AbortSignal.any([abort.signal, AbortSignal.timeout(3000)]),
        });
        if (!r.ok) throw Error();
        const [bits, time, raw, ...rows] = (await r.text()).split('\n');
        if (abort.signal.aborted) return;
        if (!/^[01]+$/.test(bits) || bits.length !== editor.layers.length || !/^(-?\d{1,15})?$/.test(time))
          throw Error();
        const matrix: number[] = JSON.parse(raw);
        if (
          !Array.isArray(matrix) ||
          matrix.length !== 16 ||
          !matrix.every(Number.isFinite) ||
          rows.length !== bits.length
        )
          throw Error();
        const seen = new Set<number>();
        setProperties({
          matrix,
          rows: rows.map((row) => {
            const [key, encoded, hex] = row.split(':');
            const index = Number(key);
            if (
              !Number.isInteger(index) ||
              !editor.layers[index] ||
              seen.has(index) ||
              !/^(?:[a-f0-9]{8}){1,32}$/.test(hex)
            )
              throw Error();
            seen.add(index);
            return {
              index,
              name: new TextDecoder().decode(Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))),
              colors: hex.match(/.{8}/g)!.map((c) => '#' + c),
            };
          }),
        });
        changes.forEach((v, i) => {
          if (pending.current.get(i) === v) pending.current.delete(i);
        });
        setFlags([...bits].map((b, i) => pending.current.get(i) ?? b === '1'));
        setUtc(time ? Number(time) : undefined);
        setStatus('已连接 IDV');
        timer = window.setTimeout(sync, 350);
      } catch {
        if (!abort.signal.aborted) {
          setStatus('连接中断或工作空间不匹配');
          setLive('');
          pending.current.clear();
          setUtc(undefined);
        }
      }
    };
    void sync();
    return () => {
      abort.abort();
      clearTimeout(timer);
    };
  }, [live, editor]);
  const [workspace, setWorkspace] = useState<ReturnType<typeof readWorkspace> | null>(null);
  const [template, setTemplate] = useState<ReturnType<typeof readTemplate> | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  async function openLayer(t: ReturnType<typeof readTemplate>) {
    setBusy(true);
    setError('');
    try {
      const product = Object.entries(products).find(([, p]) => p.id === t.variable && p.unit === t.unit);
      if (!product) throw Error('等值面变量或单位不匹配');
      const r = await fetch(
        '/api/idv/volume?' +
          new URLSearchParams({ field: product[0], run: t.run, mode: 'pressure', tile: 'globe', lead: '0' }),
        { signal: AbortSignal.timeout(42000) },
      );
      if (!r.ok) throw Error('模板起报不在目录内或数据不可用');
      const s = sceneSchema.parse({ version: 1, data: await r.json(), view: initialView });
      let min = Infinity,
        max = -Infinity;
      for (const v of s.data.values)
        if (v !== null) {
          min = Math.min(min, v);
          max = Math.max(max, v);
        }
      if (t.value < min || t.value > max || max === min || s.data.valid !== t.run || s.data.unit !== t.unit)
        throw Error('有效时间、单位或等值面范围不匹配');
      setTemplate(t);
      setScene({
        ...s,
        view: { ...initialView, surface: true, yaw: t.yaw, tilt: t.tilt, cut: (t.value - min) / (max - min) },
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : '无法读取模板');
    } finally {
      setBusy(false);
    }
  }
  async function load(next: File, catalogOnly: boolean, volume = false) {
    const seq = ++sequence.current;
    setBusy(true);
    setError('');
    onGrid(null);
    try {
      if (next.size > 32 * 1024 * 1024) throw Error('文件超过 32 MiB');
      const q = catalogOnly
        ? ''
        : '?' + new URLSearchParams({ field, time, level, mode: volume ? 'volume' : 'native' });
      const res = await fetch('/api/idv/import' + q, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: next,
        signal: AbortSignal.timeout(65000),
      });
      if (res.status === 403) throw Error('当前部署禁止上传本机格点，可直接在浏览器打开已保存的三维场景。');
      if (res.status === 429) throw Error('读取排队中，请稍后重试');
      const data = await res.json();
      if (seq !== sequence.current) return;
      if (!res.ok) throw Error(data.error ?? '读取失败');
      if (catalogOnly) {
        setCatalog(data);
        setField(data.variables?.[0]?.id ?? '');
        setTime('0');
        setLevel('0');
      } else if (volume) setScene(sceneSchema.parse({ version: 1, data, view: initialView }));
      else onGrid(data);
    } catch (e) {
      if (seq === sequence.current) setError(e instanceof Error ? e.message : '读取失败');
    } finally {
      if (seq === sequence.current) setBusy(false);
    }
  }
  return (
    <details className="grid-selector">
      <summary>三维 / 本机资料 → GRIB / NetCDF</summary>
      <RemoteCatalog
        onGrid={onGrid}
        locked={busy}
        loadFile={(f) => {
          setFile(f);
          setCatalog(null);
          void load(f, true);
        }}
      />
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            const r = await fetch('/api/idv/volume?catalog=runs', { signal: AbortSignal.timeout(15000) });
            if (!r.ok) throw Error();
            const dates: string[] = await r.json();
            setRuns(dates);
            setRun(dates[0]);
          } catch {
            setError('THREDDS 目录暂不可用，保留当前选择。');
          } finally {
            setBusy(false);
          }
        }}
      >
        浏览 THREDDS · GFS 起报目录
      </button>
      <label>
        起报 UTC
        <select disabled={busy} value={run} onChange={(e) => setRun(e.target.value)}>
          <option value="latest">最新可用</option>
          {runs.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <label>
        经度分块
        <select disabled={busy} value={col} onChange={(e) => setCol(e.target.value)}>
          <option value="globe">连续球体 · 3.75° 总览</option>
          <option value="east">原东部区域</option>
          {Array.from({ length: 24 }, (_, i) => (
            <option key={i} value={i}>
              {15 * i}–{i === 23 ? 359.75 : 15 * i + 15}°E
            </option>
          ))}
        </select>
      </label>
      {col !== 'east' && col !== 'globe' && (
        <label>
          纬度分块
          <select disabled={busy} value={row} onChange={(e) => setRow(e.target.value)}>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i} value={i}>
                {90 - 15 * i}° 至 {75 - 15 * i}°（北正）
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        垂直坐标
        <select disabled={busy} value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="height">位势高度插值</option>
          <option value="pressure">原生 41 等压层</option>
        </select>
      </label>
      <label>
        UCAR 三维变量
        <select disabled={busy} value={product} onChange={(e) => setProduct(e.target.value)}>
          {Object.entries(products).map(([key, p]) => (
            <option key={key} value={key}>
              {p.label} · {p.unit}
            </option>
          ))}
        </select>
      </label>
      <label>
        预报时效
        <select disabled={busy} value={lead} onChange={(e) => setLead(e.target.value)}>
          {leads.map((h) => (
            <option key={h} value={h}>
              +{h} h
            </option>
          ))}
        </select>
      </label>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            const res = await fetch(
              '/api/idv/volume?' +
                new URLSearchParams({
                  field: product,
                  lead,
                  run,
                  mode,
                  tile: col === 'east' || col === 'globe' ? col : `${col}-${row}`,
                }),
              {
                signal: AbortSignal.timeout(42000),
              },
            );
            if (!res.ok) throw Error('UCAR 三维资料读取失败，请检查权限或稍后重试。');
            setScene(sceneSchema.parse({ version: 1, data: await res.json(), view: initialView }));
          } catch {
            setError('UCAR THREDDS / OPeNDAP 资料不可用，请检查权限或稍后重试。');
          } finally {
            setBusy(false);
          }
        }}
      >
        UCAR · GFS 三维场（全球分块）
      </button>
      <p>
        THREDDS 所选起报 · {col === 'globe' ? '3.75° 抽样' : '原生水平分辨率 0.25°'} · 非实测。时次以场景 UTC
        为准。
      </p>
      <details>
        <summary>XIDV 单等值面模板 / 多图层工作空间（实验）</summary>
        <p>
          仅导入可信模板。多源等值面按引用逐层打开，导出时累计更新阈值和共享视角。按模板 GFS 起报读取 +0h
          全球抽样，不恢复时间选择、缩放或其他图层。导出保留原模板其余内容。
        </p>
        <input
          aria-label="读取 XIDV 模板"
          type="file"
          accept=".xidv"
          disabled={busy}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            setBusy(true);
            setError('');
            try {
              setLive('');
              setUtc(undefined);
              setStatus('');
              pending.current.clear();
              setWorkspace(null);
              setEditor(null);
              if (f.size > 4194304) throw Error('模板超过 4 MiB');
              const text = await f.text(),
                edit = visibilityEditor(text);
              setEditor(edit);
              setFlags(edit.layers.map((l) => l.visible));
              const ws = readWorkspace(text);
              setWorkspace(ws);
              if (ws.layers.length === 1) await openLayer(ws.select(0));
            } catch (e) {
              setError(e instanceof Error ? e.message : '读取失败');
            } finally {
              setBusy(false);
            }
          }}
        />
        {editor && (
          <fieldset disabled={busy}>
            <legend>原生等值面可见性（不影响单层预览）</legend>
            {/^http:\/\/127\.0\.0\.1:\d+$/.test(location.origin) && (
              <div>
                {!live && (
                  <input
                    type="password"
                    aria-label="IDV 配对码"
                    autoComplete="off"
                    value={pair}
                    onChange={(e) => setPair(e.target.value)}
                  />
                )}
                <button
                  type="button"
                  onClick={() => {
                    pending.current.clear();
                    commands.current = [];
                    setProperties(undefined);
                    if (live) {
                      setLive('');
                      setStatus('已断开');
                      return;
                    }
                    if (
                      !/^\d{4,5}:[a-f0-9-]{36}$/.test(pair) ||
                      Number(pair.split(':')[0]) < 1024 ||
                      Number(pair.split(':')[0]) > 65535 ||
                      editor.layers.some((l) => !l.id || /[\r\n]/.test(l.id))
                    ) {
                      setStatus('需要本机配对码和原生图层编号');
                      return;
                    }
                    setLive(pair);
                    setPair('');
                    setStatus('连接中…');
                  }}
                >
                  {live ? '断开 IDV' : '连接本机 IDV'}
                </button>
                <span>
                  {status} {utc !== undefined && new Date(utc).toISOString()}
                </span>
              </div>
            )}
            {live && properties && (
              <div>
                视角（每次 15°）
                {['x+', 'x-', 'y+', 'y-', 'z+', 'z-'].map((axis) => (
                  <button type="button" key={axis} onClick={() => commands.current.push(axis)}>
                    {axis}
                  </button>
                ))}
                <output data-testid="live-matrix" style={{ display: 'block', whiteSpace: 'pre-wrap' }}>
                  {properties.matrix.map((v, i) => v.toFixed(4) + (i % 4 === 3 ? '\n' : ' ')).join('')}
                </output>
                原生图例顺序 · 色表
                {properties.rows.map(({ index, name, colors }, i, rows) => (
                  <div key={index} data-testid="live-row">
                    {editor.layers[index].name} · {name}
                    <div
                      style={{
                        height: 10,
                        background:
                          colors.length === 1 ? colors[0] : `linear-gradient(to right,${colors.join(',')})`,
                      }}
                    />
                    <button type="button" onClick={() => commands.current.push(`warm:${index}`)}>
                      暖色
                    </button>
                    <button type="button" onClick={() => commands.current.push(`cool:${index}`)}>
                      冷色
                    </button>
                    {i + 1 < rows.length && (
                      <button
                        type="button"
                        onClick={() => commands.current.push(`swap:${index}:${rows[i + 1].index}`)}
                      >
                        下移
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {editor.layers.map((l, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  checked={flags[i]}
                  onChange={() => {
                    if (live) pending.current.set(i, !flags[i]);
                    setFlags(flags.map((v, j) => (j === i ? !v : v)));
                  }}
                />
                {l.name}
              </label>
            ))}
            <button
              onClick={() => {
                const xml = workspace
                  ? visibilityEditor(workspace.xml()).exportXml(flags, utc)
                  : editor.exportXml(flags, utc);
                const a = document.createElement('a');
                a.href = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
                a.download = 'micaps-layers.xidv';
                a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 5000);
              }}
            >
              导出含可见性的工作空间副本
            </button>
          </fieldset>
        )}
        {workspace?.layers.map((t, i) => (
          <button key={i} disabled={busy} onClick={() => void openLayer(workspace.select(i))}>
            图层 {i + 1} · {t.sourceId} · {t.run} · {t.variable}
          </button>
        ))}
      </details>
      {scene && (
        <VolumeView
          scene={scene}
          template={
            template && {
              ...template,
              exportXml: (a, t, v) => visibilityEditor(template.exportXml(a, t, v)).exportXml(flags, utc),
            }
          }
          close={() => {
            setScene(null);
            setTemplate(null);
          }}
        />
      )}
      <label>
        打开三维场景（仅浏览器）
        <input
          type="file"
          accept=".json"
          disabled={busy}
          aria-label="恢复三维场景"
          onChange={async (e) => {
            const input = e.currentTarget,
              f = input.files?.[0];
            input.value = '';
            if (!f) return;
            setError('');
            setBusy(true);
            try {
              if (f.size > 12 * 1024 * 1024) throw Error();
              setScene(sceneSchema.parse(JSON.parse(await f.text())));
            } catch {
              setError('场景无效或超过 12 MiB');
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      <input
        aria-label="导入格点文件"
        type="file"
        accept=".nc,.nc4,.grib,.grb,.grib2,.grb2"
        disabled={busy}
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.currentTarget.value = '';
          setFile(f ?? null);
          setCatalog(null);
          onGrid(null);
          if (f) void load(f, true);
        }}
      />
      {catalog && (
        <>
          <label>
            变量
            <select
              aria-label="本机格点变量"
              value={field}
              disabled={busy}
              onChange={(e) => {
                setField(e.target.value);
                setTime('0');
                setLevel('0');
                onGrid(null);
              }}
            >
              {catalog.variables.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name || v.id} · {v.unit}
                </option>
              ))}
            </select>
          </label>
          <label>
            有效时次
            <select
              aria-label="本机格点时次"
              value={time}
              disabled={busy}
              onChange={(e) => {
                setTime(e.target.value);
                onGrid(null);
              }}
            >
              {variable?.times.length ? (
                variable.times.map((t, i) => (
                  <option key={i} value={i}>
                    {t}
                  </option>
                ))
              ) : (
                <option value="0">无时间轴</option>
              )}
            </select>
          </label>
          <label>
            垂直层
            <select
              aria-label="本机格点层次"
              value={level}
              disabled={busy}
              onChange={(e) => {
                setLevel(e.target.value);
                onGrid(null);
              }}
            >
              {variable?.levels.length ? (
                variable.levels.map((v, i) => (
                  <option key={i} value={i}>
                    {v} {variable.levelUnit}
                  </option>
                ))
              ) : (
                <option value="0">无垂直轴</option>
              )}
            </select>
          </label>
          <button disabled={busy || !file || !field} onClick={() => file && void load(file, false)}>
            显示选中切片
          </button>
          <button
            disabled={busy || !file || !variable || variable.levels.length < 2}
            onClick={() => file && void load(file, false, true)}
          >
            三维体渲染 / 等值面
          </button>
        </>
      )}
      <button
        disabled={busy}
        onClick={() => {
          sequence.current++;
          setFile(null);
          setCatalog(null);
          onGrid(null);
        }}
      >
        清除本机资料
      </button>
      <p role="status">{busy ? 'IDV 解码中…' : error || file?.name}</p>
      <small>
        仅本机/授权管理端。32 MiB 以内规则经纬网；不支持曲线网格或三维体渲染。原单位，约 1°
        采样。每次选择发送文件到本机临时目录，读取后清除。
      </small>
    </details>
  );
}
