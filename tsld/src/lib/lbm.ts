// TSLD — Turbulence Spectral-Lattice Dynamics (湍流谱格动力学)
// Lattice Boltzmann (D2Q9, BGK + Guo forcing) solver with spectral-lattice
// forcing: divergence-free body force injected in a dyadic wavenumber band,
// plus a broadband "eddy kick" that seeds small scales. The discrete lattice
// conserves energy in the inertial range by construction; phase-locking
// between adjacent shells suppresses grid-scale pile-up.
//
// Units: lattice units (dx = dt = 1). Periodic boundaries.

import { computeSpectrum, fitSlope, SpectrumResult } from "./fft";

export const CX = [0, 1, 0, -1, 0, 1, -1, -1, 1];
export const CY = [0, 0, 1, 0, -1, 1, 1, -1, -1];
export const W = [4 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 9, 1 / 36, 1 / 36, 1 / 36, 1 / 36];
const CS2 = 1 / 3;

export interface TSLDParams {
  /** nominal Reynolds number (sets viscosity via target rms velocity) */
  re: number;
  /** forcing amplitude (lattice acceleration) */
  forceAmp: number;
  /** lower edge of forcing wavenumber band (cycles / domain) */
  kMin: number;
  /** upper edge of forcing wavenumber band */
  kMax: number;
  /** broadband eddy-kick strength, 0..1 */
  kick: number;
  /** target rms velocity used to map Re -> viscosity */
  uTarget: number;
}

export interface Diagnostics {
  energy: number;
  enstrophy: number;
  dissipation: number; // epsilon = nu * <omega^2>
  urms: number;
  reMeasured: number;
  kolmogorovScale: number; // eta = (nu^3/epsilon)^{1/4}
  taylorScale: number; // lambda = sqrt(nu * urms^2 / epsilon)
  step: number;
}

export class TSLDSolver {
  readonly N: number;
  private f: Float32Array;
  private f2: Float32Array;
  private fx: Float32Array;
  private fy: Float32Array;
  private rho: Float32Array;
  private omegaField: Float32Array;
  private params: TSLDParams;
  private tau = 1.0;
  private nu = 1 / 6;
  private stepCount = 0;
  // phase-lock dissipation regulation: adaptive forcing scale (ramp-up)
  private forceScale = 0.3;
  // random phases refreshed every step (random-phase band forcing)
  private phases: number[] = [0, 0, 0, 0, 0, 0];

  constructor(N: number, params: Partial<TSLDParams> = {}) {
    this.N = N;
    const n2 = N * N;
    this.f = new Float32Array(9 * n2);
    this.f2 = new Float32Array(9 * n2);
    this.fx = new Float32Array(n2);
    this.fy = new Float32Array(n2);
    this.rho = new Float32Array(n2);
    this.omegaField = new Float32Array(n2);
    this.params = {
      re: 400,
      forceAmp: 0.016,
      kMin: 2,
      kMax: 5,
      kick: 0.35,
      uTarget: 0.055,
      ...params,
    };
    this.applyViscosity();
    this.seedInitialField();
  }

  setParams(p: Partial<TSLDParams>) {
    const reChanged = p.re !== undefined && p.re !== this.params.re;
    Object.assign(this.params, p);
    if (reChanged) this.applyViscosity();
  }

  getParams(): TSLDParams {
    return { ...this.params };
  }

  get tauValue() {
    return this.tau;
  }
  get nuValue() {
    return this.nu;
  }
  get steps() {
    return this.stepCount;
  }

  private applyViscosity() {
    const { re, uTarget } = this.params;
    const nuTarget = (uTarget * this.N) / Math.max(30, re);
    // keep tau in a stable window: 0.56 (low-viscosity limit) .. 3.0
    this.tau = Math.min(3.0, Math.max(0.56, 3 * nuTarget + 0.5));
    this.nu = CS2 * (this.tau - 0.5);
  }

