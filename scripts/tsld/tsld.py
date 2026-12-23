#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
TSLD — Turbulence Spectral-Lattice Dynamics（湍流谱格动力学）
=================================================================

TSLD 是一套面向湍流闭合问题的数学框架原型，由四个模块组成：

模块 A · 谱格分解
    涡量场按二进波数带展开：ω(x,t) = Σ_n a_n(t)·Φ_n(x)，k_n = 2^n·k0。
    连续偏微分方程被投影为谱格上的常微分方程组。
模块 B · 三波转移核
    非线性项在谱空间是三波共振 k = p + q 的卷积。转移核 T_nm 在能量意义下
    反对称（T_nm = −T_mn）：非线性项只在谱格之间搬运能量，不产生也不消灭能量。
模块 C · 相位锁相
    相邻谱格相位满足 Kuramoto 型耦合 dφ_n/dt = ω_n + Σ_m K_nm·sin(φ_m − φ_n)；
    锁相指数 L ∈ [0, 1] 调制有效黏性 ν_eff(k) = ν + C_ν·ε^(1/3)·k^(−4/3)·(1 − L)。
模块 D · 多分辨率时间步进
    Δt_n = Δt_0·2^(−n/2)；设计目标是把成本标度从 DNS 的 Re^(9/4) 降到 Re^(3/2)。

本文件实现了什么（诚实说明）
-----------------------------------------------------------------
本文件是 TSLD 的「数值底座」参考实现，已实现并经过测试：
  * D2Q9 格子玻尔兹曼求解器：BGK 碰撞 + Guo 强迫格式，周期边界，格点单位；
  * 随机相位谱格强迫：在波数带 [k_min, k_max] 内注入严格无散、零均值的力；
  * 能量反馈稳定器（自适应强迫幅值，RMS 速度目标带 [0.035, 0.07]）与
    Mach 限幅器（|u| ≤ 0.28，Ma < 0.5）；
  * 诊断：湍动能、耗散率、Kolmogorov / Taylor 尺度、全域质量漂移、
    能量谱 E(k)、谱斜率拟合，以及相邻谱带的启发式相位锁相指数 L。
尚未实现（框架的后续工作）：模块 B 的显式转移核闭合、模块 C 对 ν_eff 的
锁相调制、模块 D 的多分辨率时间步进。

物理预期与实测（务必阅读）：二维湍流是「双级串」，强迫尺度以下的
Enstrophy 前向级串理论谱为 E(k) ∝ k^(−3)（Kraichnan 1967），三维的
k^(−5/3) 律不适用于这一区间。但在 128²–256² 这类可行分辨率、BGK 稳定
下限 τ ≥ 0.56 的条件下，前向级串区间几乎被黏性耗散区吞没，实测时间平均
谱斜率显著陡于 −3（数值见 README）。这正是经典直接模拟的分辨率困境，
也是 TSLD 模块 B–D 试图解决、但尚未验证的问题。

用法
-----------------------------------------------------------------
    pip install numpy            # 可选：pip install matplotlib 以输出涡量图
    python tsld.py                               # 128² 网格，4000 步
    python tsld.py --grid 256 --steps 6000 --out vortex.png

