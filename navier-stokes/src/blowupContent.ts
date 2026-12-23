import type { Section } from './content';
import type { BlowField } from './sim/blowup';

export interface BlowInfo {
  name: string;
  tex: string;
  expand: string;
  what: string;
  look: string;
  unit: string;
}

export const BLOW_FIELDS: Record<BlowField, BlowInfo> = {
  omega: {
    name: '涡量',
    tex: '\\boldsymbol{\\omega}',
    expand: '\\omega=\\frac{\\Gamma}{\\pi\\delta^2}\\,e^{-r^2/\\delta^2},\\quad \\delta^2=\\frac{4\\nu(T-t)}{c-1}',
    what: '一根直涡管被沿轴向拉长，截面随之收细，转速越来越快。到时刻 T，核心半径缩到零，涡量变成无穷大。这就是有限时间爆破。',
    look: '涡心的红峰按 1/(T−t) 升高，很快冲出画面。切到“自相似坐标”，它又一动不动：每个时刻的形状完全相同，只差一个放大倍数。',
    unit: '1/T',
  },
  swirl: {
    name: '周向速度',
    tex: 'u_\\theta',
    expand: 'u_\\theta=\\frac{\\Gamma}{2\\pi r}\\left(1-e^{-r^2/\\delta^2}\\right)',
    what: '流体绕轴旋转的速度。涡心处为零，在约 1.12δ 处最大，再往外按 1/r 衰减。最大值按 (T−t) 的 −1/2 次方增长，同样趋于无穷。',
    look: '瓷盘上是一座环形山，山脊不断向涡心收拢。它比涡量升得慢，因为涡量还多除了一次越来越小的半径。',
    unit: '\\sqrt{\\nu/T}',
  },
  dt: {
    name: '局部变化',
    tex: '\\frac{\\partial\\boldsymbol{\\omega}}{\\partial t}',
    expand: '\\frac{\\partial\\omega}{\\partial t}=\\frac{\\omega}{T-t}\\left(1-\\frac{r^2}{\\delta^2}\\right)',
    what: '固定点上涡量的增长率。它与涡量本身成正比，比例系数 1/(T−t) 又在不断变大，所以增长比指数更快，在有限时间内就到无穷。',
    look: '核心以内为红，涡量在增强；核心以外为蓝，那里的涡量正被抽向中心。',
    unit: '1/T^2',
  },
  adv: {
    name: '对流',
    tex: '(\\boldsymbol{u}\\cdot\\nabla)\\,\\boldsymbol{\\omega}',
    expand: '-\\frac{a r}{2}\\,\\frac{\\partial\\omega}{\\partial r}=\\frac{c\\,\\omega}{T-t}\\,\\frac{r^2}{\\delta^2}',
    what: '向内的流动把外圈较弱的涡量带进来。涡心处径向速度为零，这一项也为零。',
    look: '一圈红色环脊，正好压在核心半径 δ 上。',
    unit: '1/T^2',
  },
  stretch: {
    name: '涡拉伸',
    tex: '(\\boldsymbol{\\omega}\\cdot\\nabla)\\,\\boldsymbol{u}',
    expand: 'a\\,\\omega=\\frac{c\\,\\omega}{T-t}',
    what: '涡管被拉长时变细，像收拢手臂的滑冰者一样转得更快。爆破的动力全部来自这一项。“绕流”场景是二维的，涡量垂直于流动平面，这一项恒为零，所以动能有限的二维流动不会爆破。',
    look: '涡心处最强，形状与涡量相同。四项共用一把尺，可以直接比较高低。',
    unit: '1/T^2',
  },
  dif: {
    name: '粘性扩散',
    tex: '\\nu\\nabla^{2}\\boldsymbol{\\omega}',
    expand: '\\nu\\nabla^2\\omega=-\\frac{(c-1)\\,\\omega}{T-t}\\left(1-\\frac{r^2}{\\delta^2}\\right)',
    what: '粘性想把涡量抹开，对抗拉伸。核心越细它越强，但始终只抵消拉伸的 (c−1)/c，剩下的 1/c 就足以让涡量发散。',
    look: '涡心的蓝坑是粘性在削弱涡量，外圈的淡红是被它推出去的部分。凹陷经过压缩，以免穿透瓷盘。',
    unit: '1/T^2',
  },
};

