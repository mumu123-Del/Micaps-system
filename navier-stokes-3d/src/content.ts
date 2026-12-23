import { BLOWUP_SECTIONS } from './blowupContent';
import type { Component, FieldId } from './sim/solver';

export interface FieldInfo {
  name: string;
  /** 方程或标签中的写法 */
  tex: string;
  /** 展开的分量形式 */
  expand: string;
  what: string;
  look: string;
  /** 色标单位 */
  unit: string;
  vector: boolean;
  color?: string;
}

export const FIELDS: Record<FieldId, FieldInfo> = {
  dt: {
    name: '局部加速度',
    tex: '\\frac{\\partial \\boldsymbol{u}}{\\partial t}',
    expand: '\\left(\\frac{\\partial u}{\\partial t},\\ \\frac{\\partial v}{\\partial t},\\ \\frac{\\partial w}{\\partial t}\\right)',
    what: '站在一个固定点上，看流速随时间怎样变化。定常流中它处处为零；只要还有涡在脱落，它就不会消失。',
    look: '涡街经过的地方正负交替，整列起伏随流向下游平移。把 Re 降到 30，它会慢慢变平。',
    unit: 'U²/D',
    vector: true,
  },
  adv: {
    name: '对流加速度',
    tex: '(\\boldsymbol{u}\\cdot\\nabla)\\,\\boldsymbol{u}',
    expand: 'u\\,\\frac{\\partial u}{\\partial x}+v\\,\\frac{\\partial u}{\\partial y}+w\\,\\frac{\\partial u}{\\partial z}',
    what: '流体把自己的速度带到别处。未知量乘以未知量的导数，这是方程唯一的非线性项，涡的失稳、湍流和求解的困难都由它而来。上式为 x 分量。',
    look: '最强处在物体前缘与两侧：来流先减速，再绕过肩部急剧加速。尾流中它与局部加速度大半相互抵消。',
    unit: 'U²/D',
    vector: true,
  },
  gp: {
    name: '压强梯度力',
    tex: '-\\frac{1}{\\rho}\\nabla p',
    expand: '-\\frac{1}{\\rho}\\left(\\frac{\\partial p}{\\partial x},\\ \\frac{\\partial p}{\\partial y},\\ \\frac{\\partial p}{\\partial z}\\right)',
    what: '把流体从高压推向低压。在不可压流动中，压强没有自己的演化方程，它随时调整到恰好使速度场无散度。',
    look: '箭头指向每一个涡心：涡心是低压，压强差提供了流体转圈所需的向心力。',
    unit: 'U²/D',
    vector: true,
  },
  dif: {
    name: '粘性扩散',
    tex: '\\nu\\nabla^{2}\\boldsymbol{u}',
    expand: '\\nu\\left(\\frac{\\partial^2 u}{\\partial x^2}+\\frac{\\partial^2 u}{\\partial y^2}+\\frac{\\partial^2 u}{\\partial z^2}\\right)',
    what: '相邻流体层之间的内摩擦，抹平速度差，并把动能变成热。上式为 x 分量。无量纲后系数就是 1/Re。',
    look: '几乎只出现在贴着物体的边界层和刚离开的剪切层里。色标按本项自动缩放，它的实际量级通常比其他项小得多。',
    unit: 'U²/D',
    vector: true,
  },
  f: {
    name: '外力',
    tex: '\\boldsymbol{f}',
    expand: '\\boldsymbol{f}=\\left(f_x,\\ f_y,\\ f_z\\right)',
    what: '单位质量流体所受的体积力，如重力、电磁力。这里的外力只有两种来源：障碍物迫使流体停下的反力，以及你在“拨水”时施加的推力。',
    look: '障碍物已抬起，露出它压在流体上的力。对整块面积求和并取反，就是右侧的阻力与升力。',
    unit: 'U²/D',
    vector: true,
  },
  div: {
    name: '质量守恒',
    tex: '\\nabla\\cdot\\boldsymbol{u}=0',
    expand: '\\frac{\\partial u}{\\partial x}+\\frac{\\partial v}{\\partial y}+\\frac{\\partial w}{\\partial z}=0',
    what: '流进任何一小块空间的流体，必须等量流出。密度不变时，连续性方程就化为速度的散度为零。',
    look: '瓷板变得完全平整。这不是关掉了显示：每一步都会求解压强泊松方程，把散度压到浮点舍入误差的量级。',
    unit: 'U/D',
    vector: false,
  },
  omega: {
    name: '涡量',
    tex: '\\boldsymbol{\\omega}=\\nabla\\times\\boldsymbol{u}',
    expand: '\\omega_z=\\frac{\\partial v}{\\partial x}-\\frac{\\partial u}{\\partial y}',
    what: '流体微团自转角速度的两倍。它不是方程中的一项，却最能看清方程在做什么：涡在物体表面生成，被流动带走，再被粘性磨平。',
    look: '红色隆起为逆时针旋转，蓝色凹陷为顺时针。两侧剪切层轮流卷起、脱落，排成卡门涡街。',
    unit: 'U/D',
    vector: false,
  },
  speed: {
    name: '速率',
    tex: '|\\boldsymbol{u}|',
    expand: '|\\boldsymbol{u}|=\\sqrt{u^2+v^2+w^2}',
    what: '速度矢量的大小，这里显示它与来流速度 U 之差。白色处恰好等于来流。',
    look: '物体背后的蓝色低谷是回流与尾流亏损，两侧的红色高地是被挤压加速的流体。',
    unit: 'U',
    vector: false,
  },
  p: {
    name: '压强',
    tex: 'p',
    expand: '\\nabla^2 p=-\\rho\\,\\nabla\\cdot\\left[(\\boldsymbol{u}\\cdot\\nabla)\\boldsymbol{u}\\right]+\\rho\\,\\nabla\\cdot\\boldsymbol{f}',
    what: '对动量方程取散度，就得到压强的泊松方程：任一点的压强由整个流场共同决定，扰动在瞬间传遍全场。零点取在来流入口。',
    look: '迎风面有一处红色高压驻点，物体背后与每个涡心都是蓝色凹坑。',
    unit: 'ρU²',
    vector: false,
  },
};

