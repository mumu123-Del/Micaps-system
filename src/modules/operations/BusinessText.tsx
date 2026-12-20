'use client';
import translations from './business-ui-translations.json';
import { terminology } from './businessTerminology';
import { useBusinessLanguage, type BusinessLanguage } from './BusinessLanguage';
const dictionary=translations as Record<BusinessLanguage,Record<string,string>>;
export function businessText(language:BusinessLanguage,source:string){return terminology(language,source.trim()) ?? dictionary[language]?.[source.trim().replace(/\s+/g,' ')] ?? source;}
export function BusinessText({text}:{text:string}){const language=useBusinessLanguage();return <>{businessText(language,text)}</>;}
export function useBusinessText(){const language=useBusinessLanguage();return (source:string)=>businessText(language,source);}
