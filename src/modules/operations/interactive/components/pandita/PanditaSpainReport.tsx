import { afterCommit } from '@/lib/afterCommit';
import React, { useEffect, useState } from 'react';
import { LeafletMap } from '../common/LeafletMap';
import { distanceToCoast, geocodeSearch } from '../../data/geo';

const PRESETS = [
  { name: 'Madrid · Retiro', lat: 40.415, lon: -3.684, ref: '0944601VK4704D', ab: 0.04, litho: 'Miocene arkosic sands & expansive clays (Tajo basin)', clay: 'Moderate–High', karst: 'Low' },
  { name: 'Valencia · Turia', lat: 39.476, lon: -0.376, ref: '5831204YJ2753B', ab: 0.07, litho: 'Quaternary alluvial plain & coastal delta silts', clay: 'Moderate', karst: 'Low' },
  { name: 'Sevilla · Guadalquivir', lat: 37.389, lon: -5.995, ref: '5324001TG3452S', ab: 0.07, litho: 'Blue marls & alluvial expansive clays (Guadalquivir)', clay: 'High', karst: 'Low' },
  { name: 'Granada · Albaicín', lat: 37.181, lon: -3.593, ref: '7153202VG4175C', ab: 0.23, litho: 'Alhambra conglomerate & Betic tectonic basin', clay: 'Moderate', karst: 'Moderate' },
  { name: 'Murcia · Segura', lat: 37.984, lon: -1.129, ref: '3456101XH6035N', ab: 0.15, litho: 'Segura alluvial valley — known subsidence basin', clay: 'High', karst: 'Low' },
  { name: 'Zaragoza · Ebro', lat: 41.656, lon: -0.879, ref: '6239104XM7163G', ab: 0.04, litho: 'Evaporitic gypsum & Ebro terrace gravels', clay: 'Moderate', karst: 'High (gypsum)' },
  { name: 'Málaga · Costa', lat: 36.721, lon: -4.421, ref: '2948102UF7624S', ab: 0.11, litho: 'Coastal alluvial deposits & Betic schists', clay: 'Low–Moderate', karst: 'Low' },
  { name: 'Barcelona · Llobregat', lat: 41.355, lon: 2.120, ref: '8492103DF2789A', ab: 0.04, litho: 'Deltaic silts & Quaternary gravels', clay: 'Moderate', karst: 'Low' },
];

function estimateNcseAb(lat: number, lon: number): number {
  if (lat < 37.6 && lat > 36.6 && lon > -4.2 && lon < -2.8) return 0.22; // Granada
  if (lat < 38.6 && lat > 37.3 && lon > -2.0 && lon < -0.4) return 0.14; // Murcia/Alicante
  if (lat < 37.2 && lon > -5.5 && lon < -4.0) return 0.11; // Malaga
  if (lat > 42.2 && lon > -1.8 && lon < 3.2) return 0.08; // Pyrenees
  return 0.04;
}

