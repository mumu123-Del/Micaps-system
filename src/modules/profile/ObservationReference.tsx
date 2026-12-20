import { EnsembleVerification } from './EnsembleVerification';
import { useState } from 'react';
import type { ObservedProfile } from './observations';
import { aliases, observedStations } from './observations';
import { csvHeader, utc } from './reference';
type Payload = {
  source: string;
  profile: ObservedProfile | null;
  delayHours: number | null;
  checkedAt: string;
};
export function ObservationReference({
  lat,
  lon,
  time,
  onReference,
}: {
  lat: number;
  lon: number;
  time: string;
  onReference: (csv: string) => void;
}) {
  const [station, setStation] = useState('CHM00058457'),
    [busy, setBusy] = useState(false),
    [data, setData] = useState<Payload | null>(null),
    [error, setError] = useState('');
  const [query, search] = useState('');
  const matches = Object.entries(observedStations).filter(([id, s]) =>
    `${id} ${s.name} ${aliases[id] ?? ''}`.toUpperCase().includes(query.trim().toUpperCase()),
  );
  const p = data?.profile;
  const matched =
    p && utc(p.time) === utc(time) && Math.abs(p.lat - lat) <= 0.00001 && Math.abs(p.lon - lon) <= 0.00001;
  return (
    <div className="profile-strip">
      <input
        aria-label="搜索探空站"
        placeholder="站号或站名"
        disabled={busy}
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      <span>
        匹配 {matches.length}/{Object.keys(observedStations).length}
      </span>
      <label>
        延迟实测探空站
        <select
          aria-label="实测探空站"
          disabled={busy}
          value={station}
          onChange={(e) => {
            setStation(e.target.value);
            setData(null);
            setError('');
          }}
        >
          {!matches.some(([id]) => id === station) && <option value={station}>当前：{station}</option>}
          {matches.map(([id, s]) => (
            <option key={id} value={id}>
              {id} · {aliases[id]} {s.name} · {s.lat === null ? '移动站' : `${s.lat}, ${s.lon}`}
            </option>
          ))}
        </select>
      </label>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setData(null);
          setError('');
          try {
            const response = await fetch('/api/live/observations?station=' + station, {
              signal: AbortSignal.timeout(110000),
            });
            const payload = await response.json();
            if (!response.ok) throw Error(payload.error ?? '不可用');
            if (!payload.profile) throw Error('该站暂无完整探空报文');
            setData(payload);
          } catch (e) {
            setError(e instanceof Error ? e.message : '读取失败');
          } finally {
            setBusy(false);
          }
        }}
      >
        读取 NOAA IGRA 最新实测
      </button>
      <span role="status">
        {busy
          ? '正在读取日更新实测档案…'
          : error ||
            (p
              ? `${data.source} · ${p.time} · ${p.lat}, ${p.lon} · 延迟 ${data.delayHours} h · ${p.levels.length} 层`
              : '尚未读取实测')}
      </span>
      {p && (
        <button
          disabled={!matched}
          onClick={() =>
            onReference(
              csvHeader +
                '\n' +
                p.levels
                  .map((l) =>
                    [
                      p.time,
                      p.lat,
                      p.lon,
                      l.pressure,
                      l.height,
                      l.temp,
                      l.dewpoint,
                      l.windDir,
                      l.windSpeed,
                    ].join(','),
                  )
                  .join('\n'),
            )
          }
        >
          同点同时自动配对
        </button>
      )}
      {p && !matched && <strong>与当前剖面不匹配。下方独立检验使用站点报文坐标及 UTC，不改变当前剖面。</strong>}
      {p && <EnsembleVerification key={station + p.time} lat={p.lat} lon={p.lon} time={p.time} reference={p.levels} station={station} />}
    </div>
  );
}
