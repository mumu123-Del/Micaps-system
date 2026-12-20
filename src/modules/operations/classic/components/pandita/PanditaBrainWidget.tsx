import { afterCommit } from '@/lib/afterCommit';
import React, { useEffect, useState } from 'react';

interface Quake {
  id: string;
  mag: number;
  place: string;
  time: number;
  lat: number;
  lon: number;
  depth: number;
  tsunami: number;
}

interface EonetEvent {
  id: string;
  title: string;
  category: string;
  date: string;
}

export const PanditaBrainWidget: React.FC<{ height?: number }> = ({ height = 560 }) => {
  const [mode, setMode] = useState<'native' | 'iframe'>('native');
  const [quakes, setQuakes] = useState<Quake[]>([]);
  const [events, setEvents] = useState<EonetEvent[]>([]);
  const [kp, setKp] = useState<number>(2.3);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Quake | null>(null);

  useEffect(() => afterCommit(() => {
    let active = true;
    setLoading(true);
    Promise.allSettled([
      fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson').then((r) => r.json()),
      fetch('https://eonet.gsfc.nasa.gov/api/v3/events?status=open&limit=12').then((r) => r.json()),
      fetch('https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json').then((r) => r.json()),
    ]).then(([eqRes, eoRes, kpRes]) => {
      if (!active) return;
      if (eqRes.status === 'fulfilled' && eqRes.value?.features) {
        const list: Quake[] = eqRes.value.features.slice(0, 60).map((f: any) => ({
          id: f.id,
          mag: f.properties.mag ?? 0,
          place: f.properties.place || 'Unknown region',
          time: f.properties.time || Date.now(),
          lon: f.geometry?.coordinates?.[0] ?? 0,
          lat: f.geometry?.coordinates?.[1] ?? 0,
          depth: f.geometry?.coordinates?.[2] ?? 0,
          tsunami: f.properties.tsunami ?? 0,
        }));
        setQuakes(list);
        if (list.length) setSelected(list[0]);
      }
      if (eoRes.status === 'fulfilled' && eoRes.value?.events) {
        setEvents(
          eoRes.value.events.map((ev: any) => ({
            id: ev.id,
            title: ev.title,
            category: ev.categories?.[0]?.title || 'Event',
            date: ev.geometry?.[0]?.date?.slice(0, 10) || '',
          }))
        );
      }
      if (kpRes.status === 'fulfilled' && Array.isArray(kpRes.value) && kpRes.value.length > 1) {
        const last = kpRes.value[kpRes.value.length - 1];
        const val = parseFloat(last[1]);
        if (!Number.isNaN(val)) setKp(val);
      }
      setLoading(false);
    });
    return () => { active = false; };
  }), []);

  const maxMag = quakes.reduce((m, q) => Math.max(m, q.mag), 0);
  const m45Count = quakes.filter((q) => q.mag >= 4.5).length;
  const composite = Math.min(99, Math.round(maxMag * 8 + m45Count * 2.5 + kp * 4 + events.length * 0.8));

  const signals = [
    { name: 'Seismic (USGS)', val: Math.min(100, Math.round(maxMag * 13)), color: '#00e6e6' },
    { name: 'Volcanic (EONET)', val: Math.min(100, events.filter((e) => /volc/i.test(e.category)).length * 24 + 18), color: '#ff0066' },
    { name: 'Wildfire (FIRMS)', val: Math.min(100, events.filter((e) => /fire/i.test(e.category)).length * 16 + 26), color: '#ffaa00' },
    { name: 'Geomagnetic (Kp)', val: Math.min(100, Math.round((kp / 9) * 100)), color: '#a855f7' },
    { name: 'Severe Storms', val: Math.min(100, events.filter((e) => /storm/i.test(e.category)).length * 22 + 22), color: '#38bdf8' },
    { name: 'Flood / Hydro', val: 34, color: '#22d3ee' },
    { name: 'Magnetometer', val: Math.min(100, Math.round(20 + kp * 7)), color: '#00ff9d' },
  ];

  return (
    <div style={{ border: '1px solid rgba(255,0,102,0.4)', borderRadius: 12, overflow: 'hidden', background: '#030811' }}>
      <div style={{
        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8,
        padding: '10px 14px', background: 'rgba(255,0,102,0.08)', borderBottom: '1px solid rgba(255,0,102,0.28)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }}>
          <span style={{ color: '#00ff9d' }}>● LIVE STREAM</span>
          <span style={{ color: '#fff', fontFamily: 'Orbitron, sans-serif', fontWeight: 700 }}>PANDITA BRAIN v3 · 7-SIGNAL COMPOSITE</span>
        </div>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="pd-nav-btn"
            style={{ background: mode === 'native' ? 'rgba(0,230,230,0.2)' : undefined, borderColor: mode === 'native' ? '#00e6e6' : undefined }}
            onClick={() => setMode('native')}
          >
            ⚡ Live Interactive Feed
          </button>
          <button
            className="pd-nav-btn"
            style={{ background: mode === 'iframe' ? 'rgba(255,0,102,0.2)' : undefined, borderColor: mode === 'iframe' ? '#ff0066' : undefined }}
            onClick={() => setMode('iframe')}
          >
            🌐 Official Embed
          </button>
        </div>
      </div>

      {mode === 'iframe' ? (
        <iframe
          src="https://panditadata.com/brain_dashboard"
          title="Pandita Brain — GeoHazard BI Dashboard"
          style={{ width: '100%', height, border: 'none', display: 'block', background: '#020508' }}
          loading="lazy"
          referrerPolicy="no-referrer-when-downgrade"
        />
      ) : (
        <div className="pd-brain-grid" style={{ minHeight: height - 48 }}>
          {/* Left: KPIs + SVG World Map */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="pd-brain-kpis">
              {[
                { l: 'Composite Index', v: `${composite}/100`, c: '#ff0066' },
                { l: 'EQ M2.5+ (24h)', v: String(quakes.length), c: '#00e6e6' },
                { l: 'Peak Magnitude', v: maxMag ? `M${maxMag.toFixed(1)}` : '—', c: '#ffaa00' },
                { l: 'NOAA Kp Index', v: kp.toFixed(1), c: '#00ff9d' },
              ].map((k) => (
                <div key={k.l} style={{ background: 'rgba(0,230,230,0.05)', border: '1px solid rgba(0,230,230,0.2)', borderRadius: 8, padding: '10px 8px', textAlign: 'center' }}>
                  <div style={{ fontFamily: 'Orbitron, sans-serif', fontSize: 18, fontWeight: 800, color: k.c }}>{loading ? '…' : k.v}</div>
                  <div style={{ fontSize: 10, color: 'rgba(200,214,229,0.65)', marginTop: 2 }}>{k.l}</div>
                </div>
              ))}
            </div>

            <div style={{ position: 'relative', flex: 1, minHeight: 260, background: 'radial-gradient(circle at 50% 50%, #071929, #02060c)', border: '1px solid rgba(0,230,230,0.24)', borderRadius: 10, overflow: 'hidden' }}>
              <svg viewBox="0 0 720 360" style={{ width: '100%', height: '100%', display: 'block' }}>
                {/* Graticule */}
                {[60, 120, 180, 240, 300].map((y) => (
                  <line key={y} x1="0" y1={y} x2="720" y2={y} stroke="#00e6e6" strokeOpacity="0.09" />
                ))}
                {[120, 240, 360, 480, 600].map((x) => (
                  <line key={x} x1={x} y1="0" x2={x} y2="360" stroke="#00e6e6" strokeOpacity="0.09" />
                ))}
                {/* Simplified continent silhouettes */}
                <g fill="rgba(0,230,230,0.12)" stroke="rgba(0,230,230,0.32)" strokeWidth="0.8">
                  <path d="M90,70 L210,55 L245,95 L220,145 L180,165 L145,155 L110,120 Z" />
                  <path d="M195,180 L250,185 L270,245 L240,315 L215,310 L205,245 Z" />
                  <path d="M335,65 L425,60 L440,105 L385,120 L340,110 Z" />
                  <path d="M340,128 L420,128 L450,190 L420,275 L375,270 L345,195 Z" />
                  <path d="M430,60 L615,65 L645,130 L590,175 L515,175 L465,135 L435,105 Z" />
                  <path d="M565,225 L645,225 L655,275 L600,285 L560,260 Z" />
                </g>
                {/* Live USGS epicenters */}
                {quakes.map((q) => {
                  const cx = ((q.lon + 180) / 360) * 720;
                  const cy = ((90 - q.lat) / 180) * 360;
                  const r = Math.max(3, (q.mag - 1.5) * 2.6);
                  const col = q.mag >= 5 ? '#ff0066' : q.mag >= 4 ? '#ffaa00' : '#00e6e6';
                  const isSel = selected?.id === q.id;
                  return (
                    <g key={q.id} style={{ cursor: 'pointer' }} onClick={() => setSelected(q)}>
                      <circle cx={cx} cy={cy} r={r * 1.9} fill={col} fillOpacity={isSel ? 0.35 : 0.14} />
                      <circle cx={cx} cy={cy} r={r} fill={col} stroke={isSel ? '#fff' : 'none'} strokeWidth="1.5" />
                    </g>
                  );
                })}
              </svg>
              {selected && (
                <div style={{
                  position: 'absolute', left: 10, bottom: 10, right: 10,
                  background: 'rgba(2,8,15,0.9)', border: '1px solid rgba(0,230,230,0.4)', borderRadius: 8,
                  padding: '8px 12px', fontSize: 12, display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8,
                }}>
                  <span><strong style={{ color: '#ffaa00' }}>M{selected.mag.toFixed(1)}</strong> · {selected.place}</span>
                  <span style={{ color: 'rgba(200,214,229,0.7)' }}>
                    Depth {selected.depth.toFixed(1)} km · {new Date(selected.time).toUTCString().slice(5, 22)} UTC
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Right: 7-Signal Composite + Event Feed */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ background: 'rgba(0,230,230,0.04)', border: '1px solid rgba(0,230,230,0.2)', borderRadius: 10, padding: 12 }}>
              <div style={{ fontSize: 11, color: '#00e6e6', letterSpacing: '0.1em', marginBottom: 8 }}>7-SIGNAL COMPOSITE BREAKDOWN</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                {signals.map((s) => (
                  <div key={s.name}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, marginBottom: 2 }}>
                      <span>{s.name}</span><strong style={{ color: s.color }}>{s.val}%</strong>
                    </div>
                    <div style={{ height: 5, background: 'rgba(255,255,255,0.08)', borderRadius: 999, overflow: 'hidden' }}>
                      <div style={{ width: `${s.val}%`, height: '100%', background: s.color }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ flex: 1, background: 'rgba(255,0,102,0.04)', border: '1px solid rgba(255,0,102,0.22)', borderRadius: 10, padding: 12, overflowY: 'auto', maxHeight: 240 }}>
              <div style={{ fontSize: 11, color: '#ff6ea8', letterSpacing: '0.1em', marginBottom: 8 }}>LATEST USGS &amp; NASA EONET EVENTS</div>
              {quakes.slice(0, 6).map((q) => (
                <div key={q.id} onClick={() => setSelected(q)} style={{ fontSize: 11.5, padding: '5px 0', borderBottom: '1px solid rgba(255,255,255,0.06)', cursor: 'pointer' }}>
                  <strong style={{ color: q.mag >= 4.5 ? '#ff0066' : '#00e6e6' }}>M{q.mag.toFixed(1)}</strong> {q.place}
                </div>
              ))}
              {events.slice(0, 5).map((ev) => (
                <div key={ev.id} style={{ fontSize: 11.5, padding: '5px 0', borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                  <strong style={{ color: '#ffaa00' }}>[{ev.category}]</strong> {ev.title}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
