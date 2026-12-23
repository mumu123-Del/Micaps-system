// TSLD — Turbulence Spectral-Lattice Dynamics（湍流谱格动力学）
// Browser reference solver; mirrors public/algorithm/tsld.py.
//
//  • D2Q9 lattice Boltzmann: BGK collision + Guo forcing, periodic box
//  • random-phase spectral-lattice forcing: single-wave streamfunction modes
//    in a wavenumber band — divergence-free and zero-mean; phases are redrawn
//    every step so that energy cascades through triad interactions
//  • energy-feedback stabiliser (adaptive forcing amplitude, rms-velocity
//    target band [0.035, 0.07]) and a Mach limiter (|u| ≤ 0.28):
//    numerical safeguards, NOT physical closures
//  • diagnostics: energy, dissipation, η, λ, mass drift, E(k), phase-lock L
//
// Lattice units (dx = dt = 1).

import { computeSpectrum, type SpectrumResult } from "./fft";

export const CX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
export const CY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
export const W = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];
const CS2 = 1 / 3;
/** BGK stability floor for the relaxation time τ. */
export const TAU_MIN = 0.56;
/** Mach-limiter cap on |u| (Ma ≈ 0.48). */
const U_CAP = 0.28;

export interface TSLDParams {
  /** nominal Reynolds number, mapped to viscosity through uTarget */
  re: number;
  /** base forcing amplitude */
  forceAmp: number;
  /** forcing band lower edge (cycles per domain) */
  kMin: number;
  /** forcing band upper edge */
  kMax: number;
  /** white-noise perturbation — numerical injection that lifts the spectral tail */
  kick: number;
  /** target rms velocity used in the Re → ν mapping */
  uTarget: number;
}

export interface Diagnostics {
  energy: number;
  enstrophy: number;
  dissipation: number;
  urms: number;
  reMeasured: number;
  kolmogorovScale: number;
  taylorScale: number;
  massDrift: number;
  limiterHits: number;
  tau: number;
  nu: number;
  forceScale: number;
  step: number;
}

/** Forward-cascade fit range: just outside the forcing band up to the dissipation range. */
export function cascadeRange(kMax: number, N: number, M: number): [number, number] {
  const lo = Math.ceil(Math.SQRT2 * kMax) + 1;
  const hi = Math.max(lo + 6, Math.round(0.16 * N));
  return [lo, Math.min(hi, M / 2)];
}

export class TSLDSolver {
  readonly N: number;
  private f: Float64Array;
  private f2: Float64Array;
  private ux: Float64Array;
  private uy: Float64Array;
  private rho: Float64Array;
  private omegaField: Float64Array;
  private params: TSLDParams;
  private tau = 1;
  private nu = 1 / 6;
  private stepCount = 0;
  private forceScale = 0.3;
  private mass0 = 1;
  private limiterHits = 0;
  private modes: [number, number, number][] = [];
  private cosTab: Float64Array[] = [];
  private sinTab: Float64Array[] = [];
  private tabKey = "";
  private vortScale = 0;
  private speedScale = 0;

  constructor(N: number, params: Partial<TSLDParams> = {}) {
    this.N = N;
    const n2 = N * N;
    this.f = new Float64Array(9 * n2);
    this.f2 = new Float64Array(9 * n2);
    this.ux = new Float64Array(n2);
    this.uy = new Float64Array(n2);
    this.rho = new Float64Array(n2);
    this.omegaField = new Float64Array(n2);
    this.params = { re: 500, forceAmp: 0.02, kMin: 2, kMax: 4, kick: 0, uTarget: 0.055, ...params };
    this.applyViscosity();
    this.seedInitialField();
  }

  setParams(p: Partial<TSLDParams>) {
    Object.assign(this.params, p);
    if (p.re !== undefined || p.uTarget !== undefined) this.applyViscosity();
  }

  getParams(): TSLDParams {
    return { ...this.params };
  }

  get steps() {
    return this.stepCount;
  }

  private applyViscosity() {
    const { re, uTarget } = this.params;
    const nuTarget = (uTarget * this.N) / Math.max(30, re);
    this.tau = Math.min(3, Math.max(TAU_MIN, 3 * nuTarget + 0.5));
    this.nu = CS2 * (this.tau - 0.5);
  }

