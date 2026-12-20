import { notFound } from 'next/navigation';
import BusinessClient from '@/modules/operations/BusinessClient';
import { businessModules } from '@/modules/operations/registry';
import { BusinessTitle } from '@/modules/operations/BusinessTitles';
import { BusinessText } from '@/modules/operations/BusinessText';
import Satellite from '@/modules/operations/satellite/views/Satellite';

export const dynamic = 'force-dynamic';

export default async function BusinessPage({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  const info = businessModules[module];
  if (!info) notFound();
  let satellite;
  if (module === 'satellite') {
    if (process.env.MICAPS_WEB_PUBLIC === '1') satellite = <p role="status">公网入口不提供本机卫星任务与数据库业务。</p>;
    else {
      try { satellite = await Satellite(); }
      catch { satellite = <p role="status">卫星业务数据库暂不可用。请配置本机 PostgreSQL 并执行 npm run db:push；失败不会显示伪造的实测资料。</p>; }
    }
  }
  return <main className="ops-business min-h-screen bg-slate-950 text-slate-100">
    <header className="border-b border-slate-700 px-5 py-4">
      <h1 className="text-xl font-semibold"><BusinessTitle id={module} fallback={info.title} /></h1><p className="mt-1 text-sm text-slate-300"><BusinessText text={info.scope} /></p>
      {info.notice && <p role="note" className="mt-2 text-sm text-amber-200"><BusinessText text={info.notice} /></p>}
    </header>
    {module === 'satellite' ? <div className="ops-satellite">{satellite}</div> : <BusinessClient module={module} />}
  </main>;
}
