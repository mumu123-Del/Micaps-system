export function wrapLongitude(lon: number) {
  return ((lon + 180) % 360 + 360) % 360 - 180;
}

export function longitudeNear(lon: number, reference: number) {
  return reference + wrapLongitude(lon - reference);
}

// A bounded regional sample for any map center; retains the original East Asia grid.
export function monitoringRegion(lat: number, lon: number): string {
  if (lat >= 18 && lat <= 50 && lon >= 80 && lon <= 134) return 'east-asia';
  const row = Math.max(0, Math.min(8, Math.floor((lat + 90) / 20)));
  const col = Math.floor((wrapLongitude(lon) + 180) / 30);
  return `${row}-${col}`;
}

export function monitoringGrid(region: string) {
  if (region === 'east-asia') return {
    lats: Array.from({ length: 12 }, (_, i) => 12 + i * 4),
    lons: Array.from({ length: 14 }, (_, i) => 68 + i * 6),
  };
  const [row, col] = region.split('-').map(Number);
  if (!/^[0-8]-(?:[0-9]|1[01])$/.test(region)) throw new Error('Invalid monitoring region');
  const lat = Math.max(-89, Math.min(45, -100 + row * 20));
  const lon = -210 + col * 30;
  return { lats: Array.from({ length: 12 }, (_, i) => lat + i * 4), lons: Array.from({ length: 14 }, (_, i) => lon + i * 6) };
}
