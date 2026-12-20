'use client';
import Link from 'next/link';
import { createContext, useContext, useEffect, useState } from 'react';
export const BUSINESS_LANGUAGES = [
  ['zh','简体中文'],['en','English'],['ja','日本語'],['ko','한국어'],['fr','Français'],['de','Deutsch'],['es','Español'],['ru','Русский'],
] as const;
export type BusinessLanguage = (typeof BUSINESS_LANGUAGES)[number][0];
const Language = createContext<BusinessLanguage>('zh');
const LanguageControl = createContext<(language:BusinessLanguage)=>void>(()=>{});
export function useBusinessLanguageChange(){return useContext(LanguageControl);}
export function useBusinessLanguage(){return useContext(Language);}
const labels: Record<BusinessLanguage,{back:string;workstation:string;language:string;notice:string}>={
  zh:{back:'业务板块',workstation:'MICAPS 工作台',language:'语言',notice:'资料与模型限制请参阅用户手册；原始数据名称和报告正文保留原文。'},
  en:{back:'Operations',workstation:'MICAPS workstation',language:'Language',notice:'See the manual for data limits. Original product names and report text are preserved.'},
  ja:{back:'業務分野',workstation:'MICAPS ワークステーション',language:'言語',notice:'資料の制限はマニュアルを参照。製品名と報告本文は原文を保持します。'},
  ko:{back:'업무 영역',workstation:'MICAPS 작업대',language:'언어',notice:'자료 제한은 설명서를 참조하십시오. 제품명과 보고서 원문은 유지됩니다.'},
  fr:{back:'Opérations',workstation:'Poste MICAPS',language:'Langue',notice:'Voir le manuel pour les limites. Les noms des produits et rapports restent dans leur langue originale.'},
  de:{back:'Betriebsbereiche',workstation:'MICAPS Arbeitsplatz',language:'Sprache',notice:'Datengrenzen stehen im Handbuch. Produktnamen und Berichte bleiben im Original.'},
  es:{back:'Áreas operativas',workstation:'Estación MICAPS',language:'Idioma',notice:'Consulte los límites en el manual. Los nombres y los informes conservan su idioma original.'},
  ru:{back:'Рабочие разделы',workstation:'Рабочая станция MICAPS',language:'Язык',notice:'Ограничения данных приведены в руководстве. Названия и отчёты сохранены в оригинале.'},
};
export function BusinessLanguageShell({children}:{children:React.ReactNode}){
 const [lang,setLang]=useState<BusinessLanguage>('zh');
 useEffect(()=>{const t=window.setTimeout(()=>{try{const s=localStorage.getItem('micaps-business-language');if(BUSINESS_LANGUAGES.some(([id])=>id===s))setLang(s as BusinessLanguage);}catch{}},0);return()=>clearTimeout(t);},[]);
 const change=(next:BusinessLanguage)=>{setLang(next);try{localStorage.setItem('micaps-business-language',next);}catch{}};
 const text=labels[lang];
 return <Language.Provider value={lang}><LanguageControl.Provider value={change}><div lang={lang} className="idv-business"><nav className="flex flex-wrap items-center gap-4 border-b border-slate-700 bg-slate-950 px-5 py-2 text-sm text-sky-200"><Link href="/operations">{text.back}</Link><Link href="/">{text.workstation}</Link><label>{text.language} <select aria-label="业务语言" value={lang} className="bg-slate-900 p-1" onChange={e=>change(e.target.value as BusinessLanguage)}>{BUSINESS_LANGUAGES.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label><span className="text-xs text-slate-400">{text.notice}</span></nav>{children}</div></LanguageControl.Provider></Language.Provider>;
}
