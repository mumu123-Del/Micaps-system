
import { BusinessText } from '@/modules/operations/BusinessText';
import React, { useMemo, useState } from 'react';
import { fmtTemp, fmtWind, type WindyUnits } from './windyConfig';
import {
  bearingDeg,
  exportRouteGpx,
  exportRouteKml,
  fetchRouteWeather,
  haversineKm,
  sampleVector,
  type RouteWxPoint,
  type WeatherGrid,
} from './windyData';
import type { WindyAltitudeId, WindyLayerId } from './windyConfig';

interface Waypoint { lat: number; lon: number; }

interface RouteProps {
  waypoints: Waypoint[];
  tasKt: number;
  onTasChange: (v: number) => void;
  grid: WeatherGrid | null;
  layer: WindyLayerId;
  altitude: WindyAltitudeId;
  step: number;
  units: WindyUnits;
  onUndo: () => void;
  onClear: () => void;
  onClose: () => void;
}

const PRESETS = [
  { label: 'Boat', kt: 12 },
  { label: 'PG', kt: 22 },
  { label: 'Car', kt: 55 },
  { label: 'VFR', kt: 120 },
  { label: 'Jet', kt: 440 },
];

function downloadText(content: string, filename: string, mime: string) {
  const b = new Blob([content], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = filename;
  a.click();
}

export const WindyRoutePanel: React.FC<RouteProps> = ({
  waypoints, tasKt, onTasChange, grid, layer, altitude, step, units, onUndo, onClear, onClose,
}) => {
  const [wxPts, setWxPts] = useState<RouteWxPoint[] | null>(null);
  const [busy, setBusy] = useState(false);

  const stats = useMemo(() => {
    if (waypoints.length < 2) return null;
    let totalKm = 0, totalHr = 0;
    const legs: Array<{
      idx: number; distKm: number; distNm: number; brg: number;
      gsKt: number; hwKt: number; xwKt: number; min: number; cumHr: number;
    }> = [];
    for (let i = 0; i < waypoints.length - 1; i++) {
      const a = waypoints[i], b = waypoints[i + 1];
      const distKm = haversineKm(a.lat, a.lon, b.lat, b.lon);
      const distNm = distKm * 0.539957;
      const brg = bearingDeg(a.lat, a.lon, b.lat, b.lon);
      const midLat = (a.lat + b.lat) / 2, midLon = (a.lon + b.lon) / 2;
      const [u, v] = grid ? sampleVector(grid, layer, midLat, midLon, step, altitude) : [0, 0];
      const wSpdKt = Math.hypot(u, v) * 0.539957;
      const wToDeg = ((Math.atan2(u, v) * 180) / Math.PI + 360) % 360;
      const ang = ((wToDeg - brg) * Math.PI) / 180;
      const hwKt = wSpdKt * Math.cos(ang); // + tailwind, - headwind
      const xwKt = wSpdKt * Math.sin(ang); // + from left pushing right
      const gsKt = Math.max(5, tasKt + hwKt);
      const hr = distNm / gsKt;
      totalKm += distKm;
      totalHr += hr;
      legs.push({ idx: i + 1, distKm, distNm, brg, gsKt, hwKt, xwKt, min: Math.round(hr * 60), cumHr: totalHr });
    }
    return { totalKm, totalNm: totalKm * 0.539957, totalMin: Math.round(totalHr * 60), legs };
  }, [waypoints, grid, layer, altitude, step, tasKt]);

  const loadRouteWx = async () => {
    if (!waypoints.length) return;
    setBusy(true);
    const req = waypoints.map((w, i) => ({
      lat: w.lat,
      lon: w.lon,
      etaHours: i === 0 ? 0 : (stats?.legs[i - 1]?.cumHr || 0),
    }));
    const res = await fetchRouteWeather(req);
    setWxPts(res);
    setBusy(false);
  };

  return (
    <div className="wd-route-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <strong><BusinessText text="✈ Distance &amp; Route Planner" /></strong>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>✕</button>
      </div>
      <p style={{ fontSize: 10.5, color: 'rgba(226,234,242,0.7)', margin: '4px 0 6px' }}><BusinessText text="Click waypoints on the map. Uses live" />{altitude === 'surface' ? 'surface' : altitude}<BusinessText text="wind for GS, head/tailwind &amp; crosswind." /></p>

      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', marginBottom: 6 }}>
        {PRESETS.map((p) => (
          <button key={p.label} className={`wd-model-btn ${tasKt === p.kt ? 'active' : ''}`} onClick={() => onTasChange(p.kt)}>
            {p.label} {p.kt}<BusinessText text="kt" /></button>
        ))}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11 }}>
        <span><BusinessText text="TAS:" /><b style={{ color: '#ffb74d' }}>{tasKt}<BusinessText text="kt" /></b></span>
        <input type="range" min={8} max={520} step={2} value={tasKt} onChange={(e) => onTasChange(Number(e.target.value))} style={{ flex: 1 }} />
      </div>

      {stats && (
        <>
          <div className="wd-route-legs">
            {stats.legs.map((lg) => (
              <div key={lg.idx} className="wd-route-leg"><BusinessText text="WP" />{lg.idx}→{lg.idx + 1}: <b>{lg.distNm.toFixed(0)}<BusinessText text="nm" /></b> ({Math.round(lg.distKm)}<BusinessText text="km) ·" />{Math.round(lg.brg)}<BusinessText text="°T" /><br />
                <span style={{ color: lg.hwKt >= 0 ? '#4adb8e' : '#ff6b6b' }}>
                  {lg.hwKt >= 0 ? `TW +${Math.round(lg.hwKt)}` : `HW ${Math.round(lg.hwKt)}`}<BusinessText text="kt" /></span><BusinessText text="· XW" />{Math.abs(Math.round(lg.xwKt))}<BusinessText text="kt · GS" />{Math.round(lg.gsKt)}<BusinessText text="kt ·" />{Math.floor(lg.min / 60)}h{lg.min % 60}m
              </div>
            ))}
          </div>
          <div style={{ fontWeight: 700, color: '#ffb74d', fontSize: 12, marginBottom: 6 }}><BusinessText text="Total:" />{stats.totalNm.toFixed(0)}<BusinessText text="nm (" />{Math.round(stats.totalKm)}<BusinessText text="km) · ETE" />{Math.floor(stats.totalMin / 60)}h {stats.totalMin % 60}m
          </div>
        </>
      )}

      {wxPts && wxPts.length > 0 && (
        <div style={{ margin: '6px 0', padding: 7, borderRadius: 7, background: 'rgba(0,0,0,0.35)', fontSize: 10.5, fontFamily: 'JetBrains Mono, monospace', maxHeight: 130, overflowY: 'auto' }}>
          <div style={{ color: '#38bdf8', fontWeight: 700, marginBottom: 4 }}><BusinessText text="ETA Weather Along Route" /></div>
          {wxPts.map((p) => (
            <div key={p.idx} style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.06)', padding: '2px 0' }}>
              <span><BusinessText text="WP" />{p.idx} {p.etaIso.slice(11, 16)}Z</span>
              <span>{fmtTemp(p.temp, units.temp)} · {fmtWind(p.wind, units.wind)} · {p.rain.toFixed(1)}<BusinessText text="mm ·" />{p.visKm}<BusinessText text="km" /></span>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 6 }}>
        {waypoints.length >= 2 && (
          <button className="wd-chip active" onClick={loadRouteWx} disabled={busy}>
            <BusinessText text={busy ? '⏳ Fetching…' : '🌦 Route Weather'} />
          </button>
        )}
        <button className="wd-chip" onClick={() => { setWxPts(null); onUndo(); }}><BusinessText text="↶ Undo" /></button>
        <button className="wd-chip" onClick={() => { setWxPts(null); onClear(); }}><BusinessText text="🗑 Clear" /></button>
        {waypoints.length >= 2 && (
          <>
            <button className="wd-chip" onClick={() => downloadText(exportRouteGpx(waypoints), 'route.gpx', 'application/gpx+xml')}><BusinessText text="↓ GPX" /></button>
            <button className="wd-chip" onClick={() => downloadText(exportRouteKml(waypoints), 'route.kml', 'application/vnd.google-earth.kml+xml')}><BusinessText text="↓ KML" /></button>
          </>
        )}
      </div>
    </div>
  );
};

/* ── Custom Weather Alerts Panel ── */
export interface AlertRule {
  id: string;
  label: string;
  lat: number;
  lon: number;
  metric: 'wind' | 'gust' | 'rain' | 'temp_hi' | 'temp_lo';
  threshold: number; // km/h, mm, °C
}

export interface AlertEval {
  rule: AlertRule;
  triggered: boolean;
  peak: number;
  peakTime: string;
}

const METRIC_INFO: Record<AlertRule['metric'], { name: string; unit: string; op: '≥' | '≤' }> = {
  wind: { name: 'Wind', unit: 'km/h', op: '≥' },
  gust: { name: 'Gusts', unit: 'km/h', op: '≥' },
  rain: { name: 'Rain', unit: 'mm/h', op: '≥' },
  temp_hi: { name: 'Temp High', unit: '°C', op: '≥' },
  temp_lo: { name: 'Temp Low', unit: '°C', op: '≤' },
};

export const WindyAlertsPanel: React.FC<{
  picker: { lat: number; lon: number; label: string } | null;
  rules: AlertRule[];
  evals: AlertEval[];
  checking: boolean;
  onAdd: (r: Omit<AlertRule, 'id'>) => void;
  onRemove: (id: string) => void;
  onCheckNow: () => void;
  onClose: () => void;
}> = ({ picker, rules, evals, checking, onAdd, onRemove, onCheckNow, onClose }) => {
  const [metric, setMetric] = useState<AlertRule['metric']>('gust');
  const [threshold, setThreshold] = useState(50);

  return (
    <div className="wd-popover" style={{ width: 320, top: 56, left: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong style={{ color: '#fff' }}><BusinessText text="🔔 Weather Alerts (" />{rules.length})</strong>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#fff', cursor: 'pointer' }}>✕</button>
      </div>
      <div style={{ display: 'flex', gap: 5, marginBottom: 8, alignItems: 'center' }}>
        <select value={metric} onChange={(e) => setMetric(e.target.value as AlertRule['metric'])}
          style={{ background: '#0e1622', color: '#fff', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 6, padding: '4px 6px', fontSize: 11 }}>
          {Object.entries(METRIC_INFO).map(([k, v]) => <option key={k} value={k}>{v.name} ({v.op} {v.unit})</option>)}
        </select>
        <input type="number" value={threshold} onChange={(e) => setThreshold(Number(e.target.value))}
          style={{ width: 64, background: '#0e1622', color: '#fff', border: '1px solid rgba(255,255,255,0.2)', borderRadius: 6, padding: '4px 6px', fontSize: 11 }} />
        <button className="wd-chip active" onClick={() => {
          if (!picker) return;
          onAdd({ label: picker.label.split(',')[0], lat: picker.lat, lon: picker.lon, metric, threshold });
        }}><BusinessText text="+ Add here" /></button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 200, overflowY: 'auto' }}>
        {rules.length === 0 && <div style={{ fontSize: 11, color: 'rgba(226,234,242,0.55)' }}><BusinessText text="No alert rules yet. Pick a city and add a wind, rain or temp threshold." /></div>}
        {rules.map((r) => {
          const ev = evals.find((e) => e.rule.id === r.id);
          const mi = METRIC_INFO[r.metric];
          return (
            <div key={r.id} style={{
              padding: '6px 8px', borderRadius: 7, fontSize: 11,
              background: ev?.triggered ? 'rgba(211,47,47,0.26)' : 'rgba(255,255,255,0.05)',
              border: `1px solid ${ev?.triggered ? '#ff5252' : 'rgba(255,255,255,0.1)'}`,
              display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6,
            }}>
              <div>
                <b style={{ color: ev?.triggered ? '#ff8a80' : '#fff' }}><BusinessText text={ev?.triggered ? '⚠ ' : '✓ '} />{r.label}</b>{' '}
                {mi.name} {mi.op} {r.threshold} {mi.unit}
                {ev && <div className="mono" style={{ fontSize: 9.5, opacity: 0.75 }}><BusinessText text="48h peak:" />{ev.peak.toFixed(1)} {mi.unit} @ {ev.peakTime.slice(5, 16)}</div>}
              </div>
              <button onClick={() => onRemove(r.id)} style={{ background: 'none', border: 'none', color: '#9fb0c0', cursor: 'pointer' }}>✕</button>
            </div>
          );
        })}
      </div>

      {rules.length > 0 && (
        <button className="wd-chip" style={{ marginTop: 8, width: '100%', justifyContent: 'center' }} onClick={onCheckNow} disabled={checking}>
          <BusinessText text={checking ? '⏳ Checking 48h forecast…' : '↻ Check Alerts Now'} />
        </button>
      )}
    </div>
  );
};
