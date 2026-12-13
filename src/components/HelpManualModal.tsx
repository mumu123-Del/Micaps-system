'use client';

import { useEffect, useRef, useState } from 'react';
import { HelpCircle, X } from 'lucide-react';
import { feedbackTemplate, manualSections, manualShortcuts, supportEmail, type ManualLanguage } from '@/lib/helpManual';

export default function HelpManualModal({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [lang, setLang] = useState<ManualLanguage>('zh');
  const [copyStatus, setCopyStatus] = useState<'idle' | 'ok' | 'failed'>('idle');
  const zh = lang === 'zh';
  const title = zh ? '帮助与反馈 · 用户手册' : 'Help & Feedback · User Manual';
  const shortcutsTitle = zh ? '07 · 快捷键速查' : '07 · Keyboard shortcuts';
  const sections = [...manualSections.slice(0, -1), { id: 'shortcuts', title: { zh: shortcutsTitle, en: shortcutsTitle }, items: [] }, ...manualSections.slice(-1)];

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => { el?.close(); };
  }, []);

  async function copyFeedback() {
    try {
      await navigator.clipboard.writeText(feedbackTemplate[lang]);
      setCopyStatus('ok');
    } catch {
      setCopyStatus('failed');
    }
  }

  return (
    <dialog ref={dialog} lang={zh ? 'zh-CN' : 'en'} aria-labelledby="manual-title"
      className="m-auto w-[calc(100%-1.5rem)] max-w-4xl rounded-xl border border-slate-700 bg-[#0b1222] p-0 text-slate-100 shadow-2xl backdrop:bg-black/70"
      onCancel={e => { e.preventDefault(); onClose(); }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="flex max-h-[88dvh] flex-col overflow-hidden">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700 px-4 py-3 sm:px-6">
          <h1 id="manual-title" className="flex items-center gap-2 text-base font-bold"><HelpCircle aria-hidden="true" className="size-5 text-sky-300" />{title}</h1>
          <div className="flex items-center gap-2" role="group" aria-label={zh ? '手册语言与窗口操作' : 'Manual language and window controls'}>
            {(['zh', 'en'] as const).map(option => <button key={option} type="button" lang={option === 'zh' ? 'zh-CN' : 'en'} aria-pressed={lang === option}
              className={`rounded border px-2 py-1 text-sm ${lang === option ? 'border-sky-400 bg-sky-950 text-sky-100' : 'border-slate-700 text-slate-300'}`}
              onClick={() => { setLang(option); setCopyStatus('idle'); }}>{option === 'zh' ? '中文' : 'English'}</button>)}
            <button type="button" aria-label={zh ? '关闭帮助' : 'Close Help'} onClick={onClose} className="rounded p-2 text-slate-300 hover:bg-slate-800"><X aria-hidden="true" className="size-4" /></button>
          </div>
        </header>
        <div className="min-h-0 overflow-y-auto px-4 py-4 sm:px-6">
          <p className="mb-3 text-sm text-slate-400">Micaps system4.0 · {zh ? '业务工作台操作指南' : 'Operational workstation guide'}</p>
          <nav aria-label={zh ? '手册目录' : 'Manual contents'} className="mb-6 flex flex-wrap gap-2 rounded-lg border border-slate-800 p-3">
            {sections.map(section => <a key={section.id} href={`#manual-${section.id}`} onClick={e => {
              e.preventDefault();
              const heading = dialog.current?.querySelector<HTMLElement>(`#manual-${section.id}`);
              heading?.focus({ preventScroll: true });
              heading?.scrollIntoView({ block: 'start' });
            }} className="rounded bg-slate-900 px-2 py-1 text-sm text-sky-300 hover:underline">{section.title[lang]}</a>)}
          </nav>
          <div className="space-y-6">
            {sections.map(section => (
              <section key={section.id} aria-labelledby={`manual-${section.id}`}>
                <h2 tabIndex={-1} id={`manual-${section.id}`} className="mb-2 text-base font-semibold text-sky-200">{section.title[lang]}</h2>
                {section.id === 'shortcuts' ? <ul className="grid gap-2 sm:grid-cols-2">
                  {manualShortcuts.map(([key, cn, en]) => <li key={key} className="flex flex-wrap items-center gap-2 rounded border border-slate-800 px-2 py-1.5 text-sm"><kbd className="rounded bg-slate-800 px-1.5 py-0.5 text-xs text-sky-200">{key}</kbd>{zh ? cn : en}</li>)}
                </ul> : <ul className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-200">
                  {section.items.map(item => <li key={item.en}>{item[lang]}</li>)}
                </ul>}
                {section.id === 'typhoon' && <a href="/idv#idv-guide" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-sm text-sky-300 underline">{zh ? '打开 IDV 7.1 产品与接入说明书' : 'Open IDV 7.1 Products & Integration Guide'}</a>}
                {section.id === 'rights' && <div className="mt-3 rounded-lg border border-slate-700 p-3">
                  <p className="mb-3 text-sm">{zh ? '技术支持邮箱：' : 'Support email: '}<a href={`mailto:${supportEmail}`} className="text-sky-300 underline">{supportEmail}</a></p>
                  <label htmlFor="manual-feedback" className="mb-2 block text-sm font-semibold">{zh ? '技术支持反馈模板' : 'Technical support feedback template'}</label>
                  <textarea id="manual-feedback" readOnly value={feedbackTemplate[lang]} rows={9} className="w-full rounded border border-slate-700 bg-slate-950 p-2 text-sm" />
                  <button type="button" onClick={() => void copyFeedback()} className="mt-2 rounded border border-sky-600 px-3 py-1 text-sm text-sky-200">{zh ? '复制反馈模板' : 'Copy feedback template'}</button>
                  <p role="status" className="mt-1 text-sm text-slate-300">{copyStatus === 'ok' ? (zh ? '已复制，未发送。' : 'Copied; nothing was sent.') : copyStatus === 'failed' ? (zh ? '无法访问剪贴板，请在上方选中并手动复制。' : 'Clipboard unavailable. Select the text above and copy it manually.') : ''}</p>
                </div>}
              </section>
            ))}
          </div>
        </div>
      </div>
    </dialog>
  );
}