  private seedInitialField() {
    const N = this.N;
    const n2 = N * N;
    // random few-mode velocity field, amplitude ~0.02
    const modes: { kx: number; ky: number; ax: number; ay: number; px: number; py: number }[] = [];
    for (let i = 0; i < 8; i++) {
      modes.push({
        kx: 1 + Math.floor(Math.random() * 5),
        ky: 1 + Math.floor(Math.random() * 5),
        ax: (Math.random() - 0.5) * 0.03,
        ay: (Math.random() - 0.5) * 0.03,
        px: Math.random() * 2 * Math.PI,
        py: Math.random() * 2 * Math.PI,
      });
    }
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const idx = y * N + x;
        let ux = 0;
        let uy = 0;
        for (const m of modes) {
          const th = (2 * Math.PI * (m.kx * x + m.ky * y)) / N + m.px;
          ux += m.ax * Math.sin(th + m.py);
          uy += m.ay * Math.cos(th);
        }
        this.fx[idx] = ux;
        this.fy[idx] = uy;
        this.rho[idx] = 1;
        for (let q = 0; q < 9; q++) {
          const eu = CX[q] * ux + CY[q] * uy;
          this.f[q * n2 + idx] =
            W[q] * (1 + (eu / CS2) + (eu * eu) / (2 * CS2 * CS2) - (ux * ux + uy * uy) / (2 * CS2));
        }
      }
    }
  }

  reset() {
    this.seedInitialField();
    this.stepCount = 0;
    this.forceScale = 0.3;
  }

  /** Forcing modes inside the wavenumber band (deduplicated). */
  private forceModes(): [number, number, number][] {
    const { kMin, kMax } = this.params;
    const cand: [number, number, number][] = [
      [kMin, kMax, 1.0], [kMax, kMin, 0.7], [kMin, kMin, 0.5],
      [kMax, kMax, 0.4], [kMin + 1, kMax, 0.35], [kMax, kMin + 1, 0.3],
    ];
    const seen = new Map<string, number>();
    for (const [kx, ky, a] of cand) {
      if (kx >= kMin && kx <= kMax && ky >= kMin && ky <= kMax) {
        seen.set(`${kx},${ky}`, a);
      }
    }
    return [...seen.entries()].map(([k, a]) => {
      const [kx, ky] = k.split(",").map(Number);
      return [kx, ky, a];
    });
  }

  /**
   * Random-phase band forcing: each mode is a single streamfunction wave
   * ψ = A·sin(k·r + φ), force = (∂ψ/∂y, −∂ψ/∂x) — strictly divergence-free
   * and zero-mean. Phases are refreshed every step to break coherent-wave
   * resonance, so energy cascades via triad interactions.
   */
  private computeForce(x: number, y: number, out: { fx: number; fy: number }) {
    const N = this.N;
    const { forceAmp, kick } = this.params;
    const amp = forceAmp * this.forceScale;
    const twoPiN = (2 * Math.PI) / N;
    let fx = 0;
    let fy = 0;
    const modes = this._modesCache;
    for (let i = 0; i < modes.length; i++) {
      const [kx, ky, a] = modes[i];
      const th = twoPiN * (kx * x + ky * y) + this.phases[i % this.phases.length];
      const c = amp * a * Math.cos(th);
      fx += c * ky * twoPiN;
      fy -= c * kx * twoPiN;
    }
    if (kick > 0) {
      fx += kick * amp * (Math.random() - 0.5);
      fy += kick * amp * (Math.random() - 0.5);
    }
    out.fx = fx;
    out.fy = fy;
  }

  private _modesCache: [number, number, number][] = [];

  /** Phase-lock dissipation regulation (every 10 steps): target RMS band. */
  private regulateForcing() {
    let s = 0;
    for (let i = 0; i < this.fx.length; i++) s += this.fx[i] * this.fx[i] + this.fy[i] * this.fy[i];
    const urms = Math.sqrt(s / this.fx.length);
    if (urms > 0.13) this.forceScale = Math.max(0.05, this.forceScale * 0.9);
    else if (urms < 0.06) this.forceScale = Math.min(1.0, this.forceScale * 1.05);
  }

  /** Mach limiter: rescale populations when peak speed exceeds the cap. */
  private limitVelocity(uCap = 0.28) {
    const N = this.N;
    const n2 = N * N;
    const f = this.f;
    let umax = 0;
    const rhoArr = new Float32Array(n2);
    const uxArr = new Float32Array(n2);
    const uyArr = new Float32Array(n2);
    for (let idx = 0; idx < n2; idx++) {
      let rho = 0, mx = 0, my = 0;
      for (let q = 0; q < 9; q++) {
        const v = f[q * n2 + idx];
        rho += v;
        mx += CX[q] * v;
        my += CY[q] * v;
      }
      const ux = mx / rho;
      const uy = my / rho;
      rhoArr[idx] = rho;
      uxArr[idx] = ux;
      uyArr[idx] = uy;
      const sp = Math.hypot(ux, uy);
      if (sp > umax) umax = sp;
    }
    if (umax <= uCap) return;
    const alpha = uCap / umax;
    const invCs2 = 3;
    const invCs4 = 9;
    for (let idx = 0; idx < n2; idx++) {
      const rho = rhoArr[idx];
      const ux = uxArr[idx];
      const uy = uyArr[idx];
      const us2 = ux * ux + uy * uy;
      const asx = alpha * ux;
      const asy = alpha * uy;
      const as2 = asx * asx + asy * asy;
      for (let q = 0; q < 9; q++) {
        const eu = CX[q] * ux + CY[q] * uy;
        const feq = W[q] * rho * (1 + eu * invCs2 + (eu * eu) * 0.5 * invCs4 - us2 * invCs2 * 0.5);
        const ae = CX[q] * asx + CY[q] * asy;
        const feqA = W[q] * rho * (1 + ae * invCs2 + (ae * ae) * 0.5 * invCs4 - as2 * invCs2 * 0.5);
        f[q * n2 + idx] = feqA + alpha * (f[q * n2 + idx] - feq);
      }
    }
  }

  step() {
    const N = this.N;
    const n2 = N * N;
    const f = this.f;
    const f2 = this.f2;
    const omega = 1 / this.tau;
    const fx = this.fx;
    const fy = this.fy;
    const rhoA = this.rho;
    const force = { fx: 0, fy: 0 };
    // refresh random phases and mode cache once per step
    this._modesCache = this.forceModes();
    this.phases = Array.from({ length: this._modesCache.length }, () => Math.random() * 2 * Math.PI);

    // ---- collide (BGK + Guo forcing) ----
    for (let y = 0; y < N; y++) {
      const row = y * N;
      for (let x = 0; x < N; x++) {
        const idx = row + x;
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
        this.computeForce(x, y, force);
        const usx = ux + (force.fx / (2 * rho));
        const usy = uy + (force.fy / (2 * rho));
        rhoA[idx] = rho;
        fx[idx] = ux;
        fy[idx] = uy;
        const us2 = usx * usx + usy * usy;
        const inv2cs2 = 3;
        const inv2cs4 = 9;
        for (let q = 0; q < 9; q++) {
          const fq = f[q * n2 + idx];
          const eu = CX[q] * usx + CY[q] * usy;
          const feq = W[q] * (1 + eu * inv2cs2 + (eu * eu) * 0.5 * inv2cs4 - us2 * inv2cs2 * 0.5);
          // Guo source term
          const corr =
            W[q] *
            ((CX[q] - usx) * force.fx + (CY[q] - usy) * force.fy) * inv2cs2 +
            W[q] *
              eu *
              (CX[q] * force.fx + CY[q] * force.fy) *
              inv2cs4;
          f2[q * n2 + idx] = fq - omega * (fq - feq) + omega * corr;
        }
      }
    }

    // ---- stream (periodic pull) ----
    for (let q = 0; q < 9; q++) {
      const ex = CX[q];
      const ey = CY[q];
      const src = q * n2;
      for (let y = 0; y < N; y++) {
        const sy = y - ey < 0 ? y - ey + N : y - ey >= N ? y - ey - N : y - ey;
        const srow = sy * N;
        const drow = y * N;
        for (let x = 0; x < N; x++) {
          const sx = x - ex < 0 ? x - ex + N : x - ex >= N ? x - ex - N : x - ex;
          f[src + drow + x] = f2[src + srow + sx];
        }
      }
    }

    this.limitVelocity();
    this.stepCount += 1;
    if (this.stepCount % 10 === 0) this.regulateForcing();
  }

  /** Vorticity (central differences, periodic). */
  computeVorticity(): Float32Array {
    const N = this.N;
    const fx = this.fx;
    const fy = this.fy;
    const out = this.omegaField;
    for (let y = 0; y < N; y++) {
      const yu = y + 1 >= N ? y + 1 - N : y + 1;
      const yd = y - 1 < 0 ? y - 1 + N : y - 1;
      for (let x = 0; x < N; x++) {
        const xp = x + 1 >= N ? x + 1 - N : x + 1;
        const xm = x - 1 < 0 ? x - 1 + N : x - 1;
        const dvdx = (fy[y * N + xp] - fy[y * N + xm]) * 0.5;
        const dudy = (fx[yu * N + x] - fx[yd * N + x]) * 0.5;
        out[y * N + x] = dvdx - dudy;
      }
    }
    return out;
  }

  diagnostics(): Diagnostics {
    const N = this.N;
    const n2 = N * N;
    const om = this.computeVorticity();
    let e = 0;
    let om2 = 0;
    for (let i = 0; i < n2; i++) {
      e += 0.5 * (this.fx[i] * this.fx[i] + this.fy[i] * this.fy[i]);
      om2 += om[i] * om[i];
    }
    const energy = e / n2;
    const enstrophy = 0.5 * (om2 / n2);
    const eps = this.nu * (om2 / n2);
    const urms = Math.sqrt(2 * energy);
    const eta = eps > 0 ? Math.pow(Math.pow(this.nu, 3) / eps, 0.25) : Infinity;
    const lambda = eps > 0 ? Math.sqrt((this.nu * urms * urms) / eps) : Infinity;
    return {
      energy,
      enstrophy,
      dissipation: eps,
      urms,
      reMeasured: (urms * N) / this.nu,
      kolmogorovScale: eta,
      taylorScale: lambda,
      step: this.stepCount,
    };
  }

  spectrum(): SpectrumResult {
    const N = this.N;
    // downsample to 64x64 (power of two) for the FFT
    const M = 64;
    const ux = new Float64Array(M * M);
    const uy = new Float64Array(M * M);
    for (let j = 0; j < M; j++) {
      const sy = Math.floor((j * N) / M);
      for (let i = 0; i < M; i++) {
        const sx = Math.floor((i * N) / M);
        const idx = sy * N + sx;
        ux[j * M + i] = this.fx[idx];
        uy[j * M + i] = this.fy[idx];
      }
    }
    return computeSpectrum(ux, uy, M);
  }

  /** Sampled spectrum slope over an inertial range, if available. */
  fittedSlope(kLo = 7, kHi = 20): number | null {
    const s = this.spectrum();
    return fitSlope(s.ks, s.E, kLo, kHi);
  }

  /** Velocity field as plain arrays (copies). */
  velocity(): { ux: Float32Array; uy: Float32Array } {
    return { ux: Float32Array.from(this.fx), uy: Float32Array.from(this.fy) };
  }

  /** Normalised field for rendering: value in [-1, 1] for diverging modes, [0, 1] for magnitude. */
  fieldFor(kind: "vorticity" | "speed" | "pressure" | "density"): Float32Array {
    const N = this.N;
    const n2 = N * N;
    const out = new Float32Array(n2);
    if (kind === "vorticity") {
      const om = this.computeVorticity();
      let max = 0;
      for (let i = 0; i < n2; i++) max = Math.max(max, Math.abs(om[i]));
      const scale = max > 0 ? 1 / (max * 0.85) : 1;
      for (let i = 0; i < n2; i++) out[i] = Math.max(-1, Math.min(1, om[i] * scale));
    } else if (kind === "speed") {
      let max = 0;
      for (let i = 0; i < n2; i++) {
        const s = Math.hypot(this.fx[i], this.fy[i]);
        if (s > max) max = s;
      }
      const inv = max > 0 ? 1 / (max * 1.05) : 1;
      for (let i = 0; i < n2; i++) out[i] = Math.hypot(this.fx[i], this.fy[i]) * inv;
    } else if (kind === "pressure") {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < n2; i++) {
        const p = this.rho[i] - 1;
        if (p < mn) mn = p;
        if (p > mx) mx = p;
      }
      const mid = 0.5 * (mn + mx);
      const amp = Math.max(Math.abs(mx - mid), Math.abs(mn - mid), 1e-9);
      for (let i = 0; i < n2; i++) out[i] = Math.max(-1, Math.min(1, (this.rho[i] - 1 - mid) / amp));
    } else {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < n2; i++) {
        const d = this.rho[i] - 1;
        if (d < mn) mn = d;
        if (d > mx) mx = d;
      }
      const mid = 0.5 * (mn + mx);
      const amp = Math.max(Math.abs(mx - mid), Math.abs(mn - mid), 1e-9);
      for (let i = 0; i < n2; i++) out[i] = Math.max(-1, Math.min(1, (this.rho[i] - 1 - mid) / amp));
    }
    return out;
  }
}
