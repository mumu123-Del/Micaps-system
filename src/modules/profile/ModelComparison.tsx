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
    20000,
  );
}

export function Comparison(props: Props) {
  const { primary, snapshot, reference, lat, lon, time } = props;
  const [metric, selectMetric] = useState<keyof typeof metrics>('deltaT');
  const [hoverPressure, onHoverPressure] = useState<number | null>(null);
  const [a, b] = modelIds.filter((id) => id !== primary);
  const first = useOther(a, props);
  const second = useOther(b, props);
  const [accepted, accept] = useState('');
  const cacheKey = JSON.stringify([lat,lon,time,primary,props.revision,...[snapshot,first.data,second.data].map(d=>[d?.fetchedAt,d?.stale])]);
  const stale: string[] = [];
  if (first.loading || second.loading) return <p role="status">正在读取同点同时模式剖面…</p>;
  const models: Record<ModelId, SoundingLevel[]> = { GFS: [], ECMWF: [], CMA_GFS: [] };
  const missing: string[] = [];
  for (const id of modelIds) {
    const other = id === a ? first : second;
    const data = id === primary ? snapshot : other.error ? null : other.data;
    const rows = matchingProfile(data, id, lat, lon, time, true);
    if (data?.stale) stale.push(`${sources[id][2]} (${data.fetchedAt})`);
    if (!rows) missing.push(sources[id][2]);
    else models[id] = rows;
  }
  if (missing.length)
    return <p role="status" data-comparison="missing">{missing.join('、')}：请求失败、缺测或资料不匹配，请刷新重试。</p>;
  const results = compareProfiles(reference, models);
  if (!results) return <p role="status">三模式与参考无共同气压层，不计算统计量。</p>;
  if (stale.length && accepted !== cacheKey) return <div role="status">
    上游未更新，实时检验不可用。过期缓存：{stale.join('、')}。可刷新重试，或仅复核同点、同时、同层的历史快照。
    <button type="button" onClick={()=>accept(cacheKey)}>使用过期缓存复核</button>
  </div>;
  const shared = reference.filter((l) => results[0].rows.some((row) => row.pressure === l.pressure));
  return (
    <section aria-label="三模式同层检验">
      {stale.length>0 && <strong role="status">历史快照复核，非实时检验 · 过期缓存：{stale.join('、')}</strong>}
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