export const COMPONENTS: { id: Component; label: string }[] = [
  { id: 'x', label: 'x 分量' },
  { id: 'y', label: 'y 分量' },
  { id: 'mag', label: '大小' },
];

export function regime(re: number, circle: boolean, st: number): string {
  if (!circle)
    return st > 0
      ? '尖锐棱边固定了分离点，涡从棱边交替脱落。'
      : '流动正在调整，或在此 Re 下保持定常。';
  if (re < 47) return '柱后附着一对对称的涡，尾流稳定不摆动。无界绕流的临界 Re 约为 47。';
  if (re < 190) return '对称尾流失稳，两侧的涡交替脱落，形成周期性的卡门涡街。';
  return '真实流动在 Re 约 190 以上会出现三维失稳；此处仍按二维求解，涡会比实际更规整、更强。';
}

export interface Block {
  t?: string;
  m?: string;
  links?: [string, string][];
}
export interface Section {
  id: string;
  title: string;
  blocks: Block[];
}

export const SECTIONS: Section[] = [
  {
    id: 'newton',
    title: '从牛顿第二定律出发',
    blocks: [
      { t: '取一小团随流体运动的物质。它的动量变化率等于表面应力与体积力之和，这就是柯西动量方程：' },
      { m: '\\rho\\,\\frac{\\mathrm{D}\\boldsymbol{u}}{\\mathrm{D}t}=\\nabla\\cdot\\boldsymbol{\\sigma}+\\rho\\boldsymbol{f}' },
      { t: '左边是物质导数，即跟着流体走时看到的变化率。换到固定坐标系，它拆成局部变化与对流两部分：' },
      { m: '\\frac{\\mathrm{D}\\boldsymbol{u}}{\\mathrm{D}t}=\\frac{\\partial\\boldsymbol{u}}{\\partial t}+(\\boldsymbol{u}\\cdot\\nabla)\\boldsymbol{u}' },
      { t: '非线性并不是额外的假设，它来自观察者与流体微团之间的坐标变换。' },
    ],
  },
  {
    id: 'stress',
    title: '牛顿流体的应力',
    blocks: [
      { t: '假设应力与变形率成线性关系、材料各向同性，应力张量便只剩两个系数：' },
      { m: '\\boldsymbol{\\sigma}=-p\\,\\mathbf{I}+\\mu\\left[\\nabla\\boldsymbol{u}+(\\nabla\\boldsymbol{u})^{\\mathsf T}\\right]+\\lambda(\\nabla\\cdot\\boldsymbol{u})\\,\\mathbf{I}' },
      { t: '其中 μ 是动力粘度，λ 是第二粘度。斯托克斯假设取 λ = −2μ/3。代入并设 μ、λ 为常数，得到可压缩形式：' },
      { m: '\\rho\\left[\\frac{\\partial\\boldsymbol{u}}{\\partial t}+(\\boldsymbol{u}\\cdot\\nabla)\\boldsymbol{u}\\right]=-\\nabla p+\\mu\\nabla^2\\boldsymbol{u}+(\\lambda+\\mu)\\nabla(\\nabla\\cdot\\boldsymbol{u})+\\rho\\boldsymbol{f}' },
    ],
  },
  {
    id: 'incompressible',
    title: '不可压缩条件',
    blocks: [
      { t: '质量守恒的一般形式是连续性方程：' },
      { m: '\\frac{\\partial\\rho}{\\partial t}+\\nabla\\cdot(\\rho\\boldsymbol{u})=0' },
      { t: '流速远低于声速（通常取马赫数小于 0.3）时，密度可视为常数，连续性方程化为散度为零。含 λ 的一项随之消失，两边除以 ρ，记 ν = μ/ρ：' },
      { m: '\\frac{\\partial\\boldsymbol{u}}{\\partial t}+(\\boldsymbol{u}\\cdot\\nabla)\\boldsymbol{u}=-\\frac{1}{\\rho}\\nabla p+\\nu\\nabla^2\\boldsymbol{u}+\\boldsymbol{f},\\qquad\\nabla\\cdot\\boldsymbol{u}=0' },
    ],
  },
  {
    id: 'components',
    title: '直角坐标分量形式',
    blocks: [
      { t: '矢量方程展开后是四个标量方程，恰好对应四个未知量 u、v、w、p：' },
      { m: '\\begin{aligned}\\partial_t u+u\\,\\partial_x u+v\\,\\partial_y u+w\\,\\partial_z u&=-\\tfrac1\\rho\\partial_x p+\\nu(\\partial_{xx}u+\\partial_{yy}u+\\partial_{zz}u)+f_x\\\\ \\partial_t v+u\\,\\partial_x v+v\\,\\partial_y v+w\\,\\partial_z v&=-\\tfrac1\\rho\\partial_y p+\\nu(\\partial_{xx}v+\\partial_{yy}v+\\partial_{zz}v)+f_y\\\\ \\partial_t w+u\\,\\partial_x w+v\\,\\partial_y w+w\\,\\partial_z w&=-\\tfrac1\\rho\\partial_z p+\\nu(\\partial_{xx}w+\\partial_{yy}w+\\partial_{zz}w)+f_z\\\\ \\partial_x u+\\partial_y v+\\partial_z w&=0\\end{aligned}' },
      { t: '固体壁面上取无滑移条件，即流体速度等于壁面速度。' },
    ],
  },
  {
    id: 'reynolds',
    title: '无量纲化与雷诺数',
    blocks: [
      { t: '以特征长度 D 和特征速度 U 为尺度，时间取 D/U，压强取 ρU²，方程中只剩一个参数：' },
      { m: '\\frac{\\partial\\boldsymbol{u}^*}{\\partial t^*}+(\\boldsymbol{u}^*\\cdot\\nabla^*)\\boldsymbol{u}^*=-\\nabla^*p^*+\\frac{1}{\\mathrm{Re}}\\nabla^{*2}\\boldsymbol{u}^*+\\boldsymbol{f}^*,\\qquad \\mathrm{Re}=\\frac{UD}{\\nu}' },
      { t: 'Re 衡量惯性与粘性之比。只要几何相似、Re 相同，水槽里的模型与实物就服从同一个解，这是风洞和水洞实验的依据。涡脱落的频率 F 也写成无量纲形式，即斯特劳哈尔数 St = FD/U。' },
    ],
  },
  {
    id: 'vorticity',
    title: '涡量方程',
    blocks: [
      { t: '对动量方程取旋度，压强梯度随之消失：' },
      { m: '\\frac{\\partial\\boldsymbol{\\omega}}{\\partial t}+(\\boldsymbol{u}\\cdot\\nabla)\\boldsymbol{\\omega}=(\\boldsymbol{\\omega}\\cdot\\nabla)\\boldsymbol{u}+\\nu\\nabla^2\\boldsymbol{\\omega}+\\nabla\\times\\boldsymbol{f}' },
      { t: '右边第一项是涡拉伸：涡管被拉长时变细，转得更快。二维流动里涡量垂直于流动平面，这一项恒为零。湍流把能量逐级传向小尺度，三维与二维的根本差别就在这里。' },
    ],
  },
  {
    id: 'energy',
    title: '能量收支',
    blocks: [
      { t: '用 u 点乘动量方程并对全域积分。若边界上没有净流入，也不做功，对流项与压强项的贡献都为零：' },
      { m: '\\frac{\\mathrm{d}}{\\mathrm{d}t}\\int\\tfrac12|\\boldsymbol{u}|^2\\,\\mathrm{d}V=-\\nu\\int|\\nabla\\boldsymbol{u}|^2\\,\\mathrm{d}V+\\int\\boldsymbol{f}\\cdot\\boldsymbol{u}\\,\\mathrm{d}V' },
      { t: '非线性项只搬运能量，不产生也不消灭能量；动能只经由粘性耗散为热。三维湍流中，耗散发生在柯尔莫哥洛夫尺度，ε 为单位质量的耗散率：' },
      { m: '\\eta=\\left(\\frac{\\nu^3}{\\varepsilon}\\right)^{1/4},\\qquad \\frac{L}{\\eta}\\sim\\mathrm{Re}^{3/4}' },
      { t: '因此直接模拟三维湍流所需的网格数约按 Re 的 9/4 次方增长，工程计算常要借助湍流模型。' },
    ],
  },
  {
    id: 'open',
    title: '存在性与光滑性',
    blocks: [
      { t: '二维情形已经证明：光滑的初值对应唯一、且始终光滑的解。三维情形下，勒雷在 1934 年证明了弱解存在，但弱解是否唯一、光滑初值会不会在有限时间内产生奇点，长期悬而未决。克雷数学研究所把后者列为七个千禧年大奖难题之一。' },
      { t: '困难在于能量收支给出的控制太弱，不足以排除涡拉伸在越来越小的尺度上无限增强。2026 年已有爆破证明公布，仍待同行评审，见“2026 年的进展”一节。下面先看一个能完整写出来的爆破解。' },
    ],
  },
  ...BLOWUP_SECTIONS,
  {
    id: 'numerics',
    title: '绕流场景如何计算',
    blocks: [
      { t: '瓷板上的起伏不是预制动画，而是浏览器中实时求解的结果。流动按二维计算，w = 0，竖直方向用来表示所选物理量的数值。' },
      { t: '区域长 16.6D、宽 5.7D，网格 232 × 80，每个直径 14 格。速度与压强交错布置；对流项用三阶迎风格式，粘性项用中心差分，时间推进用二阶 Adams–Bashforth。' },
      { t: '每一步先求中间速度，再用余弦变换加追赶法直接解压强泊松方程，把速度投影回无散度空间：' },
      { m: '\\nabla^2\\,\\delta p=\\frac{\\rho}{\\Delta t}\\,\\nabla\\cdot\\boldsymbol{u}^{\\star},\\qquad \\boldsymbol{u}^{n+1}=\\boldsymbol{u}^{\\star}-\\frac{\\Delta t}{\\rho}\\nabla\\,\\delta p' },
      { t: '入口为均匀来流，出口为对流边界，两侧为无摩擦滑移壁，障碍物用浸入边界法处理。物体占去槽宽的约 17%，所以阻力系数和斯特劳哈尔数会高于无界绕流的文献值。Re 较高时边界层只有一格左右，数值宜作定性参考。' },
    ],
  },
];

export const SYMBOLS: [string, string, string][] = [
  ['\\boldsymbol{u}=(u,v,w)', '速度', 'm/s'],
  ['p', '压强', 'Pa'],
  ['\\rho', '密度', 'kg/m³'],
  ['\\mu', '动力粘度', 'Pa·s'],
  ['\\nu=\\mu/\\rho', '运动粘度', 'm²/s'],
  ['\\boldsymbol{f}', '单位质量的体积力', 'm/s²'],
  ['\\boldsymbol{\\sigma}', '应力张量', 'Pa'],
  ['\\boldsymbol{\\omega}', '涡量', 's⁻¹'],
  ['\\Gamma', '环量', 'm²/s'],
  ['\\delta', '涡核半径', 'm'],
  ['a', '拉伸率', 's⁻¹'],
  ['\\mathrm{Re}', '雷诺数', '无量纲'],
  ['\\mathrm{St}', '斯特劳哈尔数', '无量纲'],
];
