import { afterCommit } from '@/lib/afterCommit';
import React, { useEffect, useState } from 'react';
import { LeafletMap } from '../common/LeafletMap';
import { geocodeSearch } from '../../data/geo';

const CAPITALS: Array<{ flag: string; city: string; country: string; code: string; lat: number; lon: number }> = [
  { flag: '🇫🇷', city: 'Paris', country: 'France', code: 'FR', lat: 48.8566, lon: 2.3522 },
  { flag: '🇬🇧', city: 'London', country: 'United Kingdom', code: 'GB', lat: 51.5074, lon: -0.1278 },
  { flag: '🇩🇪', city: 'Berlin', country: 'Germany', code: 'DE', lat: 52.5200, lon: 13.4050 },
  { flag: '🇪🇸', city: 'Madrid', country: 'Spain', code: 'ES', lat: 40.4168, lon: -3.7038 },
  { flag: '🇨🇳', city: 'Beijing', country: 'China', code: 'CN', lat: 39.9042, lon: 116.4074 },
  { flag: '🇯🇵', city: 'Tokyo', country: 'Japan', code: 'JP', lat: 35.6762, lon: 139.6503 },
  { flag: '🇺🇸', city: 'Washington D.C.', country: 'USA', code: 'US', lat: 38.9072, lon: -77.0369 },
  { flag: '🇮🇹', city: 'Rome', country: 'Italy', code: 'IT', lat: 41.9028, lon: 12.4964 },
  { flag: '🇧🇷', city: 'Brasília', country: 'Brazil', code: 'BR', lat: -15.7975, lon: -47.8919 },
  { flag: '🇦🇷', city: 'Buenos Aires', country: 'Argentina', code: 'AR', lat: -34.6037, lon: -58.3816 },
  { flag: '🇦🇺', city: 'Canberra', country: 'Australia', code: 'AU', lat: -35.2809, lon: 149.1300 },
  { flag: '🇳🇿', city: 'Wellington', country: 'New Zealand', code: 'NZ', lat: -41.2865, lon: 174.7762 },
  { flag: '🇮🇳', city: 'New Delhi', country: 'India', code: 'IN', lat: 28.6139, lon: 77.2090 },
  { flag: '🇮🇩', city: 'Jakarta', country: 'Indonesia', code: 'ID', lat: -6.2088, lon: 106.8456 },
  { flag: '🇵🇭', city: 'Manila', country: 'Philippines', code: 'PH', lat: 14.5995, lon: 120.9842 },
  { flag: '🇲🇽', city: 'Mexico City', country: 'Mexico', code: 'MX', lat: 19.4326, lon: -99.1332 },
  { flag: '🇹🇷', city: 'Ankara', country: 'Türkiye', code: 'TR', lat: 39.9334, lon: 32.8597 },
  { flag: '🇨🇱', city: 'Santiago', country: 'Chile', code: 'CL', lat: -33.4489, lon: -70.6693 },
  { flag: '🇵🇪', city: 'Lima', country: 'Peru', code: 'PE', lat: -12.0464, lon: -77.0428 },
  { flag: '🇨🇦', city: 'Ottawa', country: 'Canada', code: 'CA', lat: 45.4215, lon: -75.6972 },
  { flag: '🇰🇷', city: 'Seoul', country: 'South Korea', code: 'KR', lat: 37.5665, lon: 126.9780 },
  { flag: '🇹🇭', city: 'Bangkok', country: 'Thailand', code: 'TH', lat: 13.7563, lon: 100.5018 },
  { flag: '🇻🇳', city: 'Hanoi', country: 'Vietnam', code: 'VN', lat: 21.0278, lon: 105.8342 },
  { flag: '🇿🇦', city: 'Pretoria', country: 'South Africa', code: 'ZA', lat: -25.7479, lon: 28.2293 },
  { flag: '🇪🇬', city: 'Cairo', country: 'Egypt', code: 'EG', lat: 30.0444, lon: 31.2357 },
  { flag: '🇬🇷', city: 'Athens', country: 'Greece', code: 'GR', lat: 37.9838, lon: 23.7275 },
  { flag: '🇵🇹', city: 'Lisbon', country: 'Portugal', code: 'PT', lat: 38.7223, lon: -9.1393 },
  { flag: '🇳🇱', city: 'Amsterdam', country: 'Netherlands', code: 'NL', lat: 52.3676, lon: 4.9041 },
  { flag: '🇨🇭', city: 'Bern', country: 'Switzerland', code: 'CH', lat: 46.9480, lon: 7.4474 },
  { flag: '🇳🇵', city: 'Kathmandu', country: 'Nepal', code: 'NP', lat: 27.7172, lon: 85.3240 },
  { flag: '🇮🇸', city: 'Reykjavik', country: 'Iceland', code: 'IS', lat: 64.1466, lon: -21.9426 },
  { flag: '🇨🇴', city: 'Bogotá', country: 'Colombia', code: 'CO', lat: 4.7110, lon: -74.0721 },
];

