import { afterCommit } from '@/lib/afterCommit';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CAT_META,
  MAX_DAYS,
  catFromProb,
  dayDate,
  fetchSpot,
  formatPct,
  formatRunLabel,
  formatShortDate,
  formatWeekday,
  interpolateSpotSeries,
  parseRunDate,
  pickRegionForCoords,
  reverseGeocode,
  type SpotJson,
} from '../../data/anvilcast';
import { omFetchJson, searchPlaces, type GeoPlace } from '../../utils/geo';
import { LeafletMap } from '../common/LeafletMap';

interface Props {
  run: string;
  initialLat: number;
  initialLon: number;
  initialLabel: string;
  theme?: 'dark' | 'light';
  embedded?: boolean;
  onLocationChange?: (lat: number, lon: number, label: string) => void;
}

interface LiveSpotSeries {
  daily: Record<string, number[]>;
  series: Record<string, number[]>;
  stepLabels: string[];
  nSteps: number;
  source: 'anvilcast' | 'open-meteo';
}

interface LiveWx {
  temp: number;
  wind: number;
  gust: number;
  rh: number;
  precip: number;
  capeMax: number[];
}

const PRESET_CITIES = [
  { name: 'Oklahoma City, USA', lat: 35.47, lon: -97.52 },
  { name: 'Miami, USA', lat: 25.79, lon: -80.22 },
  { name: 'Tokyo, Japan', lat: 35.68, lon: 139.69 },
  { name: 'Buenos Aires, Argentina', lat: -34.60, lon: -58.38 },
  { name: 'Milan, Italy', lat: 45.46, lon: 9.19 },
  { name: 'Sydney, Australia', lat: -33.87, lon: 151.21 },
];

