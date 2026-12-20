
import { afterCommit } from '@/lib/afterCommit';
import { BusinessText } from '@/modules/operations/BusinessText';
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
  pickRegionForCoords,
  type SpotJson,
} from '../../data/anvilcast';

interface Props {
  run: string;
  initialLat: number;
  initialLon: number;
  initialLabel: string;
}

interface Suggestion {
  display_name: string;
  lat: string;
  lon: string;
}

const PRESET_CITIES = [
  { name: 'Oklahoma City, USA', lat: 35.47, lon: -97.52 },
  { name: 'Miami, USA', lat: 25.79, lon: -80.22 },
  { name: 'Tokyo, Japan', lat: 35.68, lon: 139.69 },
  { name: 'Buenos Aires, Argentina', lat: -34.60, lon: -58.38 },
  { name: 'Milan, Italy', lat: 45.46, lon: 9.19 },
  { name: 'Sydney, Australia', lat: -33.87, lon: 151.21 },
];

export const AnvilcastSpot: React.FC<Props> = ({ run, initialLat, initialLon, initialLabel }) => {
  const [lat, setLat] = useState(initialLat);
  const [lon, setLon] = useState(initialLon);
  const [label, setLabel] = useState(initialLabel);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [spotData, setSpotData] = useState<SpotJson | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedDay, setSelectedDay] = useState(1);
  const timerRef = useRef<number | null>(null);

  useEffect(() => afterCommit(() => {
    setLat(initialLat);
    setLon(initialLon);
    setLabel(initialLabel);
  }), [initialLat, initialLon, initialLabel]);

  const region = useMemo(() => pickRegionForCoords(lat, lon), [lat, lon]);

  useEffect(() => afterCommit(() => {
    let active = true;
    setLoading(true);
    fetchSpot(run, region.id).then(async (d) => {
      if (!active) return;
      if (d) {
        setSpotData(d);
        setLoading(false);
      } else {
        // fallback to global if regional spot isn't published
        const g = await fetchSpot(run, 'global');
        if (!active) return;
        setSpotData(g);
        setLoading(false);
      }
    });
    return () => { active = false; };
  }), [run, region.id]);

  const onSearchChange = (v: string) => {
    setQuery(v);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (v.trim().length < 3) { setSuggestions([]); return; }
    timerRef.current = window.setTimeout(async () => {
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=6&q=${encodeURIComponent(v.trim())}`);
        const data = (await r.json()) as Suggestion[];
        setSuggestions(data || []);
      } catch {
        setSuggestions([]);
      }
    }, 400);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const m = query.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)$/);
    if (m) {
      const la = parseFloat(m[1]);
      const lo = parseFloat(m[2]);
      if (la >= -90 && la <= 90 && lo >= -180 && lo <= 180) {
        setLat(la);
        setLon(lo);
        setLabel(`${la.toFixed(2)}°, ${lo.toFixed(2)}°`);
        setSuggestions([]);
      }
    } else if (suggestions.length) {
      const s = suggestions[0];
      setLat(parseFloat(s.lat));
      setLon(parseFloat(s.lon));
      setLabel(s.display_name.split(',').slice(0, 2).join(', '));
      setSuggestions([]);
    }
  };

  const geolocate = () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition((pos) => {
      setLat(pos.coords.latitude);
      setLon(pos.coords.longitude);
      setLabel('My Location');
    });
  };

  const extracted = useMemo(() => {
    if (!spotData || !spotData.lat?.length || !spotData.lon?.length) return null;
    let bi = 0, bj = 0, bdLat = Infinity, bdLon = Infinity;
    spotData.lat.forEach((v, i) => { const d = Math.abs(v - lat); if (d < bdLat) { bdLat = d; bi = i; } });
    spotData.lon.forEach((v, j) => { const d = Math.abs(v - lon); if (d < bdLon) { bdLon = d; bj = j; } });
    const nLon = spotData.lon.length;
    const nDays = spotData.days?.length || MAX_DAYS;
    const nSteps = spotData.steps?.length || 0;
    const scale = spotData.scale || 0.001;
    const cell = bi * nLon + bj;

    const daily: Record<string, number[]> = { tornado: [], hail: [], wind: [], lightning: [] };
    const series: Record<string, number[]> = { tornado: [], hail: [], wind: [], lightning: [] };

    (['tornado', 'hail', 'wind', 'lightning'] as const).forEach((hz) => {
      const dArr = spotData.daily?.[hz];
      if (dArr) {
        for (let d = 0; d < nDays; d++) {
          daily[hz].push((dArr[cell * nDays + d] || 0) * scale);
        }
      }
      const sArr = spotData[hz];
      if (sArr && nSteps > 0) {
        // downsample to ~56 bars for crisp SVG
        const stride = Math.max(1, Math.floor(nSteps / 56));
        for (let s = 0; s < nSteps; s += stride) {
          let mx = 0;
          for (let k = s; k < Math.min(nSteps, s + stride); k++) {
            const val = (sArr[cell * nSteps + k] || 0) * scale;
            if (val > mx) mx = val;
          }
          series[hz].push(mx);
        }
      }
    });

    return {
      gridLat: spotData.lat[bi],
      gridLon: spotData.lon[bj],
      daily,
      series,
      nSteps,
    };
  }, [spotData, lat, lon]);

  const selIdx = selectedDay - 1;
  const selTor = extracted?.daily.tornado[selIdx] ?? 0;
  const selHail = extracted?.daily.hail[selIdx] ?? 0;
  const selWind = extracted?.daily.wind[selIdx] ?? 0;
  const selLtg = extracted?.daily.lightning[selIdx] ?? 0;
  const selCat = catFromProb(selTor, selHail, selWind, selLtg);
  const selMeta = CAT_META[selCat];

  return (
    <div style={{ paddingBottom: 60 }}>
      <section className="ac-sp-hero">
        <div className="ac-container ac-sp-hero-row">
          <div>
            <div className="ac-eyebrow" style={{ marginBottom: 4 }}><BusinessText text="● Spot forecast" /></div>
            <h1 className="ac-sp-city">{label}</h1>
            <div className="ac-sp-coords">
              {Math.abs(lat).toFixed(3)}°<BusinessText text={lat >= 0 ? 'N' : 'S'} />, {Math.abs(lon).toFixed(3)}°<BusinessText text={lon >= 0 ? 'E' : 'W'} />
              {extracted && ` · nearest grid ${extracted.gridLat.toFixed(1)}°, ${extracted.gridLon.toFixed(1)}°`}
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
                        setLat(parseFloat(s.lat));
                        setLon(parseFloat(s.lon));
                        setLabel(s.display_name.split(',').slice(0, 2).join(', '));
                        setQuery(s.display_name);
                        setSuggestions([]);
                      }}
                    >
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
            <button
              key={c.name}
              className="ac-chip"
              style={{ cursor: 'pointer' }}
              onClick={() => { setLat(c.lat); setLon(c.lon); setLabel(c.name); setSelectedDay(1); }}
            >
              {c.name}
            </button>
          ))}
        </div>

        <div className="ac-container ac-sp-meta-strip">
          <span><BusinessText text="Run" />{formatRunLabel(run)}</span>
          <span>·</span>
          <span><BusinessText text="Region:" />{region.name} ({region.id.toUpperCase()})</span>
          <span>·</span>
          <span>{loading ? 'Loading live spot grid…' : spotData ? 'Live calibrated ensemble grid' : 'Spot grid unavailable for this run'}</span>
        </div>
      </section>

      <div className="ac-container">
        {!loading && !extracted && (
          <div className="ac-sp-card" style={{ marginTop: 28, textAlign: 'center' }}>
            <p style={{ margin: 0 }}><BusinessText text="Spot forecast data is not yet available for this region/run." /></p>
            <p style={{ color: 'var(--muted)', fontSize: 13.5, marginTop: 6 }}>
              Try one of the preset cities (e.g. Oklahoma City, Tokyo, Milan) or check back after the next pipeline cycle.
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
              </div>

              <div className="ac-sp-card">
                <div className="ac-sp-card-h">
                  <span><BusinessText text="Peak, 24-hour window" /></span>
                  <span><BusinessText text="Day" />{selectedDay}</span>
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
                <h2 style={{ fontSize: 22, margin: 0 }}><BusinessText text="14-day outlook" /></h2>
                <span className="mono" style={{ fontSize: 12, color: 'var(--faint)' }}><BusinessText text="Daily peak categorical (click a day)" /></span>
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
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <h2 style={{ fontSize: 22, margin: 0 }}><BusinessText text="Probability timeline" /></h2>
                <span className="mono" style={{ fontSize: 12, color: 'var(--faint)' }}><BusinessText text="Sub-daily windows, per hazard (14 days)" /></span>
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
                  return (
                    <div key={hz.id} className="ac-sp-chart-card">
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                        <strong style={{ fontSize: 14 }}>{hz.label}</strong>
                        <span className="mono" style={{ fontSize: 12, color: hz.color }}><BusinessText text="Peak" />{formatPct(peak)}</span>
                      </div>
                      <svg viewBox="0 0 280 90" style={{ width: '100%', height: 96, display: 'block' }}>
                        <line x1="0" y1="80" x2="280" y2="80" stroke="currentColor" strokeOpacity="0.18" />
                        <line x1="0" y1="42" x2="280" y2="42" stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 3" />
                        {vals.map((v, i) => {
                          const w = 280 / Math.max(1, vals.length);
                          const h = Math.max(1, (v / maxVal) * 72);
                          return (
                            <rect
                              key={i}
                              x={i * w + 0.5}
                              y={80 - h}
                              width={Math.max(1.2, w - 1)}
                              height={h}
                              fill={hz.color}
                              fillOpacity={v > 0.002 ? 0.88 : 0.16}
                              rx={1}
                            />
                          );
                        })}
                        <text x="2" y="12" fontSize="8" fill="currentColor" fillOpacity="0.45" fontFamily="JetBrains Mono">
                          {(maxVal * 100).toFixed(0)}%
                        </text>
                        <text x="2" y="88" fontSize="8" fill="currentColor" fillOpacity="0.45" fontFamily="JetBrains Mono"><BusinessText text="D1" /></text>
                        <text x="132" y="88" fontSize="8" fill="currentColor" fillOpacity="0.45" fontFamily="JetBrains Mono"><BusinessText text="D7" /></text>
                        <text x="260" y="88" fontSize="8" fill="currentColor" fillOpacity="0.45" fontFamily="JetBrains Mono"><BusinessText text="D14" /></text>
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