export const BLOWUP_SECTIONS: Section[] = [
  {
    id: 'blowup',
    title: '写得出来的爆破解',
    blocks: [
      { t: '取一根沿 z 轴的涡管，放进轴对称的拉伸流中。拉伸率 a 随时间增强，在时刻 T 趋于无穷：' },
      { m: '\\boldsymbol{u}=\\Big(-\\tfrac12 a\\,r,\\ \\ \\frac{\\Gamma}{2\\pi r}\\big(1-e^{-r^2/\\delta^2}\\big),\\ \\ a\\,z\\Big),\\qquad a(t)=\\frac{c}{T-t}' },
      { t: '三个分量依次为径向、周向、轴向。散度 −a/2 − a/2 + a = 0，不可压条件自动满足。涡量只有 z 分量，代入涡量方程后只剩一个标量方程：' },
      { m: '\\frac{\\partial\\omega}{\\partial t}-\\frac{a r}{2}\\frac{\\partial\\omega}{\\partial r}=a\\,\\omega+\\frac{\\nu}{r}\\frac{\\partial}{\\partial r}\\left(r\\frac{\\partial\\omega}{\\partial r}\\right)' },
      { t: '设 ω 为总环量 Γ 固定的高斯分布，方程化为核心半径 δ 的常微分方程：' },
      { m: '\\omega=\\frac{\\Gamma}{\\pi\\delta^2}e^{-r^2/\\delta^2},\\qquad \\frac{\\mathrm{d}\\delta^2}{\\mathrm{d}t}=4\\nu-a\\,\\delta^2' },
      { t: '右边两项分别是粘性的增粗与拉伸的收细。当 c > 1 时有一个特别简单的解：' },
      { m: '\\delta^2=\\frac{4\\nu(T-t)}{c-1},\\qquad \\omega_{\\max}=\\frac{(c-1)\\,\\Gamma}{4\\pi\\nu\\,(T-t)}\\ \\longrightarrow\\ \\infty\\quad(t\\to T)' },
      { t: '在 T 之前的任何时刻，速度场处处光滑，并且严格满足三维 NS 方程，没有任何近似。这个解出自 Moffatt（2000），是稳态 Burgers 涡的时变版本。制作本页时，我们只对速度场做有限差分来复核：方程残差与拉伸项之比不到 10⁻⁶，与差分本身的截断误差相当。' },
    ],
  },
  {
    id: 'similar',
    title: '自相似与勒雷标度',
    blocks: [
      { t: '若 u(x, t) 是方程的解，把空间缩小 λ 倍、时间缩小 λ² 倍、速度放大 λ 倍，得到的仍是解：' },
      { m: '\\boldsymbol{u}_\\lambda(\\boldsymbol{x},t)=\\lambda\\,\\boldsymbol{u}(\\lambda\\boldsymbol{x},\\lambda^2 t)' },
      { t: '勒雷在 1934 年据此设想了一种爆破：形状始终不变，只是越缩越小、越转越快。' },
      { m: '\\boldsymbol{u}(\\boldsymbol{x},t)=\\frac{1}{\\sqrt{T-t}}\\,\\boldsymbol{U}\\!\\left(\\frac{\\boldsymbol{x}}{\\sqrt{T-t}}\\right)' },
      { t: '上一节的解正是这种形式。在场景中切到“自相似坐标”，画面就按 √(T−t) 持续放大，涡管与红峰静止不动，只有青花圈不断向外扩开：它们标记固定的物理半径，相邻两圈差一倍。' },
      { t: '四项都按 (T−t)⁻² 增长，彼此的比例从不改变。粘性并没有在小尺度上变得可以忽略，只是始终差了一截。' },
    ],
  },
  {
    id: 'why-not',
    title: '它为何不是答案',
    blocks: [
      { t: '拉伸流的速度 a z 随距离线性增长，直到无穷远。因此总动能在每个时刻都是无穷大，拉伸也相当于由无穷远处的外力强加，而不是涡自己产生的。千禧年问题要求初始流动光滑、动能有限。' },
      { t: '能否把它改造成有限能量的版本？精确自相似的路已被堵死：Nečas、Růžička 与 Šverák 在 1996 年证明，若剖面 U 属于 L³，它只能是零；Tsai 在 1998 年把结论推广到局部能量有限的情形。' },
      { t: '有限能量的爆破还必须满足一系列必要条件，例如涡量最大值的时间积分发散（Beale–Kato–Majda 准则），以及速度的 L³ 范数无界（Escauriaza–Seregin–Šverák，2003）：' },
      { m: '\\int_0^{T}\\|\\boldsymbol{\\omega}(t)\\|_{L^\\infty}\\,\\mathrm{d}t=\\infty,\\qquad \\limsup_{t\\to T}\\|\\boldsymbol{u}(t)\\|_{L^3}=\\infty' },
      { t: 'Tao 在 2016 年构造了一个“平均化”的 NS 方程，它保留能量守恒与标度性质，却会爆破。这说明只靠能量估计与标度分析，不可能证明真正的方程永远光滑。' },
    ],
  },
  {
    id: 'status',
    title: '2026 年的进展',
    blocks: [
      { t: '克雷数学研究所的官方表述列出四个命题，证明其一即可：无外力时解始终光滑（A 为全空间，B 为周期区域），或允许光滑外力时存在爆破（C、D）。' },
      { t: '2026 年 9 月 8 日，OpenAI 公布了一份由 AI 系统生成的证明及其 Lean 形式化：流体从静止出发，在光滑外力的驱动下，速度于有限时间内无界，而动能保持有限，对应 C 与 D。随后有预印本指出，形式化部分与文字证明并不完全对应。' },
      { t: '2026 年 11 月 20 日，Alpöge 与 Buckmaster 公布了无外力情形的证明，对应否定 A 与 B。他们的剖面是离散自相似的：每隔固定的缩放倍数才重复一次，因此不在 1996 年与 1998 年定理的排除范围内。证明依赖一份数值证书，公布时尚未随文公开。' },
      { t: '克雷数学研究所于 9 月 11 日表示，这一问题“看来已经解决”，同时强调评审不会仓促。截至 2026 年 12 月，两份证明都未经同行评审，研究所仍将此题列为进行中，也没有颁奖。' },
      {
        links: [
          ['Moffatt & Kimura (2019)，含本页所用的解', 'https://arxiv.org/abs/1811.03304'],
          ['克雷数学研究所声明', 'https://www.claymath.org/news/navier-stokes-announcement/'],
          ['Alpöge 与 Buckmaster 的论文与形式化', 'https://github.com/tristanbuckmaster/navier-stokes'],
          ['维基百科：问题表述与进展', 'https://en.wikipedia.org/wiki/Navier%E2%80%93Stokes_existence_and_smoothness'],
        ],
      },
    ],
  },
];