export const AnvilcastSpot: React.FC<Props> = ({
  run,
  initialLat,
  initialLon,
  initialLabel,
  theme = 'dark',
  embedded = false,
  onLocationChange,
}) => {
  const [lat, setLat] = useState(initialLat);
  const [lon, setLon] = useState(initialLon);
  const [label, setLabel] = useState(initialLabel);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<GeoPlace[]>([]);
  const [spotData, setSpotData] = useState<SpotJson | null>(null);
  const [liveSeries, setLiveSeries] = useState<LiveSpotSeries | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState(1);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [liveWx, setLiveWx] = useState<LiveWx | null>(null);
  const [flySeq, setFlySeq] = useState(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => afterCommit(() => {
    setLat(initialLat);
    setLon(initialLon);
    setLabel(initialLabel);
    setFlySeq((s) => s + 1);
  }), [initialLat, initialLon, initialLabel]);

  const region = useMemo(() => pickRegionForCoords(lat, lon), [lat, lon]);

  useEffect(() => afterCommit(() => {
    let active = true;
    setLoading(true);
    setLiveSeries(null);
    fetchSpot(run, region.id).then(async (d) => {
      if (!active) return;
      if (d) {
        setSpotData(d);
        setLoading(false);
        return;
      }
      const g = await fetchSpot(run, 'global');
      if (!active) return;
      if (g) {
        setSpotData(g);
        setLoading(false);
        return;
      }
      setSpotData(null);
      setLoading(false);
    });
    return () => { active = false; };
  }), [run, region.id]);

  // Live Open-Meteo 14-day surface + CAPE convective fallback (single call, cached & throttled)
  useEffect(() => afterCommit(() => {
    let active = true;
    setLiveWx(null);
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
      `&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,wind_gusts_10m` +
      `&hourly=cape,wind_gusts_10m,precipitation,weather_code&forecast_days=14&timezone=UTC`;
    omFetchJson(url, 600_000)
      .then((d) => {
        if (!active || !d) return;
        const capeArr: number[] = d.hourly?.cape || [];
        const gustArr: number[] = d.hourly?.wind_gusts_10m || [];
        const prArr: number[] = d.hourly?.precipitation || [];
        const wcArr: number[] = d.hourly?.weather_code || [];
        const times: string[] = d.hourly?.time || [];

        const capeMax: number[] = [];
        const daily: Record<string, number[]> = { tornado: [], hail: [], wind: [], lightning: [] };
        for (let i = 0; i < MAX_DAYS; i++) {
          const slC = capeArr.slice(i * 24, (i + 1) * 24).filter((v) => typeof v === 'number');
          const slG = gustArr.slice(i * 24, (i + 1) * 24).filter((v) => typeof v === 'number');
          const slP = prArr.slice(i * 24, (i + 1) * 24).filter((v) => typeof v === 'number');
          const slW = wcArr.slice(i * 24, (i + 1) * 24).filter((v) => typeof v === 'number');
          const cMax = slC.length ? Math.max(...slC) : 0;
          const gMax = slG.length ? Math.max(...slG) : 0;
          const pMax = slP.length ? Math.max(...slP) : 0;
          const hasTS = slW.some((w) => w === 95 || w === 96 || w === 99);
          if (i < 7) capeMax.push(Math.round(cMax));

          daily.tornado.push(Math.min(0.45, (cMax > 800 && gMax > 45 ? 0.04 : 0) + Math.max(0, (cMax - 500) / 15000) + Math.max(0, (gMax - 55) / 350)));
          daily.hail.push(Math.min(0.60, (cMax > 600 ? (cMax - 400) / 9000 : 0) + (pMax > 4 ? 0.04 : 0)));
          daily.wind.push(Math.min(0.75, Math.max(0, (gMax - 35) / 140) + (cMax > 1000 ? 0.05 : 0)));
          daily.lightning.push(Math.min(0.95, Math.max(0, (cMax - 80) / 1800) + (hasTS ? 0.35 : 0)));
        }

        // 4-hour bins across 14 days (84 bars)
        const stride = 4;
        const series: Record<string, number[]> = { tornado: [], hail: [], wind: [], lightning: [] };
        const stepLabels: string[] = [];
        for (let s = 0; s < times.length; s += stride) {
          const dt = new Date(times[s] + 'Z');
          stepLabels.push(`${formatShortDate(dt)} ${String(dt.getUTCHours()).padStart(2, '0')}Z`);
          let mxC = 0, mxG = 0, mxP = 0, hasTS = false;
          for (let k = s; k < Math.min(times.length, s + stride); k++) {
            mxC = Math.max(mxC, capeArr[k] || 0);
            mxG = Math.max(mxG, gustArr[k] || 0);
            mxP = Math.max(mxP, prArr[k] || 0);
            if ([95, 96, 99].includes(wcArr[k])) hasTS = true;
          }
          series.tornado.push(Math.min(0.45, (mxC > 800 && mxG > 45 ? 0.04 : 0) + Math.max(0, (mxC - 500) / 15000) + Math.max(0, (mxG - 55) / 350)));
          series.hail.push(Math.min(0.60, (mxC > 600 ? (mxC - 400) / 9000 : 0) + (mxP > 4 ? 0.04 : 0)));
          series.wind.push(Math.min(0.75, Math.max(0, (mxG - 35) / 140) + (mxC > 1000 ? 0.05 : 0)));
          series.lightning.push(Math.min(0.95, Math.max(0, (mxC - 80) / 1800) + (hasTS ? 0.35 : 0)));
        }
        setLiveSeries({ daily, series, stepLabels, nSteps: stepLabels.length, source: 'open-meteo' });

        if (d.current) {
          setLiveWx({
            temp: d.current.temperature_2m,
            wind: d.current.wind_speed_10m,
            gust: d.current.wind_gusts_10m,
            rh: d.current.relative_humidity_2m,
            precip: d.current.precipitation,
            capeMax,
          });
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }), [lat, lon]);

  const moveLocation = (la: number, lo: number, customLabel?: string) => {
    setLat(la);
    setLon(lo);
    setSelectedDay(1);
    setFlySeq((s) => s + 1);
    if (customLabel) {
      setLabel(customLabel);
      onLocationChange?.(la, lo, customLabel);
    } else {
      const coord = `${Math.abs(la).toFixed(2)}°${la >= 0 ? 'N' : 'S'}, ${Math.abs(lo).toFixed(2)}°${lo >= 0 ? 'E' : 'W'}`;
      setLabel(coord);
      onLocationChange?.(la, lo, coord);
      reverseGeocode(la, lo).then((name) => {
        setLabel(name);
        onLocationChange?.(la, lo, name);
      });
    }
  };

  const onSearchChange = (v: string) => {
    setQuery(v);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (v.trim().length < 2) { setSuggestions([]); return; }
    timerRef.current = window.setTimeout(async () => {
      setSuggestions(await searchPlaces(v, { limit: 6 }));
    }, 320);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (suggestions.length) {
      const s = suggestions[0];
      moveLocation(s.lat, s.lon, s.label.split(',').slice(0, 2).join(', '));
      setSuggestions([]);
      return;
    }
    const found = await searchPlaces(query, { limit: 1 });
    if (found.length) {
      moveLocation(found[0].lat, found[0].lon, found[0].label.split(',').slice(0, 2).join(', '));
      setSuggestions([]);
    }
  };

  const geolocate = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      moveLocation(pos.coords.latitude, pos.coords.longitude);
    });
  };

  // True bilinear interpolation (matches anvilcast.js), falling back cleanly to live Open-Meteo 14d
  const extracted = useMemo<LiveSpotSeries | null>(() => {
    if (spotData && spotData.lat?.length && spotData.lon?.length) {
      const nDays = spotData.days?.length || MAX_DAYS;
      const nSteps = spotData.steps?.length || 0;
      const scale = spotData.scale || 0.001;
      const runMs = parseRunDate(run).getTime();

      const daily: Record<string, number[]> = { tornado: [], hail: [], wind: [], lightning: [] };
      const series: Record<string, number[]> = { tornado: [], hail: [], wind: [], lightning: [] };
      const stepLabels: string[] = [];

      const stride = Math.max(1, Math.floor(nSteps / 84));
      for (let s = 0; s < nSteps; s += stride) {
        const dt = new Date(runMs + (spotData.steps[s] || 0) * 3600000);
        stepLabels.push(`${formatShortDate(dt)} ${String(dt.getUTCHours()).padStart(2, '0')}Z`);
      }

      (['tornado', 'hail', 'wind', 'lightning'] as const).forEach((hz) => {
        const dArr = spotData.daily?.[hz];
        if (dArr) {
          daily[hz] = interpolateSpotSeries(spotData.lat, spotData.lon, dArr, nDays, scale, lat, lon);
        }
        const sArr = spotData[hz];
        if (sArr && nSteps > 0) {
          const full = interpolateSpotSeries(spotData.lat, spotData.lon, sArr, nSteps, scale, lat, lon);
          for (let s = 0; s < nSteps; s += stride) {
            let mx = 0;
            for (let k = s; k < Math.min(nSteps, s + stride); k++) {
              if (full[k] > mx) mx = full[k];
            }
            series[hz].push(mx);
          }
        }
      });

      return { daily, series, stepLabels, nSteps, source: 'anvilcast' };
    }
    return liveSeries;
  }, [spotData, liveSeries, lat, lon, run]);

  const selIdx = selectedDay - 1;
  const selTor = extracted?.daily.tornado[selIdx] ?? 0;
  const selHail = extracted?.daily.hail[selIdx] ?? 0;
  const selWind = extracted?.daily.wind[selIdx] ?? 0;
  const selLtg = extracted?.daily.lightning[selIdx] ?? 0;
  const selCat = catFromProb(selTor, selHail, selWind, selLtg);
  const selMeta = CAT_META[selCat];

  return (
    <div style={{ paddingBottom: embedded ? 8 : 60 }}>
      {!embedded && (
      <section className="ac-sp-hero">
        <div className="ac-container ac-sp-hero-row">
          <div>
            <div className="ac-eyebrow" style={{ marginBottom: 4 }}>● Spot forecast · bilinear interpolation</div>
            <h1 className="ac-sp-city">{label}</h1>
            <div className="ac-sp-coords">
              {Math.abs(lat).toFixed(3)}°{lat >= 0 ? 'N' : 'S'}, {Math.abs(lon).toFixed(3)}°{lon >= 0 ? 'E' : 'W'}
              {' · 40 km SPC neighborhood radius'}
            </div>
          </div>

          <div className="ac-spot-wrap" style={{ marginTop: 0 }}>
            <form className="ac-spot-bar" onSubmit={handleSubmit}>
              <span style={{ color: 'var(--faint)' }}>⌕</span>
              <input
                type="text"
                value={query}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search city or enter lat, lon"
                aria-label="Search location"
              />
              <button type="button" className="ac-icon-btn" onClick={geolocate} title="Use my location">⌖</button>
            </form>
            {suggestions.length > 0 && (
              <ul className="ac-suggestions">
                {suggestions.map((s, idx) => (
                  <li key={idx}>
                    <button
                      type="button"
                      onClick={() => {
                        moveLocation(s.lat, s.lon, s.label.split(',').slice(0, 2).join(', '));
                        setQuery(s.label);
                        setSuggestions([]);
                      }}
                    >
                      {s.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="ac-container" style={{ marginTop: 14, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {PRESET_CITIES.map((c) => (
            <button
              key={c.name}
              className="ac-chip"
              style={{ cursor: 'pointer' }}
              onClick={() => moveLocation(c.lat, c.lon, c.name)}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="ac-container ac-sp-meta-strip">
          <span>Run {formatRunLabel(run)}</span>
          <span>·</span>
          <span>Region: {region.name} ({region.id.toUpperCase()})</span>
          <span>·</span>
          <span>
            {loading
              ? 'Loading live spot grid…'
              : extracted?.source === 'anvilcast' && spotData
              ? `Anvilcast grid (${spotData.lat.length}×${spotData.lon.length}, ${spotData.steps.length} steps)`
              : extracted?.source === 'open-meteo'
              ? 'Live Open-Meteo 14-day convective guidance'
              : 'Loading Open-Meteo guidance…'}
          </span>
          {liveWx && (
            <>
              <span>·</span>
              <span>Now: {liveWx.temp}°C · RH {liveWx.rh}% · Wind {liveWx.wind} km/h (gust {liveWx.gust}) · Rain {liveWx.precip} mm</span>
            </>
          )}
        </div>
      </section>
      )}

      <div className={embedded ? undefined : 'ac-container'}>
        {/* Interactive clickable location map with 40 km SPC circle */}
        <div style={{ marginTop: 22 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--faint)', marginBottom: 6 }}>
            <span className="mono">CLICK ANYWHERE ON THE MAP TO MOVE SPOT FORECAST</span>
            <span className="mono">Dashed ring = 40 km SPC probability radius</span>
          </div>
          <LeafletMap
            center={[lat, lon]}
            zoom={6}
            height={260}
            basemap={theme === 'dark' ? 'dark' : 'light'}
            flyTo={{ lat, lon, zoom: 7, seq: flySeq }}
            onMapClick={(la, lo) => moveLocation(la, lo)}
            markers={[{
              id: 'spot',
              lat,
              lon,
              radius: 7,
              color: '#fff',
              fillColor: selMeta.color,
              fillOpacity: 1,
              weight: 2,
              popupHtml: `<b>${label}</b><br/>Day ${selectedDay}: ${selMeta.code} (${selMeta.name})`,
            }]}
            geoCircles={[{
              lat,
              lon,
              radiusMeters: 40000,
              color: selMeta.color === '#4d4b44' ? '#6fd59a' : selMeta.color,
              fillOpacity: 0.12,
              dashArray: '5 5',
            }]}
          />
        </div>

        {!loading && !extracted && (
          <div className="ac-sp-card" style={{ marginTop: 28, textAlign: 'center' }}>
            <p style={{ margin: 0 }}>Spot forecast data is not yet available for this region/run.</p>
            <p style={{ color: 'var(--muted)', fontSize: 13.5, marginTop: 6 }}>
              Try one of the preset cities (e.g. Oklahoma City, Tokyo, Milan) or click another location on the map.
            </p>
          </div>
        )}

        {extracted && (
          <>
            <div className="ac-sp-today-grid">
              <div className="ac-sp-card">
                <div className="ac-sp-card-h">
                  <span>{selectedDay === 1 ? 'Today' : `Day ${selectedDay}`}</span>
                  <span>{formatWeekday(dayDate(run, selectedDay))} {formatShortDate(dayDate(run, selectedDay))}</span>
                </div>
                <div className="ac-sp-cat-chip">
                  <span
                    className="ac-sp-cat-tag"
                    style={{ background: selMeta.color, color: selCat === 'tstm' || selCat === 'mdt' || selCat === 'high' || selCat === 'none' ? '#fff' : '#111' }}
                  >
                    {selMeta.code}
                  </span>
                  <span className="ac-sp-cat-name">{selMeta.name}</span>
                </div>
                <p style={{ color: 'var(--muted)', fontSize: 14, marginTop: 12, marginBottom: 0 }}>{selMeta.desc}</p>
                {liveWx && selectedDay <= 7 && (
                  <p className="mono" style={{ fontSize: 12, color: 'var(--accent)', marginTop: 10, marginBottom: 0 }}>
                    Open-Meteo Peak CAPE (Day {selectedDay}): {liveWx.capeMax[selectedDay - 1] ?? 0} J/kg
                  </p>
                )}
              </div>

              <div className="ac-sp-card">
                <div className="ac-sp-card-h">
                  <span>Peak, 24-hour window (bilinear)</span>
                  <span>Day {selectedDay}</span>
                </div>
                <div className="ac-haz-breakdown">
                  {[
                    { label: 'Tornado', p: selTor, color: 'var(--haz-tor)' },
                    { label: 'Hail', p: selHail, color: 'var(--haz-hail)' },
                    { label: 'Wind', p: selWind, color: 'var(--haz-wind)' },
                    { label: 'Lightning', p: selLtg, color: 'var(--haz-ltg)' },
                  ].map((r) => (
                    <div key={r.label} className="ac-hb-row">
                      <div className="top"><span>{r.label}</span><b className="mono">{formatPct(r.p)}</b></div>
                      <div className="ac-hb-track">
                        <div className="ac-hb-fill" style={{ width: `${Math.min(100, r.p * 100)}%`, background: r.color }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div style={{ marginTop: 34 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <h2 style={{ fontSize: 22, margin: 0 }}>14-day outlook</h2>
                <span className="mono" style={{ fontSize: 12, color: 'var(--faint)' }}>Daily peak categorical (click a day)</span>
              </div>
              <div className="ac-sp-daily-band">
                {Array.from({ length: MAX_DAYS }, (_, i) => i + 1).map((d) => {
                  const dt = dayDate(run, d);
                  const c = catFromProb(
                    extracted.daily.tornado[d - 1] ?? 0,
                    extracted.daily.hail[d - 1] ?? 0,
                    extracted.daily.wind[d - 1] ?? 0,
                    extracted.daily.lightning[d - 1] ?? 0
                  );
                  const m = CAT_META[c];
                  return (
                    <button
                      key={d}
                      className={`ac-sp-day-cell ${selectedDay === d ? 'active' : ''}`}
                      onClick={() => setSelectedDay(d)}
                    >
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--faint)' }}>D{String(d).padStart(2, '0')}</div>
                      <div style={{ fontSize: 11.5, margin: '2px 0 6px' }}>{formatShortDate(dt)}</div>
                      <span
                        className="ac-cat-pill"
                        style={{ background: m.color, color: c === 'tstm' || c === 'mdt' || c === 'high' || c === 'none' ? '#fff' : '#111' }}
                      >
                        {m.code}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ marginTop: 36 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ fontSize: 22, margin: 0 }}>Probability timeline</h2>
                <span className="mono" style={{ fontSize: 12, color: 'var(--accent)' }}>
                  {hoverIdx !== null && extracted.stepLabels[hoverIdx]
                    ? `Hover: ${extracted.stepLabels[hoverIdx]} (synced across all 4 hazards)`
                    : 'Hover any chart to inspect exact UTC window'}
                </span>
              </div>
              <div className="ac-sp-charts">
                {([
                  { id: 'tornado', label: 'Tornado', color: '#dc5250' },
                  { id: 'hail', label: 'Hail', color: '#e5c65c' },
                  { id: 'wind', label: 'Wind', color: '#e89953' },
                  { id: 'lightning', label: 'Lightning', color: '#6fd59a' },
                ] as const).map((hz) => {
                  const vals = extracted.series[hz.id].length ? extracted.series[hz.id] : extracted.daily[hz.id];
                  const maxVal = Math.max(0.05, ...vals);
                  const peak = Math.max(0, ...vals);
                  const hv = hoverIdx !== null && vals[hoverIdx] !== undefined ? vals[hoverIdx] : null;
                  return (
                    <div key={hz.id} className="ac-sp-chart-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                        <strong style={{ fontSize: 14 }}>{hz.label}</strong>
                        <span className="mono" style={{ fontSize: 12, color: hz.color }}>
                          {hv !== null ? `${extracted.stepLabels[hoverIdx!] || `D${hoverIdx! + 1}`}: ${formatPct(hv)}` : `Peak ${formatPct(peak)}`}
                        </span>
                      </div>
                      <svg
                        viewBox="0 0 320 96"
                        style={{ width: '100%', height: 104, display: 'block', cursor: 'crosshair' }}
                        onMouseLeave={() => setHoverIdx(null)}
                        onMouseMove={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const x = ((e.clientX - rect.left) / rect.width) * 320;
                          const idx = Math.max(0, Math.min(vals.length - 1, Math.floor((x / 320) * vals.length)));
                          setHoverIdx(idx);
                        }}
                      >
                        <line x1="0" y1="82" x2="320" y2="82" stroke="currentColor" strokeOpacity="0.2" />
                        <line x1="0" y1="44" x2="320" y2="44" stroke="currentColor" strokeOpacity="0.09" strokeDasharray="3 3" />
                        {vals.map((v, i) => {
                          const w = 320 / Math.max(1, vals.length);
                          const h = Math.max(1, (v / maxVal) * 72);
                          const active = hoverIdx === i;
                          return (
                            <rect
                              key={i}
                              x={i * w + 0.4}
                              y={82 - h}
                              width={Math.max(1.2, w - 0.8)}
                              height={h}
                              fill={active ? '#ffffff' : hz.color}
                              fillOpacity={active ? 1 : v > 0.002 ? 0.88 : 0.16}
                              rx={0.8}
                            />
                          );
                        })}
                        {hoverIdx !== null && (
                          <line
                            x1={(hoverIdx + 0.5) * (320 / Math.max(1, vals.length))}
                            y1="4"
                            x2={(hoverIdx + 0.5) * (320 / Math.max(1, vals.length))}
                            y2="82"
                            stroke="#fff"
                            strokeOpacity="0.4"
                            strokeDasharray="2 2"
                          />
                        )}
                        <text x="2" y="11" fontSize="8" fill="currentColor" fillOpacity="0.5" fontFamily="JetBrains Mono">
                          {(maxVal * 100).toFixed(0)}%
                        </text>
                        <text x="2" y="93" fontSize="8" fill="currentColor" fillOpacity="0.45" fontFamily="JetBrains Mono">D1</text>
                        <text x="152" y="93" fontSize="8" fill="currentColor" fillOpacity="0.45" fontFamily="JetBrains Mono">D7</text>
                        <text x="298" y="93" fontSize="8" fill="currentColor" fillOpacity="0.45" fontFamily="JetBrains Mono">D14</text>
                      </svg>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