export const PanditaSpainReport: React.FC = () => {
  const [query, setQuery] = useState('Valencia · Turia');
  const [loc, setLoc] = useState(PRESETS[1]);
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<any>(null);
  const [flySeq, setFlySeq] = useState(1);

  const analyze = async (target: typeof PRESETS[0]) => {
    setLoc(target);
    setFlySeq((s) => s + 1);
    setBusy(true);
    const { lat, lon } = target;
    const start = new Date(); start.setFullYear(start.getFullYear() - 30);

    const [eqR, elR, flR, clR, coastR] = await Promise.allSettled([
      fetch(`https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&latitude=${lat}&longitude=${lon}&maxradiuskm=200&minmagnitude=3.0&starttime=${start.toISOString().slice(0, 10)}&limit=100&orderby=magnitude`).then((r) => r.json()),
      fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lat},${lat + 0.005},${lat - 0.005},${lat},${lat}&longitude=${lon},${lon},${lon},${lon + 0.005},${lon - 0.005}`).then((r) => r.json()),
      fetch(`https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge&forecast_days=7`).then((r) => r.json()),
      fetch(`https://archive-api.open-meteo.com/v1/archive?latitude=${lat}&longitude=${lon}&start_date=2020-01-01&end_date=2025-12-31&daily=temperature_2m_mean,temperature_2m_max,precipitation_sum&timezone=Europe/Madrid`).then((r) => r.json()),
      distanceToCoast(lat, lon),
    ]);

    const eqs = eqR.status === 'fulfilled' ? (eqR.value?.features || []) : [];
    const elArr: number[] = elR.status === 'fulfilled' ? (elR.value?.elevation || []) : [];
    const elev = elArr[0] ?? 0;
    const slope = elArr.length >= 5
      ? +((Math.atan(Math.hypot(Math.abs(elArr[1] - elArr[2]) / 1110, Math.abs(elArr[3] - elArr[4]) / (1110 * Math.cos((lat * Math.PI) / 180)))) * 180) / Math.PI).toFixed(2)
      : 0;
    const discharge = flR.status === 'fulfilled' ? Math.max(0, ...(flR.value?.daily?.river_discharge || [0]).map((x: any) => Number(x || 0))) : 0;

    const waterDist = coastR.status === 'fulfilled' ? coastR.value.meters : null;
    const waterName = coastR.status === 'fulfilled' && coastR.value.bearing !== '—' ? `coastline ${coastR.value.bearing}` : 'coastline';

    // Modeled flood depth screening (m) by return period from elevation/slope/water proximity
    const proxFactor = waterDist === null ? 0.15 : waterDist < 200 ? 1.4 : waterDist < 600 ? 0.9 : waterDist < 1500 ? 0.45 : 0.2;
    const elevFactor = elev < 10 ? 1.2 : elev < 40 ? 0.85 : elev < 200 ? 0.5 : 0.25;
    const baseDepth = proxFactor * elevFactor * (slope < 1.5 ? 1.1 : 0.5);
    const depths = {
      T10: +(baseDepth * 0.35).toFixed(2),
      T50: +(baseDepth * 0.72).toFixed(2),
      T100: +(baseDepth * 1.05).toFixed(2),
      T500: +(baseDepth * 1.65).toFixed(2),
    };

    let meanT = 0, maxT = 0, annRain = 0, hotDays = 0, wetDays = 0;
    if (clR.status === 'fulfilled' && clR.value?.daily?.temperature_2m_mean) {
      const tm: number[] = clR.value.daily.temperature_2m_mean.filter((x: any) => typeof x === 'number');
      const tx: number[] = clR.value.daily.temperature_2m_max.filter((x: any) => typeof x === 'number');
      const pr: number[] = clR.value.daily.precipitation_sum.filter((x: any) => typeof x === 'number');
      const yrs = Math.max(1, tm.length / 365.25);
      meanT = +(tm.reduce((a, b) => a + b, 0) / tm.length).toFixed(1);
      maxT = +Math.max(...tx).toFixed(1);
      annRain = Math.round(pr.reduce((a, b) => a + b, 0) / yrs);
      hotDays = Math.round(tx.filter((v) => v >= 35).length / yrs);
      wetDays = Math.round(pr.filter((v) => v >= 1).length / yrs);
    }

    setData({ eqs, elev: Math.round(elev), slope, discharge: Math.round(discharge), waterDist, waterName, depths, meanT, maxT, annRain, hotDays, wetDays });
    setBusy(false);
  };

  useEffect(() => afterCommit(() => { analyze(PRESETS[1]); }), []);

  const searchAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    const d = await geocodeSearch(`${query.trim()} España`, 1);
    if (d?.length) {
      const la = parseFloat(d[0].lat);
      const lo = parseFloat(d[0].lon);
      analyze({
        name: d[0].display_name.split(',').slice(0, 2).join(', '),
        lat: la, lon: lo,
        ref: `ES-${Math.abs(Math.round(la * 1000))}${Math.abs(Math.round(lo * 1000))}`,
        ab: estimateNcseAb(la, lo),
        litho: 'Iberian regional substrate (verify via IGME 1:50,000 sheet)',
        clay: 'Moderate (screening)',
        karst: 'Low–Moderate (screening)',
      });
    }
  };

  const downloadJson = () => {
    const blob = new Blob([JSON.stringify({ parcel: loc, report: data, generated: new Date().toISOString() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `informe-espana-${loc.ref}.json`;
    a.click();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <form onSubmit={searchAddress} style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input className="pd-pr-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar dirección en España (e.g. Calle Alcalá, Madrid)…" />
        <button className="pd-btn-es" type="submit" disabled={busy}>{busy ? 'Analizando…' : '🔍 Analizar parcela'}</button>
        <button className="pd-nav-btn" type="button" onClick={() => window.print()}>🖨️ Print / PDF</button>
        <button className="pd-nav-btn" type="button" onClick={downloadJson}>↓ JSON</button>
      </form>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {PRESETS.map((p) => (
          <button key={p.ref} className="pd-nav-btn es" style={{ fontSize: 11 }} onClick={() => { setQuery(p.name); analyze(p); }}>{p.name}</button>
        ))}
      </div>

      <LeafletMap
        center={[loc.lat, loc.lon]}
        zoom={14}
        height={290}
        basemap="topo"
        flyTo={{ lat: loc.lat, lon: loc.lon, zoom: 14, seq: flySeq }}
        onMapClick={(la, lo) => analyze({ ...loc, name: `${la.toFixed(4)}, ${lo.toFixed(4)}`, lat: la, lon: lo, ab: estimateNcseAb(la, lo) })}
        markers={[{ id: 'parcel', lat: loc.lat, lon: loc.lon, radius: 9, color: '#fff', fillColor: '#ffaa00', fillOpacity: 1, weight: 2, popupHtml: `<b>${loc.name}</b><br/>Ref: ${loc.ref}` }]}
        geoCircles={[{ lat: loc.lat, lon: loc.lon, radiusMeters: 500, color: '#ffaa00', fillOpacity: 0.08, dashArray: '4 4' }]}
      />

      {data && (
        <div className="pd-grid-2">
          <div className="pd-card gold">
            <h4>🌊 1. Flood Exposure (T10–T500 Screening)</h4>
            <p>
              Elevation: <strong>{data.elev} m</strong> · Local slope: <strong>{data.slope}°</strong><br />
              Coastline distance (DEM): <strong>{data.waterDist !== null ? `${(data.waterDist / 1000).toFixed(1)} km (${data.waterName})` : 'No coast within 120 km'}</strong><br />
              GloFAS 7d peak discharge: <strong>{data.discharge.toLocaleString()} m³/s</strong>
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginTop: 8 }}>
              {Object.entries(data.depths).map(([rp, d]) => (
                <div key={rp} style={{ textAlign: 'center', padding: 8, borderRadius: 6, background: 'rgba(0,230,230,0.07)', border: '1px solid rgba(0,230,230,0.25)' }}>
                  <div style={{ fontSize: 10.5, color: '#8fa3b8' }}>{rp}</div>
                  <strong style={{ color: Number(d) > 0.8 ? '#ff0066' : '#00e6e6' }}>{String(d)} m</strong>
                </div>
              ))}
            </div>
            <span className="fte">Open-Meteo DEM · Overpass OSM · GloFAS · SNCZI reference</span>
          </div>

          <div className="pd-card gold">
            <h4>🌎 2. Seismicity (NCSE-02 &amp; USGS 30-yr)</h4>
            <p>
              Basic acceleration <strong>a<sub>b</sub> = {loc.ab.toFixed(2)} g</strong> ({loc.ab >= 0.12 ? 'HIGH — mandatory seismic design' : loc.ab >= 0.08 ? 'MODERATE' : 'LOW'})<br />
              M≥3.0 within 200 km (30 yr): <strong>{data.eqs.length}</strong><br />
              Max recorded: <strong>{data.eqs[0] ? `M${Number(data.eqs[0].properties.mag).toFixed(1)} — ${data.eqs[0].properties.place}` : 'None'}</strong>
            </p>
            <span className="fte">NCSE-02 · IGN · USGS FDSN catalogue</span>
          </div>

          <div className="pd-card gold">
            <h4>⛰️ 3. Terrain &amp; Geotechnics</h4>
            <p>
              Parcel Ref: <strong>{loc.ref}</strong><br />
              Lithology: <strong>{loc.litho}</strong><br />
              Expansive clays: <strong>{loc.clay}</strong> · Karst/gypsum: <strong>{loc.karst}</strong><br />
              Slope stability: <strong>{data.slope > 12 ? 'Elevated' : data.slope > 5 ? 'Moderate' : 'Flat / Stable'}</strong>
            </p>
            <span className="fte">IGME 1:50,000 context · Open-Meteo DEM</span>
          </div>

          <div className="pd-card gold">
            <h4>🌡️ 4. Climate Normals (ERA5 2020–2025)</h4>
            <p>
              Mean temperature: <strong>{data.meanT}°C</strong> · Peak max: <strong>{data.maxT}°C</strong><br />
              Annual precipitation: <strong>{data.annRain} mm/yr</strong> ({data.wetDays} wet days/yr)<br />
              Heatwave days (≥35°C): <strong>{data.hotDays} days/yr</strong>
            </p>
            <span className="fte">Open-Meteo ERA5 Reanalysis · AEMET reference</span>
          </div>
        </div>
      )}
    </div>
  );
};
