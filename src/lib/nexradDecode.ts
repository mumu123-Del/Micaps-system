import { createRequire } from 'node:module';
import type { CloudStep } from './cloudGrid';
import { wrapLongitude } from './monitoringRegion';
import type { RadarGrid, RadarProduct } from './nexradGrid';

const bzip: { decode(input: Buffer, output: number): Buffer } = createRequire(import.meta.url)('seek-bzip');

// NEXRAD RPG ICD: message header, product description, then digital radial packet 0x10.
// N0B/N0G only; reject unsupported formats instead of guessing the units or layout.
export function decodeRadarGrid(file: Buffer, product: RadarProduct, step: CloudStep): Omit<RadarGrid, 'site' | 'product' | 'fetchedAt' | 'expiresAt' | 'cached'> {
  const header = /^(?:SDUS|NXUS)[0-9]{2} [A-Z0-9]{4} \d{6}\r\r\n(N0B|N0G)[A-Z0-9]{3}\r\r\n/.exec(file.toString('ascii', 0, 30));
  if (!header || header[1] !== product || file.length <= 150) throw new Error('无效雷达报头');
  const msg = file.subarray(header[0].length);
  const code = product === 'N0G' ? 154 : 153;
  if (msg.readUInt16BE(0) !== code || msg.readInt16BE(18) !== -1 || msg.readUInt16BE(30) !== code || msg.readUInt32BE(108) !== 60) throw new Error('非预期雷达产品格式');
  const lat = msg.readInt32BE(20) / 1000, lon = msg.readInt32BE(24) / 1000;
  const elevation = msg.readInt16BE(58) / 10;
  const min = msg.readInt16BE(60) / 10, inc = msg.readUInt16BE(62) / 10, levels = Math.min(254, msg.readUInt16BE(64));
  const stamp = (day: number, seconds: number) => {
    if (!day || seconds >= 86400) throw new Error('雷达时次无效');
    return new Date((day - 1) * 86400_000 + seconds * 1000).toISOString();
  };
  const scanTime = stamp(msg.readUInt16BE(40), msg.readUInt32BE(42));
  const productTime = stamp(msg.readUInt16BE(46), msg.readUInt32BE(48));
  if (Math.abs(lat) > 85 || Math.abs(lon) > 180 || elevation < 0 || elevation > 5 || inc <= 0 || !levels) throw new Error('雷达参数无效');
  const packed = msg.subarray(120);
  const compression = msg.readUInt16BE(100);
  const size = msg.readUInt32BE(102);
  if (compression > 1 || (compression && (size < 30 || size > 4_000_000))) throw new Error('雷达压缩格式或长度不支持');
  const data = compression ? bzip.decode(packed, size) : packed;
  if (data.length < 30 || data.readInt16BE(0) !== -1 || data.readUInt16BE(2) !== 1 || data.readUInt32BE(4) !== data.length ||
      data.readUInt16BE(8) !== 1 || data.readInt16BE(10) !== -1 || data.readUInt16BE(16) !== 16) throw new Error('雷达径向数据块无效');
  const first = data.readUInt16BE(18), bins = data.readUInt16BE(20), rays = data.readUInt16BE(28);
  // Super-resolution products 153/154 have 250 m gates (1840/1200 for 460/300 km).
  // The packet's legacy scale factor in these products is 999, not the gate spacing.
  const gateKm = 0.25;
  if (!bins || first + bins > (product === 'N0G' ? 1200 : 1840) || !rays || rays > 800) throw new Error('雷达采样参数无效');
  const lookup = new Array<Buffer | undefined>(3600);
  let azimuthMin = 360, azimuthMax = 0, offset = 30;
  for (let i = 0; i < rays; i++) {
    if (offset + 6 > data.length) throw new Error('雷达径向报文截断');
    const length = data.readUInt16BE(offset), start = data.readUInt16BE(offset + 2), width = data.readUInt16BE(offset + 4);
    offset += 6;
    if (length < bins || offset + length > data.length || start >= 3600 || width < 1 || width > 30) throw new Error('无效雷达径向');
    const gates = data.subarray(offset, offset + bins);
    for (let j = 0; j < width; j++) lookup[(start + j) % 3600] = gates;
    azimuthMin = Math.min(azimuthMin, width / 10); azimuthMax = Math.max(azimuthMax, width / 10);
    offset += length;
  }
  const spacing = Number(step), maxRangeKm = (first + bins) * gateKm;
  const rangeDegrees = maxRangeKm / 111;
  const latitudeRadius = Math.ceil(rangeDegrees / spacing);
  const longitudeRadius = Math.ceil(rangeDegrees / Math.cos((Math.abs(lat) + rangeDegrees) * Math.PI / 180) / spacing);
  if (latitudeRadius * longitudeRadius > 8500) throw new Error('雷达网格范围过大');
  const axis = (center: number, count: number) => Array.from({ length: 2 * count + 1 }, (_, i) => +((Math.round(center / spacing) + i) * spacing).toFixed(2));
  const lats = axis(lat, latitudeRadius), lons = axis(lon, longitudeRadius);
  const rad = Math.PI / 180, phi = lat * rad;
  const values = lats.flatMap(y => lons.map(x => {
    const phi2 = y * rad, delta = wrapLongitude(x - lon) * rad;
    const h = Math.sin((phi2 - phi) / 2) ** 2 + Math.cos(phi) * Math.cos(phi2) * Math.sin(delta / 2) ** 2;
    const range = 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
    const az = Math.atan2(Math.sin(delta) * Math.cos(phi2), Math.cos(phi) * Math.sin(phi2) - Math.sin(phi) * Math.cos(phi2) * Math.cos(delta));
    const ray = lookup[(Math.floor(az / rad * 10) + 3600) % 3600];
    const value = ray?.[Math.floor(range / gateKm) - first];
    // 0 missing; 1 range folded for velocity. Do not blend across folded/missing gates or velocity signs.
    return value !== undefined && value >= 2 && value < 2 + levels ? +(min + (value - 2) * inc).toFixed(2) : null;
  }));
  return { lat, lon, elevation, gateKm, maxRangeKm, azimuthMin, azimuthMax, scanTime, productTime, lats, lons, values };
}
