import type { BusinessLanguage } from './BusinessLanguage';
// Meteorological/UI terminology overrides for ambiguous machine-translated words.
const terms:Record<string,string[]>={
 'Values':['格点数值','Grid values','格子値','격자값','Valeurs de grille','Gitterwerte','Valores de rejilla','Значения сетки'],
 'Particles':['风场粒子','Wind particles','風粒子','바람 입자','Particules de vent','Windpartikel','Partículas de viento','Частицы ветра'],
 'ALT ·':['高度 ·','Altitude ·','高度 ·','고도 ·','Altitude ·','Höhe ·','Altitud ·','Высота ·'],
 '◫ Split':['◫ 分屏对比','◫ Split comparison','◫ 分割比較','◫ 분할 비교','◫ Comparaison divisée','◫ Geteilter Vergleich','◫ Comparación dividida','◫ Сравнение окон'],
 '🌐 3D Globe':['🌐 三维地球','🌐 3D Globe','🌐 三次元地球','🌐 3차원 지구','🌐 Globe 3D','🌐 3D-Globus','🌐 Globo 3D','🌐 3D-глобус'],
 '业务板块':['业务板块','Operations','業務分野','업무 영역','Opérations','Betriebsbereiche','Áreas operativas','Рабочие разделы'],
 'MICAPS 工作台':['MICAPS 工作台','MICAPS workstation','MICAPS ワークステーション','MICAPS 작업대','Poste MICAPS','MICAPS Arbeitsplatz','Estación MICAPS','Рабочая станция MICAPS'],
 'Clouds & Aviation':['云量与航空','Clouds & Aviation','雲・航空','구름 및 항공','Nuages et aviation','Wolken und Luftfahrt','Nubes y aviación','Облачность и авиация'],
};
const languages:BusinessLanguage[]=['zh','en','ja','ko','fr','de','es','ru'];
export function terminology(language:BusinessLanguage,text:string){return terms[text]?.[languages.indexOf(language)];}
