import type { SoundingLevel } from './types/sounding';
import registry from './catalog/registry.json';
export const observedStations: Record<string, { name: string; lat: number | null; lon: number | null }> =
  registry.entries.find((e) => e.fields.stations)!.fields.stations!;
export const aliases: Record<string, string> = {
  CHM00058457: '杭州',
  CHM00057494: '武汉',
  CHM00058362: '上海宝山',
  CHM00054511: '北京',
};
export type ObservedProfile = { time: string; lat: number; lon: number; levels: SoundingLevel[] };
/** NOAA IGRA 2.2 fixed-column format. No substitution for removed/missing values. */
export function parseIgra(text: string, station: string): ObservedProfile[] {
  const lines = text.split(/\r?\n/),
    result: ObservedProfile[] = [];
  const number = (line: string, start: number, end: number) => {
    const s = line.slice(start, end).trim();
    return /^-?\d+$/.test(s) ? Number(s) : NaN;
  };
  for (let i = 0; i < lines.length; i++) {
    const header = lines[i];
    if (!header.startsWith('#')) continue;
    if (header.slice(1, 12) !== station) throw Error('IGRA station mismatch');
    const year = number(header, 13, 17),
      month = number(header, 18, 20),
      day = number(header, 21, 23),
      hour = number(header, 24, 26),
      count = number(header, 32, 36);
    if (!Number.isInteger(count) || count < 0 || count > 4000) throw Error('Invalid IGRA record count');
    const lat = number(header, 55, 62) / 10000,
      lon = number(header, 63, 71) / 10000;
    const stamp = Date.UTC(year, month - 1, day, hour);
    const valid =
      hour >= 0 &&
      hour <= 23 &&
      month >= 1 &&
      month <= 12 &&
      day >= 1 &&
      day <= 31 &&
      Number.isFinite(stamp) &&
      Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180;
    const levels: SoundingLevel[] = [];
    for (let j = 0; j < count; j++) {
      const row = lines[++i];
      if (row === undefined || row.startsWith('#')) throw Error('Truncated IGRA sounding');
      if (!valid || row[0] === '3') continue;
      const raw = [
        number(row, 9, 15),
        number(row, 16, 21),
        number(row, 22, 27),
        number(row, 34, 39),
        number(row, 40, 45),
        number(row, 46, 51),
      ];
      if (raw.some((n) => !Number.isFinite(n) || n === -9999 || n === -8888)) continue;
      const [p, height, t, dp, windDir, v] = raw;
      const pressure = p / 100,
        temp = t / 10,
        dewpoint = temp - dp / 10,
        windSpeed = v / 10;
      if (
        pressure < 1 ||
        pressure > 1100 ||
        height < -500 ||
        temp < -120 ||
        temp > 65 ||
        dp < 0 ||
        windDir < 0 ||
        windDir > 360 ||
        windSpeed < 0 ||
        windSpeed > 200
      )
        continue;
      levels.push({ pressure, height, temp, dewpoint, windDir, windSpeed });
    }
    levels.sort((a, b) => b.pressure - a.pressure);
    const unique = levels
      .filter((l, j) => j === 0 || l.pressure !== levels[j - 1].pressure)
      .filter((l, j, a) => j === 0 || l.height > a[j - 1].height);
    if (valid && unique.length)
      result.push({ time: new Date(stamp).toISOString(), lat, lon, levels: unique });
  }
  return result.sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
}
