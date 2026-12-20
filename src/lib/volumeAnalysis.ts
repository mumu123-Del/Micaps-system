import type { Volume } from './volume';
export const analyses = {
  raw: '原始场',
  anomaly: '相对本层格点均值偏差',
  standardized: '逐层标准化偏差',
  difference: '相邻层差（本层减前层）',
  spread: '五点极差',
  smooth: '水平五点平滑',
  gradient: '垂直梯度（每千位势米）',
};
export type Analysis = keyof typeof analyses;
export function derive(d: Volume, kind: Analysis): Volume {
  if (kind === 'raw') return d;
  const { width: w, height: h, values: v } = d,
    n = w * h;
  const values = Array<number | null>(v.length).fill(null);
  if (kind === 'gradient' && (d.vertical !== 'geopotential' || d.levelUnit !== 'gpm'))
    throw Error('需要位势高度轴');
  for (let k = 0; k < d.levels.length; k++) {
    const start = k * n;
    let sum = 0,
      count = 0;
    let mean = 0,
      m2 = 0;
    if (kind === 'anomaly' || kind === 'standardized')
      for (let i = start; i < start + n; i++) {
        const a = v[i];
        if (a !== null) {
          sum += a;
          count++;
          const delta = a - mean;
          mean += delta / count;
          m2 += delta * (a - mean);
        }
      }
    for (let i = start; i < start + n; i++) {
      const a = v[i];
      if (a === null) continue;
      if (kind === 'anomaly') values[i] = a - sum / count;
      else if (kind === 'standardized') {
        if (m2 > 0) values[i] = (a - mean) / Math.sqrt(m2 / count);
      } else if (kind === 'difference') {
        const prev = v[i - n];
        if (prev != null) values[i] = a - prev;
      } else if (kind === 'gradient') {
        const b = v[i - n],
          c = v[i + n];
        if (b == null || c == null) continue;
        const dz = d.levels[k + 1] - d.levels[k - 1];
        if (!(d.levels[k - 1] < d.levels[k] && d.levels[k] < d.levels[k + 1])) throw Error('高度轴顺序异常');
        values[i] = ((c - b) * 1000) / dz;
      } else {
        const x = i % w,
          y = Math.floor((i - start) / w);
        if (!y || y === h - 1 || (!d.globe && (!x || x === w - 1))) continue;
        const l = v[x ? i - 1 : i + w - 1],
          r = v[x === w - 1 ? i - w + 1 : i + 1],
          b = v[i - w],
          t = v[i + w];
        if (l !== null && r !== null && b !== null && t !== null)
          values[i] =
            kind === 'spread'
              ? Math.max(a, l, r, b, t) - Math.min(a, l, r, b, t)
              : (4 * a + l + r + b + t) / 8;
      }
    }
  }
  if (!values.some((x) => x !== null) || values.some((x) => x !== null && !Number.isFinite(x)))
    throw Error('没有足够的有效邻点');
  return {
    ...d,
    values,
    field: `${analyses[kind]} · ${d.field}`.slice(0, 240),
    source: undefined,
    unit: kind === 'standardized' ? '1' : kind === 'gradient' ? `${d.unit}/1000 gpm`.slice(0, 120) : d.unit,
  };
}