许可：MIT
"""

from __future__ import annotations

import argparse
import math
from dataclasses import dataclass

import numpy as np

# D2Q9 格子：离散速度 c_q 与权重 w_q
EX = np.array([0, 1, 0, -1, 0, 1, -1, -1, 1], dtype=np.int64)
EY = np.array([0, 0, 1, 0, -1, 1, 1, -1, -1], dtype=np.int64)
EXF = EX.astype(np.float64)
EYF = EY.astype(np.float64)
W = np.array([4 / 9] + [1 / 9] * 4 + [1 / 36] * 4, dtype=np.float64)
CS2 = 1.0 / 3.0   # 格子声速平方
TAU_MIN = 0.56    # BGK 松弛时间稳定下限
U_CAP = 0.28      # Mach 限幅：|u| ≤ 0.28（Ma ≈ 0.48）


@dataclass
class TSLDParams:
    """可调参数（格点单位）。"""

    re: float = 500.0         # 标称雷诺数：经 u_target 映射为黏性
    force_amp: float = 0.02   # 谱格强迫基准幅值
    k_min: int = 2            # 强迫波数带下界（每域圈数）
    k_max: int = 4            # 强迫波数带上界
    kick: float = 0.0         # 白噪声扰动：数值注入，会抬高高波数谱尾（默认关闭）
    u_target: float = 0.055   # Re → 黏性映射所用的目标 RMS 速度


@dataclass
class Diagnostics:
    energy: float             # 湍动能 ½⟨|u|²⟩
    enstrophy: float          # ½⟨ω²⟩
    dissipation: float        # ε = ν⟨ω²⟩
    urms: float               # √⟨|u|²⟩
    re_measured: float        # u_rms·N / ν
    kolmogorov_scale: float   # η = (ν³/ε)^(1/4)
    taylor_scale: float       # λ = √(ν·u_rms²/ε)
    mass: float               # 全域质量 Σf
    step: int


def equilibrium(rho: np.ndarray, ux: np.ndarray, uy: np.ndarray) -> np.ndarray:
    """二阶平衡分布 f_eq = w·ρ·(1 + 3 c·u + 4.5 (c·u)² − 1.5 |u|²)。"""
    eu = EXF[:, None, None] * ux[None] + EYF[:, None, None] * uy[None]
    usq = (ux**2 + uy**2)[None]
    return W[:, None, None] * rho[None] * (1.0 + 3.0 * eu + 4.5 * eu**2 - 1.5 * usq)


def fit_slope(ks, E, k_lo: float, k_hi: float) -> float | None:
    """log E 对 log k 的最小二乘斜率，拟合区间 [k_lo, k_hi]。"""
    ks = np.asarray(ks, dtype=np.float64)
    E = np.asarray(E, dtype=np.float64)
    mask = (ks >= k_lo) & (ks <= k_hi) & (E > 0)
    if int(mask.sum()) < 4:
        return None
    return float(np.polyfit(np.log(ks[mask]), np.log(E[mask]), 1)[0])


def cascade_range(k_max: int, N: int) -> tuple[int, int]:
    """前向级串拟合区间：从强迫带外侧到耗散区之前。"""
    lo = int(math.ceil(math.sqrt(2.0) * k_max)) + 1
    hi = max(lo + 6, int(round(0.16 * N)))
    return lo, min(hi, N // 2)


class TSLDSolver:
    """D2Q9 格子玻尔兹曼求解器 + 随机相位谱格强迫。"""

    def __init__(self, N: int = 128, params: TSLDParams | None = None, seed: int = 42):
        self.N = N
        self.params = params or TSLDParams()
        self.rng = np.random.default_rng(seed)
        self.step_count = 0
        self.force_scale = 0.3    # 能量反馈稳定器的幅值系数（从 0.3 渐入）
        self.limiter_hits = 0     # Mach 限幅触发次数
        yy, xx = np.mgrid[0:N, 0:N]
        self._xx = xx.astype(np.float64)
        self._yy = yy.astype(np.float64)
        self._apply_viscosity()
        self._seed_initial_field()

    # ------------------------------------------------------------ 参数
    def _apply_viscosity(self) -> None:
        p = self.params
        nu_target = p.u_target * self.N / max(30.0, p.re)
        self.tau = min(3.0, max(TAU_MIN, 3.0 * nu_target + 0.5))
        self.nu = CS2 * (self.tau - 0.5)

    def set_params(self, **kwargs) -> None:
        for key, value in kwargs.items():
            setattr(self.params, key, value)
        if "re" in kwargs or "u_target" in kwargs:
            self._apply_viscosity()

    # ------------------------------------------------------------ 初值
    def _seed_initial_field(self) -> None:
        N = self.N
        ux = np.zeros((N, N))
        uy = np.zeros((N, N))
        for _ in range(8):
            kx, ky = self.rng.integers(1, 6, size=2)
            ax, ay = (self.rng.random(2) - 0.5) * 0.03
            px, py = self.rng.random(2) * 2.0 * math.pi
            th = 2.0 * math.pi * (kx * self._xx + ky * self._yy) / N + px
            ux += ax * np.sin(th + py)
            uy += ay * np.cos(th)
        self.rho = np.ones((N, N))
        self.ux, self.uy = ux, uy
        self.f = equilibrium(self.rho, ux, uy)
        self.mass0 = float(self.f.sum())

    def reset(self) -> None:
        self.step_count = 0
        self.force_scale = 0.3
        self.limiter_hits = 0
        self._seed_initial_field()

    # ------------------------------------------------------------ 强迫
    def force_modes(self) -> list[tuple[int, int, float]]:
        """强迫带 [k_min, k_max] 内的波矢（去重）及相对振幅。"""
        p = self.params
        candidates = [
            (p.k_min, p.k_max, 1.0),
            (p.k_max, p.k_min, 0.7),
            (p.k_min, p.k_min, 0.5),
            (p.k_max, p.k_max, 0.4),
            (p.k_min + 1, p.k_max, 0.35),
            (p.k_max, p.k_min + 1, 0.3),
        ]
        modes: dict[tuple[int, int], float] = {}
        for kx, ky, amp in candidates:
            if p.k_min <= kx <= p.k_max and p.k_min <= ky <= p.k_max:
                modes.setdefault((kx, ky), amp)
        return [(kx, ky, amp) for (kx, ky), amp in modes.items()]

    def _spectral_lattice_force(self) -> tuple[np.ndarray, np.ndarray]:
        """随机相位带强迫。

        每个模是单波流函数 ψ = A·sin(k·r + φ)，力 F = (∂ψ/∂y, −∂ψ/∂x)
        严格无散、零均值；φ 每步重新抽取（时间上 δ 相关），打破单波共振，
        让能量经三波相互作用真正级串。
        """
        N, p = self.N, self.params
        amp = p.force_amp * self.force_scale
        g = 2.0 * math.pi / N
        fx = np.zeros((N, N))
        fy = np.zeros((N, N))
        for kx, ky, a in self.force_modes():
            phase = self.rng.uniform(0.0, 2.0 * math.pi)
            c = amp * a * np.cos(g * (kx * self._xx + ky * self._yy) + phase)
            fx += c * (ky * g)
            fy -= c * (kx * g)
        if p.kick > 0:
            fx += p.kick * amp * (self.rng.random((N, N)) - 0.5)
            fy += p.kick * amp * (self.rng.random((N, N)) - 0.5)
        return fx, fy

    def _regulate_forcing(self) -> None:
        """能量反馈稳定器（每 10 步）：把 RMS 速度维持在 [0.035, 0.07]。

        这是纯数值稳定措施：保持低 Mach 数（LBM 只在低 Mach 数下近似不可压），
        使 Mach 限幅器几乎不必触发。它不是物理闭合模型。
        """
        urms = math.sqrt(float(np.mean(self.ux**2 + self.uy**2)))
        if urms > 0.07:
            self.force_scale = max(0.05, self.force_scale * 0.9)
        elif urms < 0.035:
            self.force_scale = min(4.0, self.force_scale * 1.05)

    def _limit_velocity(self) -> None:
        """Mach 限幅：峰值速度超过 U_CAP 时，f ← f_eq(αu) + α·(f − f_eq(u))。

        局部质量严格守恒；正常运行时极少触发。
        """
        rho = self.f.sum(axis=0)
        ux = np.tensordot(EXF, self.f, axes=1) / rho
        uy = np.tensordot(EYF, self.f, axes=1) / rho
        umax = float(np.sqrt(ux**2 + uy**2).max())
        if umax <= U_CAP:
            return
        alpha = U_CAP / umax
        self.f = equilibrium(rho, alpha * ux, alpha * uy) + alpha * (self.f - equilibrium(rho, ux, uy))
        self.limiter_hits += 1

    # ------------------------------------------------------------ 推进
    def step(self) -> None:
        """推进一个格子时间步：碰撞（BGK + Guo 强迫）→ 流移 → 稳定措施。"""
        f = self.f
        rho = f.sum(axis=0)
        Fx, Fy = self._spectral_lattice_force()
        # Guo 格式：宏观速度含半步力修正 u = (Σ c f + F/2) / ρ
        ux = (np.tensordot(EXF, f, axes=1) + 0.5 * Fx) / rho
        uy = (np.tensordot(EYF, f, axes=1) + 0.5 * Fy) / rho
        self.rho, self.ux, self.uy = rho, ux, uy

        omega = 1.0 / self.tau
        ex = EXF[:, None, None]
        ey = EYF[:, None, None]
        eu = ex * ux[None] + ey * uy[None]
        eF = ex * Fx[None] + ey * Fy[None]
        uF = (ux * Fx + uy * Fy)[None]
        # Guo 源项 S_q = w_q·[3 (c_q − u)·F + 9 (c_q·u)(c_q·F)]，权重 (1 − ω/2)
        source = W[:, None, None] * (3.0 * (eF - uF) + 9.0 * eu * eF)
        f_post = f - omega * (f - equilibrium(rho, ux, uy)) + (1.0 - 0.5 * omega) * source

        for q in range(9):  # 流移（周期边界）
            f_post[q] = np.roll(f_post[q], shift=(int(EY[q]), int(EX[q])), axis=(0, 1))
        self.f = f_post
        self._limit_velocity()
        self.step_count += 1
        if self.step_count % 10 == 0:
            self._regulate_forcing()

    # ------------------------------------------------------------ 诊断
    def vorticity(self) -> np.ndarray:
        dvdx = 0.5 * (np.roll(self.uy, -1, axis=1) - np.roll(self.uy, 1, axis=1))
        dudy = 0.5 * (np.roll(self.ux, -1, axis=0) - np.roll(self.ux, 1, axis=0))
        return dvdx - dudy

    def diagnostics(self) -> Diagnostics:
        om2 = float(np.mean(self.vorticity() ** 2))
        energy = 0.5 * float(np.mean(self.ux**2 + self.uy**2))
        eps = self.nu * om2
        urms = math.sqrt(2.0 * energy)
        return Diagnostics(
            energy=energy,
            enstrophy=0.5 * om2,
            dissipation=eps,
            urms=urms,
            re_measured=urms * self.N / self.nu,
            kolmogorov_scale=(self.nu**3 / eps) ** 0.25 if eps > 0 else math.inf,
            taylor_scale=math.sqrt(self.nu * urms**2 / eps) if eps > 0 else math.inf,
            mass=float(self.f.sum()),
            step=self.step_count,
        )

    def spectrum(self) -> dict:
        """全分辨率 FFT：壳层能量谱 E(k)（Σ_k E(k) ≈ ½⟨|u|²⟩）、锁相指数 L 与谱斜率。"""
        N = self.N
        uxh = np.fft.fft2(self.ux)
        uyh = np.fft.fft2(self.uy)
        mag2 = (np.abs(uxh) ** 2 + np.abs(uyh) ** 2) / float(N) ** 4   # Parseval
        kk = np.fft.fftfreq(N, d=1.0 / N)
        KX, KY = np.meshgrid(kk, kk)
        kmag = np.rint(np.hypot(KX, KY)).astype(np.int64)
        shell = 0.5 * np.bincount(kmag.ravel(), weights=mag2.ravel())
        ks = np.arange(1, N // 2 + 1)
        E = shell[1:N // 2 + 1]

        # 启发式锁相指数 L：按方向分 24 箱，比较 [2,4] 带 u_x 的平均相位
        # 与 (4,8] 带 u_y 的相位，取 cos(Δφ) 的均值并截断到 [0, 1]
        dkey = np.rint((np.arctan2(KY, KX) + math.pi) / (2.0 * math.pi) * 24).astype(np.int64) % 24
        band_a = (kmag >= 2) & (kmag <= 4)
        band_b = (kmag > 4) & (kmag <= 8)
        ph_a = np.angle(uxh[band_a])
        cos_a = np.bincount(dkey[band_a], weights=np.cos(ph_a), minlength=24)
        sin_a = np.bincount(dkey[band_a], weights=np.sin(ph_a), minlength=24)
        cnt_a = np.bincount(dkey[band_a], minlength=24)
        keys_b = dkey[band_b]
        valid = cnt_a[keys_b] > 0
        dphi = np.angle(uyh[band_b])[valid] - np.arctan2(sin_a, cos_a)[keys_b][valid]
        phase_lock = float(np.clip(np.cos(dphi).mean(), 0.0, 1.0)) if dphi.size else 0.0

        lo, hi = cascade_range(self.params.k_max, N)
        return {
            "ks": ks,
            "E": E,
            "phase_lock": phase_lock,
            "slope": fit_slope(ks, E, lo, hi),
            "fit_range": (lo, hi),
        }


def main() -> None:
    ap = argparse.ArgumentParser(description="TSLD 湍流谱格动力学 · D2Q9 参考求解器")
    ap.add_argument("--grid", type=int, default=128, help="网格边长 N（格点）")
    ap.add_argument("--steps", type=int, default=4000, help="推进步数")
    ap.add_argument("--re", type=float, default=500.0, help="标称雷诺数")
    ap.add_argument("--force-amp", type=float, default=0.02, help="谱格强迫基准幅值")
    ap.add_argument("--k-min", type=int, default=2, help="强迫波数带下界")
    ap.add_argument("--k-max", type=int, default=4, help="强迫波数带上界")
    ap.add_argument("--kick", type=float, default=0.0, help="白噪声扰动强度（数值注入，默认关闭）")
    ap.add_argument("--seed", type=int, default=42, help="随机种子")
    ap.add_argument("--out", default="tsld_vorticity.png", help="涡量图输出路径")
    args = ap.parse_args()

    solver = TSLDSolver(args.grid, TSLDParams(
        re=args.re, force_amp=args.force_amp, k_min=args.k_min,
        k_max=args.k_max, kick=args.kick,
    ), seed=args.seed)

    # 统计平稳段（后 40% 步数）每 100 步累积一次能量谱，做时间平均
    avg_from = int(0.6 * args.steps)
    E_sum = None
    n_avg = 0
    for _ in range(args.steps):
        solver.step()
        if solver.step_count >= avg_from and solver.step_count % 100 == 0:
            E = solver.spectrum()["E"]
            E_sum = E.copy() if E_sum is None else E_sum + E
            n_avg += 1

    d = solver.diagnostics()
    sp = solver.spectrum()
    E_avg = E_sum / n_avg if n_avg else sp["E"]
    lo, hi = sp["fit_range"]
    slope = fit_slope(sp["ks"], E_avg, lo, hi)
    drift = abs(d.mass - solver.mass0) / solver.mass0

    print(f"TSLD 诊断（{d.step} 步，网格 {args.grid}²，tau={solver.tau:.4f}，nu={solver.nu:.5f}）")
    print(f"  湍动能 E               = {d.energy:.4e}")
    print(f"  能量耗散率 ε           = {d.dissipation:.4e}")
    print(f"  涡量平方 ⟨ω²⟩          = {2 * d.enstrophy:.4e}")
    print(f"  RMS 速度 u′            = {d.urms:.4f}（Ma ≈ {d.urms * math.sqrt(3):.3f}）")
    print(f"  实测雷诺数 Re          = {d.re_measured:.0f}")
    print(f"  Kolmogorov 尺度 η      = {d.kolmogorov_scale:.2f} 格点")
    print(f"  Taylor 微尺度 λ        = {d.taylor_scale:.2f} 格点")
    print(f"  全域质量相对漂移       = {drift:.2e}")
    print(f"  Mach 限幅触发次数      = {solver.limiter_hits}")
    print(f"  强迫幅值反馈系数       = {solver.force_scale:.3f}")
    print(f"  相位锁相指数 L         = {sp['phase_lock']:.3f}")
    if slope is None:
        print("  谱斜率：拟合点不足")
    else:
        print(f"  时间平均谱斜率 k∈[{lo},{hi}] = {slope:.2f}（Kraichnan 二维前向级串理论值 −3）")

    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        print("未安装 matplotlib，跳过涡量图输出（pip install matplotlib）")
        return
    plt.imsave(args.out, solver.vorticity(), cmap="RdBu_r", origin="lower")
    print(f"涡量场已保存：{args.out}")


if __name__ == "__main__":
    main()
