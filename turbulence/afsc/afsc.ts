/**
 * AFSC — Adaptive Fractional Spectral Closure (双平衡分数阶谱闭合)
 * 2D incompressible turbulence on the periodic domain [0, 2π]².
 *
 *   ∂ω/∂t + u·∇ω = f − μ ω − D(k) ω,       D(k) = A · k^{2α}
 *   ω = −∇²ψ,  u = ∂ψ/∂y,  v = −∂ψ/∂x
 *
 * Exact budgets (continuous system, spectral form):
 *   energy:     dE/dt = ε_F − ε_μ − ε_visc
 *               E = ½ Σ |ω̂|²/k²,  ε_F = Σ Re(ω̂* f̂)/k²,
 *               ε_μ = μ Σ |ω̂|²/k²,  ε_visc = A Σ k^{2α−2} |ω̂|²
 *   enstrophy:  dZ/dt = η_F − μ Σ|ω̂|² − A Σ k^{2α} |ω̂|²
 *               Z = ½ Σ |ω̂|²,  η_F = Σ Re(ω̂* f̂)
 *
 * Dual-balance closure (DBC):
 *   Two steady-state constraints, two free closure parameters:
 *     (1) energy balance      ⇒  A  = ε' / Σ k^{2α−2}|ω̂|²        (ε' = ε_F − μS)
 *     (2) enstrophy balance   ⇒  ⟨k²⟩_α = η' / ε'                  (η' = η_F − μZ)
 *   Here ⟨k²⟩_α is the mean squared wavenumber of the dissipation spectrum,
 *   weighted by k^{2α−2}|ω̂|². Since this mean is strictly increasing in α,
 *   the order α is found by bisection. This is the physically meaningful
 *   statement that the dissipation must act at the scale where enstrophy
 *   (not energy) is removed, i.e. at the end of the forward enstrophy cascade.
 *
 * Numerics: pseudo-spectral, 2/3 dealiasing, SSP-RK3 for the explicit part,
 * exact exponential (Strang) treatment of the fractional dissipation.
 */

export interface AFSCConfig {
  /** grid points per side (power of two) */
  N: number;
  /** fractional order α (initial value; adapted when adaptive=true) */
  alpha: number;
  /** initial closure amplitude A */
  A0: number;
  /** large-scale linear drag μ (removes the inverse energy cascade) */
  mu: number;
  /** forcing shell radius k_f (ring |k| ∈ [k_f−½, k_f+½]) */
  kf: number;
  /** rms forcing amplitude (vorticity units) */
  F0: number;
  /** enable the dual-balance closure (adapts A and α) */
  adaptive: boolean;
  /** relaxation gain γ ∈ (0, 1] of the closure controller */
  gain: number;
  /** random seed for initial condition and forcing phases */
  seed: number;
  /** CFL number */
  cfl: number;
}

export const DEFAULT_CONFIG: AFSCConfig = {
  N: 128,
  alpha: 2,
  A0: 1e-3,
  mu: 0.1,
  kf: 4,
  F0: 1,
  adaptive: true,
  gain: 0.2,
  seed: 20260,
  cfl: 0.5,
};

export interface Diagnostics {
  t: number;
  step: number;
  /** kinetic energy ½⟨|u|²⟩ */
  E: number;
  /** enstrophy ½⟨ω²⟩ */
  Z: number;
  /** energy injection rate ε_F */
  epsF: number;
  /** total energy sink ε_visc + ε_μ */
  epsD: number;
  /** enstrophy injection η_F */
  etaF: number;
  /** total enstrophy sink */
  etaD: number;
  /** closure amplitude A */
  A: number;
  /** fractional order α */
  alpha: number;
  /** energy balance ratio (sink/source) → 1 at equilibrium */
  balance: number;
  /** enstrophy balance ratio (sink/source) → 1 at equilibrium */
  zBalance: number;
  /** max speed on the grid */
  umax: number;
  /** current time step */
  dt: number;
}

export interface Spectrum {
  k: number[];
  E: number[];
}

/* ---------- deterministic random numbers ---------- */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  let u = 0;
  while (u === 0) u = rng();
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/* ---------- radix-2 complex FFT ---------- */

