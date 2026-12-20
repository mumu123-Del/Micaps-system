// Only these UCAR variables and forecast hours may be requested from the public viewer.
export const products = {
  temperature: { id: 'Temperature_isobaric', label: '气温', unit: 'K', min: 100, max: 400 },
  humidity: { id: 'Relative_humidity_isobaric', label: '相对湿度', unit: '%', min: 0, max: 150 },
  height: { id: 'Geopotential_height_isobaric', label: '位势高度', unit: 'gpm', min: -1500, max: 25000 },
  u: { id: 'u-component_of_wind_isobaric', label: '纬向风 U', unit: 'm/s', min: -250, max: 250 },
  v: { id: 'v-component_of_wind_isobaric', label: '经向风 V', unit: 'm/s', min: -250, max: 250 },
} as const;
export type Product = keyof typeof products;
export const leads = [0, 6, 12, 24, 48, 72, 96, 120, 144, 168];
export function grid(tile: string) {
  if (tile === 'globe') return { x: 0, y: 0, width: 96, height: 49, stride: 15 };
  if (tile === 'east') return { x: 420, y: 200, width: 101, height: 61 };
  if (!/^(?:[0-9]|1[0-9]|2[0-3])-(?:[0-9]|1[01])$/.test(tile)) throw Error('Invalid tile');
  const [i, j] = tile.split('-').map(Number);
  return { x: i * 60, y: j * 60, width: i === 23 ? 60 : 61, height: 61 };
}
export function selection(q: URLSearchParams) {
  const tile = q.get('tile') ?? 'east',
    mode = q.get('mode') ?? 'height';
  try {
    grid(tile);
  } catch {
    return null;
  }
  if (mode !== 'height' && mode !== 'pressure') return null;
  const run = q.get('run') ?? 'latest';
  if (run !== 'latest' && !/^\d{4}-\d\d-\d\dT(00|06|12|18):00:00Z$/.test(run)) return null;
  const key = q.get('field') ?? 'temperature';
  const lead = leads.find((h) => String(h) === (q.get('lead') ?? '0'));
  if (
    !Object.hasOwn(products, key) ||
    lead === undefined ||
    q.size !== ['field', 'lead', 'run', 'tile', 'mode'].filter((k) => q.has(k)).length
  )
    return null;
  return { key: key as Product, lead, run, tile, native: mode === 'pressure' };
}
