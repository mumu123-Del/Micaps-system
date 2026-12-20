import { z } from 'zod';
const channel = z.array(z.number().min(0).max(1)).min(2).max(1024);
export const paletteSchema = z
  .object({ name: z.string().min(1).max(120), channels: z.array(channel).min(3).max(4) })
  .refine((p) => p.channels.every((c) => c.length === p.channels[0].length));
export type Palette = z.infer<typeof paletteSchema>;
export const standard: Palette = {
  name: 'MICAPS',
  channels: [
    [0.1, 0.15, 1],
    [0.3, 0.94, 0.31],
    [1, 0.83, 0.06],
  ],
};
// Read numeric data only. Never invoke the IDV object decoder on imported files.
export async function pluginTables(f: File) {
  if (f.size > 2097152) throw Error();
  if (!/\.(jar|zip)$/i.test(f.name)) return parseTables(await f.text());
  const { default: JSZip } = await import('jszip');
  const archive = await JSZip.loadAsync(await f.arrayBuffer());
  const entries = Object.values(archive.files).filter(
    (e) => !e.dir && /(^|\/)colortables?\.xml$/i.test(e.name),
  );
  if (entries.length !== 1) throw Error();
  const bytes = await new Promise<Uint8Array>((resolve, reject) => {
    const entry=entries[0] as typeof entries[number] & {internalStream(type:'uint8array'):import('jszip').JSZipStreamHelper<Uint8Array>};
    const stream = entry.internalStream('uint8array');
    const out = new Uint8Array(2097152);
    let n = 0;
    stream
      .on('data', (chunk) => {
        if (n + chunk.length > out.length) {
          stream.pause();
          reject(Error());
          return;
        }
        out.set(chunk, n);
        n += chunk.length;
      })
      .on('error', reject)
      .on('end', () => resolve(out.subarray(0, n)))
      .resume();
  });
  return parseTables(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}
export function parseTables(xml: string) {
  if (xml.length > 2097152 || /<!DOCTYPE|<!ENTITY/i.test(xml)) throw Error();
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) throw Error();
  const tables = Array.from(doc.querySelectorAll('object[class="ucar.unidata.util.ColorTable"]'));
  if (!tables.length || tables.length > 128) throw Error();
  const numeric = tables.filter((table) => !table.querySelector('parray:not([length])'));
  if (!numeric.length) throw Error();
  const palettes = numeric.map((table) => {
    const name = table.querySelector(':scope > property[name="Name"] > string')?.textContent?.trim();
    const array = table.querySelector(':scope > property[name="Table"] > array[class="[F"]');
    if (!array || array.children.length !== Number(array.getAttribute('length'))) throw Error();
    const channels = Array.from(array.children, (c) => {
      if (!c.matches('parray[class="float"]') || c.children.length) throw Error();
      const tokens = (c.textContent ?? '').split(',');
      if (tokens.length !== Number(c.getAttribute('length')) || tokens.length > 1024) throw Error();
      return tokens.map((t) => (t.trim() ? Number(t) : NaN));
    });
    return paletteSchema.parse({ name, channels });
  });
  return { palettes, skipped: tables.length - numeric.length };
}
export function encodeTable(p: Palette) {
  const { name, channels } = paletteSchema.parse(p);
  const safe = name.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return `<object class="java.util.ArrayList"><method name="add"><object class="ucar.unidata.util.ColorTable"><property name="Name"><string>${safe}</string></property><property name="Category"><string>MICAPS</string></property><property name="Table"><array class="[F" length="${channels.length}">${channels.map((c) => `<parray class="float" length="${c.length}">${c.join(',')}</parray>`).join('')}</array></property></object></method></object>`;
}
export function rgba(p: Palette, i: number) {
  return [p.channels[0][i] * 255, p.channels[1][i] * 255, p.channels[2][i] * 255, p.channels[3]?.[i] ?? 1];
}
