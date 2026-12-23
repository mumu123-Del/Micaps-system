/**
 * 二维不可压缩 Navier–Stokes 求解器（无量纲：ρ = 1, U = 1, D = 1, ν = 1/Re）
 *
 *  - MAC 交错网格，u 在竖直面，v 在水平面，p 在格心
 *  - 对流项：三阶迎风；粘性项：二阶中心；时间：Adams–Bashforth 2
 *  - 增量压力投影；泊松方程用 y 向 DCT + x 向追赶法直接求解，散度到机器精度
 *  - 障碍物：直接力浸入边界，因此 f 就是物体施加给流体的反力
 *
 * 每一步把动量方程各项单独留存，离散意义下严格满足
 *     ∂u/∂t + (u·∇)u = −∇p + ν∇²u + f
 */

export type ShapeId = 'circle' | 'square' | 'plate';
export type TermId = 'dt' | 'adv' | 'gp' | 'dif' | 'f';
export type FieldId = TermId | 'div' | 'omega' | 'speed' | 'p';
export type Component = 'x' | 'y' | 'mag';

export const TERM_IDS: TermId[] = ['dt', 'adv', 'gp', 'dif', 'f'];

const PAD = 2;

export interface Snapshot {
  re: number;
  u: string;
  v: string;
}

export class NSSolver {
  readonly nx: number;
  readonly ny: number;
  readonly h: number;
  readonly lx: number;
  readonly ly: number;
  /** 障碍物中心 */
  readonly cx: number;
  readonly cy: number;

  re = 100;
  dt = 0.01;
  time = 0;
  shape: ShapeId = 'circle';

  readonly su: number;
  readonly sv: number;
  u: Float64Array;
  v: Float64Array;
  p: Float64Array;

  /** 动量方程各项，分别存于 u 面与 v 面 */
  readonly tu: Record<TermId, Float64Array>;
  readonly tv: Record<TermId, Float64Array>;
  /** 用户搅动产生的体力 */
  readonly stirU: Float64Array;
  readonly stirV: Float64Array;
  private stirActive = false;

  chiU: Float64Array;
  chiV: Float64Array;
  chiC: Float64Array;

  cd = 0;
  cl = 0;
  st = 0;
  private lastCl = 0;
  private lastCross = -1;
  private periods: number[] = [];
  private clPeak = 0;
  private clMean = 0;

  private nuPrev: Float64Array;
  private nvPrev: Float64Array;
  private first = true;

  private rhs: Float64Array;
  private hat: Float64Array;
  private cos: Float64Array;
  private tc: Float64Array;
  private tm: Float64Array;
  private tmpA: Float64Array;

  constructor(cellsPerD = 14, nx = 232, ny = 80) {
    this.nx = nx;
    this.ny = ny;
    this.h = 1 / cellsPerD;
    this.lx = nx * this.h;
    this.ly = ny * this.h;
    this.cx = 3.5;
    this.cy = this.ly / 2;
    this.su = nx + 1 + 2 * PAD;
    this.sv = nx + 2 * PAD;
    const nu = this.su * (ny + 2 * PAD);
    const nv = this.sv * (ny + 1 + 2 * PAD);
    const U = () => new Float64Array(nu);
    const V = () => new Float64Array(nv);
    this.u = U();
    this.v = V();
    this.p = new Float64Array(nx * ny);
    this.tu = { dt: U(), adv: U(), gp: U(), dif: U(), f: U() };
    this.tv = { dt: V(), adv: V(), gp: V(), dif: V(), f: V() };
    this.stirU = U();
    this.stirV = V();
    this.chiU = U();
    this.chiV = V();
    this.chiC = new Float64Array(nx * ny);
    this.nuPrev = U();
    this.nvPrev = V();
    this.rhs = new Float64Array(nx * ny);
    this.hat = new Float64Array(nx * ny);
    this.tmpA = new Float64Array(nx);

    // DCT-II 基
    this.cos = new Float64Array(ny * ny);
    for (let k = 0; k < ny; k++)
      for (let j = 0; j < ny; j++) this.cos[k * ny + j] = Math.cos((Math.PI * k * (j + 0.5)) / ny);

    // 每个 k 的三对角分解：φ[i-1] − d φ[i] + φ[i+1] = h² r
    this.tc = new Float64Array(nx * ny);
    this.tm = new Float64Array(nx * ny);
    for (let k = 0; k < ny; k++) {
      const lam = 2 * Math.cos((Math.PI * k) / ny) - 2;
      for (let i = 0; i < nx; i++) {
        let diag = lam - (i === 0 || i === nx - 1 ? 1 : 2);
        if (k === 0 && i === 0) diag -= 1; // 纯 Neumann 问题，钉住一个常数
        const lower = i > 0 ? 1 : 0;
        const upper = i < nx - 1 ? 1 : 0;
        const m = 1 / (diag - lower * (i > 0 ? this.tc[k * nx + i - 1] : 0));
        this.tm[k * nx + i] = m;
        this.tc[k * nx + i] = upper * m;
      }
    }

    this.setRe(100);
    this.setShape('circle');
    this.reset();
  }

