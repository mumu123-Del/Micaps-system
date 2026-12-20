import { useState } from 'react';
import { LIVE_REFRESH, useLiveResource } from '@/lib/liveRefresh';
import type { LiveSoundingPayload } from '@/lib/types';
import type { ModelId, SoundingLevel } from './types/sounding';
import { compareProfiles, matchingProfile, modelIds, sources } from './comparison';
import { VerticalErrorChart } from './components/VerticalErrorChart';

const metrics = {
  deltaT: 'ΔT °C',
  deltaTd: 'ΔTd °C',
  deltaQ: 'Δr g/kg',
  deltaWindSpeed: 'ΔV m/s',
  vectorWindError: '|ΔUV| m/s',
};
type Props = {
  primary: ModelId;
  snapshot: LiveSoundingPayload | null;
  reference: SoundingLevel[];
  lat: number;
  lon: number;
  time: string;
  revision: number;
};

function useOther(id: ModelId, { lat, lon, revision }: Props) {
  return useLiveResource<LiveSoundingPayload>(
    `/api/live/sounding?lat=${lat}&lon=${lon}&model=${sources[id][0]}`,
    LIVE_REFRESH.diagnostic,
    revision,
  );
}

export function Comparison(props: Props) {
  const { primary, snapshot, reference, lat, lon, time } = props;
  const [metric, selectMetric] = useState<keyof typeof metrics>('deltaT');
  const [hoverPressure, onHoverPressure] = useState<number | null>(null);
  const [a, b] = modelIds.filter((id) => id !== primary);
  const first = useOther(a, props);
  const second = useOther(b, props);
  if (first.loading || second.loading) return <p role="status">正在读取同点同时模式剖面…</p>;
  const models: Record<ModelId, SoundingLevel[]> = { GFS: [], ECMWF: [], CMA_GFS: [] };
  const missing: string[] = [];
  for (const id of modelIds) {
    const other = id === a ? first : second;
    const data = id === primary ? snapshot : other.error ? null : other.data;
    const rows = matchingProfile(data, id, lat, lon, time);
    if (!rows) missing.push(sources[id][2]);
    else models[id] = rows;
  }
  if (missing.length)
    return <p role="status">{missing.join('、')}：缺测、已过期或资料不匹配，无法进行三模式检验。</p>;
  const results = compareProfiles(reference, models);
  if (!results) return <p role="status">三模式与参考无共同气压层，不计算统计量。</p>;
  const shared = reference.filter((l) => results[0].rows.some((row) => row.pressure === l.pressure));
  return (
    <section aria-label="三模式同层检验">
      <p>模式 − 用户参考（来源未核验） · 同一有效时次，不保证同一起报 · 共同层数 n={shared.length}</p>
      <table aria-label="三模式统计">
        <thead>
          <tr>
            <th>模式</th>
            <th>T Bias °C</th>
            <th>T RMSE °C</th>
            <th>Td RMSE °C</th>
            <th>UV RMSE m/s</th>
          </tr>
        </thead>
        <tbody>
          {results.map(({ id, summary: s }) => (
            <tr key={id}>
              <th>{sources[id][2]}</th>
              <td>{s.tempBias}</td>
              <td>{s.tempRmse}</td>
              <td>{s.tdRmse}</td>
              <td>{s.windVectorRmse}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="profile-pair">
        <div>
          <div className="profile-strip">
            <select
              aria-label="矩阵误差要素"
              value={metric}
              onChange={(e) => selectMetric(e.target.value as keyof typeof metrics)}
            >
              {Object.entries(metrics).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <table aria-label="三模式逐层误差">
            <thead>
              <tr>
                <th>hPa</th>
                {modelIds.map((id) => (
                  <th key={id}>{sources[id][2]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shared.map(({ pressure }, i) => (
                <tr
                  key={pressure}
                  onMouseEnter={() => onHoverPressure(pressure)}
                  onMouseLeave={() => onHoverPressure(null)}
                  style={{ background: hoverPressure === pressure ? '#235372' : '' }}
                >
                  <th>{pressure}</th>
                  {results.map(({ id, rows }) => {
                    const value = rows[i][metric];
                    return (
                      <td
                        key={id}
                        style={{ color: value === 0 ? 'inherit' : value > 0 ? '#fda4af' : '#7dd3fc' }}
                      >
                        {value}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <VerticalErrorChart
          metric={metric}
          onMetricChange={selectMetric}
          obs={shared}
          models={models}
          primaryModel={primary}
          activeModels={modelIds}
          hoverPressure={hoverPressure}
          onHoverPressure={onHoverPressure}
        />
      </div>
    </section>
  );
}
