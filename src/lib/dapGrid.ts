import type { ArchiveGrid } from './archiveGrid';
export type DapVariable = {
  name: string;
  unit: string;
  axes: { name: string; size: number; unit: string; calendar: string }[];
  missing: number[];
  scale: number;
  offset: number;
};
export function discover(dds: string, das: string) {
  const attrs = new Map<string, string>();
  for (const [, name, body] of das.matchAll(/\b(\w+)\s*\{([^{}]*)\}/g)) attrs.set(name, body);
  const attr = (id: string, k: string) =>
    new RegExp(`\\b${k}\\s+(?:"([^";]*)"|([^;]+));`)
      .exec(attrs.get(id) ?? '')
      ?.slice(1)
      .find((x) => x !== undefined)
      ?.trim() ?? '';
  const result: DapVariable[] = [];
  for (const [, name, dims] of dds.matchAll(
    /Grid\s*\{\s*ARRAY:\s*(?:Float(?:32|64)|U?Int(?:16|32)|Byte)\s+([A-Za-z_]\w*)([^;]+);\s*MAPS:/gi,
  )) {
    const axes = Array.from(dims.matchAll(/\[(\w+)\s*=\s*(\d+)\]/g), ([, id, n]) => ({
      name: id,
      size: Number(n),
      unit: attr(id, 'units'),
      calendar: attr(id, 'calendar'),
    }));
    if (
      axes.length < 2 ||
      axes.length > 6 ||
      axes.some((a) => !a.size || a.size > 10000000) ||
      !/^degrees?_north$/i.test(axes.at(-2)!.unit) ||
      !/^degrees?_east$/i.test(axes.at(-1)!.unit)
    )
      continue;
    const missing = ['_FillValue', 'missing_value']
      .flatMap((k) => attr(name, k).split(','))
      .filter(Boolean)
      .map(Number);
    const scale = Number(attr(name, 'scale_factor') || 1),
      offset = Number(attr(name, 'add_offset') || 0);
    if (!Number.isFinite(scale + offset) || missing.some((x) => !Number.isFinite(x) && !Number.isNaN(x)))
      continue;
    result.push({ name, unit: attr(name, 'units'), axes, missing, scale, offset });
    if (result.length === 500) break;
  }
  return result;
}
export function subset(v: DapVariable, indices: number[]) {
  if (indices.length !== v.axes.length - 2) throw Error();
  const ranges = v.axes.map(({ size }, i) => {
    if (i < indices.length) {
      const j = indices[i];
      if (!Number.isInteger(j) || j < 0 || j >= size) throw Error();
      return { start: j, end: j, stride: 1, n: 1 };
    }
    const stride = Math.ceil(size / 160);
    return { start: 0, end: size - 1, stride, n: Math.ceil(size / stride) };
  });
  const query = v.name + ranges.map((r) => `[${r.start}:${r.stride}:${r.end}]`).join('');
  function decode(text: string): ArchiveGrid {
    const lines = text
      .replaceAll('\r', '')
      .split('\n')
      .map((s) => s.trim());
    const coords = v.axes.map((a, i) => {
      const n = ranges[i].n,
        pos = lines.indexOf(`${v.name}.${a.name}[${n}]`);
      if (pos < 0) throw Error();
      const c = lines[pos + 1].split(',').map((x) => (x.trim() ? Number(x) : NaN));
      if (c.length !== n || !c.every(Number.isFinite)) throw Error();
      return c;
    });
    const [y, x] = coords.slice(-2),
      width = x.length,
      height = y.length;
    function step(c: number[]) {
      const d = (c.at(-1)! - c[0]) / (c.length - 1);
      if (
        !Number.isFinite(d) ||
        d === 0 ||
        c.some((a, i) => Math.abs(a - c[0] - d * i) > Math.max(0.0001, Math.abs(d) * 0.001))
      )
        throw Error();
      return d;
    }
    const dx = step(x),
      dy = step(y);
    if (dx <= 0 || x.some((n) => Math.abs(n) > 360) || y.some((n) => Math.abs(n) > 90)) throw Error();
    let valid = '';
    const labels = indices.map((_, i) => {
      const a = v.axes[i],
        n = coords[i][0];
      const m = /^(seconds?|minutes?|hours?|days?) since (.+)$/i.exec(a.unit);
      if (m && ['', 'standard', 'gregorian', 'proleptic_gregorian'].includes(a.calendar)) {
        const base = m[2].replace(' UTC', 'Z').replace(' ', 'T');
        const factor = { s: 1, m: 60, h: 3600, d: 86400 }[m[1][0].toLowerCase()]!;
        valid = new Date(
          Date.parse(base.includes('T') && !/(Z|[+-]\d\d:?\d\d)$/.test(base) ? base + 'Z' : base) +
            n * 1000 * factor,
        ).toISOString();
        return a.name;
      }
      return `${a.name}=${n} ${a.unit}`;
    });
    const start = lines.indexOf(`${v.name}.${v.name}` + ranges.map((r) => `[${r.n}]`).join(''));
    if (start < 0) throw Error();
    const values: (number | null)[] = [];
    for (let j = 0; j < height; j++) {
      const [idx, ...row] = lines[start + 1 + j].split(',');
      if (idx !== '[0]'.repeat(indices.length) + `[${j}]` || row.length !== width) throw Error();
      for (const token of row) {
        const a = Number(token),
          b = a * v.scale + v.offset;
        values.push(token.trim() && Number.isFinite(b) && !v.missing.includes(a) ? b : null);
      }
    }
    if (!values.some((x) => x !== null)) throw Error();
    return {
      field: `${v.name} · ${labels.join(' · ')} · 抽样步长 ${ranges.at(-1)!.stride}×${ranges.at(-2)!.stride}`,
      unit: v.unit,
      valid,
      width,
      height,
      lat: y[0],
      lon: x[0],
      dx,
      dy,
      wrap: Math.abs(width * dx - 360) < 0.0001,
      values,
    };
  }
  return { query, decode };
}
