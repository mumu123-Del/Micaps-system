# TSLD · 湍流谱格动力学（Turbulence Spectral-Lattice Dynamics）

一套面向湍流闭合问题的新数学框架原型与交互验证网站，旨在替代 RANS / LES 的经验湍流模型，
为 [Micaps-system](https://github.com/mumu123-Del/Micaps-system) 气象工作台的风场湍流参数化提供第一性原理工具。

## 数学结构

| 模块 | 核心思想 | 关键公式 |
|---|---|---|
| A 谱格分解 | 涡量场按二进波数带展开 | `ω(x,t) = Σₙ aₙ(t)·Φₙ(x)`，`kₙ = 2ⁿ·k₀` |
| B 三波转移核 | 非线性项 = 三波共振卷积，反对称转移核 | `daₙ/dt = −ν_eff(kₙ)kₙ²aₙ + Σₘ Tₙₘ(aₘ) + Fₙ(t)` |
| C 相位锁相 | Kuramoto 耦合调制有效黏性 | `ν_eff(k) = ν + C_ν·ε^(1/3)·k^(−4/3)·(1−L)` |
| D 多分辨率步进 | 大涡慢走、小涡快走 | `Δtₙ = Δt₀·2^(−n/2)`，成本 `∝ Re^(3/2)`（DNS 为 `Re^(9/4)`） |

## 网站（src/）

Vite + React + Tailwind 构建的单页应用，包含：

- **模拟实验室**：浏览器内实时运行的 D2Q9 格子玻尔兹曼求解器（`src/lib/lbm.ts`），
  随机相位带强迫 + Mach 限幅 + 锁相耗散调节；实时涡量/流速/压力/流线可视化，
  64² FFT 能量谱与 Kraichnan −3 律拟合对照。
- **理论与对比**：湍流难题、TSLD 四大数学模块、与 DNS / LES / RANS 的成本标度对比。
- **源码展示**：在线浏览与下载 `public/algorithm/tsld.py`。

## 算法源码（public/algorithm/）

- `tsld.py` — 可运行的 D2Q9 格子玻尔兹班参考实现（BGK 碰撞 + Guo 强迫 + 随机相位谱格强迫 + 诊断与能量谱）。

```bash
pip install numpy matplotlib
python public/algorithm/tsld.py --steps 2000 --re 500 --grid 128
```

## 本地运行网站

```bash
npm install
npm run dev      # 开发
npm run build    # 生产构建（单文件 dist/index.html）
```

## 诚实声明

TSLD 为本项目提出的新框架原型：转移核反对称性与锁相调制已在离散层面实现，
二维能量谱可复现 Kraichnan Enstrophy 级串（k⁻³）；三维高雷诺数验证与锁相常数的普适性
标定仍在推进中。框架的价值在于其数学结构可被检验、证伪与改进。

MIT 许可 · 与 CMA 官方 MICAPS 系统无关。
