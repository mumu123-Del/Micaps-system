// Iterative radix-2 Cooley–Tukey FFT + spectral diagnostics for TSLD.
// Used to compute the kinetic-energy spectrum E(k) and the phase-lock
// index between adjacent wavenumber shells (the "谱格锁相" observable).

export function fft1d(re: Float64Array, im: Float64Array, inverse = false): void {
  const n = re.length;
  // bit-reversal permutation
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / len;
    const wlenRe = Math.cos(ang);
    const wlenIm = Math.sin(ang);
    const half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let wRe = 1;
      let wIm = 0;
      for (let k = 0; k < half; k++) {
        const uRe = re[i + k];
        const uIm = im[i + k];
        const vRe = re[i + k + half] * wRe - im[i + k + half] * wIm;
        const vIm = re[i + k + half] * wIm + im[i + k + half] * wRe;
        re[i + k] = uRe + vRe;
        im[i + k] = uIm + vIm;
        re[i + k + half] = uRe - vRe;
        im[i + k + half] = uIm - vIm;
        const nwRe = wRe * wlenRe - wIm * wlenIm;
        const nwIm = wRe * wlenIm + wIm * wlenRe;
        wRe = nwRe;
        wIm = nwIm;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

/** 2-D FFT of a real field (size N×N, N must be a power of two). */
export function fft2Real(field: Float64Array, N: number): { re: Float64Array; im: Float64Array } {
  const re = Float64Array.from(field);
  const im = new Float64Array(N * N);
  const rowRe = new Float64Array(N);
  const rowIm = new Float64Array(N);
  // rows
  for (let y = 0; y < N; y++) {
    const off = y * N;
    for (let x = 0; x < N; x++) {
      rowRe[x] = re[off + x];
      rowIm[x] = 0;
    }
    fft1d(rowRe, rowIm);
    for (let x = 0; x < N; x++) {
      re[off + x] = rowRe[x];
      im[off + x] = rowIm[x];
    }
  }
  // columns
  for (let x = 0; x < N; x++) {
    for (let y = 0; y < N; y++) {
      rowRe[y] = re[y * N + x];
      rowIm[y] = im[y * N + x];
    }
    fft1d(rowRe, rowIm);
    for (let y = 0; y < N; y++) {
      re[y * N + x] = rowRe[y];
      im[y * N + x] = rowIm[y];
    }
  }
  return { re, im };
}

export interface SpectrumResult {
  ks: number[];
  E: number[]; // shell-averaged energy spectrum, sum(E) = kinetic energy
  phaseLock: number; // 0..1, mean cos(Δφ) between adjacent dyadic bands
  totalEnergy: number;
}

/**
 * Compute shell-averaged energy spectrum E(k) from velocity fields
 * sampled on an N×N (power-of-two) grid, plus the phase-lock index.
 */
export function computeSpectrum(ux: Float64Array, uy: Float64Array, N: number): SpectrumResult {
  const fx = fft2Real(ux, N);
  const fy = fft2Real(uy, N);
  const kmax = N / 2;
  const shellEnergy = new Float64Array(kmax + 1);
  const shellCount = new Float64Array(kmax + 1);

  // phase maps keyed by direction bin (24 bins) for two dyadic bands
  const bandA1 = 2, bandA2 = 4; // k in [2,4]
  const bandB1 = 4, bandB2 = 8; // k in [4,8]
  const phaseA = new Map<number, number[]>(); // key -> [sumCos, sumSin, count]
  let lockAcc = 0;
  let lockCnt = 0;

  const norm = 1 / (N * N * N * N); // Parseval (2D DFT): < |u|^2> = sum |u_k|^2 / N^4 // Parseval normalisation: <|u|^2> = sum |u_k|^2 / N^2

  for (let j = 0; j < N; j++) {
    const ky = j <= N / 2 ? j : j - N;
    for (let i = 0; i < N; i++) {
      const kx = i <= N / 2 ? i : i - N;
      const k = Math.round(Math.hypot(kx, ky));
      if (k > kmax) continue;
      const idx = j * N + i;
      const mag2 = (fx.re[idx] * fx.re[idx] + fx.im[idx] * fx.im[idx] +
                    fy.re[idx] * fy.re[idx] + fy.im[idx] * fy.im[idx]) * norm;
      shellEnergy[k] += mag2;
      shellCount[k] += 1;

      if (k >= 1) {
        const angle = Math.atan2(ky, kx);
        const dirKey = ((Math.round(((angle + Math.PI) / (2 * Math.PI)) * 24)) % 24 + 24) % 24;
        if (k >= bandA1 && k <= bandA2) {
          const ph = Math.atan2(fx.im[idx], fx.re[idx]);
          const rec = phaseA.get(dirKey) ?? [0, 0, 0];
          rec[0] += Math.cos(ph);
          rec[1] += Math.sin(ph);
          rec[2] += 1;
          phaseA.set(dirKey, rec);
        } else if (k >= bandB1 && k <= bandB2) {
          const phB = Math.atan2(fy.im[idx], fy.re[idx]);
          const rec = phaseA.get(dirKey);
          if (rec && rec[2] > 0) {
            const phA = Math.atan2(rec[1], rec[0]);
            lockAcc += Math.cos(phB - phA);
            lockCnt += 1;
          }
        }
      }
    }
  }

  const ks: number[] = [];
  const E: number[] = [];
  for (let k = 1; k <= kmax; k++) {
    if (shellCount[k] > 0) {
      ks.push(k);
      E.push(0.5 * shellEnergy[k]); // shellEnergy already holds the shell sum
    }
  }
  let totalEnergy = 0;
  for (const v of E) totalEnergy += v;

  return {
    ks,
    E,
    phaseLock: lockCnt > 0 ? Math.max(0, Math.min(1, lockAcc / lockCnt)) : 0,
    totalEnergy,
  };
}

/** Log–log least-squares slope of E(k) over k in [kLo, kHi]. */
export function fitSlope(ks: number[], E: number[], kLo: number, kHi: number): number | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < ks.length; i++) {
    if (ks[i] >= kLo && ks[i] <= kHi && E[i] > 0) {
      xs.push(Math.log(ks[i]));
      ys.push(Math.log(E[i]));
    }
  }
  if (xs.length < 4) return null;
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return den === 0 ? null : num / den;
}
