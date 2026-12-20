import type { SoundingLevel } from './types/sounding';
export const csvHeader = 'utc,lat,lon,pressure,height,temp,dewpoint,windDir,windSpeed';
export function utc(s: string) {
  return Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(s) ? s : s + 'Z');
}
export function parseReference(csv: string, lat: number, lon: number, time: string) {
  const [header, ...lines] = csv.trim().split(/\r?\n/);
  if (header !== csvHeader || !lines.length || lines.length > 2000) throw Error('检查 CSV 表头与行数');
  const rows: SoundingLevel[] = lines
    .map((line) => {
      const parts = line.split(',').map((v) => v.trim());
      const [date, ...values] = parts;
      const [y, x, pressure, height, temp, dewpoint, windDir, windSpeed] = values.map(Number);
      if (parts.length !== 9 || parts.some((s) => !s) || !values.every((v) => Number.isFinite(Number(v))))
        throw Error('缺列或非数值，不能检验');
      if (
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d(:00)?Z$/.test(date) ||
        utc(date) !== utc(time) ||
        Math.abs(y - lat) > 0.00001 ||
        Math.abs(x - lon) > 0.00001
      )
        throw Error('测站坐标或 UTC 有效时次不一致');
      if (
        pressure < 1 ||
        pressure > 1100 ||
        height < -500 ||
        height > 55000 ||
        temp < -120 ||
        temp > 65 ||
        dewpoint < -150 ||
        dewpoint > temp ||
        windDir < 0 ||
        windDir > 360 ||
        windSpeed < 0 ||
        windSpeed > 200
      )
        throw Error('探空值越界或单位不符');
      return { pressure, height, temp, dewpoint, windDir, windSpeed };
    })
    .sort((a, b) => b.pressure - a.pressure);
  if (
    rows.some(
      (row, i) => i > 0 && (rows[i - 1].pressure === row.pressure || rows[i - 1].height >= row.height),
    )
  )
    throw Error('重复气压层或高度顺序错误');
  return rows;
}
