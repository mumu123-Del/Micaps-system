const CLOUD_COVERS = /^(FEW|SCT|BKN|OVC)$/;

export type CloudBaseReport = {
  station: string;
  lat: number;
  lon: number;
  observedAt: string;
  layers: { cover: string; baseFtAgl: number }[];
};
export type CloudBaseSnapshot = {
  reports: CloudBaseReport[];
  fetchedAt: string;
  expiresAt: string;
  cached: boolean;
  stale?: boolean;
};

// The AWC cache is one METAR per line; raw_text can contain commas or escaped quotes.
function csvRecord(line: string): string[] {
  const fields: string[] = [];
  const cell = /(?:"((?:[^"]|"")*)"|([^",]*))(,|$)/y;
  do {
    const match = cell.exec(line);
    if (!match) return [];
    fields.push(match[1] !== undefined ? match[1].replace(/""/g, '"') : match[2]);
    if (!match[3]) return fields;
  } while (true);
}

export function parseMetarCloudBases(csv: string, fetchedAt: string): CloudBaseReport[] {
  const [header, ...rows] = csv.trim().split(/\r?\n/);
  const columns = csvRecord(header);
  const stationIndex = columns.indexOf('station_id');
  const timeIndex = columns.indexOf('observation_time');
  const latIndex = columns.indexOf('latitude');
  const lonIndex = columns.indexOf('longitude');
  const layerIndices = columns.flatMap((name, i) => name === 'sky_cover' && columns[i + 1] === 'cloud_base_ft_agl' ? [i] : []);
  if (Math.min(stationIndex, timeIndex, latIndex, lonIndex) < 0 || !layerIndices.length) throw new Error('METAR 云底字段缺失');

  const latest = new Map<string, CloudBaseReport>();
  const now = Date.parse(fetchedAt);
  for (const line of rows) {
    const fields = csvRecord(line);
    if (fields.length !== columns.length) continue;
    const station = fields[stationIndex];
    const observed = Date.parse(fields[timeIndex]);
    const lat = fields[latIndex] ? Number(fields[latIndex]) : NaN;
    const lon = fields[lonIndex] ? Number(fields[lonIndex]) : NaN;
    if (!/^[A-Z0-9]{4}$/.test(station) || !Number.isFinite(observed) || observed < now - 2 * 3600_000 || observed > now + 5 * 60_000 ||
        !Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180) continue;
    const observedAt = new Date(observed).toISOString();
    if ((latest.get(station)?.observedAt ?? '') >= observedAt) continue;
    const layers = layerIndices.flatMap(i => {
      const cover = fields[i];
      const rawBase = fields[i + 1];
      const baseFtAgl = Number(rawBase);
      // OVX/VV is vertical visibility, not a measured cloud base. Clear sky is not zero feet.
      return CLOUD_COVERS.test(cover) && /^\d+$/.test(rawBase) && baseFtAgl <= 70_000 ? [{ cover, baseFtAgl }] : [];
    }).sort((a, b) => a.baseFtAgl - b.baseFtAgl);
    latest.set(station, { station, lat, lon, observedAt, layers });
  }
  if (!latest.size) throw new Error('METAR 快照没有近两小时的有效报文');
  return [...latest.values()].filter(report => report.layers.length);
}