export const PanditaGlobalReports: React.FC<{ initialCity?: string }> = ({ initialCity }) => {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(CAPITALS.find((c) => c.city.toLowerCase() === (initialCity || '').toLowerCase()) || CAPITALS[1]);
  const [detail, setDetail] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  const loadCity = async (c: typeof CAPITALS[0]) => {
    setBusy(true); setDetail(null);
    const start = new Date(Date.now() - 3650 * 86400000).toISOString().slice(0, 10);
    const [eqR, elR, wxR, flR, frR, deR] = await Promise.allSettled([
      fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${c.lat}&longitude=${c.lon}&maxradiuskm=300&minmagnitude=4.0&starttime=${start}&limit=150&orderby=magnitude`).then((r) => r.json()),
      fetch(`https://api.open-meteo.com/v1/elevation?latitude=${c.lat}&longitude=${c.lon}`).then((r) => r.json()),
      fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c.lat}&longitude=${c.lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,precipitation&daily=precipitation_sum&forecast_days=7`).then((r) => r.json()),
      fetch(`https://flood-api.open-meteo.com/v1/flood?latitude=${c.lat}&longitude=${c.lon}&daily=river_discharge&forecast_days=3`).then((r) => r.json()),
      c.code === 'FR' ? fetch(`https://georisques.gouv.fr/api/v1/gaspar/risques?latlon=${c.lon},${c.lat}&rayon=1000`).then((r) => r.json()) : Promise.resolve(null),
      c.code === 'DE' ? fetch(`https://api.brightsky.dev/current_weather?lat=${c.lat}&lon=${c.lon}`).then((r) => r.json()) : Promise.resolve(null),
    ]);
    const eqs = eqR.status === 'fulfilled' ? (eqR.value?.features || []) : [];
    const elev = elR.status === 'fulfilled' ? Math.round(elR.value?.elevation?.[0] ?? 0) : 0;
    const wx = wxR.status === 'fulfilled' ? wxR.value : null;
    const river = flR.status === 'fulfilled' ? Math.round(flR.value?.daily?.river_discharge?.[0] ?? 0) : 0;
    const frRisks = frR.status === 'fulfilled' && frR.value?.data?.[0]?.risques_detail ? frR.value.data[0].risques_detail : null;
    const deWx = deR.status === 'fulfilled' ? deR.value?.weather : null;
    const maxMag = eqs.reduce((m: number, f: any) => Math.max(m, Number(f.properties?.mag || 0)), 0);
    const eqScore = Math.min(98, Math.round(Math.log10(eqs.length + 1) * 28 + Math.max(0, maxMag - 4) * 14));
    setDetail({ eqs, elev, wx, river, frRisks, deWx, maxMag, eqScore });
    setBusy(false);
  };

  useEffect(() => afterCommit(() => { void loadCity(sel); }), [sel]);

  const searchAny = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!q.trim()) return;
    const r = await geocodeSearch(q.trim(), 1);
    if (r?.length) {
      const parts = r[0].display_name.split(',');
      setSel({ flag: '🌐', city: parts[0], country: parts[parts.length - 1].trim(), code: 'XX', lat: parseFloat(r[0].lat), lon: parseFloat(r[0].lon) });
    }
  };

  const filtered = CAPITALS.filter((c) => `${c.city} ${c.country}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form onSubmit={searchAny} style={{ display: 'flex', gap: 8 }}>
        <input className="pd-pr-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search any of 242 countries / any city on Earth (press Enter for live lookup)…" />
        <button className="pd-btn-primary" type="submit">🔍 Live Lookup</button>
      </form>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, maxHeight: 110, overflowY: 'auto' }}>
        {filtered.map((c) => (
          <button key={c.city} className="pd-nav-btn" style={{ borderColor: sel.city === c.city ? '#00e6e6' : undefined, color: sel.city === c.city ? '#00e6e6' : undefined }} onClick={() => setSel(c)}>
            {c.flag} {c.city}
          </button>
        ))}
      </div>

      <div className="pd-card">
        <h4 style={{ fontSize: 18, marginBottom: 10 }}>{sel.flag} {sel.city}, {sel.country} — Live Risk Report {busy ? '⏳' : ''}</h4>
        {detail && (
          <>
            <div className="pd-mini-stats">
              <div className="pd-mini-stat cn"><div className="n">{detail.eqScore}/100</div><div className="l">Seismic Score</div></div>
              <div className="pd-mini-stat cyan"><div className="n">{detail.eqs.length}</div><div className="l">M4+ (10y, 300km)</div></div>
              <div className="pd-mini-stat"><div className="n">{detail.elev} m</div><div className="l">Elevation</div></div>
              <div className="pd-mini-stat cyan"><div className="n">{detail.wx?.current?.temperature_2m ?? '—'}°C</div><div className="l">Live Temp</div></div>
              <div className="pd-mini-stat"><div className="n">{detail.river.toLocaleString()}</div><div className="l">River m³/s</div></div>
            </div>

            <LeafletMap
              center={[sel.lat, sel.lon]}
              zoom={7}
              height={260}
              basemap="dark"
              flyTo={{ lat: sel.lat, lon: sel.lon, zoom: 7, seq: sel.lat + sel.lon }}
              markers={[
                ...detail.eqs.slice(0, 40).map((f: any) => ({
                  id: f.id, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
                  radius: Math.max(3, (Number(f.properties.mag) - 3) * 3), color: '#ff0066', fillOpacity: 0.6,
                  popupHtml: `<b>M${Number(f.properties.mag).toFixed(1)}</b> ${f.properties.place}`,
                })),
                { id: 'cap', lat: sel.lat, lon: sel.lon, radius: 8, color: '#fff', fillColor: '#00e6e6', fillOpacity: 1, weight: 2, popupHtml: `<b>${sel.city}</b>` },
              ]}
            />

            {detail.frRisks && (
              <div style={{ marginTop: 12, padding: 12, borderRadius: 8, background: 'rgba(0,230,230,0.06)', border: '1px solid rgba(0,230,230,0.28)' }}>
                <strong style={{ color: '#00e6e6' }}>🇫🇷 Official Géorisques (BRGM) GASPAR Risks (Live):</strong>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
                  {detail.frRisks.map((rk: any, i: number) => (
                    <span key={i} className="pd-nav-btn" style={{ fontSize: 11 }}>{rk.libelle_risque_long}</span>
                  ))}
                </div>
              </div>
            )}

            {detail.deWx && (
              <div style={{ marginTop: 12, padding: 12, borderRadius: 8, background: 'rgba(255,170,0,0.08)', border: '1px solid rgba(255,170,0,0.3)', fontSize: 12.5 }}>
                <strong style={{ color: '#ffaa00' }}>🇩🇪 Official DWD (Bright Sky) Live Station:</strong>{' '}
                {detail.deWx.temperature}°C · Pressure {detail.deWx.pressure_msl} hPa · Wind {detail.deWx.wind_speed} km/h · Cloud {detail.deWx.cloud_cover}% · Condition: {detail.deWx.condition || '—'}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
