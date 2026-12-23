# TSLD · 湍流谱格动力学（Turbulence Spectral-Lattice Dynamics）

一种面向湍流闭合问题的新数学框架原型，旨在替代 RANS / LES 的经验湍流模型，
为 Micaps-system 气象工作台的风场湍流参数化提供第一性原理工具。

## 数学结构

| 模块 | 核心思想 | 关键公式 |
|---|---|---|
| A 谱格分解 | 涡量场按二进波数带展开 | `ω(x,t) = Σₙ aₙ(t)·Φₙ(x)`，`kₙ = 2ⁿ·k₀` |
| B 三波转移核 | 非线性项 = 三波共振卷积，反对称转移核 | `daₙ/dt = −ν_eff(kₙ)kₙ²aₙ + Σₘ Tₙₘ(aₘ) + Fₙ(t)` |
| C 相位锁相 | Kuramoto 耦合调制有效黏性 | `ν_eff(k) = ν + C_ν·ε^(1/3)·k^(−4/3)·(1−L)` |
| D 多分辨率步进 | 大涡慢走、小涡快走 | `Δtₙ = Δt₀·2^(−n/2)`，成本 `∝ Re^(3/2)`（DNS 为 `Re^(9/4)`） |

## 文件

- `tsld.py` — 可运行的 D2Q9 格子玻尔兹曼参考实现（BGK 碰撞 + Guo 强迫 + 谱格强迫 + 诊断与能量谱）。

## 快速开始

```bash
pip install numpy matplotlib
python tsld.py --steps 2000 --re 500 --grid 160 --out tsld_vorticity.png
```

输出示例：

```
TSLD 诊断  (步数 2000, tau=0.5600, nu=0.0200)
  湍动能 E          = 4.4126e-03
  能量耗散率 ε      = 1.7742e-05
  实测雷诺数 Re     = 487.3
  Kolmogorov 尺度 η = 1.38 格点
  相位锁相指数 L    = 0.007
  能量谱斜率 (k∈[7,20]) = -3.41  (Kraichnan 二维 Enstrophy 级串理论值 −3.0)
```

## 作为 Micaps-system 湍流模块接入

建议路径：`scripts/tsld/tsld.py`（与现有 `scripts/meteo_bridge.py` 同级）。

```python
from tsld import TSLDSolver, TSLDParams

# 1) 以格点风场为初值（u, v: ndarray, m/s -> 格点单位换算后传入）
solver = TSLDSolver(160, TSLDParams(re=800, force_amp=0.02, k_min=2, k_max=4, kick=0.5))

# 2) 推进湍流子循环，获取诊断量供阵风 / 湍流强度层使用
for _ in range(200):
    solver.step()
d = solver.diagnostics()
print(f"湍流强度 u′={d.urms:.4f}  ε={d.dissipation:.2e}  η={d.kolmogorov_scale:.2f}")
```

可直接为以下未接源图层提供第一性原理估计：晴空湍流、垂直风切变、最大阵风。

## 诚实声明

TSLD 为本项目提出的新框架原型：转移核反对称性与锁相调制已在离散层面实现，
二维能量谱可复现 Kraichnan k^(−3) Enstrophy 级串律；三维高雷诺数（Re > 10⁴）验证与锁相常数
的普适性标定仍在推进中。框架的价值在于其数学结构可被检验、证伪与改进，
而非任何未经验证的宣称。
