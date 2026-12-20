import { afterCommit } from '@/lib/afterCommit';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { LeafletMap, type BasemapId, type MapCircleItem } from '../common/LeafletMap';
import { omFetchJson } from '../../utils/geo';

interface Quake {
  id: string;
  mag: number;
  place: string;
  time: number;
  lat: number;
  lon: number;
  depth: number;
  tsunami: number;
  alert?: string | null;
}

interface EonetEvent {
  id: string;
  title: string;
  category: string;
  date: string;
  lat: number;
  lon: number;
}

type EqFeed = '2.5_day' | '4.5_week' | '4.5_month' | 'significant_month';

const FEED_LABELS: Record<EqFeed, string> = {
  '2.5_day': '24h · M2.5+',
  '4.5_week': '7d · M4.5+',
  '4.5_month': '30d · M4.5+',
  significant_month: '30d · Significant',
};

export const PanditaBrainWidget: React.FC<{ height?: number }> = ({ height = 560 }) => {
  const [basemap, setBasemap] = useState<BasemapId>('dark');
  const [feed, setFeed] = useState<EqFeed>('2.5_day');
  const [minMag, setMinMag] = useState(2.5);
  const [search, setSearch] = useState('');
  const [showEq, setShowEq] = useState(true);
  const [showEonet, setShowEonet] = useState(true);
  const [showGlow, setShowGlow] = useState(true);

  const [quakes, setQuakes] = useState<Quake[]>([]);
  const [events, setEvents] = useState<EonetEvent[]>([]);
  const [kp, setKp] = useState<number>(0);
  const [magHpDelta, setMagHpDelta] = useState<number>(0);
  const [floodIdx, setFloodIdx] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [lastSync, setLastSync] = useState<string>('');
  const [countdown, setCountdown] = useState(300);
  const [flyTo, setFlyTo] = useState<{ lat: number; lon: number; zoom?: number; seq: number } | null>(null);
  const [selected, setSelected] = useState<Quake | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [eqRes, eoRes, kpRes, magRes, flRes] = await Promise.allSettled([
      fetch(`https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/${feed}.geojson`).then((r) => r.json()),
      fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=60').then((r) => r.json()),
      fetch('https://services.swpc.noaa.gov/json/planetary_k_index_1m.json').then((r) => r.json()),
      fetch('https://services.swpc.noaa.gov/json/goes/primary/magnetometers-6-hour.json').then((r) => r.json()),
      // Sample 4 major global river basins (Yangtze, Amazon, Mississippi, Danube) for live hydro index
      omFetchJson('https://flood-api.open-meteo.com/v1/flood?latitude=30.59,-3.10,29.95,48.20&longitude=114.31,-60.02,-90.07,16.37&daily=river_discharge&forecast_days=3'),
    ]);

    if (eqRes.status === 'fulfilled' && eqRes.value?.features) {
      const list: Quake[] = eqRes.value.features.slice(0, 300).map((f: any) => ({
        id: f.id,
        mag: Number(f.properties?.mag ?? 0),
        place: f.properties?.place || 'Unknown region',
        time: f.properties?.time || Date.now(),
        lon: f.geometry?.coordinates?.[0] ?? 0,
        lat: f.geometry?.coordinates?.[1] ?? 0,
        depth: f.geometry?.coordinates?.[2] ?? 0,
        tsunami: f.properties?.tsunami ?? 0,
        alert: f.properties?.alert,
      }));
      setQuakes(list);
      if (list.length) setSelected(list[0]);
    }

    if (eoRes.status === 'fulfilled' && eoRes.value?.events) {
      const evs: EonetEvent[] = [];
      for (const ev of eoRes.value.events) {
        const g = ev.geometry?.[ev.geometry.length - 1];
        if (!g || g.type !== 'Point' || !Array.isArray(g.coordinates)) continue;
        evs.push({
          id: ev.id,
          title: ev.title,
          category: ev.categories?.[0]?.title || 'Event',
          date: g.date?.slice(0, 10) || '',
          lon: g.coordinates[0],
          lat: g.coordinates[1],
        });
      }
      setEvents(evs);
    }

    if (kpRes.status === 'fulfilled' && Array.isArray(kpRes.value) && kpRes.value.length) {
      const last = kpRes.value[kpRes.value.length - 1];
      const v = parseFloat(last.kp_index ?? last.estimated_kp ?? 0);
      if (!Number.isNaN(v)) setKp(v);
    }

    if (magRes.status === 'fulfilled' && Array.isArray(magRes.value) && magRes.value.length > 10) {
      const vals = magRes.value.slice(-60).map((x: any) => Number(x.Hp)).filter((n: number) => !Number.isNaN(n));
      if (vals.length) {
        const mean = vals.reduce((a: number, b: number) => a + b, 0) / vals.length;
        const maxDev = Math.max(...vals.map((v: number) => Math.abs(v - mean)));
        setMagHpDelta(maxDev);
      }
    }

    if (flRes.status === 'fulfilled') {
      const arr = Array.isArray(flRes.value) ? flRes.value : [flRes.value];
      const peaks = arr.map((x: any) => Math.max(0, ...(x?.daily?.river_discharge || [0]).filter((n: any) => typeof n === 'number')));
      const avg = peaks.reduce((a, b) => a + b, 0) / Math.max(1, peaks.length);
      setFloodIdx(Math.min(100, Math.round(Math.log10(avg + 1) * 14)));
    }

    setLastSync(new Date().toUTCString().slice(17, 25) + ' UTC');
    setCountdown(300);
    setLoading(false);
  }, [feed]);

  useEffect(() => afterCommit(() => { loadAll(); }), [loadAll]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) { loadAll(); return 300; }
        return c - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [loadAll]);

  const filteredQuakes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return quakes.filter((x) => x.mag >= minMag && (!q || x.place.toLowerCase().includes(q)));
  }, [quakes, minMag, search]);

  const maxMag = filteredQuakes.reduce((m, q) => Math.max(m, q.mag), 0);
  const m45Count = filteredQuakes.filter((q) => q.mag >= 4.5).length;
  const tsunamiCount = filteredQuakes.filter((q) => q.tsunami > 0).length;
  const volcCount = events.filter((e) => /volc/i.test(e.category)).length;
  const fireCount = events.filter((e) => /fire/i.test(e.category)).length;
  const stormCount = events.filter((e) => /storm|cyclone/i.test(e.category)).length;
  const floodEvCount = events.filter((e) => /flood/i.test(e.category)).length;

  const signals = [
    { name: 'Seismic (USGS)', val: Math.min(100, Math.round(maxMag * 11 + Math.min(25, m45Count))), color: '#00e6e6', note: `M${maxMag.toFixed(1)} peak` },
    { name: 'Volcanic (EONET)', val: Math.min(100, volcCount * 14), color: '#ff0066', note: `${volcCount} active` },
    { name: 'Wildfire (EONET)', val: Math.min(100, fireCount * 4), color: '#ffaa00', note: `${fireCount} open` },
    { name: 'Geomagnetic (Kp)', val: Math.min(100, Math.round((kp / 9) * 100)), color: '#a855f7', note: `Kp ${kp.toFixed(1)}` },
    { name: 'Severe Storms', val: Math.min(100, stormCount * 16), color: '#38bdf8', note: `${stormCount} open` },
    { name: 'Flood / GloFAS', val: Math.min(100, floodIdx + floodEvCount * 10), color: '#22d3ee', note: `${floodEvCount} EONET` },
    { name: 'GOES Magnetometer', val: Math.min(100, Math.round(magHpDelta * 2.2)), color: '#00ff9d', note: `ΔHp ${magHpDelta.toFixed(1)} nT` },
  ];
  const composite = Math.round(signals.reduce((a, b) => a + b.val, 0) / signals.length);

  const markers = useMemo<MapCircleItem[]>(() => {
    const out: MapCircleItem[] = [];
    if (showEq) {
      for (const q of filteredQuakes) {
        const col = q.depth < 30 ? '#ff0066' : q.depth < 100 ? '#ffaa00' : '#00e6e6';
        const r = Math.max(3.5, (q.mag - 1.5) * 3.1);
        if (showGlow && q.mag >= 4.0) {
          out.push({
            id: `g-${q.id}`,
            lat: q.lat,
            lon: q.lon,
            radius: r * 2.3,
            color: col,
            fillColor: col,
            fillOpacity: 0.14,
            weight: 0,
          });
        }
        out.push({
          id: q.id,
          lat: q.lat,
          lon: q.lon,
          radius: r,
          color: selected?.id === q.id ? '#ffffff' : col,
          fillColor: col,
          fillOpacity: 0.78,
          weight: selected?.id === q.id ? 2.5 : 1,
          popupHtml: `<b>M${q.mag.toFixed(1)} — ${q.place}</b><br/>Depth: ${q.depth.toFixed(1)} km<br/>Time: ${new Date(q.time).toUTCString()}${q.tsunami ? '<br/><b style="color:#d00">⚠ TSUNAMI FLAG</b>' : ''}`,
          onClick: () => setSelected(q),
        });
      }
    }
    if (showEonet) {
      for (const ev of events) {
        const col = /fire/i.test(ev.category) ? '#ff7b00' : /volc/i.test(ev.category) ? '#ff2d78' : /storm/i.test(ev.category) ? '#38bdf8' : '#00ff9d';
        out.push({
          id: `eo-${ev.id}`,
          lat: ev.lat,
          lon: ev.lon,
          radius: 5.5,
          color: '#fff',
          fillColor: col,
          fillOpacity: 0.9,
          weight: 1.2,
          popupHtml: `<b>[${ev.category}]</b><br/>${ev.title}<br/><small>${ev.date}</small>`,
        });
      }
    }
    return out;
  }, [filteredQuakes, events, showEq, showEonet, showGlow, selected]);

  const exportCsv = () => {
    const rows = ['time_utc,mag,depth_km,lat,lon,tsunami,place'];
    for (const q of filteredQuakes) {
      rows.push(`${new Date(q.time).toISOString()},${q.mag},${q.depth},${q.lat},${q.lon},${q.tsunami},"${q.place.replace(/"/g, '""')}"`);
    }
    const blob = new Blob([rows.join('\n')], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pandita-brain-eq-${feed}.csv`;
    a.click();
  };

  // Scatter timeline bounds
  const [emptyTime] = useState(Date.now);
  const tMin = filteredQuakes.length ? Math.min(...filteredQuakes.map((q) => q.time)) : emptyTime - 86400000;
  const tMax = filteredQuakes.length ? Math.max(...filteredQuakes.map((q) => q.time)) : emptyTime;
  const tSpan = Math.max(1, tMax - tMin);

  return (
    <div style={{ border: '1px solid rgba(255,0,102,0.4)', borderRadius: 12, overflow: 'hidden', background: '#030811' }}>
      {/* Top Toolbar */}
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8,
        padding: '10px 14px', background: 'rgba(255,0,102,0.08)', borderBottom: '1px solid rgba(255,0,102,0.28)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12, flexWrap: 'wrap' }}>
          <span style={{ color: '#00ff9d' }}>● LIVE</span>
          <span style={{ color: '#fff', fontFamily: 'Orbitron, sans-serif', fontWeight: 700 }}>PANDITA BRAIN · 7-SIGNAL BI</span>
          <span style={{ color: 'rgba(200,214,229,0.6)', fontSize: 11 }}>{lastSync ? `Synced ${lastSync} · next ${countdown}s` : 'Syncing…'}</span>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          <select
            value={feed}
            onChange={(e) => setFeed(e.target.value as EqFeed)}
            style={{ background: '#061220', color: '#00e6e6', border: '1px solid rgba(0,230,230,0.35)', borderRadius: 6, padding: '4px 8px', fontSize: 11.5 }}
          >
            {Object.entries(FEED_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <select
            value={basemap}
            onChange={(e) => setBasemap(e.target.value as BasemapId)}
            style={{ background: '#061220', color: '#c8d6e5', border: '1px solid rgba(0,230,230,0.25)', borderRadius: 6, padding: '4px 8px', fontSize: 11.5 }}
          >
            <option value="dark">Dark Gray</option>
            <option value="satellite">Satellite</option>
            <option value="topo">OpenTopoMap</option>
            <option value="osm">Street (OSM)</option>
          </select>
          <button className="pd-nav-btn" onClick={loadAll}>{loading ? '⏳' : '↻ Refresh'}</button>
          <button className="pd-nav-btn" onClick={exportCsv}>↓ CSV</button>
        </div>
      </div>

      {/* Layer toggles & filter bar */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '8px 14px', borderBottom: '1px solid rgba(0,230,230,0.14)', fontSize: 11.5 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
          <input type="checkbox" checked={showEq} onChange={(e) => setShowEq(e.target.checked)} /> USGS EQ ({filteredQuakes.length})
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
          <input type="checkbox" checked={showEonet} onChange={(e) => setShowEonet(e.target.checked)} /> NASA EONET ({events.length})
        </label>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, cursor: 'pointer' }}>
          <input type="checkbox" checked={showGlow} onChange={(e) => setShowGlow(e.target.checked)} /> Density Glow
        </label>
        <span style={{ color: 'rgba(255,255,255,0.2)' }}>|</span>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          Min Mag <strong style={{ color: '#ffaa00' }}>M{minMag.toFixed(1)}</strong>
          <input type="range" min={2.5} max={6.5} step={0.1} value={minMag} onChange={(e) => setMinMag(parseFloat(e.target.value))} style={{ width: 90 }} />
        </label>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter region (e.g. Japan, Chile)…"
          style={{ marginLeft: 'auto', background: '#040c16', border: '1px solid rgba(0,230,230,0.28)', color: '#fff', borderRadius: 6, padding: '4px 9px', fontSize: 11.5, minWidth: 180 }}
        />
      </div>

      <div className="pd-brain-grid" style={{ minHeight: height - 90 }}>
        {/* Left: KPIs + Leaflet Map + Scatter */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="pd-brain-kpis">
            {[
              { l: '7-Signal Index', v: `${composite}/100`, c: '#ff0066' },
              { l: `EQ (${FEED_LABELS[feed]})`, v: String(filteredQuakes.length), c: '#00e6e6' },
              { l: 'Peak Mag', v: maxMag ? `M${maxMag.toFixed(1)}` : '—', c: '#ffaa00' },
              { l: tsunamiCount ? 'Tsunami Flags' : 'NOAA Kp', v: tsunamiCount ? `⚠ ${tsunamiCount}` : kp.toFixed(1), c: tsunamiCount ? '#ff0066' : '#00ff9d' },
            ].map((k) => (
              <div key={k.l} style={{ background: 'rgba(0,230,230,0.05)', border: '1px solid rgba(0,230,230,0.2)', borderRadius: 8, padding: '9px 8px', textAlign: 'center' }}>
                <div style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 17, fontWeight: 800, color: k.c }}>{loading ? '…' : k.v}</div>
                <div style={{ fontSize: 10, color: 'rgba(200,214,229,0.65)', marginTop: 2 }}>{k.l}</div>
              </div>
            ))}
          </div>

          <LeafletMap
            center={[20, 10]}
            zoom={2}
            height={320}
            basemap={basemap}
            markers={markers}
            flyTo={flyTo}
          />

          <div style={{ display: 'flex', gap: 12, fontSize: 10.5, color: 'rgba(200,214,229,0.7)', flexWrap: 'wrap' }}>
            <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 99, background: '#ff0066', marginRight: 4 }} />Shallow &lt;30km</span>
            <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 99, background: '#ffaa00', marginRight: 4 }} />30–100km</span>
            <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 99, background: '#00e6e6', marginRight: 4 }} />Deep &gt;100km</span>
            <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 99, background: '#ff7b00', marginRight: 4 }} />Wildfire</span>
            <span><i style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 99, background: '#38bdf8', marginRight: 4 }} />Storm</span>
          </div>

          {/* Magnitude vs Time scatter */}
          <div style={{ background: 'rgba(0,230,230,0.03)', border: '1px solid rgba(0,230,230,0.16)', borderRadius: 8, padding: '8px 10px' }}>
            <div style={{ fontSize: 10.5, color: '#00e6e6', marginBottom: 4 }}>MAGNITUDE × TIME SCATTER (click dot to fly)</div>
            <svg viewBox="0 0 500 84" style={{ width: '100%', height: 78, display: 'block' }}>
              {[3, 4, 5, 6, 7].map((m) => {
                const y = 74 - ((m - 2) / 6) * 66;
                return (
                  <g key={m}>
                    <line x1="22" y1={y} x2="496" y2={y} stroke="#00e6e6" strokeOpacity="0.1" />
                    <text x="2" y={y + 3} fontSize="7.5" fill="#7f95a8">M{m}</text>
                  </g>
                );
              })}
              {filteredQuakes.map((q) => {
                const x = 24 + ((q.time - tMin) / tSpan) * 470;
                const y = Math.max(6, Math.min(74, 74 - ((q.mag - 2) / 6) * 66));
                const col = q.mag >= 5 ? '#ff0066' : q.mag >= 4 ? '#ffaa00' : '#00e6e6';
                return (
                  <circle
                    key={q.id}
                    cx={x}
                    cy={y}
                    r={Math.max(2, q.mag - 1.5)}
                    fill={col}
                    fillOpacity={0.8}
                    style={{ cursor: 'pointer' }}
                    onClick={() => { setSelected(q); setFlyTo({ lat: q.lat, lon: q.lon, zoom: 6, seq: Date.now() }); }}
                  >
                    <title>{`M${q.mag.toFixed(1)} ${q.place}`}</title>
                  </circle>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Right: 7-Signal Composite + Live Feed */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ background: 'rgba(0,230,230,0.04)', border: '1px solid rgba(0,230,230,0.2)', borderRadius: 10, padding: 12 }}>
            <div style={{ fontSize: 11, color: '#00e6e6', letterSpacing: '0.1em', marginBottom: 8 }}>7-SIGNAL COMPOSITE (LIVE)</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {signals.map((s) => (
                <div key={s.name}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 2 }}>
                    <span>{s.name}</span>
                    <span><span style={{ color: 'rgba(200,214,229,0.5)', fontSize: 10, marginRight: 6 }}>{s.note}</span><strong style={{ color: s.color }}>{s.val}%</strong></span>
                  </div>
                  <div style={{ height: 5, background: 'rgba(255,255,255,0.08)', borderRadius: 999, overflow: 'hidden' }}>
                    <div style={{ width: `${s.val}%`, height: '100%', background: s.color, transition: 'width 0.3s' }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ flex: 1, background: 'rgba(255,0,102,0.04)', border: '1px solid rgba(255,0,102,0.22)', borderRadius: 10, padding: 12, overflowY: 'auto', maxHeight: 310 }}>
            <div style={{ fontSize: 11, color: '#ff6ea8', letterSpacing: '0.1em', marginBottom: 8 }}>LIVE EVENT STREAM (CLICK TO FLY)</div>
            {filteredQuakes.slice(0, 20).map((q) => (
              <div
                key={q.id}
                onClick={() => { setSelected(q); setFlyTo({ lat: q.lat, lon: q.lon, zoom: 6, seq: Date.now() }); }}
                style={{
                  fontSize: 11.5, padding: '6px 4px', borderBottom: '1px solid rgba(255,255,255,0.06)',
                  cursor: 'pointer', background: selected?.id === q.id ? 'rgba(0,230,230,0.1)' : 'transparent',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <strong style={{ color: q.mag >= 5 ? '#ff0066' : q.mag >= 4 ? '#ffaa00' : '#00e6e6' }}>
                    M{q.mag.toFixed(1)} {q.tsunami ? '⚠' : ''}
                  </strong>
                  <span style={{ fontSize: 10, color: 'rgba(200,214,229,0.5)' }}>{q.depth.toFixed(0)} km</span>
                </div>
                <div style={{ color: '#dce6f0' }}>{q.place}</div>
              </div>
            ))}
            {events.slice(0, 10).map((ev) => (
              <div
                key={ev.id}
                onClick={() => setFlyTo({ lat: ev.lat, lon: ev.lon, zoom: 5, seq: Date.now() })}
                style={{ fontSize: 11.5, padding: '6px 4px', borderBottom: '1px solid rgba(255,255,255,0.06)', cursor: 'pointer' }}
              >
                <strong style={{ color: '#ffaa00' }}>[{ev.category}]</strong> {ev.title}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