class FFT1D {
  readonly n: number;
  private readonly rev: Uint32Array;
  private readonly cs: Float64Array;
  private readonly sn: Float64Array;

  constructor(n: number) {
    if (n < 2 || (n & (n - 1)) !== 0) throw new Error("N must be a power of two");
    this.n = n;
    this.rev = new Uint32Array(n);
    const bits = Math.log2(n);
    for (let i = 0; i < n; i++) {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      this.rev[i] = r;
    }
    this.cs = new Float64Array(n / 2);
    this.sn = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) {
      this.cs[i] = Math.cos((2 * Math.PI * i) / n);
      this.sn[i] = Math.sin((2 * Math.PI * i) / n);
    }
  }

  /** in-place transform; forward uses e^{-i}, inverse e^{+i}; no normalisation */
  transform(re: Float64Array, im: Float64Array, inverse: boolean) {
    const n = this.n;
    const rev = this.rev;
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) {
        let t = re[i];
        re[i] = re[j];
        re[j] = t;
        t = im[i];
        im[i] = im[j];
        im[j] = t;
      }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1;
      const step = n / size;
      for (let start = 0; start < n; start += size) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const wr = this.cs[k];
          const wi = inverse ? this.sn[k] : -this.sn[k];
          const a = start + j;
          const b = a + half;
          const tr = re[b] * wr - im[b] * wi;
          const ti = re[b] * wi + im[b] * wr;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
  }
}

/* ---------- solver ---------- */

export class AFSCSolver {
  static readonly CONTROL_EVERY = 10; // steps between closure updates
  static readonly EMA_BETA = 0.2; // smoothing of budget signals
  static readonly ALPHA_MIN = 0.5;
  static readonly ALPHA_MAX = 4;

  readonly cfg: AFSCConfig;
  readonly N: number;
  readonly N2: number;
  readonly dx: number;

  private readonly fft: FFT1D;
  private readonly kxA: Float64Array;
  private readonly kyA: Float64Array;
  private readonly k2A: Float64Array;
  private readonly invK2: Float64Array;
  private readonly shell: Int32Array; // round(|k|), −1 for k=0
  private readonly mask: Float64Array; // 2/3 dealiasing mask
  private kPow: Float64Array; // k^{2α}
  private viscW: Float64Array; // k^{2α−2}
  private alpha: number;

  private readonly fR: Float64Array;
  private readonly fI: Float64Array;
  private readonly wR: Float64Array;
  private readonly wI: Float64Array;

  private readonly s1R: Float64Array;
  private readonly s1I: Float64Array;
  private readonly s2R: Float64Array;
  private readonly s2I: Float64Array;
  private readonly LR: Float64Array;
  private readonly LI: Float64Array;

  private readonly uR: Float64Array;
  private readonly uI: Float64Array;
  private readonly vR: Float64Array;
  private readonly vI: Float64Array;
  private readonly axR: Float64Array;
  private readonly axI: Float64Array;
  private readonly ayR: Float64Array;
  private readonly ayI: Float64Array;
  private readonly pR: Float64Array;
  private readonly pI: Float64Array;
  private readonly rowR: Float64Array;
  private readonly rowI: Float64Array;
  private readonly bin: Float64Array; // Σ|ω̂|² binned by integer k²

  private A: number;
  private t = 0;
  private nStep = 0;
  private dt = 1e-3;
  private umax = 0;

  private emaE: number | null = null; // smoothed ε' (energy source after drag)
  private emaZ: number | null = null; // smoothed η' (enstrophy source after drag)

