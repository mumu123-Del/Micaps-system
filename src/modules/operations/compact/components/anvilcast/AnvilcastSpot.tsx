import { afterCommit } from '@/lib/afterCommit';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CAT_META, catFromProb, dayDate, formatShortDate, formatWeekday } from '../../data/anvilcast';
import { fetchPointSevere, formatPct, type PointSevere } from '../../data/severeEngine';
import { geocodeSearch, reverseGeocodeName, type Suggestion } from '../../data/geo';
import { LeafletMap } from '../common/LeafletMap';

interface Props {
  run: string;
  initialLat: number;
  initialLon: number;
  initialLabel: string;
  theme?: 'dark' | 'light';
}

interface LiveWx {
  temp: number;
  wind: number;
  gust: number;
  rh: number;
  precip: number;
}

const PRESET_CITIES = [
  { name: 'Oklahoma City, USA', lat: 35.47, lon: -97.52 },
  { name: 'Miami, USA', lat: 25.79, lon: -80.22 },
  { name: 'Tokyo, Japan', lat: 35.68, lon: 139.69 },
  { name: 'Buenos Aires, Argentina', lat: -34.60, lon: -58.38 },
  { name: 'Milan, Italy', lat: 45.46, lon: 9.19 },
  { name: 'Sydney, Australia', lat: -33.87, lon: 151.21 },
];

const HOURS_PER_DAY = 8;

