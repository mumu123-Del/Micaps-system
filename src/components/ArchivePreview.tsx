'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useLiveResource } from '@/lib/liveRefresh';
import { idvGuide } from '@/lib/idvGuide';

type Asset = { id: string; modifiedAt: string; revision: string };
type Product = { id: string; title: string; frames: (Asset & { hour: number })[]; animation: Asset | null };
type Catalog = { checkedAt: string; products: Product[] };
type SourceRun = { run: string; checkedAt: string; stale: boolean };

export default function IdvPage() {
  const [language, setLanguage] = useState<'zh' | 'en'>('zh');
  const [productId, setProductId] = useState('gfs');
  const [choice, setChoice] = useState('');
  const [badImage, setBadImage] = useState('');
  const [refresh, setRefresh] = useState(0);
  const zh = language === 'zh';
  const { data, error, loading } = useLiveResource<Catalog>('/api/idv/products', 60_000, refresh);
  const upstream = useLiveResource<SourceRun>('/api/idv/source', 60_000, refresh);
  const product = data?.products.find(p => p.id === productId);
  const frames = product?.frames ?? [];
  const selected = (choice === 'animation' ? product?.animation : frames.find(frame => frame.id === choice)) ?? frames[0] ?? product?.animation;
  const url = selected ? `/api/idv/products?asset=${selected.id}&v=${selected.revision}&r=${refresh}` : '';

  return <main lang={zh ? 'zh-CN' : 'en'} className="mx-auto max-w-5xl space-y-5 p-6 text-slate-100">
    <nav className="flex flex-wrap gap-4 text-sm text-sky-300"><Link href="/">{zh ? '← 主工作台' : '← Workstation'}</Link><Link href="/operations">{zh ? '业务门户' : 'Operations'}</Link><a href="#idv-guide">{zh ? '说明书' : 'User guide'}</a></nav>
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold">{zh ? 'IDV 7.1 产品与说明书' : 'IDV 7.1 Products & Guide'}</h1>
      <div className="flex gap-2" role="group" aria-label={zh ? '语言' : 'Language'}>{(['zh', 'en'] as const).map(lang => <button key={lang} type="button" aria-pressed={language === lang} onClick={() => setLanguage(lang)} className="rounded border border-slate-700 px-3 py-1 aria-pressed:border-sky-400">{lang === 'zh' ? '中文' : 'English'}</button>)}</div>
    </header>
    <p className="text-sm text-amber-300">{zh ? 'IDV 渲染成果只读预览 · 不保证资料为最新 · 非官方预警' : 'Read-only preview of IDV outputs · Data may not be current · Not an official warning'}</p>
    <section aria-label={zh ? '产品预览' : 'Product preview'} className="space-y-3 rounded border border-slate-700 p-4">
      <div className="flex flex-wrap gap-3 text-sm">
        <label>{zh ? '模式 ' : 'Model '}<select value={productId} onChange={e => { setProductId(e.target.value); setChoice(''); }} className="rounded bg-slate-900 p-2"><option value="gfs">NOAA GFS · PRMSL</option><option value="aifs">ECMWF AIFS · MSL</option></select></label>
        <label>{zh ? '显示 ' : 'Display '}<select value={selected?.id.endsWith('-animation') ? 'animation' : selected?.id ?? ''} disabled={!frames.length && !product?.animation} onChange={e => setChoice(e.target.value)} className="rounded bg-slate-900 p-2">
          {!selected && <option value="">{zh ? '没有可用帧' : 'No frame available'}</option>}
          {frames.map(frame => <option key={frame.id} value={frame.id}>+{frame.hour} h</option>)}
          {product?.animation && <option value="animation">{zh ? 'GIF 动画' : 'Animated GIF'}</option>}
        </select></label>
        <button onClick={() => setRefresh(v => v + 1)} className="rounded border border-slate-700 px-3 text-sky-300">{zh ? '重新检查' : 'Check again'}</button>
      </div>
      {data && <p className="text-sm text-slate-400">{zh ? '目录检查（UTC）：' : 'Catalog checked (UTC): '}{data.checkedAt}</p>}
      {error && <p role="alert" className="text-sm text-amber-300">{zh ? '产品目录不可用' : 'Product directory unavailable'}{data && (zh ? '；保留上次目录' : '; keeping last catalog')}</p>}
      {loading && <p role="status" className="text-sm">{zh ? '正在读取 IDV 产品目录…' : 'Reading IDV product catalog…'}</p>}
      {selected && <figure className="space-y-2">
        {badImage !== url ? (
          // Preserve the exact IDV PNG/GIF bytes including animation frames.
          // eslint-disable-next-line @next/next/no-img-element
          <img key={url} src={url} alt={`${product?.title} · ${selected.id}`} className="mx-auto max-h-[70vh] max-w-full rounded bg-slate-950 object-contain" onError={() => setBadImage(url)} />
        ) : <p role="status" className="text-amber-300">{zh ? '图片读取失败，请稍后重新检查。' : 'Image unavailable. Please check again later.'}</p>}
        <figcaption className="text-sm text-slate-400">{zh ? '文件修改时间（非起报时间）：' : 'File modified (not initialization time): '}{selected.modifiedAt}</figcaption>
      </figure>}
      {!loading && !error && !selected && <p className="text-sm">{zh ? '该模式暂无可预览文件。' : 'No preview files for this model.'}</p>}
    </section>
    <section className="space-y-2 rounded border border-slate-700 p-4">
      <h2 className="font-semibold">{zh ? '代理数据源 · ECMWF AIFS 海平面气压' : 'Proxied data source · ECMWF AIFS mean sea-level pressure'}</h2>
      {upstream.data && <p className="text-sm">{zh ? '起报／有效时间（UTC）：' : 'Run / valid time (UTC): '}{upstream.data.run.slice(0, 4)}-{upstream.data.run.slice(4, 6)}-{upstream.data.run.slice(6, 8)} {upstream.data.run.slice(8)}:00 · +0 h</p>}
      {(upstream.error || upstream.data?.stale) && <p role="status" className="text-sm text-amber-300">{zh ? '代理源暂不可用或未更新；如有时间，显示的是上次查到的起报。' : 'The proxy source is unavailable or has not updated; any displayed run is the last confirmed one.'}</p>}
      {upstream.loading && <p className="text-sm">{zh ? '正在通过代理检查资料…' : 'Checking via proxy…'}</p>}
      {upstream.data && <a href={`/api/idv/source?run=${upstream.data.run}`} download className="text-sm text-sky-300 underline">{zh ? '下载 GRIB2（在桌面 IDV 7.1 打开）' : 'Download GRIB2 for desktop IDV 7.1'}</a>}
      <p className="text-sm text-slate-400">{zh ? '仅提供实际全球海平面气压格点，不自动渲染，也不会替换上方的历史图件。' : 'Global sea-level pressure grid only. It is not rendered automatically and does not replace the archive above.'}</p>
    </section>
    <section id="idv-guide" className="space-y-4 rounded border border-slate-700 p-4"><h2 className="text-xl font-semibold">{zh ? 'IDV 7.1 接入说明书' : 'IDV 7.1 Integration Guide'}</h2>
      {idvGuide[language].map((item, i) => <section key={item.title}><h3 className="mb-1 font-semibold text-sky-200">{i + 1}. {item.title}</h3><p className="text-sm leading-relaxed text-slate-300">{item.text}</p></section>)}
      <a href="https://docs.unidata.ucar.edu/idv/current/userguide/index.html" className="text-sm text-sky-300 underline">{zh ? 'Unidata IDV 官方手册（当前在线版）' : 'Official Unidata IDV User Guide (current online version)'}</a>
    </section>
  </main>;
}