  constructor(cfg: Partial<AFSCConfig> = {}) {
    this.cfg = { ...DEFAULT_CONFIG, ...cfg };
    const { N, kf } = this.cfg;
    this.N = N;
    this.N2 = N * N;
    this.dx = (2 * Math.PI) / N;
    this.A = this.cfg.A0;
    this.alpha = this.cfg.alpha;
    this.fft = new FFT1D(N);

    const n2 = this.N2;
    const alloc = () => new Float64Array(n2);
    this.kxA = alloc();
    this.kyA = alloc();
    this.k2A = alloc();
    this.invK2 = alloc();
    this.kPow = alloc();
    this.viscW = alloc();
    this.mask = alloc();
    this.fR = alloc();
    this.fI = alloc();
    this.wR = alloc();
    this.wI = alloc();
    this.s1R = alloc();
    this.s1I = alloc();
    this.s2R = alloc();
    this.s2I = alloc();
    this.LR = alloc();
    this.LI = alloc();
    this.uR = alloc();
    this.uI = alloc();
    this.vR = alloc();
    this.vI = alloc();
    this.axR = alloc();
    this.axI = alloc();
    this.ayR = alloc();
    this.ayI = alloc();
    this.pR = alloc();
    this.pI = alloc();
    this.rowR = new Float64Array(N);
    this.rowI = new Float64Array(N);
    this.bin = new Float64Array(2 * (N / 2) * (N / 2) + 1);
    this.shell = new Int32Array(n2);

    const wave = (i: number) => (i < N / 2 ? i : i - N);
    const cutoff = N / 3;
    for (let iy = 0; iy < N; iy++) {
      for (let ix = 0; ix < N; ix++) {
        const idx = iy * N + ix;
        const kx = wave(ix);
        const ky = wave(iy);
        const k2 = kx * kx + ky * ky;
        this.kxA[idx] = kx;
        this.kyA[idx] = ky;
        this.k2A[idx] = k2;
        this.invK2[idx] = k2 > 0 ? 1 / k2 : 0;
        this.shell[idx] = k2 > 0 ? Math.round(Math.sqrt(k2)) : -1;
        this.mask[idx] = Math.abs(kx) < cutoff && Math.abs(ky) < cutoff && k2 > 0 ? 1 : 0;
      }
    }
    this.setAlpha(this.alpha);

    const rng = mulberry32(this.cfg.seed);
    this.initForcing(rng, kf);
    this.initVorticity(rng, kf);
    this.rhs(this.wR, this.wI, this.LR, this.LI); // sets umax
    this.dt = this.chooseDt();
  }

  /* ----- closure parameters ----- */

  /** set the fractional order and rebuild k^{2α}, k^{2α−2} tables */
  private setAlpha(a: number) {
    this.alpha = a;
    for (let i = 0; i < this.N2; i++) {
      const k2 = this.k2A[i];
      this.kPow[i] = k2 > 0 ? Math.pow(k2, a) : 0;
      this.viscW[i] = k2 > 0 ? Math.pow(k2, a - 1) : 0;
    }
  }

  /* ----- initialisation ----- */

  private initForcing(rng: () => number, kf: number) {
    const { N2 } = this;
    const nr = new Float64Array(N2);
    const ni = new Float64Array(N2);
    for (let i = 0; i < N2; i++) nr[i] = gaussian(rng);
    this.fft2(nr, ni, false);
    // keep a thin ring around |k| = k_f; normalise so that ⟨f²⟩ = F0²
    let norm = 0;
    for (let i = 0; i < N2; i++) {
      const k = Math.sqrt(this.k2A[i]);
      const keep = Math.abs(k - kf) <= 0.5 ? 1 : 0;
      this.fR[i] = (nr[i] * keep) / N2;
      this.fI[i] = (ni[i] * keep) / N2;
      norm += this.fR[i] ** 2 + this.fI[i] ** 2; // Parseval
    }
    const scale = norm > 0 ? this.cfg.F0 / Math.sqrt(norm) : 0;
    for (let i = 0; i < N2; i++) {
      this.fR[i] *= scale;
      this.fI[i] *= scale;
    }
  }

  private initVorticity(rng: () => number, kf: number) {
    const { N2 } = this;
    const nr = new Float64Array(N2);
    const ni = new Float64Array(N2);
    for (let i = 0; i < N2; i++) nr[i] = gaussian(rng);
    this.fft2(nr, ni, false);
    for (let i = 0; i < N2; i++) {
      const k = Math.sqrt(this.k2A[i]);
      const amp = k >= 1 && k <= 3 * kf ? k * Math.exp(-k / kf) : 0;
      this.wR[i] = nr[i] * amp;
      this.wI[i] = ni[i] * amp;
    }
    // normalise to unit energy
    let S = 0;
    for (let i = 0; i < N2; i++) S += (this.wR[i] ** 2 + this.wI[i] ** 2) * this.invK2[i];
    const scale = S > 0 ? 1 / Math.sqrt(S) : 0;
    for (let i = 0; i < N2; i++) {
      this.wR[i] *= scale;
      this.wI[i] *= scale;
    }
  }