  setRe(re: number) {
    this.re = re;
    const h = this.h;
    this.dt = Math.min(0.012, (0.8 * h * h * re) / 8);
    this.first = true;
    this.periods = [];
    this.lastCross = -1;
    this.st = 0;
  }

  /** 物体的有符号距离近似（<0 为内部） */
  private inside(x: number, y: number): boolean {
    const dx = x - this.cx;
    const dy = y - this.cy;
    if (this.shape === 'circle') return dx * dx + dy * dy < 0.25;
    if (this.shape === 'square') return Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5;
    const { cos, sin, halfL, halfT } = PLATE;
    const a = dx * cos + dy * sin;
    const b = -dx * sin + dy * cos;
    return Math.abs(a) < halfL && Math.abs(b) < halfT;
  }

  private fraction(x: number, y: number) {
    const n = 6;
    let c = 0;
    for (let a = 0; a < n; a++)
      for (let b = 0; b < n; b++)
        if (this.inside(x + ((a + 0.5) / n - 0.5) * this.h, y + ((b + 0.5) / n - 0.5) * this.h)) c++;
    return c / (n * n);
  }

  setShape(s: ShapeId) {
    this.shape = s;
    const { nx, ny, h, su, sv } = this;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i <= nx; i++)
        this.chiU[(j + PAD) * su + i + PAD] = this.fraction(i * h, (j + 0.5) * h);
    for (let j = 0; j <= ny; j++)
      for (let i = 0; i < nx; i++)
        this.chiV[(j + PAD) * sv + i + PAD] = this.fraction((i + 0.5) * h, j * h);
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++)
        this.chiC[j * nx + i] = this.fraction((i + 0.5) * h, (j + 0.5) * h);
    this.first = true;
    this.periods = [];
    this.lastCross = -1;
    this.st = 0;
  }

  /** 均匀来流 + 极小的不对称扰动 */
  reset() {
    const { nx, ny, su, h } = this;
    this.u.fill(1);
    this.v.fill(0);
    this.p.fill(0);
    for (let j = 0; j < ny; j++)
      for (let i = 1; i < nx; i++) {
        const x = i * h - this.cx - 1.5;
        const y = (j + 0.5) * h - this.cy - 0.2;
        this.u[(j + PAD) * su + i + PAD] += 0.06 * y * Math.exp(-(x * x + y * y) * 1.2);
      }
    this.time = 0;
    this.first = true;
    this.periods = [];
    this.lastCross = -1;
    this.st = 0;
  }

  save(): Snapshot {
    const enc = (a: Float64Array) => {
      let s = '';
      for (let i = 0; i < a.length; i++)
        s += String.fromCharCode(Math.max(0, Math.min(255, Math.round(a[i] * 60 + 128))));
      return btoa(s);
    };
    return { re: this.re, u: enc(this.u), v: enc(this.v) };
  }

  load(s: Snapshot) {
    const dec = (str: string, a: Float64Array) => {
      const b = atob(str);
      if (b.length !== a.length) return;
      for (let i = 0; i < a.length; i++) a[i] = (b.charCodeAt(i) - 128) / 60;
    };
    this.setRe(s.re);
    dec(s.u, this.u);
    dec(s.v, this.v);
    this.p.fill(0);
    this.first = true;
  }

  private ghosts() {
    const { nx, ny, su, sv, u, v } = this;
    for (let j = PAD; j < ny + PAD; j++) {
      const r = j * su;
      u[r] = u[r + 1] = u[r + 2] = 1;
      const o = u[r + nx + 2];
      u[r + nx + 3] = o;
      u[r + nx + 4] = o;
    }
    u.copyWithin(1 * su, 2 * su, 3 * su);
    u.copyWithin(0, 3 * su, 4 * su);
    u.copyWithin((ny + 2) * su, (ny + 1) * su, (ny + 2) * su);
    u.copyWithin((ny + 3) * su, ny * su, (ny + 1) * su);

    for (let i = 0; i < sv; i++) {
      v[2 * sv + i] = 0;
      v[(ny + 2) * sv + i] = 0;
      v[sv + i] = -v[3 * sv + i];
      v[i] = -v[4 * sv + i];
      v[(ny + 3) * sv + i] = -v[(ny + 1) * sv + i];
      v[(ny + 4) * sv + i] = -v[ny * sv + i];
    }
    for (let j = 0; j < ny + 1 + 2 * PAD; j++) {
      const r = j * sv;
      v[r + 1] = -v[r + 2];
      v[r] = -v[r + 3];
      const o = v[r + nx + 1];
      v[r + nx + 2] = o;
      v[r + nx + 3] = o;
    }
  }

  /** 在 (x, y) 处以高斯分布施加体力 */
  stir(x: number, y: number, fx: number, fy: number, radius = 0.35) {
    const { nx, ny, h, su, sv } = this;
    const R = radius * 3;
    const i0 = Math.max(1, Math.floor((x - R) / h));
    const i1 = Math.min(nx - 1, Math.ceil((x + R) / h));
    const j0 = Math.max(0, Math.floor((y - R) / h));
    const j1 = Math.min(ny - 1, Math.ceil((y + R) / h));
    const k = 1 / (radius * radius);
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const ax = i * h - x;
        const ay = (j + 0.5) * h - y;
        this.stirU[(j + PAD) * su + i + PAD] += fx * Math.exp(-(ax * ax + ay * ay) * k);
        if (j > 0) {
          const bx = (i + 0.5) * h - x;
          const by = j * h - y;
          this.stirV[(j + PAD) * sv + i + PAD] += fy * Math.exp(-(bx * bx + by * by) * k);
        }
      }
    this.stirActive = true;
  }

  clearStir() {
    if (!this.stirActive) return;
    this.stirU.fill(0);
    this.stirV.fill(0);
    this.stirActive = false;
  }

  step() {
    const { nx, ny, h, su, sv, u, v, p, dt, tu, tv, nuPrev, nvPrev } = this;
    const nu = 1 / this.re;
    const c12 = 1 / (12 * h);
    const cv = nu / (h * h);
    const ca = this.first ? 1 : 1.5;
    const cb = this.first ? 0 : -0.5;
    this.first = false;
    this.ghosts();

    // ── u 动量：对流 + 粘性 ─────────────────────────────
    let sumFx = 0;
    let sumFy = 0;
    const uo = tu.dt; // 暂存旧速度
    const vo = tv.dt;
    uo.set(u);
    vo.set(v);

    for (let j = 0; j < ny; j++) {
      for (let i = 1; i < nx; i++) {
        const q = (j + PAD) * su + i + PAD;
        const w = (j + PAD) * sv + i + PAD;
        const c = uo[q];
        const b = 0.25 * (vo[w] + vo[w - 1] + vo[w + sv] + vo[w + sv - 1]);
        const e1 = uo[q + 1], w1 = uo[q - 1], e2 = uo[q + 2], w2 = uo[q - 2];
        const n1 = uo[q + su], s1 = uo[q - su], n2 = uo[q + 2 * su], s2 = uo[q - 2 * su];
        const adv =
          c12 *
          (c * (8 * (e1 - w1) - e2 + w2) + Math.abs(c) * (e2 - 4 * e1 + 6 * c - 4 * w1 + w2) +
            b * (8 * (n1 - s1) - n2 + s2) + Math.abs(b) * (n2 - 4 * n1 + 6 * c - 4 * s1 + s2));
        const dif = cv * (e1 + w1 + n1 + s1 - 4 * c);
        // AB2 外推值才是这一时间步真正使用的“项”
        const advN = ca * adv + cb * nuPrev[q];
        nuPrev[q] = adv;
        tu.adv[q] = advN;
        tu.dif[q] = dif;
        const k = j * nx + i;
        const gp = (p[k] - p[k - 1]) / h;
        const s = this.stirU[q];
        const star = c + dt * (-advN + dif - gp + s);
        const fs = (-this.chiU[q] * star) / dt;
        sumFx += fs;
        tu.f[q] = fs + s;
        u[q] = star + dt * fs;
      }
    }
    for (let j = 1; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const q = (j + PAD) * sv + i + PAD;
        const w = (j + PAD) * su + i + PAD;
        const c = vo[q];
        const a = 0.25 * (uo[w] + uo[w + 1] + uo[w - su] + uo[w - su + 1]);
        const e1 = vo[q + 1], w1 = vo[q - 1], e2 = vo[q + 2], w2 = vo[q - 2];
        const n1 = vo[q + sv], s1 = vo[q - sv], n2 = vo[q + 2 * sv], s2 = vo[q - 2 * sv];
        const adv =
          c12 *
          (a * (8 * (e1 - w1) - e2 + w2) + Math.abs(a) * (e2 - 4 * e1 + 6 * c - 4 * w1 + w2) +
            c * (8 * (n1 - s1) - n2 + s2) + Math.abs(c) * (n2 - 4 * n1 + 6 * c - 4 * s1 + s2));
        const dif = cv * (e1 + w1 + n1 + s1 - 4 * c);
        const advN = ca * adv + cb * nvPrev[q];
        nvPrev[q] = adv;
        tv.adv[q] = advN;
        tv.dif[q] = dif;
        const k = j * nx + i;
        const gp = (p[k] - p[k - nx]) / h;
        const s = this.stirV[q];
        const star = c + dt * (-advN + dif - gp + s);
        const fs = (-this.chiV[q] * star) / dt;
        sumFy += fs;
        tv.f[q] = fs + s;
        v[q] = star + dt * fs;
      }
    }

    // ── 对流出口 + 全局质量修正 ─────────────────────────
    let out = 0;
    for (let j = 0; j < ny; j++) {
      const q = (j + PAD) * su + nx + PAD;
      u[q] = uo[q] - (dt / h) * (uo[q] - uo[q - 1]);
      out += u[q];
    }
    const fix = (ny - out) / ny;
    for (let j = 0; j < ny; j++) u[(j + PAD) * su + nx + PAD] += fix;

    // ── 投影：∇²δp = ∇·u* / Δt ─────────────────────────
    const { rhs } = this;
    const cd = h / dt; // 已乘 h²
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const q = (j + PAD) * su + i + PAD;
        const w = (j + PAD) * sv + i + PAD;
        rhs[j * nx + i] = cd * (u[q + 1] - u[q] + v[w + sv] - v[w]);
      }
    this.poisson();
    const k1 = dt / h;
    for (let j = 0; j < ny; j++)
      for (let i = 1; i < nx; i++) {
        const k = j * nx + i;
        u[(j + PAD) * su + i + PAD] -= k1 * (rhs[k] - rhs[k - 1]);
      }
    for (let j = 1; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const k = j * nx + i;
        v[(j + PAD) * sv + i + PAD] -= k1 * (rhs[k] - rhs[k - nx]);
      }

    // 压强以来流入口平均值为零点
    let ref = 0;
    for (let k = 0; k < p.length; k++) p[k] += rhs[k];
    for (let j = 0; j < ny; j++) ref += p[j * nx + 2];
    ref /= ny;
    for (let k = 0; k < p.length; k++) p[k] -= ref;

    // ── 留存 −∇p 与 ∂u/∂t ───────────────────────────────
    const idt = 1 / dt;
    for (let j = 0; j < ny; j++)
      for (let i = 1; i < nx; i++) {
        const q = (j + PAD) * su + i + PAD;
        const k = j * nx + i;
        tu.gp[q] = -(p[k] - p[k - 1]) / h;
        tu.dt[q] = (u[q] - uo[q]) * idt;
      }
    for (let j = 1; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const q = (j + PAD) * sv + i + PAD;
        const k = j * nx + i;
        tv.gp[q] = -(p[k] - p[k - nx]) / h;
        tv.dt[q] = (v[q] - vo[q]) * idt;
      }
    // 边界面不解动量方程，沿用邻面数值，仅供显示
    for (const id of TERM_IDS) {
      const a = tu[id];
      const b = tv[id];
      for (let j = 0; j < ny; j++) {
        const r = (j + PAD) * su + PAD;
        a[r] = a[r + 1];
        a[r + nx] = a[r + nx - 1];
      }
      for (let i = 0; i < nx; i++) {
        b[PAD * sv + PAD + i] = 0;
        b[(ny + PAD) * sv + PAD + i] = 0;
      }
    }

    this.time += dt;

    // ── 阻力、升力、斯特劳哈尔数 ───────────────────────
    this.cd = -2 * sumFx * h * h;
    this.cl = -2 * sumFy * h * h;
    this.clMean += (this.cl - this.clMean) * dt * 0.12;
    const osc = this.cl - this.clMean; // 斜板的平均升力不为零，先扣除
    this.clPeak = Math.max(this.clPeak * (1 - dt * 0.2), Math.abs(osc));
    if (this.lastCl < 0 && osc >= 0) {
      const t = this.time - (dt * osc) / (osc - this.lastCl);
      if (this.lastCross > 0 && this.clPeak > 0.02) {
        const T = t - this.lastCross;
        if (T > 1.5) {
          this.periods.push(T);
          if (this.periods.length > 4) this.periods.shift();
          // 只有相邻周期彼此一致时才报告频率，避免把瞬态当成脱落
          const last = this.periods.slice(-3);
          const steady = last.length === 3 && Math.max(...last) < 1.12 * Math.min(...last);
          this.st = steady ? 3 / (last[0] + last[1] + last[2]) : 0;
          this.lastCross = t;
        }
      } else this.lastCross = t;
    }
    if (this.time - this.lastCross > 14 || this.clPeak < 0.02) this.st = 0;
    this.lastCl = osc;
  }

  /** 原地求解 ∇²φ = rhs（rhs 已乘 h²），全 Neumann 边界 */
  private poisson() {
    const { nx, ny, rhs, hat, cos, tc, tm, tmpA } = this;
    const half = ny >> 1;
    // 折叠：rhs[j] ← 偶部，rhs[ny-1-j] ← 奇部
    for (let j = 0; j < half; j++) {
      const a = j * nx;
      const b = (ny - 1 - j) * nx;
      for (let i = 0; i < nx; i++) {
        const x = rhs[a + i];
        const y = rhs[b + i];
        rhs[a + i] = x + y;
        rhs[b + i] = x - y;
      }
    }
    hat.fill(0);
    for (let k = 0; k < ny; k++) {
      const o = k * nx;
      const odd = k & 1;
      for (let j = 0; j < half; j += 4) {
        const c0 = cos[k * ny + j], c1 = cos[k * ny + j + 1], c2 = cos[k * ny + j + 2], c3 = cos[k * ny + j + 3];
        const s = odd ? -nx : nx;
        const r0 = (odd ? ny - 1 - j : j) * nx;
        const r1 = r0 + s, r2 = r1 + s, r3 = r2 + s;
        for (let i = 0; i < nx; i++)
          hat[o + i] += c0 * rhs[r0 + i] + c1 * rhs[r1 + i] + c2 * rhs[r2 + i] + c3 * rhs[r3 + i];
      }
      // 追赶法
      const w = tmpA;
      w[0] = hat[o] * tm[o];
      for (let i = 1; i < nx; i++) w[i] = (hat[o + i] - w[i - 1]) * tm[o + i];
      hat[o + nx - 1] = w[nx - 1];
      for (let i = nx - 2; i >= 0; i--) hat[o + i] = w[i] - tc[o + i] * hat[o + i + 1];
      const sc = (k === 0 ? 1 : 2) / ny;
      for (let i = 0; i < nx; i++) hat[o + i] *= sc;
    }
    rhs.fill(0);
    for (let j = 0; j < half; j++) {
      const e = j * nx;
      const d = (ny - 1 - j) * nx;
      for (let k = 0; k < ny; k += 8) {
        const a0 = cos[k * ny + j], a1 = cos[(k + 2) * ny + j], a2 = cos[(k + 4) * ny + j], a3 = cos[(k + 6) * ny + j];
        const b0 = cos[(k + 1) * ny + j], b1 = cos[(k + 3) * ny + j], b2 = cos[(k + 5) * ny + j], b3 = cos[(k + 7) * ny + j];
        const r = k * nx;
        for (let i = 0; i < nx; i++) {
          const q = r + i;
          rhs[e + i] += a0 * hat[q] + a1 * hat[q + 2 * nx] + a2 * hat[q + 4 * nx] + a3 * hat[q + 6 * nx];
          rhs[d + i] += b0 * hat[q + nx] + b1 * hat[q + 3 * nx] + b2 * hat[q + 5 * nx] + b3 * hat[q + 7 * nx];
        }
      }
      for (let i = 0; i < nx; i++) {
        const x = rhs[e + i];
        const y = rhs[d + i];
        rhs[e + i] = x + y;
        rhs[d + i] = x - y;
      }
    }
  }

  // ── 取样 ─────────────────────────────────────────────

  /** 速度双线性插值，返回写入 out */
  velocity(x: number, y: number, out: [number, number]) {
    const { nx, ny, h, su, sv, u, v } = this;
    let a = Math.min(nx - 1e-6, Math.max(0, x / h));
    let b = Math.min(ny - 0.5, Math.max(-0.5, y / h - 0.5));
    let i = Math.floor(a), j = Math.floor(b);
    let q = (j + PAD) * su + i + PAD;
    a -= i;
    b -= j;
    out[0] = (1 - b) * ((1 - a) * u[q] + a * u[q + 1]) + b * ((1 - a) * u[q + su] + a * u[q + su + 1]);
    a = Math.min(nx - 0.5, Math.max(-0.5, x / h - 0.5));
    b = Math.min(ny - 1e-6, Math.max(0, y / h));
    i = Math.floor(a);
    j = Math.floor(b);
    q = (j + PAD) * sv + i + PAD;
    a -= i;
    b -= j;
    out[1] = (1 - b) * ((1 - a) * v[q] + a * v[q + 1]) + b * ((1 - a) * v[q + sv] + a * v[q + sv + 1]);
  }

  /** 格心处某一项的矢量值 */
  termAt(id: TermId, i: number, j: number, out: [number, number]) {
    const { su, sv } = this;
    const q = (j + PAD) * su + i + PAD;
    const w = (j + PAD) * sv + i + PAD;
    out[0] = 0.5 * (this.tu[id][q] + this.tu[id][q + 1]);
    out[1] = 0.5 * (this.tv[id][w] + this.tv[id][w + sv]);
  }

  divAt(i: number, j: number) {
    const q = (j + PAD) * this.su + i + PAD;
    const w = (j + PAD) * this.sv + i + PAD;
    return (this.u[q + 1] - this.u[q] + this.v[w + this.sv] - this.v[w]) / this.h;
  }

  maxDiv() {
    let m = 0;
    for (let j = 0; j < this.ny; j++)
      for (let i = 0; i < this.nx; i++) m = Math.max(m, Math.abs(this.divAt(i, j)));
    return m;
  }

  /** 填充格心标量场 */
  field(id: FieldId, comp: Component, out: Float32Array) {
    const { nx, ny, su, sv, u, v, h } = this;
    if (id === 'p') {
      for (let k = 0; k < out.length; k++) out[k] = this.p[k];
      return;
    }
    if (id === 'omega') {
      this.ghosts();
      const c = 0.25 / h;
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const q = (j + PAD) * su + i + PAD;
          const w = (j + PAD) * sv + i + PAD;
          // 格心差分：∂v/∂x − ∂u/∂y（四角平均的等价形式）
          const dv = v[w + 1] - v[w - 1] + v[w + sv + 1] - v[w + sv - 1];
          const du = u[q + su] - u[q - su] + u[q + su + 1] - u[q - su + 1];
          out[j * nx + i] = c * (dv - du) * (1 - this.chiC[j * nx + i]);
        }
      return;
    }
    if (id === 'speed') {
      for (let j = 0; j < ny; j++)
        for (let i = 0; i < nx; i++) {
          const q = (j + PAD) * su + i + PAD;
          const w = (j + PAD) * sv + i + PAD;
          out[j * nx + i] = Math.hypot(0.5 * (u[q] + u[q + 1]), 0.5 * (v[w] + v[w + sv]));
        }
      return;
    }
    if (id === 'div') {
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) out[j * nx + i] = this.divAt(i, j);
      return;
    }
    const a = this.tu[id];
    const b = this.tv[id];
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const q = (j + PAD) * su + i + PAD;
        const w = (j + PAD) * sv + i + PAD;
        const x = 0.5 * (a[q] + a[q + 1]);
        const y = 0.5 * (b[w] + b[w + sv]);
        out[j * nx + i] = comp === 'x' ? x : comp === 'y' ? y : Math.hypot(x, y);
      }
  }
}

const ANG = (-28 * Math.PI) / 180;
/** 斜板：长 1、厚 0.16，攻角 28° */
export const PLATE = { angle: ANG, cos: Math.cos(ANG), sin: Math.sin(ANG), halfL: 0.5, halfT: 0.08 };