  private seedInitialField() {
    const N = this.N;
    const n2 = N * N;
    const modes = Array.from({ length: 8 }, () => ({
      kx: 1 + Math.floor(Math.random() * 5),
      ky: 1 + Math.floor(Math.random() * 5),
      ax: (Math.random() - 0.5) * 0.03,
      ay: (Math.random() - 0.5) * 0.03,
      px: Math.random() * 2 * Math.PI,
      py: Math.random() * 2 * Math.PI,
    }));
    let mass = 0;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const idx = y * N + x;
        let u = 0;
        let v = 0;
        for (const m of modes) {
          const th = (2 * Math.PI * (m.kx * x + m.ky * y)) / N + m.px;
          u += m.ax * Math.sin(th + m.py);
          v += m.ay * Math.cos(th);
        }
        this.ux[idx] = u;
        this.uy[idx] = v;
        this.rho[idx] = 1;
        const usq = u * u + v * v;
        for (let q = 0; q < 9; q++) {
          const eu = CX[q] * u + CY[q] * v;
          const val = W[q] * (1 + 3 * eu + 4.5 * eu * eu - 1.5 * usq);
          this.f[q * n2 + idx] = val;
          mass += val;
        }
      }
    }
    this.mass0 = mass;
    this.stepCount = 0;
    this.forceScale = 0.3;
    this.limiterHits = 0;
    this.vortScale = 0;
    this.speedScale = 0;
  }

  reset() {
    this.seedInitialField();
  }

  /** Forcing modes in the band (deduplicated) and cos/sin(k·r) lookup tables. */
  private rebuildForcing() {
    const { kMin, kMax } = this.params;
    const key = `${kMin},${kMax}`;
    if (key === this.tabKey) return;
    this.tabKey = key;
    const candidates: [number, number, number][] = [
      [kMin, kMax, 1.0], [kMax, kMin, 0.7], [kMin, kMin, 0.5],
      [kMax, kMax, 0.4], [kMin + 1, kMax, 0.35], [kMax, kMin + 1, 0.3],
    ];
    const seen = new Set<string>();
    this.modes = [];
    for (const [kx, ky, a] of candidates) {
      const k = `${kx},${ky}`;
      if (kx >= kMin && kx <= kMax && ky >= kMin && ky <= kMax && !seen.has(k)) {
        seen.add(k);
        this.modes.push([kx, ky, a]);
      }
    }
    const N = this.N;
    const g = (2 * Math.PI) / N;
    this.cosTab = [];
    this.sinTab = [];
    for (const [kx, ky] of this.modes) {
      const c = new Float64Array(N * N);
      const s = new Float64Array(N * N);
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const th = g * (kx * x + ky * y);
          c[y * N + x] = Math.cos(th);
          s[y * N + x] = Math.sin(th);
        }
      }
      this.cosTab.push(c);
      this.sinTab.push(s);
    }
  }

  /** One lattice time step: collide (BGK + Guo forcing) → stream → safeguards. */
  step() {
    this.rebuildForcing();
    const N = this.N;
    const n2 = N * N;
    const f = this.f;
    const f2 = this.f2;
    const omega = 1 / this.tau;
    const srcFac = 1 - 0.5 * omega;
    const amp = this.params.forceAmp * this.forceScale;
    const kickAmp = this.params.kick * amp;
    const g = (2 * Math.PI) / N;
    const nm = this.modes.length;
    // random phases: cos(θ+φ) = cosθ·cosφ − sinθ·sinφ with tabulated cosθ, sinθ
    const cc = new Float64Array(nm);
    const ss = new Float64Array(nm);
    const kxg = new Float64Array(nm);
    const kyg = new Float64Array(nm);
    for (let m = 0; m < nm; m++) {
      const [kx, ky, a] = this.modes[m];
      const ph = Math.random() * 2 * Math.PI;
      cc[m] = amp * a * Math.cos(ph);
      ss[m] = amp * a * Math.sin(ph);
      kxg[m] = kx * g;
      kyg[m] = ky * g;
    }
    const ct = this.cosTab;
    const st = this.sinTab;
    const uxA = this.ux;
    const uyA = this.uy;
    const rhoA = this.rho;

    // ---- collide ----
    for (let idx = 0; idx < n2; idx++) {
      let rho = 0;
      let mx = 0;
      let my = 0;
      for (let q = 0; q < 9; q++) {
        const v = f[q * n2 + idx];
        rho += v;
        mx += CX[q] * v;
        my += CY[q] * v;
      }
      let Fx = 0;
      let Fy = 0;
      for (let m = 0; m < nm; m++) {
        const c = cc[m] * ct[m][idx] - ss[m] * st[m][idx];
        Fx += c * kyg[m];
        Fy -= c * kxg[m];
      }
      if (kickAmp > 0) {
        Fx += kickAmp * (Math.random() - 0.5);
        Fy += kickAmp * (Math.random() - 0.5);
      }
      // Guo: macroscopic velocity carries the half-step force, u = (Σ c f + F/2) / ρ
      const ux = (mx + 0.5 * Fx) / rho;
      const uy = (my + 0.5 * Fy) / rho;
      rhoA[idx] = rho;
      uxA[idx] = ux;
      uyA[idx] = uy;
      const usq = ux * ux + uy * uy;
      const uF = ux * Fx + uy * Fy;
      for (let q = 0; q < 9; q++) {
        const eu = CX[q] * ux + CY[q] * uy;
        const eF = CX[q] * Fx + CY[q] * Fy;
        const feq = W[q] * rho * (1 + 3 * eu + 4.5 * eu * eu - 1.5 * usq);
        // Guo source S_q = w_q·[3 (c_q − u)·F + 9 (c_q·u)(c_q·F)], weighted by (1 − ω/2)
        const S = W[q] * (3 * (eF - uF) + 9 * eu * eF);
        const fq = f[q * n2 + idx];
        f2[q * n2 + idx] = fq - omega * (fq - feq) + srcFac * S;
      }
    }

    // ---- stream (periodic pull) ----
    for (let q = 0; q < 9; q++) {
      const ex = CX[q];
      const ey = CY[q];
      const base = q * n2;
      for (let y = 0; y < N; y++) {
        let sy = y - ey;
        if (sy < 0) sy += N;
        else if (sy >= N) sy -= N;
        const srow = base + sy * N;
        const drow = base + y * N;
        for (let x = 0; x < N; x++) {
          let sx = x - ex;
          if (sx < 0) sx += N;
          else if (sx >= N) sx -= N;
          f[drow + x] = f2[srow + sx];
        }
      }
    }

    this.limitVelocity();
    this.stepCount += 1;
    if (this.stepCount % 10 === 0) this.regulateForcing();
  }

  /** Energy-feedback stabiliser (every 10 steps): keep u_rms in [0.035, 0.07]. Numerical, not a closure. */
  private regulateForcing() {
    const n2 = this.N * this.N;
    let s = 0;
    for (let i = 0; i < n2; i++) s += this.ux[i] * this.ux[i] + this.uy[i] * this.uy[i];
    const urms = Math.sqrt(s / n2);
    if (urms > 0.07) this.forceScale = Math.max(0.05, this.forceScale * 0.9);
    else if (urms < 0.035) this.forceScale = Math.min(4, this.forceScale * 1.05);
  }

  /** Mach limiter: if max|u| > U_CAP, f ← f_eq(αu) + α·(f − f_eq(u)). Mass-conserving; rarely active. */
  private limitVelocity() {
    const n2 = this.N * this.N;
    const f = this.f;
    let umax2 = 0;
    for (let idx = 0; idx < n2; idx++) {
      let rho = 0;
      let mx = 0;
      let my = 0;
      for (let q = 0; q < 9; q++) {
        const v = f[q * n2 + idx];
        rho += v;
        mx += CX[q] * v;
        my += CY[q] * v;
      }
      const s2 = (mx * mx + my * my) / (rho * rho);
      if (s2 > umax2) umax2 = s2;
    }
    const umax = Math.sqrt(umax2);
    if (umax <= U_CAP) return;
    this.limiterHits += 1;
    const alpha = U_CAP / umax;
    for (let idx = 0; idx < n2; idx++) {
      let rho = 0;
      let mx = 0;
      let my = 0;
      for (let q = 0; q < 9; q++) {
        const v = f[q * n2 + idx];
        rho += v;
        mx += CX[q] * v;
        my += CY[q] * v;
      }
      const ux = mx / rho;
      const uy = my / rho;
      const usq = ux * ux + uy * uy;
      const ax = alpha * ux;
      const ay = alpha * uy;
      const asq = ax * ax + ay * ay;
      for (let q = 0; q < 9; q++) {
        const eu = CX[q] * ux + CY[q] * uy;
        const ea = CX[q] * ax + CY[q] * ay;
        const feq = W[q] * rho * (1 + 3 * eu + 4.5 * eu * eu - 1.5 * usq);
        const feqA = W[q] * rho * (1 + 3 * ea + 4.5 * ea * ea - 1.5 * asq);
        f[q * n2 + idx] = feqA + alpha * (f[q * n2 + idx] - feq);
      }
    }
  }

  /** Vorticity ω = ∂v/∂x − ∂u/∂y (central differences, periodic). */
  computeVorticity(): Float64Array {
    const N = this.N;
    const ux = this.ux;
    const uy = this.uy;
    const out = this.omegaField;
    for (let y = 0; y < N; y++) {
      const yu = y + 1 >= N ? 0 : y + 1;
      const yd = y - 1 < 0 ? N - 1 : y - 1;
      for (let x = 0; x < N; x++) {
        const xp = x + 1 >= N ? 0 : x + 1;
        const xm = x - 1 < 0 ? N - 1 : x - 1;
        out[y * N + x] = 0.5 * (uy[y * N + xp] - uy[y * N + xm]) - 0.5 * (ux[yu * N + x] - ux[yd * N + x]);
      }
    }
    return out;
  }

  diagnostics(): Diagnostics {
    const n2 = this.N * this.N;
    const om = this.computeVorticity();
    let e = 0;
    let om2 = 0;
    for (let i = 0; i < n2; i++) {
      e += this.ux[i] * this.ux[i] + this.uy[i] * this.uy[i];
      om2 += om[i] * om[i];
    }
    let mass = 0;
    for (let i = 0; i < 9 * n2; i++) mass += this.f[i];
    const energy = (0.5 * e) / n2;
    const meanOm2 = om2 / n2;
    const eps = this.nu * meanOm2;
    const urms = Math.sqrt(2 * energy);
    return {
      energy,
      enstrophy: 0.5 * meanOm2,
      dissipation: eps,
      urms,
      reMeasured: (urms * this.N) / this.nu,
      kolmogorovScale: eps > 0 ? Math.pow((this.nu * this.nu * this.nu) / eps, 0.25) : Infinity,
      taylorScale: eps > 0 ? Math.sqrt((this.nu * urms * urms) / eps) : Infinity,
      massDrift: Math.abs(mass - this.mass0) / this.mass0,
      limiterHits: this.limiterHits,
      tau: this.tau,
      nu: this.nu,
      forceScale: this.forceScale,
      step: this.stepCount,
    };
  }

  /** FFT size used for the spectrum: full resolution up to 128², block-averaged above. */
  spectrumResolution(): number {
    const N = this.N;
    return (N & (N - 1)) === 0 ? Math.min(N, 128) : 64;
  }

  spectrum(): SpectrumResult {
    const N = this.N;
    const M = this.spectrumResolution();
    const b = N / M;
    const sx = new Float64Array(M * M);
    const sy = new Float64Array(M * M);
    if (Number.isInteger(b)) {
      const inv = 1 / (b * b);
      for (let j = 0; j < M; j++) {
        for (let i = 0; i < M; i++) {
          let ax = 0;
          let ay = 0;
          for (let dy = 0; dy < b; dy++) {
            const row = (j * b + dy) * N + i * b;
            for (let dx = 0; dx < b; dx++) {
              ax += this.ux[row + dx];
              ay += this.uy[row + dx];
            }
          }
          sx[j * M + i] = ax * inv;
          sy[j * M + i] = ay * inv;
        }
      }
    } else {
      for (let j = 0; j < M; j++) {
        const ry = Math.floor((j * N) / M) * N;
        for (let i = 0; i < M; i++) {
          const idx = ry + Math.floor((i * N) / M);
          sx[j * M + i] = this.ux[idx];
          sy[j * M + i] = this.uy[idx];
        }
      }
    }
    return computeSpectrum(sx, sy, M);
  }

  /** Read-only views of the velocity field (do not mutate). */
  velocity(): { ux: Float64Array; uy: Float64Array } {
    return { ux: this.ux, uy: this.uy };
  }

  /** Normalised field for rendering: [-1, 1] for diverging maps, [0, 1] for speed. */
  fieldFor(kind: "vorticity" | "speed" | "pressure"): Float32Array {
    const n2 = this.N * this.N;
    const out = new Float32Array(n2);
    if (kind === "vorticity") {
      const om = this.computeVorticity();
      let max = 0;
      for (let i = 0; i < n2; i++) max = Math.max(max, Math.abs(om[i]));
      this.vortScale = this.vortScale > 0 ? 0.9 * this.vortScale + 0.1 * max : max;
      const s = this.vortScale > 0 ? 1 / (0.85 * this.vortScale) : 1;
      for (let i = 0; i < n2; i++) out[i] = Math.max(-1, Math.min(1, om[i] * s));
    } else if (kind === "speed") {
      let max = 0;
      for (let i = 0; i < n2; i++) {
        const sp = Math.sqrt(this.ux[i] * this.ux[i] + this.uy[i] * this.uy[i]);
        if (sp > max) max = sp;
      }
      this.speedScale = this.speedScale > 0 ? 0.9 * this.speedScale + 0.1 * max : max;
      const s = this.speedScale > 0 ? 1 / (1.05 * this.speedScale) : 1;
      for (let i = 0; i < n2; i++) {
        out[i] = Math.min(1, Math.sqrt(this.ux[i] * this.ux[i] + this.uy[i] * this.uy[i]) * s);
      }
    } else {
      let mn = Infinity;
      let mx = -Infinity;
      for (let i = 0; i < n2; i++) {
        const p = this.rho[i];
        if (p < mn) mn = p;
        if (p > mx) mx = p;
      }
      const mid = 0.5 * (mn + mx);
      const half = Math.max(0.5 * (mx - mn), 1e-12);
      for (let i = 0; i < n2; i++) out[i] = Math.max(-1, Math.min(1, (this.rho[i] - mid) / half));
    }
    return out;
  }
}
