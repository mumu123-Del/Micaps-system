import { useState } from 'react';
import type { ObservedProfile } from './observations';
import { observedStations } from './observations';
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
  const p = data?.profile;
  const matched =
    p && utc(p.time) === utc(time) && Math.abs(p.lat - lat) <= 0.00001 && Math.abs(p.lon - lon) <= 0.00001;
  return (
    <div className="profile-strip">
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
          {Object.entries(observedStations).map(([id, s]) => (
            <option key={id} value={id}>
              {s.name} · {s.lat}, {s.lon}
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
      {p && !matched && <strong>测站或有效时次不一致，不用于当前检验。日更新归档不是即时实况。</strong>}
    </div>
  );
}
