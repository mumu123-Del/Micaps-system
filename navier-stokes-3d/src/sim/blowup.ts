/**
 * 三维不可压缩 Navier–Stokes 方程的一个精确爆破解：时变拉伸下的 Burgers 涡
 * （Moffatt 2000；Moffatt & Kimura, J. Fluid Mech. 861, 2019, §2.1，原文以 μ 记此处的 c）
 *
 *   u = ( −a r/2,  Γ/(2πr)·(1 − e^{−r²/δ²}),  a z ),   a(t) = c/(T−t)
 *   δ² = 4ν(T−t)/(c−1),   c > 1
 *
 * 单位：时间 T，长度 √(νT)。记 s = (T−t)/T，q = r²/δ²，Re = Γ/ν。
 */

export type BlowTerm = 'dt' | 'adv' | 'stretch' | 'dif';
export type BlowField = BlowTerm | 'omega' | 'swirl';

export interface BlowParams {
  c: number;
  re: number;
}

export const BLOW_TERMS: BlowTerm[] = ['dt', 'adv', 'stretch', 'dif'];
export const S_MIN = 1e-3;

/** δ² = K·s */
export const coreK = (c: number) => 4 / (c - 1);

/** (1−e^{−q})/√q 的最大值，在 q ≈ 1.2564 处取得 */
const SWIRL_MAX = 0.638173;

/** 各量随 s 发散的幂次：量 ∝ s^{−k} */
export const EXPONENT: Record<BlowField, number> = {
  omega: 1,
  swirl: 0.5,
  dt: 2,
  adv: 2,
  stretch: 2,
  dif: 2,
};

/** 涡量方程各项除以 ω/(T−t)，与时间无关 */
export function ratio(id: BlowTerm, q: number, c: number): number {
  switch (id) {
    case 'dt':
      return 1 - q;
    case 'adv':
      return c * q;
    case 'stretch':
      return c;
    case 'dif':
      return (c - 1) * (q - 1);
  }
}

/** 归一化剖面。四项共用同一把尺（拉伸项的峰值 = 1），因此可以直接比较 */
export function shape(id: BlowField, q: number, c: number): number {
  if (id === 'swirl') return q < 1e-8 ? 0 : (1 - Math.exp(-q)) / Math.sqrt(q) / SWIRL_MAX;
  const e = Math.exp(-q);
  return id === 'omega' ? e : (e * ratio(id, q, c)) / c;
}

export const omegaPeak = (p: BlowParams, s: number) => p.re / (Math.PI * coreK(p.c) * s);

/** 剖面取 1 时对应的实际数值。单位依次为 1/T、√(ν/T)、1/T² */
export function peak(id: BlowField, p: BlowParams, s: number): number {
  if (id === 'omega') return omegaPeak(p, s);
  if (id === 'swirl') return (SWIRL_MAX * p.re) / (2 * Math.PI * Math.sqrt(coreK(p.c) * s));
  return (p.c * omegaPeak(p, s)) / s;
}

export const coreRadius = (c: number, s: number) => Math.sqrt(coreK(c) * s);

/** 直角坐标下的速度，仅用于独立验证 */
export function velocity(p: BlowParams, x: number, y: number, z: number, t: number): [number, number, number] {
  const s = 1 - t;
  const a = p.c / s;
  const r2 = x * x + y * y;
  const d2 = coreK(p.c) * s;
  const w = r2 < 1e-12 ? 1 / d2 : -Math.expm1(-r2 / d2) / r2;
  const g = (p.re / (2 * Math.PI)) * w;
  return [(-a * x) / 2 - g * y, (-a * y) / 2 + g * x, a * z];
}
