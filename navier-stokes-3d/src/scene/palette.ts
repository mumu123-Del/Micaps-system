import * as THREE from 'three';
import type { BlowTerm } from '../sim/blowup';
import type { TermId } from '../sim/solver';

/** 青花（钴蓝）与釉里红（铜红），衬在青瓷色的台面上 */
export const INK = '#16245a';

export const TERM_COLOR: Record<TermId, string> = {
  dt: '#16245a',
  adv: '#2c62c9',
  gp: '#a92c23',
  dif: '#1f7059',
  f: '#a4660c',
};

export const BLOW_COLOR: Record<BlowTerm, string> = {
  dt: TERM_COLOR.dt,
  adv: TERM_COLOR.adv,
  stretch: TERM_COLOR.gp,
  dif: TERM_COLOR.dif,
};

export const RAMP: [number, string][] = [
  [0, '#16308a'],
  [0.22, '#4a70c2'],
  [0.4, '#c3d0e6'],
  [0.5, '#f4f5f0'],
  [0.6, '#efcdc3'],
  [0.78, '#cd6654'],
  [1, '#94201a'],
];

export const RAMP_CSS = `linear-gradient(90deg, ${RAMP.map(([t, c]) => `${c} ${t * 100}%`).join(', ')})`;

/** 256 × RGB 的线性空间查找表 */
export function divergingLUT() {
  const out = new Float32Array(256 * 3);
  const stops = RAMP.map(([t, c]) => {
    const n = parseInt(c.slice(1), 16);
    return [t, n >> 16, (n >> 8) & 255, n & 255];
  });
  const col = new THREE.Color();
  for (let i = 0; i < 256; i++) {
    const t = i / 255;
    let k = 0;
    while (k < stops.length - 2 && t > stops[k + 1][0]) k++;
    const a = stops[k];
    const b = stops[k + 1];
    const s = (t - a[0]) / (b[0] - a[0]);
    const m = (q: number) => (a[q] + (b[q] - a[q]) * s) / 255;
    col.setRGB(m(1), m(2), m(3), THREE.SRGBColorSpace);
    out.set([col.r, col.g, col.b], i * 3);
  }
  return out;
}
