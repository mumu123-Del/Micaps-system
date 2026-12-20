import { useState } from 'react';
import { ensembleModels, pressures, score, type Sample } from './ensemble';
import type { SoundingLevel } from './types/sounding';
export function EnsembleVerification({
  lat,
  lon,
  time,
  reference,
  station,
}: {
  station?: string;
  lat: number;
  lon: number;
  time: string;
  reference: SoundingLevel[];
}) {
  const [model, choose] = useState('ecmwf_ifs025_ensemble');
  const [rows, setRows] = useState<Sample[]>([]),
    [status, setStatus] = useState(''),
    [busy, setBusy] = useState(false);
  const levels = reference.filter((r) => pressures.includes(r.pressure)).map((r) => r.pressure);
  async function load() {
    setBusy(true);
    setStatus('读取集合成员…');
    setRows([]);
    try {
      const params = new URLSearchParams({
        lat: String(lat),
        lon: String(lon),
        time,
        model,
        levels: levels.join(','),
      });
      const res = await fetch('/api/live/ensemble?' + params, { signal: AbortSignal.timeout(20000) });
      const result = await res.json();
      if (!res.ok) throw Error(result.error || '无法读取集合');
      setRows(result);
      setStatus(`有效层 ${result.length}/${levels.length} · Open-Meteo · 同有效时间，非同一起报保证`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : '请求失败');
    } finally {
      setBusy(false);
    }
  }
  return (
    <details>
      <summary>{station ?? '当前剖面'} · 集合温度检验 · {Object.keys(ensembleModels).length} 个产品</summary>
      <select
        aria-label="集合模式"
        disabled={busy}
        value={model}
        onChange={(e) => {
          choose(e.target.value);
          setRows([]);
          setStatus('');
        }}
      >
        {Object.entries(ensembleModels).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
      <button disabled={busy || !levels.length} type="button" onClick={load}>
        计算集合误差
      </button>
      <p role="status">
        {levels.length ? status : '参考无支持的等压层'} ·
        区域、时次和层次覆盖因产品而异。仅统计至少两个有效成员的层。
      </p>
      {rows.length > 0 && (
        <table aria-label="集合温度统计">
          <thead>
            <tr>
              {['hPa', '成员数', '均值 °C', '离散度 °C', '偏差 °C', 'CRPS °C'].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ pressure, members }) => {
              const ref = reference.find((r) => r.pressure === pressure);
              if (!ref) return null;
              const { mean, spread, bias, crps } = score(members, ref.temp);
              return (
                <tr key={pressure}>
                  <th>{pressure}</th>
                  <td>{members.length}</td>
                  {[mean, spread, bias, crps].map((v, i) => (
                    <td key={i}>{v.toFixed(2)}</td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </details>
  );
}