  /* ----- FFT helpers (row-major, index = iy*N + ix) ----- */

  private fft2(re: Float64Array, im: Float64Array, inverse: boolean) {
    const { N, rowR, rowI } = this;
    for (let r = 0; r < N; r++) {
      const o = r * N;
      for (let i = 0; i < N; i++) {
        rowR[i] = re[o + i];
        rowI[i] = im[o + i];
      }
      this.fft.transform(rowR, rowI, inverse);
      for (let i = 0; i < N; i++) {
        re[o + i] = rowR[i];
        im[o + i] = rowI[i];
      }
    }
    for (let c = 0; c < N; c++) {
      for (let r = 0; r < N; r++) {
        rowR[r] = re[r * N + c];
        rowI[r] = im[r * N + c];
      }
      this.fft.transform(rowR, rowI, inverse);
      for (let r = 0; r < N; r++) {
        re[r * N + c] = rowR[r];
        im[r * N + c] = rowI[r];
      }
    }
  }

  /* ----- right-hand side: −u·∇ω + f − μω (dealiased) ----- */

  private rhs(wr: Float64Array, wi: Float64Array, outR: Float64Array, outI: Float64Array) {
    const { N2, kxA, kyA, invK2, mask, fR, fI, uR, uI, vR, vI, axR, axI, ayR, ayI, pR, pI } = this;
    const mu = this.cfg.mu;
    for (let i = 0; i < N2; i++) {
      const kx = kxA[i];
      const ky = kyA[i];
      const ik2 = invK2[i];
      const psr = wr[i] * ik2; // ψ̂ = ω̂ / k²
      const psi = wi[i] * ik2;
      uR[i] = -ky * psi; // û = i k_y ψ̂
      uI[i] = ky * psr;
      vR[i] = kx * psi; // v̂ = −i k_x ψ̂
      vI[i] = -kx * psr;
      axR[i] = -kx * wi[i]; // ∂ω/∂x
      axI[i] = kx * wr[i];
      ayR[i] = -ky * wi[i]; // ∂ω/∂y
      ayI[i] = ky * wr[i];
    }
    this.fft2(uR, uI, true);
    this.fft2(vR, vI, true);
    this.fft2(axR, axI, true);
    this.fft2(ayR, ayI, true);

    let um = 0;
    for (let i = 0; i < N2; i++) {
      const u = uR[i];
      const v = vR[i];
      const sp = u * u + v * v;
      if (sp > um) um = sp;
      pR[i] = u * axR[i] + v * ayR[i];
      pI[i] = 0;
    }
    this.umax = Math.sqrt(um);

    this.fft2(pR, pI, false);
    const inv = 1 / N2;
    for (let i = 0; i < N2; i++) {
      const m = mask[i];
      outR[i] = m * (-pR[i] * inv + fR[i] - mu * wr[i]);
      outI[i] = m * (-pI[i] * inv + fI[i] - mu * wi[i]);
    }
  }

  /** exact fractional dissipation over a sub-step h: ω̂ ← exp(−A k^{2α} h) ω̂ */
  private decay(h: number) {
    const { N2, wR, wI, kPow } = this;
    const A = this.A;
    for (let i = 0; i < N2; i++) {
      const f = Math.exp(-h * A * kPow[i]);
      wR[i] *= f;
      wI[i] *= f;
    }
  }

