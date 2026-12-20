'use client';
import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { useLiveResource } from '@/lib/liveRefresh';
import { fields, type Field, type ArchiveGrid } from '@/lib/archiveGrid';
import { LocalGridChooser } from './LocalGridChooser';
import dynamic from 'next/dynamic';
const Preview = dynamic(() => import('./ArchivePreview'), { ssr: false });
function useArchive() {
  const [local, setLocal] = useState<ArchiveGrid | null>(null);
  const [source, setSource] = useState('');
  const [field, setField] = useState<Field>('msl');
  const [cycle, setCycle] = useState('');
  const [lead, setLead] = useState('000');
  const [opacity, setOpacity] = useState(0.55);
  const [lines, setLines] = useState(false);
  const [preview, setPreview] = useState(false);
  useEffect(() => {
    if (new URLSearchParams(location.search).get('archive') !== 'preview') return;
    const frame = requestAnimationFrame(() => setPreview(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  const url = source ? `/api/idv/grid?source=${source}&field=${field}&lead=${lead}` : null;
  const runs = useLiveResource<string[]>(url, 300000);
  const online = source === 'aifs-online';
  const chosen = runs.error ? undefined : cycle || runs.data?.[0];
  const result = useLiveResource<ArchiveGrid>(url && chosen ? url + '&cycle=' + chosen : null, 300000);
  const grid = local ?? (result.error ? null : result.data);
  return {
    grid,
    field: local ? undefined : field,
    local,
    setLocal,
    opacity,
    lines,
    source: local ? 'local' : source,
    preview,
    setPreview,
    controls: (
      <>
        <details className="grid-selector" open={!!source}>
          <summary>数据源 / Field Selector</summary>
          <label>
            格点档案{' '}
            <select
              aria-label="格点档案"
              value={source}
              onChange={(e) => {
                setLocal(null);
                setSource(e.target.value);
                setCycle('');
                setLead('000');
                setField('msl');
              }}
            >
              <option value="">关闭</option>
              <option value="gfs">NOAA GFS</option>
              <option value="aifs">ECMWF AIFS</option>
              <option value="aifs-online">AIFS 在线 · MSL</option>
            </select>
          </label>
          {source && (
            <>
              <label>
                起报 UTC{' '}
                <select value={cycle} onChange={(e) => setCycle(e.target.value)}>
                  <option value="">最近起报 {runs.error ? '—' : runs.data?.[0]}</option>
                  {runs.data?.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label>
                字段{' '}
                <select value={field} onChange={(e) => setField(e.target.value as Field)}>
                  {(Object.keys(fields) as Field[])
                    .filter((k) => (online ? k === 'msl' : source === 'gfs' || k !== 'z500'))
                    .map((k) => (
                      <option key={k} value={k}>
                        {fields[k][0]}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                时效{' '}
                <select value={lead} onChange={(e) => setLead(e.target.value)}>
                  {(online ? ['000'] : ['000', '006', '012', '018', '024']).map((h) => (
                    <option key={h} value={h}>
                      +{h} h
                    </option>
                  ))}
                </select>
              </label>
              <label>
                显示{' '}
                <select value={+lines} onChange={(e) => setLines(e.target.value === '1')}>
                  <option value="0">彩色填色</option>
                  <option value="1">等值线</option>
                </select>
              </label>
              <label>
                透明度{' '}
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={1 - opacity}
                  onChange={(e) => setOpacity(1 - Number(e.target.value))}
                />
              </label>
              <p role="status">
                {grid
                  ? `独立时次 · ${grid.valid} · ${grid.dx}° 采样`
                  : runs.loading || result.loading
                    ? '读取格点…'
                    : '档案缺测或运行环境不可用'}
              </p>
              <div
                style={{
                  background: 'linear-gradient(90deg, #263dcc, #26bccc, #26cc37, #ccc526, #cc2626)',
                  height: 6,
                }}
              />
              <p>
                {fields[field][2]} — {fields[field][3]} {fields[field][1]} · 等值距 {fields[field][4]}
              </p>
            </>
          )}
          <button type="button" onClick={() => setPreview(true)}>
            图件、在线源与资料说明…
          </button>
        </details>
        <LocalGridChooser
          onGrid={(grid) => {
            setSource('');
            setLocal(grid);
          }}
        />
      </>
    ),
  };
}
const Archive = createContext<ReturnType<typeof useArchive> | null>(null);
export function GridProvider({ children }: { children: ReactNode }) {
  const value = useArchive();
  return (
    <Archive.Provider value={value}>
      {children}
      {value.preview && (
        <div
          role="dialog"
          aria-label="资料预览"
          className="fixed inset-6 z-[5000] overflow-auto bg-slate-950 shadow-xl"
        >
          <button
            className="sticky top-1 float-right bg-sky-800 p-2 text-white"
            onClick={() => value.setPreview(false)}
          >
            关闭 ×
          </button>
          <Preview />
        </div>
      )}
    </Archive.Provider>
  );
}
export function GridSelector() {
  return useContext(Archive)?.controls ?? null;
}
export function useDisplayGrid() {
  return useContext(Archive);
}