export const AnvilcastSpot: React.FC<Props> = ({ run, initialLat, initialLon, initialLabel, theme = 'dark' }) => {
  const [lat, setLat] = useState(initialLat);
  const [lon, setLon] = useState(initialLon);
  const [label, setLabel] = useState(initialLabel);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [sev, setSev] = useState<PointSevere | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState(1);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [liveWx, setLiveWx] = useState<LiveWx | null>(null);
  const [flySeq, setFlySeq] = useState(0);
  const [err, setErr] = useState('');
  const timerRef = useRef<number | null>(null);

  useEffect(() => afterCommit(() => {
    setLat(initialLat); setLon(initialLon); setLabel(initialLabel); setFlySeq((s) => s + 1);
  }), [initialLat, initialLon, initialLabel]);

  useEffect(() => afterCommit(() => {
    let active = true;
    setLoading(true); setErr('');
    fetchPointSevere(lat, lon, 14)
      .then((d) => { if (active) { setSev(d); setLoading(false); } })
      .catch((e) => { if (active) { setErr(e?.message || 'Forecast unavailable'); setLoading(false); } });
    return () => { active = false; };
  }), [lat, lon]);

  useEffect(() => afterCommit(() => {
    let active = true;
    setLiveWx(null);
    fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,precipitation&timezone=UTC`)
      .then((r) => r.json())
      .then((d) => {
        if (!active || !d?.current) return;
        setLiveWx({
          temp: d.current.temperature_2m,
          rh: d.current.relative_humidity_2m,
          wind: d.current.wind_speed_10m,
          gust: d.current.wind_gusts_10m,
          precip: d.current.precipitation,
        });
      })
      .catch(() => {});
    return () => { active = false; };
  }), [lat, lon]);

  const moveLocation = (la: number, lo: number, customLabel?: string) => {
    setLat(la); setLon(lo); setSelectedDay(1); setFlySeq((s) => s + 1);
    if (customLabel) setLabel(customLabel);
    else {
      setLabel(`${Math.abs(la).toFixed(2)}°${la >= 0 ? 'N' : 'S'}, ${Math.abs(lo).toFixed(2)}°${lo >= 0 ? 'E' : 'W'}`);
      reverseGeocodeName(la, lo).then((n) => setLabel(n));
    }
  };

  const onSearchChange = (v: string) => {
    setQuery(v);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (v.trim().length < 2) { setSuggestions([]); return; }
    timerRef.current = window.setTimeout(async () => {
      const list = await geocodeSearch(v.trim(), 6);
      setSuggestions(list);
    }, 320);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const m = query.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
    if (m) {
      const la = parseFloat(m[1]); const lo = parseFloat(m[2]);
      if (la >= -90 && la <= 90 && lo >= -180 && lo <= 180) { moveLocation(la, lo); setSuggestions([]); }
    } else if (suggestions.length) {
      const s = suggestions[0];
      moveLocation(parseFloat(s.lat), parseFloat(s.lon), s.display_name.split(',').slice(0, 2).join(', '));
      setSuggestions([]);
    }
  };

  const geolocate = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((p) => moveLocation(p.coords.latitude, p.coords.longitude, 'My Location'));
  };

  const daily = useMemo(() => {
    if (!sev) return null;
    const out: Array<{ tor: number; hail: number; wind: number; ltg: number; cape: number; precip: number }> = [];
    const n = Math.floor(sev.times.length / HOURS_PER_DAY);
    for (let d = 0; d < n; d++) {
      let tor = 0, hail = 0, wind = 0, ltg = 0, cape = 0, precip = 0;
      for (let k = d * HOURS_PER_DAY; k < Math.min(sev.times.length, (d + 1) * HOURS_PER_DAY); k++) {
        tor = Math.max(tor, sev.tor[k] || 0);
        hail = Math.max(hail, sev.hail[k] || 0);
        wind = Math.max(wind, sev.wind[k] || 0);
        ltg = Math.max(ltg, sev.ltg[k] || 0);
        cape = Math.max(cape, sev.cape[k] || 0);
        precip += sev.precip[k] || 0;
      }
      out.push({ tor, hail, wind, ltg, cape, precip: +precip.toFixed(1) });
    }
    return out;
  }, [sev]);

  const selIdx = Math.min(Math.max(0, selectedDay - 1), (daily?.length || 1) - 1);
  const sel = daily?.[selIdx];
  const selCat = sel ? catFromProb(sel.tor, sel.hail, sel.wind, sel.ltg) : 'none';
  const selMeta = CAT_META[selCat];

  return (
    <div style={{ paddingBottom: 60 }}>
      <section className="ac-sp-hero">
        <div className="ac-container ac-sp-hero-row">
          <div>
            <div className="ac-eyebrow" style={{ marginBottom: 4 }}>● Spot forecast · live NWP fields</div>
            <h1 className="ac-sp-city">{label}</h1>
            <div className="ac-sp-coords">
              {Math.abs(lat).toFixed(3)}°{lat >= 0 ? 'N' : 'S'}, {Math.abs(lon).toFixed(3)}°{lon >= 0 ? 'E' : 'W'}
              {' · 40 km SPC neighbourhood radius'}
            </div>
          </div>

          <div className="ac-spot-wrap" style={{ marginTop: 0 }}>
            <form className="ac-spot-bar" onSubmit={handleSubmit}>
              <span style={{ color: 'var(--faint)' }}>⌕</span>
              <input type="text" value={query} onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Search city or enter lat, lon" aria-label="Search location" />
              <button type="button" className="ac-icon-btn" onClick={geolocate} title="Use my location">⌖</button>
            </form>
            {suggestions.length > 0 && (
              <ul className="ac-suggestions">
                {suggestions.map((s, i) => (
                  <li key={i}>
                    <button type="button" onClick={() => { moveLocation(parseFloat(s.lat), parseFloat(s.lon), s.display_name.split(',').slice(0, 2).join(', ')); setQuery(s.display_name); setSuggestions([]); }}>
                      {s.display_name}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="ac-container" style={{ marginTop: 14, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {PRESET_CITIES.map((c) => (
            <button key={c.name} className="ac-chip" style={{ cursor: 'pointer' }} onClick={() => moveLocation(c.lat, c.lon, c.name)}>{c.name}</button>
          ))}
        </div>

        <div className="ac-container ac-sp-meta-strip">
          <span>Run {run.split('/').pop()}</span><span>·</span>
          <span>{loading ? 'Loading live fields…' : sev ? `${sev.times.length} × 3h steps` : 'Unavailable'}</span>
          {liveWx && (<><span>·</span><span>Now: {liveWx.temp}°C · RH {liveWx.rh}% · Wind {liveWx.wind} km/h (gust {liveWx.gust}) · Rain {liveWx.precip} mm</span></>)}
        </div>
      </section>

      <div className="ac-container">
        <div style={{ marginTop: 22 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--faint)', marginBottom: 6 }}>
            <span className="mono">CLICK ANYWHERE ON THE MAP TO MOVE SPOT FORECAST</span>
            <span className="mono">Dashed ring = 40 km SPC probability radius</span>
          </div>
          <LeafletMap
            center={[lat, lon]} zoom={6} height={260}
            basemap={theme === 'dark' ? 'dark' : 'light'}
            flyTo={{ lat, lon, zoom: 7, seq: flySeq }}
            onMapClick={(la, lo) => moveLocation(la, lo)}
            markers={[{
              id: 'spot', lat, lon, radius: 7, color: '#fff',
              fillColor: selMeta.color === '#4d4b44' ? '#6fd59a' : selMeta.color,
              fillOpacity: 1, weight: 2,
              popupHtml: `<b>${label}</b><br/>Day ${selectedDay}: ${selMeta.code} (${selMeta.name})`,
            }]}
            geoCircles={[{
              lat, lon, radiusMeters: 40000,
              color: selMeta.color === '#4d4b44' ? '#6fd59a' : selMeta.color,
              fillOpacity: 0.12, dashArray: '5 5',
            }]}
          />
        </div>

        {err && (
          <div className="ac-sp-card" style={{ marginTop: 24, textAlign: 'center' }}>
            <p style={{ margin: 0 }}>Forecast unavailable for this point ({err}).</p>
            <p style={{ color: 'var(--muted)', fontSize: 13, marginTop: 6 }}>Try another location or one of the preset cities.</p>
          </div>
        )}

        {daily && (
          <>
            <div className="ac-sp-today-grid">
              <div className="ac-sp-card">
                <div className="ac-sp-card-h">
                  <span>{selectedDay === 1 ? 'Today' : `Day ${selectedDay}`}</span>
                  <span>{formatWeekday(dayDate(run, selectedDay))} {formatShortDate(dayDate(run, selectedDay))}</span>
                </div>
                <div className="ac-sp-cat-chip">
                  <span className="ac-sp-cat-tag" style={{ background: selMeta.color, color: selCat === 'tstm' || selCat === 'mdt' || selCat === 'high' || selCat === 'none' ? '#fff' : '#111' }}>
                    {selMeta.code}
                  </span>
                  <span className="ac-sp-cat-name">{selMeta.name}</span>
                </div>
                <p style={{ color: 'var(--muted)', fontSize: 14, marginTop: 12, marginBottom: 0 }}>{selMeta.desc}</p>
                <p className="mono" style={{ fontSize: 12, color: 'var(--accent)', marginTop: 10, marginBottom: 0 }}>
                  CAPE {sel?.cape ?? 0} J/kg · 7-day precip {sel?.precip ?? 0} mm
                </p>
              </div>

              <div className="ac-sp-card">
                <div className="ac-sp-card-h"><span>Peak, 24-hour window</span><span>Day {selectedDay}</span></div>
                <div className="ac-haz-breakdown">
                  {[
                    { label: 'Tornado', p: sel?.tor ?? 0, color: 'var(--haz-tor)' },
                    { label: 'Hail', p: sel?.hail ?? 0, color: 'var(--haz-hail)' },
                    { label: 'Wind', p: sel?.wind ?? 0, color: 'var(--haz-wind)' },
                    { label: 'Lightning', p: sel?.ltg ?? 0, color: 'var(--haz-ltg)' },
                  ].map((r) => (
                    <div key={r.label} className="ac-hb-row">
                      <div className="top"><span>{r.label}</span><b className="mono">{formatPct(r.p)}</b></div>
                      <div className="ac-hb-track"><div className="ac-hb-fill" style={{ width: `${Math.min(100, r.p * 100)}%`, background: r.color }} /></div>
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
              <div className="ac-sp-daily-band" style={{ gridTemplateColumns: 'repeat(7, minmax(0, 1fr))' }}>
                {daily.map((d, i) => {
                  const c = catFromProb(d.tor, d.hail, d.wind, d.ltg);
                  const m = CAT_META[c];
                  const dt = dayDate(run, i + 1);
                  return (
                    <button key={i} className={`ac-sp-day-cell ${selectedDay === i + 1 ? 'active' : ''}`} onClick={() => setSelectedDay(i + 1)}>
                      <div className="mono" style={{ fontSize: 10.5, color: 'var(--faint)' }}>D{String(i + 1).padStart(2, '0')}</div>
                      <div style={{ fontSize: 11.5, margin: '2px 0 6px' }}>{formatShortDate(dt)}</div>
                      <span className="ac-cat-pill" style={{ background: m.color, color: c === 'tstm' || c === 'mdt' || c === 'high' || c === 'none' ? '#fff' : '#111' }}>{m.code}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={{ marginTop: 36 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: 8 }}>
                <h2 style={{ fontSize: 22, margin: 0 }}>Probability timeline</h2>
                <span className="mono" style={{ fontSize: 12, color: 'var(--accent)' }}>
                  {hoverIdx !== null && sev && sev.times[hoverIdx] ? `${sev.times[hoverIdx].replace('T', ' ')} UTC (synced across hazards)` : 'Hover any chart to inspect the exact UTC window'}
                </span>
              </div>
              <div className="ac-sp-charts">
                {([
                  { id: 'tor', label: 'Tornado', color: '#dc5250' },
                  { id: 'hail', label: 'Hail', color: '#e5c65c' },
                  { id: 'wind', label: 'Wind', color: '#e89953' },
                  { id: 'ltg', label: 'Lightning', color: '#6fd59a' },
                ] as const).map((hz) => {
                  const vals = sev ? sev[hz.id] : [];
                  const maxVal = Math.max(0.05, ...vals);
                  const peak = Math.max(0, ...vals);
                  const hv = hoverIdx !== null ? vals[hoverIdx] : null;
                  return (
                    <div key={hz.id} className="ac-sp-chart-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                        <strong style={{ fontSize: 14 }}>{hz.label}</strong>
                        <span className="mono" style={{ fontSize: 12, color: hz.color }}>
                          {hv !== null && hoverIdx !== null ? `${sev?.times[hoverIdx]?.slice(5, 16)}: ${formatPct(hv)}` : `Peak ${formatPct(peak)}`}
                        </span>
                      </div>
                      <svg viewBox="0 0 320 96" style={{ width: '100%', height: 104, display: 'block', cursor: 'crosshair' }}
                        onMouseLeave={() => setHoverIdx(null)}
                        onMouseMove={(e) => {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const x = ((e.clientX - rect.left) / rect.width) * 320;
                          const idx = Math.max(0, Math.min(vals.length - 1, Math.floor((x / 320) * vals.length)));
                          setHoverIdx(idx);
                        }}>
                        <line x1="0" y1="82" x2="320" y2="82" stroke="currentColor" strokeOpacity="0.2" />
                        <line x1="0" y1="44" x2="320" y2="44" stroke="currentColor" strokeOpacity="0.09" strokeDasharray="3 3" />
                        {vals.map((v, i) => {
                          const w = 320 / Math.max(1, vals.length);
                          const h = Math.max(1, (v / maxVal) * 72);
                          const active = hoverIdx === i;
                          return <rect key={i} x={i * w + 0.4} y={82 - h} width={Math.max(1.2, w - 0.8)} height={h}
                            fill={active ? '#ffffff' : hz.color} fillOpacity={active ? 1 : v > 0.002 ? 0.88 : 0.16} rx={0.8} />;
                        })}
                        {hoverIdx !== null && (
                          <line x1={(hoverIdx + 0.5) * (320 / Math.max(1, vals.length))} y1="4" x2={(hoverIdx + 0.5) * (320 / Math.max(1, vals.length))} y2="82" stroke="#fff" strokeOpacity="0.4" strokeDasharray="2 2" />
                        )}
                        <text x="2" y="11" fontSize="8" fill="currentColor" fillOpacity="0.5" fontFamily="JetBrains Mono">{(maxVal * 100).toFixed(0)}%</text>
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
