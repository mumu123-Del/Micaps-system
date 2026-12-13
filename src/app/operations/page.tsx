import Link from 'next/link';

const flow = [
  ['左侧输入', '实况观测、数值预报、卫星雷达、省级以下预报预警、前处理系统'],
  ['基础数据环境', '实时库、历史库、专题库、个例库、数据归档'],
  ['预报支持系统', '预报员身份认证与流转、精细化客观预报、会商、预报信息共享、MICAPS、产品再加工、业务检验、中试'],
  ['服务端', 'MICAPS 数据服务、决策服务库、预报产品库'],
  ['右侧输出', '分发系统、服务终端、互联网、业务内网、其他渠道'],
];
const platforms = [
  { title: '短时预报平台', scope: '强天气分析、短临分析、短临监视', link: '/', label: '打开 MICAPS 看雷达与站点', state: '雷达与站点可查看；气象 SWAN 算法链未接入' },
  { title: '短期预报平台', scope: 'QPE、QPF、灾害性天气', link: '/', label: '打开 MICAPS 分析', state: '支持模式降水查看；不等于已接入雷达 QPE' },
  { title: '中期延伸期预报平台', scope: '中期预报、延伸期', state: '规划；现有短时效模式数据不冒充中期产品' },
  { title: '台风海洋平台', scope: '海上大风、近海海区、台风定位、监测预警', link: '/typhoon', label: '打开 FPAI 台风档案', state: '风场和历史路径可查看；海浪 SWAN 未接入' },
  { title: '农气预报平台', scope: '墒情监测、产量预测、遥感应用', state: '规划；未接土壤墒情、作物和遥感专题数据' },
  { title: '服务产品支持平台', scope: '服务专报、灾情评估、应急服务、专项服务', link: '/', label: '打开 MICAPS 会商与签发', state: '可使用原会商与预警界面；对外分发未接入' },
];

export default function OperationsPage() {
  return <main className="mx-auto max-w-6xl space-y-7 p-6 text-slate-100">
    <Link href="/" className="text-sm text-sky-300">← 返回 Micaps system4.0</Link>
    <header><h1 className="text-2xl font-semibold">气象预报业务门户</h1><p className="mt-2 text-sm text-slate-400">按业务流程组织入口。下列“规划”内容并未部署，门户也不代表已接入身份认证或正式分发。</p></header>
    <section><h2 className="mb-3 text-lg font-semibold">业务平台</h2><ol className="grid gap-4 md:grid-cols-2">{platforms.map((p, i) => <li key={p.title} className="space-y-2 rounded border border-slate-700 p-4"><h3 className="font-semibold">{i + 1}. {p.title}</h3><p className="text-sm">{p.scope}</p><p className="text-sm text-slate-400">{p.state}</p>{p.link && <Link className="text-sm text-sky-300 underline" href={p.link}>{p.label}</Link>}{i === 3 && <Link className="ml-3 text-sm text-sky-300 underline" href="/typhoon/wind">打开10米风和阵风图</Link>}</li>)}</ol></section>
    <section><h2 className="mb-3 text-lg font-semibold">两个 SWAN，不是同一个系统</h2><dl className="space-y-4 text-sm"><div><dt className="font-semibold">气象 SWAN · Severe Weather Automatic Nowcasting System</dt><dd className="mt-1 text-slate-300">面向 0–2 小时强对流临近预报，融合雷达拼图、自动站、卫星、闪电。对应能力包括 COTREC 回波外推、TITAN/SCIT 风暴追踪、QPE、冰雹识别、龙卷潜势、自动报警与预警联动。按提供的业务说明，3.0 涉及多级协同、全国快速出产品与 AI 产品；本工作台未接入这些能力，也不承诺同等时效。</dd></div><div><dt className="font-semibold">海浪 SWAN · Simulating WAves Nearshore</dt><dd className="mt-1 text-slate-300">近岸第三代海浪谱模式，求解波作用量谱平衡，考虑风增长、折射、浅化、破碎、底摩擦、非线性相互作用和流影响，用于台风浪与港航。当前10米风图不是海浪预报，也没有运行 SWAN 求解器。</dd></div></dl></section>
    <section><h2 className="mb-3 text-lg font-semibold">输入、支撑与输出架构</h2><dl className="divide-y divide-slate-800 text-sm">{flow.map(([title, text]) => <div key={title} className="grid gap-1 py-3 sm:grid-cols-[9rem_1fr]"><dt className="font-semibold">{title}</dt><dd className="text-slate-300">{text}</dd></div>)}</dl></section>
  </main>;
}
