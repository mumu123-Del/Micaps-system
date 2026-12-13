import type { LiveGridPayload, StationObservation } from './types';

// Client-side CSV export helpers (UTF-8 with BOM so Excel renders Chinese headers correctly)
export function downloadCsv(filename: string, rows: (string | number)[][]) {
  const body = rows
    .map((row) =>
      row
        .map((cell) => {
          const s = String(cell ?? '');
          return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        })
        .join(',')
    )
    .join('\r\n');
  const blob = new Blob(['\uFEFF' + body], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// Grid arrays are stored row-major: index = latIndex * lons.length + lonIndex
export function gridToRows(grid: LiveGridPayload, timeIdx: number): (string | number)[][] {
  const ti = Math.max(0, Math.min(grid.times.length - 1, timeIdx));
  const nLon = grid.lons.length;
  const valueHeader =
    grid.level === 'surface' ? 'mslp_hPa' : `hgt_${grid.level}hPa_dagpm`;
  const rows: (string | number)[][] = [
    ['time_utc', 'lat', 'lon', valueHeader, 't_C', 'rh_pct', 'wind_ms', 'wind_dir_deg', 'cloud_pct', 'precip_mm_3h'],
  ];
  grid.lats.forEach((lat, i) => {
    grid.lons.forEach((lon, j) => {
      const k = i * nLon + j;
      rows.push([
        grid.times[ti],
        lat,
        lon,
        grid.primary[ti]?.[k] ?? '',
        grid.temp[ti]?.[k] ?? '',
        grid.rh[ti]?.[k] ?? '',
        grid.windSpeed[ti]?.[k] ?? '',
        grid.windDir[ti]?.[k] ?? '',
        grid.cloud?.[ti]?.[k] ?? '',
        grid.precip?.[ti]?.[k] ?? '',
      ]);
    });
  });
  return rows;
}

export function stationsToRows(stations: StationObservation[], validTime: string, source: 'model' | 'demo'): (string | number)[][] {
  const rows: (string | number)[][] = [
    [
      'valid_time',
      'data_source',
      'station_id',
      'name',
      'province',
      'lat',
      'lon',
      'altitude_m',
      't2m_C',
      'td_C',
      'rh_pct',
      'mslp_hPa',
      'p_tend_3h_hPa',
      'wind_dir_deg',
      'wind_ms',
      'cloud_oktas',
      'weather',
      'precip_3h_mm',
    ],
  ];
  for (const s of stations) {
    rows.push([
      validTime,
      source,
      s.id,
      s.name,
      s.province,
      s.lat,
      s.lon,
      s.altitude,
      s.temperature,
      s.dewpoint,
      s.rh,
      s.pressure,
      s.pressureTendency,
      s.windDirection,
      s.windSpeed,
      s.cloudCover,
      s.weather,
      s.precipitation3h,
    ]);
  }
  return rows;
}
