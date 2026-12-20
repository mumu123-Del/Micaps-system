import { open, realpath, stat } from 'node:fs/promises';
import path from 'node:path';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const products = [
  { id: 'gfs', title: 'NOAA GFS · PRMSL', stem: 'gfs_prmsl' },
  { id: 'aifs', title: 'ECMWF AIFS · MSL', stem: 'aifs_msl' },
] as const;
const hours = [0, 6, 12, 18, 24];
const assets = products.flatMap(({ id, stem }) => [
  ...hours.map(hour => ({ id: `${id}-${hour}`, folder: 'idv_frames', name: `${stem}_${String(hour).padStart(3, '0')}.png`, type: 'image/png' })),
  { id: `${id}-animation`, folder: 'idv_animation', name: `idv_${stem}_realtime.gif`, type: 'image/gif' },
]);
const maxSize = 20 * 1024 * 1024;
const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };

async function resolveAsset(root: string, asset: (typeof assets)[number]) {
  const file = await realpath(path.join(root, asset.folder, asset.name));
  const relative = path.relative(root, file);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw new Error('Asset outside product directory');
  return file;
}

function validFile(info: { isFile: () => boolean; size: number }) {
  return info.isFile() && info.size > 0 && info.size <= maxSize;
}

export async function GET(request: Request) {
  const assetId = new URL(request.url).searchParams.get('asset');
  const asset = assets.find(entry => entry.id === assetId);
  if (assetId !== null && !asset) return Response.json({ error: 'Unknown IDV product' }, { status: 404, headers });
  try {
    const dir = process.env.MICAPS_IDV_PRODUCTS_DIR || '';
    if (!path.isAbsolute(dir)) throw Error('Configure MICAPS_IDV_PRODUCTS_DIR');
    const root = await realpath(dir);
    if (asset) {
      const file = await open(await resolveAsset(root, asset), 'r');
      try {
        const info = await file.stat();
        if (!validFile(info)) throw new Error('Invalid size');
        const bytes = Buffer.alloc(info.size);
        const { bytesRead } = await file.read(bytes, 0, bytes.length, 0);
        if (bytesRead !== info.size) throw new Error('Incomplete image');
        const signature = asset.type === 'image/png'
          ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          : /^GIF8[79]a$/.test(bytes.subarray(0, 6).toString('ascii'));
        if (!signature) throw new Error('Invalid image signature');
        return new Response(new Uint8Array(bytes), { headers: { ...headers, 'Content-Type': asset.type } });
      } finally { await file.close(); }
    }
    const entries = await Promise.all(assets.map(async asset => {
      try {
        const info = await stat(await resolveAsset(root, asset));
        return validFile(info) ? [asset.id, { id: asset.id, modifiedAt: info.mtime.toISOString(), revision: `${info.mtimeMs}-${info.size}` }] as const : null;
      } catch { return null; }
    }));
    const available = Object.fromEntries(entries.filter(entry => entry !== null));
    return Response.json({ checkedAt: new Date().toISOString(), products: products.map(({ id, title }) => ({
      id, title, frames: hours.flatMap(hour => available[`${id}-${hour}`] ? [{ ...available[`${id}-${hour}`], hour }] : []),
      animation: available[`${id}-animation`] ?? null,
    })) }, { headers });
  } catch {
    return Response.json({ error: asset ? 'IDV image unavailable' : 'IDV product directory unavailable' }, { status: asset ? 404 : 503, headers });
  }
}
