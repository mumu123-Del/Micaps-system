import Link from 'next/link';
import { businessModules } from '@/modules/operations/registry';
import { BusinessTitle, BusinessGroupTitle, BusinessPortalTitle } from '@/modules/operations/BusinessTitles';

const platforms = [
  { title: '短时预报平台', description: '强天气、雷达与短临监视', modules: ['map','interactive-map','compact-map','storm-center','classic-storm'], extra: [['/?base=radar','工作台雷达与云量'], ['/','站点与分析工作台']] },
  { title: '短期预报平台', description: '多模式、单点诊断与天气图文', modules: ['point','spot','classic-forecast'], extra: [['/','MICAPS 格点分析']] },
  { title: '中期延伸期预报平台', description: '多时效展望与历史资料；实验性结果须复核', modules: ['outlooks','forecast'], extra: [] },
  { title: '台风海洋平台', description: '历史路径、海上大风、卫星通道与批量制图', modules: ['satellite'], extra: [['/typhoon','FPAI 台风档案'], ['/typhoon/wind','10米风和阵风']] },
  { title: '农气与区域监测平台', description: '区域天气、水文、空气质量与遥感辅助；未接作物产量模型', modules: ['regions','china','space'], extra: [] },
  { title: '服务产品支持平台', description: '灾害报告、资产关注、内部提醒、诊断工具与接口管理', modules: ['geohazard','hazard-console','assistant','labs','simulations','developers'], extra: [['/','会商、预警与签发']] },
];

export default function OperationsPage() {
  return <main className="ops-business mx-auto max-w-7xl space-y-6 p-6 text-slate-100">
    <Link href="/" className="text-sm text-sky-300">← 返回 Micaps system4.0</Link>
    <header><h1 className="text-2xl font-semibold"><BusinessPortalTitle /></h1><p className="mt-2 text-sm text-slate-300">按业务流程组织天气监测、预报、台风遥感与服务产品。出处和操作说明统一收录在工作台用户手册中。</p></header>
    <section className="grid gap-5 md:grid-cols-2">{platforms.map((p,i) => <article key={p.title} className="rounded border border-slate-700 p-5">
      <h2 className="text-lg font-semibold">{i+1}. <BusinessGroupTitle index={i} /></h2><p className="my-2 text-sm text-slate-300">{p.description}</p>
      <ul className="divide-y divide-slate-800">{p.modules.map(id => { const m=businessModules[id]; return <li key={id} className="py-3"><Link href={'/operations/'+id} className="font-medium text-sky-300"><BusinessTitle id={id} fallback={m.title} /></Link><p className="text-sm text-slate-400">{m.scope}</p></li>; })}</ul>
      <nav className="mt-3 flex flex-wrap gap-3 text-sm">{p.extra.map(([href,label]) => <Link key={href} href={href} className="text-sky-300 underline">{label}</Link>)}</nav>
    </article>)}</section>
    <section className="border-t border-slate-700 pt-4 text-sm text-slate-300"><h2 className="font-semibold">资料与系统边界</h2><p>观测、模式资料、插值和仿真分别标识；系统内部提醒不等于官方预警。气象短临 SWAN 与海浪 SWAN 均未接入，模式大风图不替代雷达 QPE 或海浪预报。公网入口继续保持独立账号和最小只读范围，不访问本机业务数据库与 FPAI。</p></section>
  </main>;
}