  /** SSP-RK3 (Shu–Osher) for the explicit part */
  private rk3(dt: number) {
    const { N2, wR, wI, s1R, s1I, s2R, s2I, LR, LI } = this;

    this.rhs(wR, wI, LR, LI);
    for (let i = 0; i < N2; i++) {
      s1R[i] = wR[i] + dt * LR[i];
      s1I[i] = wI[i] + dt * LI[i];
    }

    this.rhs(s1R, s1I, LR, LI);
    for (let i = 0; i < N2; i++) {
      s2R[i] = 0.75 * wR[i] + 0.25 * (s1R[i] + dt * LR[i]);
      s2I[i] = 0.75 * wI[i] + 0.25 * (s1I[i] + dt * LI[i]);
    }

    this.rhs(s2R, s2I, LR, LI);
    for (let i = 0; i < N2; i++) {
      wR[i] = wR[i] / 3 + (2 / 3) * (s2R[i] + dt * LR[i]);
      wI[i] = wI[i] / 3 + (2 / 3) * (s2I[i] + dt * LI[i]);
    }
  }

  private chooseDt(): number {
    const dt = (this.cfg.cfl * this.dx) / Math.max(this.umax, 1e-6);
    return Math.min(0.05, Math.max(1e-5, dt));
  }

  /* ----- budgets ----- */

  private budget() {
    const { N2, wR, wI, invK2, fR, fI } = this;
    let S = 0; // Σ |ω̂|²/k²
    let Z2 = 0; // Σ |ω̂|²
    let epsF = 0; // Σ Re(ω̂* f̂)/k²
    let etaF = 0; // Σ Re(ω̂* f̂)
    for (let i = 0; i < N2; i++) {
      const m2 = wR[i] * wR[i] + wI[i] * wI[i];
      const cross = wR[i] * fR[i] + wI[i] * fI[i];
      Z2 += m2;
      S += m2 * invK2[i];
      epsF += cross * invK2[i];
      etaF += cross;
    }
    return { S, Z2, epsF, etaF };
  }

  /** Σ k^{2α−2}|ω̂|² (energy weight) for the current α, and Σ k^{2α}|ω̂|² */
  private visc(): { w: number; z: number } {
    const { N2, wR, wI, viscW, kPow } = this;
    let w = 0;
    let z = 0;
    for (let i = 0; i < N2; i++) {
      const m2 = wR[i] * wR[i] + wI[i] * wI[i];
      w += m2 * viscW[i];
      z += m2 * kPow[i];
    }
    return { w, z };
  }

  /**
   * Solve ⟨k²⟩_α = R for α by bisection. The mean is evaluated on the
   * integer-binned spectrum, so the cost is independent of N².
   */
  private solveAlpha(R: number): number {
    const { k2A, wR, wI } = this;
    const bin = this.bin;
    bin.fill(0);
    for (let i = 0; i < this.N2; i++) {
      const k2 = k2A[i];
      if (k2 > 0) bin[k2] += wR[i] * wR[i] + wI[i] * wI[i];
    }
    const ks: number[] = [];
    const ws: number[] = [];
    const maxK2 = bin.length - 1;
    for (let m = 1; m <= maxK2; m++) {
      if (bin[m] > 0) {
        ks.push(m);
        ws.push(bin[m]);
      }
    }
    const meanK2 = (a: number) => {
      let num = 0;
      let den = 0;
      for (let j = 0; j < ks.length; j++) {
        const w = ws[j] * Math.pow(ks[j], a - 1);
        num += w * ks[j];
        den += w;
      }
      return den > 0 ? num / den : 1;
    };
    let lo = AFSCSolver.ALPHA_MIN;
    let hi = AFSCSolver.ALPHA_MAX;
    if (meanK2(lo) >= R) return lo;
    if (meanK2(hi) <= R) return hi;
    for (let it = 0; it < 40; it++) {
      const mid = 0.5 * (lo + hi);
      if (meanK2(mid) < R) lo = mid;
      else hi = mid;
    }
    return 0.5 * (lo + hi);
  }

