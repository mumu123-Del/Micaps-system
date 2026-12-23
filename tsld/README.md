# TSLD Lab · 湍流谱格动力学交互实验室

用 React + Vite + Tailwind 构建的单页网站。它介绍 TSLD（Turbulence Spectral-Lattice Dynamics，湍流谱格动力学）这一湍流数学框架原型，
并在浏览器中实时运行它的数值底座：D2Q9 格子玻尔兹曼 + 随机相位谱格强迫。

> **诚实声明**：TSLD 是研究框架原型，并未「解决」湍流。框架中的三波转移核闭合、锁相调制有效黏性和多分辨率步进
> 都尚未实现。浏览器端和 Python 求解器在 128²–256² 分辨率下，还没有分辨出二维 k⁻³ 惯性区间
> （实测时间平均斜率约 −8.8 / −7.9，详见 `public/algorithm/README.md`）。

## 运行

```bash
npm install
npm run dev     # 开发预览
npm run build   # 产物在 dist/（单文件 index.html + algorithm/ 源码）
```

## 目录

| 路径 | 内容 |
|---|---|
| `src/lib/lbm.ts` | 浏览器端求解器：D2Q9 BGK + Guo 强迫、随机相位谱格强迫、能量反馈稳定器、Mach 限幅、诊断 |
| `src/lib/fft.ts` | 基 2 FFT、壳层能量谱（Parseval 归一化）、启发式锁相指数、谱斜率拟合 |
| `src/components/` | 页面各章节：难题、理论、实验室、对比、源码、部署 |
| `public/algorithm/tsld.py` | Python 参考实现（与浏览器端算法一致，float64） |
| `public/algorithm/README.md` | 理论、实测结果与下一步计划 |

## 实验室说明

- 网格可选 128² / 192² / 256²。网格 ≤128² 时能量谱用全分辨率 FFT，更大的网格先做块平均。
- 斜率拟合区间自动取强迫带外侧到耗散区之前：`[⌈√2·k₂⌉+1, 0.16·N]`。
- 「白噪声扰动」是数值注入，会把谱尾抬平，因此默认关闭；预设「白噪声对照」可以直观看到这一效应。
- 实验室离开视口时自动暂停，以节省 CPU。

## 许可

MIT
