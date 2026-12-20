'use client';
import { useState, useMemo } from 'react';
import { LIVE_REFRESH, useLiveResource } from '@/lib/liveRefresh';
import type { LiveSoundingPayload, NwpModel } from '@/lib/types';
import { useBusinessLanguage } from '@/modules/operations/BusinessLanguage';
import { SkewTChart } from './components/SkewTChart';
import { HodographChart } from './components/HodographChart';
import { VerticalErrorChart } from './components/VerticalErrorChart';
import { computeConvectiveIndices, computeLayerVerification } from './utils/thermo';
import {EnsembleVerification} from './EnsembleVerification';
import { Comparison } from './ModelComparison';
import { ObservationReference } from './ObservationReference';
import { HeightSection } from './HeightSection';
import { Section } from './Section';
import { csvHeader, parseReference, utc } from './reference';
import type { SoundingLevel, ModelId } from './types/sounding';

const labels = {
  zh: ['时间–气压剖面', '误差检验', '模式预报，非实测探空', '导入参考探空 CSV', '所选时次或层次缺测', '刷新'],
  en: [
    'Time–pressure',
    'Verification',
    'Model forecast, not observed',
    'Reference CSV',
    'Time or level unavailable',
    'Refresh',
  ],
  ja: ['時間–気圧', '誤差検証', 'モデル予報・観測ではありません', '基準 CSV', '時刻・層の欠測', '更新'],
  ko: ['시간–기압', '오차 검증', '모델 예보, 관측 아님', '기준 CSV', '자료 없음', '새로 고침'],
  fr: [
    'Temps–pression',
    'Vérification',
    'Prévision, non observée',
    'Référence CSV',
    'Données manquantes',
    'Actualiser',
  ],
  de: [
    'Zeit–Druck',
    'Verifikation',
    'Modell, keine Messung',
    'Referenz CSV',
    'Daten fehlen',
    'Aktualisieren',
  ],
  es: ['Tiempo–presión', 'Verificación', 'Modelo, no observado', 'Referencia CSV', 'Sin datos', 'Actualizar'],
  ru: ['Время–давление', 'Проверка', 'Прогноз, не наблюдение', 'Эталон CSV', 'Нет данных', 'Обновить'],
};
const ids: Record<NwpModel, ModelId> = { OBS: 'GFS', ECMWF: 'ECMWF', GRAPES: 'CMA_GFS' };
type Props = {
  lat: number;
  lon: number;
  model: string;
  valid?: string | null;
  section?: boolean;
  demo?: Pick<LiveSoundingPayload, 'times' | 'levelsByTime'>;
};
export default function Profile(props: Props) {
  return (
    <ProfileSession
      key={[props.lat, props.lon, props.valid, props.model, !!props.demo].join('/')}
      {...props}
    />
  );
}
function ProfileSession({ lat, lon, model, valid, section, demo }: Props) {
  const l = labels[useBusinessLanguage()];
  const [choice, choose] = useState<NwpModel | ''>(
    /^(ecmwf|ecmwf_ifs025)$/i.test(model)
      ? 'ECMWF'
      : /^(grapes|cma_grapes_global)$/i.test(model)
        ? 'GRAPES'
        : /^(OBS|gfs_global|gfs)$/i.test(model)
          ? 'OBS'
          : '',
  );
  const [heightView, setHeightView] = useState(true);
  const [tab, setTab] = useState(section ? 0 : 1);
  const [time, setTime] = useState('');
  const [refresh, update] = useState(0);
  const live = useLiveResource<LiveSoundingPayload>(
    demo || !choice ? null : `/api/live/sounding?lat=${lat}&lon=${lon}&model=${choice}`,
    LIVE_REFRESH.diagnostic,
    refresh,
  );
  const data = demo ?? live.data;
  const target = time || valid;
  const [now] = useState(() => Date.now());
  const i = data
    ? target
      ? data.times.findIndex((s) => utc(s) === utc(target))
      : data.times.findIndex((s) => utc(s) === Math.floor(now / 3600000) * 3600000)
    : -1;
  const levels = data?.levelsByTime[i];
  const selected = data?.times[i];
  return (
    <section className="profile-view" aria-label="Sounding">
      <div className="profile-strip">
        <b>
          {lat.toFixed(5)}, {lon.toFixed(5)}
        </b>
        {demo ? (
          <strong>演练 · 模拟剖面 · 不参与检验</strong>
        ) : (
          <>
            <select aria-label="剖面模式" value={choice} onChange={(e) => choose(e.target.value as NwpModel)}>
              {!choice && <option value="">{model} — 请选择模式 / Select model</option>}
              <option value="OBS">NOAA GFS</option>
              <option value="ECMWF">ECMWF IFS</option>
              <option value="GRAPES">CMA-GFS</option>
            </select>
            <strong>Open-Meteo · {l[2]}</strong>
            {live.data && (
              <small>
                {live.data.upstreamModel} · {live.data.lat}°, {live.data.lon}° · {live.data.fetchedAt}
              </small>
            )}
            <button onClick={() => update((v) => v + 1)}>{l[5]}</button>
            {(live.error || live.data?.stale) && (
              <strong role="alert">读取失败或快照过期 / Stale or unavailable</strong>
            )}
          </>
        )}
        <select aria-label="剖面有效时次" value={selected ?? ''} onChange={(e) => setTime(e.target.value)}>
          {!selected && <option value="">{target} —</option>}
          {data?.times.map((t) => (
            <option key={t} value={t}>
              {t} UTC
            </option>
          ))}
        </select>
      </div>
      <div className="profile-strip">
        {[l[0], 'Skew-T / Hodograph', l[1]].map((t, n) => (
          <button key={n} disabled={!!demo && n === 2} aria-pressed={tab === n} onClick={() => setTab(n)}>
            {t}
          </button>
        ))}
      </div>
      {live.loading ? (
        '…'
      ) : data && choice ? (
        <>
          {tab === 0 && (
            <div className="profile-strip">
              <button aria-pressed={heightView} onClick={() => setHeightView(true)}>
                时间—高度 · 冬季探高
              </button>
              <button aria-pressed={!heightView} onClick={() => setHeightView(false)}>
                时间—气压
              </button>
            </div>
          )}
          {tab === 0 && heightView && (
            <HeightSection
              data={{ ...data, forecastStart: new Date(Math.floor(now / 3600000) * 3600000).toISOString() }}
              index={i}
              select={(n) => setTime(data.times[n])}
            />
          )}
          {tab === 0 && !heightView && (
            <Section
              series={data.levelsByTime}
              times={data.times}
              index={i}
              select={(n) => setTime(data.times[n])}
            />
          )}
          {!levels?.length ? (
            <p role="status">{l[4]}</p>
          ) : tab === 0 ? (
            <table>
              <thead>
                <tr>
                  {['hPa', 'Z m', 'T °C', 'Td °C', 'RH %', 'DD °', 'V m/s'].map((s) => (
                    <th key={s}>{s}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {levels.map((a) => (
                  <tr key={a.pressure}>
                    {[a.pressure, a.height, a.temp, a.dewpoint, a.rh, a.windDir, a.windSpeed].map((v, k) => (
                      <td key={k}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Diagnostics
              key={`${choice}:${selected}`}
              model={ids[choice]}
              levels={levels}
              snapshot={live.error ? null : live.data}
              revision={refresh}
              verify={tab === 2}
              lat={lat}
              lon={lon}
              time={data.times[i]}
              label={l[3]}
            />
          )}
        </>
      ) : (
        choice && l[4]
      )}
    </section>
  );
}
function Diagnostics({
  snapshot,
  revision,
  model,
  levels,
  verify,
  lat,
  lon,
  time,
  label,
}: {
  snapshot: LiveSoundingPayload | null;
  revision: number;
  model: ModelId;
  levels: SoundingLevel[];
  verify: boolean;
  lat: number;
  lon: number;
  time: string;
  label: string;
}) {
  const [reference, setReference] = useState<SoundingLevel[]>([]);
  const [issue, setIssue] = useState('');
  const [hoverPressure, onHoverPressure] = useState<number | null>(null);
  const [zoom, setZoom] = useState(false);
  const [parcel, setParcel] = useState(false);
  const [multi, setMulti] = useState(false);
  const paired = verify && reference.length > 0;
  const comparing = paired && multi;
  const obs = paired ? reference : levels;
  const full = (rows: SoundingLevel[]) =>
    rows.length >= 5 &&
    rows[0].height + 6000 <= rows[rows.length - 1].height &&
    rows[rows.length - 1].pressure <= 200;
  const obsIndices = useMemo(() => (full(obs) ? computeConvectiveIndices(obs) : null), [obs]);
  const result = paired
    ? computeLayerVerification(
        reference,
        levels,
        levels.map((l) => l.pressure),
      )
    : null;
  const models = { GFS: [], ECMWF: [], CMA_GFS: [], [model]: levels };
  const common = {
    obs,
    models,
    primaryModel: model,
    activeModels: paired ? [model] : [],
    hoverPressure,
    onHoverPressure,
  };
  return (
    <>
      {verify && (
        <>
          <ObservationReference
            lat={lat}
            lon={lon}
            time={time}
            onReference={(csv) => {
              setReference([]);
              setIssue('');
              try {
                setReference(parseReference(csv, lat, lon, time));
              } catch (e) {
                setIssue(String(e));
              }
            }}
          />
          <div className="profile-strip">
            <label>
              {label}{' '}
              <input
                type="file"
                accept=".csv"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  setReference([]);
                  setIssue('');
                  if (!file) return;
                  try {
                    if (file.size > 512000) throw Error('CSV > 500 KB');
                    setReference(parseReference(await file.text(), lat, lon, time));
                  } catch (err) {
                    setIssue(String(err));
                  }
                }}
              />
            </label>
            <code>{csvHeader}</code>
            <span>UTC Z · ° · hPa · m · °C · ° · m/s</span>
          </div>
          {paired && (
            <div className="profile-strip">
              <button aria-pressed={!multi} onClick={() => setMulti(false)}>
                单模式 · {model}
              </button>
              <button aria-pressed={multi} onClick={() => setMulti(true)}>
                三模式同层检验
              </button>
            </div>
          )}
          {paired && <EnsembleVerification key={`${lat}/${lon}/${time}/${revision}`} lat={lat} lon={lon} time={time} reference={reference}/>}
          {comparing ? (
            <Comparison
              primary={model}
              snapshot={snapshot}
              revision={revision}
              reference={reference}
              lat={lat}
              lon={lon}
              time={time}
            />
          ) : (
            <p role="status">
              {issue ||
                (!paired
                  ? '未提供同点同时参考资料，不计算误差 / No matched reference'
                  : !result?.rows.length
                    ? '无共同气压层 / No common levels'
                    : '模式 − 用户参考（来源未独立核验） · 仅共同等压层')}
            </p>
          )}
          {!comparing && result && result.rows.length > 0 && (
            <div className="profile-pair">
              <div>
                <b>
                  n={result.rows.length} · T Bias {result.summary.tempBias} °C · RMSE{' '}
                  {result.summary.tempRmse} °C · Td RMSE {result.summary.tdRmse} °C · UV RMSE{' '}
                  {result.summary.windVectorRmse} m/s
                </b>
                <table aria-label="误差矩阵">
                  <thead>
                    <tr>
                      {['hPa', 'T ref', 'T mod', 'ΔT °C', 'ΔTd °C', 'Δr g/kg', 'ΔV m/s', '|ΔUV| m/s'].map(
                        (s) => (
                          <th key={s}>{s}</th>
                        ),
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.map((r) => (
                      <tr
                        key={r.pressure}
                        onMouseEnter={() => onHoverPressure(r.pressure)}
                        onMouseLeave={() => onHoverPressure(null)}
                        style={{ background: hoverPressure === r.pressure ? '#235372' : '' }}
                      >
                        {[
                          r.pressure,
                          r.obsTemp,
                          r.modTemp,
                          r.deltaT,
                          r.deltaTd,
                          r.deltaQ,
                          r.deltaWindSpeed,
                          r.vectorWindError,
                        ].map((v, k) => (
                          <td key={k} style={{ color: k < 3 ? 'inherit' : v > 0 ? '#fda4af' : '#7dd3fc' }}>
                            {v}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <VerticalErrorChart {...common} />
            </div>
          )}
        </>
      )}
      {(!verify || (paired && !comparing)) && (
        <>
          {obsIndices && full(levels) ? (
            <>
              <div className="profile-strip">
                <b>基准 / Base: {paired ? 'CSV' : model}</b> · 风矢端图高度相对最低有效层 · 曲线含层间插值 ·
                诊断仅供参考
                <label>
                  <input type="checkbox" checked={zoom} onChange={() => setZoom(!zoom)} /> PBL
                </label>
                <label>
                  <input type="checkbox" checked={parcel} onChange={() => setParcel(!parcel)} /> Parcel / CAPE
                </label>
              </div>
              <div className="profile-pair">
                <SkewTChart
                  {...common}
                  obsIndices={obsIndices}
                  zoomPbl={zoom}
                  layers={{
                    isotherms: true,
                    dryAdiabats: true,
                    moistAdiabats: true,
                    mixingRatio: true,
                    parcelAndCape: parcel,
                    biasShading: paired,
                  }}
                />
                <div>
                  <HodographChart {...common} />
                  <p>
                    CAPE ≈ {obsIndices.cape} J/kg · CIN ≈ {obsIndices.cin} J/kg · PW ≈ {obsIndices.pwat} mm
                  </p>
                </div>
              </div>
            </>
          ) : (
            <p>垂直覆盖不足，请查看剖面表 / Insufficient vertical coverage</p>
          )}
        </>
      )}
    </>
  );
}