  /**
   * Dual-balance closure update (time-averaged).
   *   ε' = ε_F − μS,   η' = η_F − μZ
   * EMA-smoothed; α targets ⟨k²⟩_α = η'/ε'; A targets energy balance.
   */
  private updateClosure() {
    const b = this.budget();
    const mu = this.cfg.mu;
    const P = b.epsF - mu * b.S; // energy source after drag
    const Q = b.etaF - mu * b.Z2; // enstrophy source after drag
    if (b.epsF <= 1e-14 || b.Z2 <= 1e-30) return;
    const beta = AFSCSolver.EMA_BETA;
    if (this.emaE === null || this.emaZ === null) {
      this.emaE = P;
      this.emaZ = Q;
    } else {
      this.emaE += beta * (P - this.emaE);
      this.emaZ += beta * (Q - this.emaZ);
    }
    if (this.emaE <= 0 || this.emaZ <= 0) {
      this.A = Math.max(1e-9, this.A * 0.9);
      return;
    }
    const g = this.cfg.gain;
    const R = Math.max(1, this.emaZ / this.emaE);
    const alphaStar = this.solveAlpha(R);
    const alphaNew = this.alpha + g * (alphaStar - this.alpha);
    this.setAlpha(alphaNew);
    const { w } = this.visc();
    if (w > 1e-30) {
      const Astar = this.emaE / w;
      this.A = Math.exp((1 - g) * Math.log(this.A) + g * Math.log(Astar));
      this.A = Math.min(10, Math.max(1e-9, this.A));
    }
  }

  /* ----- public API ----- */

  /** advance one (Strang-split) time step */
  step() {
    const dt = this.dt;
    this.decay(dt / 2);
    this.rk3(dt);
    this.decay(dt / 2);
    this.t += dt;
    this.nStep++;
    if (this.cfg.adaptive && this.nStep % AFSCSolver.CONTROL_EVERY === 0) this.updateClosure();
    this.dt = this.chooseDt();
  }

  run(nSteps: number) {
    for (let s = 0; s < nSteps; s++) this.step();
  }

  diagnostics(): Diagnostics {
    const b = this.budget();
    const { w, z } = this.visc();
    const epsVisc = this.A * w;
    const etaVisc = this.A * z;
    const epsMu = this.cfg.mu * b.S;
    const etaMu = this.cfg.mu * b.Z2;
    const epsD = epsVisc + epsMu;
    const etaD = etaVisc + etaMu;
    return {
      t: this.t,
      step: this.nStep,
      E: 0.5 * b.S,
      Z: 0.5 * b.Z2,
      epsF: b.epsF,
      epsD,
      etaF: b.etaF,
      etaD,
      A: this.A,
      alpha: this.alpha,
      balance: b.epsF > 0 ? epsD / b.epsF : 0,
      zBalance: b.etaF > 0 ? etaD / b.etaF : 0,
      umax: this.umax,
      dt: this.dt,
    };
  }

  /** physical vorticity field, row-major (iy*N + ix) */
  vorticityField(): Float32Array {
    const { N2, wR, wI, pR, pI } = this;
    for (let i = 0; i < N2; i++) {
      pR[i] = wR[i];
      pI[i] = wI[i];
    }
    this.fft2(pR, pI, true);
    const out = new Float32Array(N2);
    for (let i = 0; i < N2; i++) out[i] = pR[i];
    return out;
  }

  /** shell-averaged energy spectrum E(k) for k = 1 … N/3 */
  spectrum(): Spectrum {
    const { N2, wR, wI, invK2, shell } = this;
    const kmax = Math.floor(this.N / 3);
    const E = new Float64Array(kmax + 1);
    for (let i = 0; i < N2; i++) {
      const s = shell[i];
      if (s < 1 || s > kmax) continue;
      E[s] += 0.5 * (wR[i] * wR[i] + wI[i] * wI[i]) * invK2[i];
    }
    const k: number[] = [];
    const out: number[] = [];
    for (let s = 1; s <= kmax; s++) {
      k.push(s);
      out.push(E[s]);
    }
    return { k, E: out };
  }

  /** least-squares log–log slope of E(k) on [kLo, kHi] */
  static fitSlope(spec: Spectrum, kLo: number, kHi: number): number {
    let n = 0;
    let sx = 0;
    let sy = 0;
    let sxx = 0;
    let sxy = 0;
    for (let i = 0; i < spec.k.length; i++) {
      const k = spec.k[i];
      const e = spec.E[i];
      if (k < kLo || k > kHi || e <= 0) continue;
      const x = Math.log(k);
      const y = Math.log(e);
      n++;
      sx += x;
      sy += y;
      sxx += x * x;
      sxy += x * y;
    }
    if (n < 2) return NaN;
    return (n * sxy - sx * sy) / (n * sxx - sx * sx);
  }
}
