'use client';
import { useBusinessLanguage, type BusinessLanguage } from './BusinessLanguage';

const moduleTitles: Record<string, string[]> = {
 map:['综合天气地图','Integrated weather map','総合気象マップ','종합 기상 지도','Carte météo intégrée','Integrierte Wetterkarte','Mapa meteorológico integrado','Комплексная погодная карта'],
 point:['单点综合分析','Point analysis','地点解析','지점 분석','Analyse ponctuelle','Punktanalyse','Análisis puntual','Анализ точки'],
 outlooks:['多时效强天气展望','Severe weather outlooks','悪天候の見通し','악천후 전망','Prévisions de temps violent','Unwetterausblicke','Perspectivas de tiempo severo','Прогнозы опасной погоды'],
 regions:['区域灾害监测','Regional hazard monitoring','地域災害監視','지역 재해 감시','Surveillance des risques régionaux','Regionale Gefahrenüberwachung','Vigilancia de riesgos regionales','Мониторинг региональных опасностей'],
 space:['空间天气监测','Space weather','宇宙天気','우주 기상','Météo spatiale','Weltraumwetter','Meteorología espacial','Космическая погода'],
 labs:['诊断与仿真实验室','Diagnostics and simulations','診断とシミュレーション','진단 및 시뮬레이션','Diagnostic et simulation','Diagnose und Simulation','Diagnóstico y simulación','Диагностика и моделирование'],
 'interactive-map':['图层与路线分析','Layers and route analysis','レイヤーと経路解析','레이어 및 경로 분석','Couches et itinéraires','Ebenen und Routenanalyse','Capas y rutas','Слои и анализ маршрутов'],
 'compact-map':['完整天气地图 · 74图层','Full weather map · 74 layers','完全気象マップ · 74層','전체 기상 지도 · 74개 레이어','Carte complète · 74 couches','Vollständige Karte · 74 Ebenen','Mapa completo · 74 capas','Полная карта · 74 слоя'],
 'classic-forecast':['区域预报图册','Regional forecast atlas','地域予報図集','지역 예보 지도집','Atlas de prévisions régionales','Regionaler Vorhersageatlas','Atlas de pronóstico regional','Атлас региональных прогнозов'],
 'classic-storm':['强天气图文会商','Severe weather briefings','悪天候ブリーフィング','악천후 브리핑','Bulletins de temps violent','Unwetterbesprechung','Informes de tiempo severo','Обсуждение опасной погоды'],
 'hazard-console':['灾害资料查询','Hazard data queries','災害資料検索','재해 자료 조회','Consultation des risques','Gefahrendatenabfrage','Consulta de riesgos','Запросы данных об опасностях'],
 assistant:['天气业务助手','Weather assistant','気象業務アシスタント','기상 업무 도우미','Assistant météo','Wetterassistent','Asistente meteorológico','Метеорологический помощник'],
 forecast:['强天气检索与归档','Outlook search and archives','予報検索とアーカイブ','전망 검색 및 보관','Recherche et archives','Suche und Archiv','Búsqueda y archivo','Поиск и архив прогнозов'],
 spot:['单点强天气诊断','Point severe weather diagnosis','地点悪天候診断','지점 악천후 진단','Diagnostic local','Punkt-Unwetterdiagnose','Diagnóstico local','Диагностика опасной погоды в точке'],
 china:['中国综合监测','China monitoring','中国総合監視','중국 종합 감시','Surveillance en Chine','China-Monitoring','Vigilancia de China','Мониторинг Китая'],
 geohazard:['灾害报告与资产管理','Hazard reports and assets','災害報告と資産管理','재해 보고 및 자산 관리','Rapports de risques et actifs','Gefahrenberichte und Anlagen','Informes de riesgos y activos','Отчёты об опасностях и активы'],
 simulations:['模式与地球诊断','Model and Earth diagnostics','モデルと地球診断','모델 및 지구 진단','Diagnostic des modèles et de la Terre','Modell- und Erddiagnostik','Diagnóstico de modelos y de la Tierra','Диагностика моделей и Земли'],
 'storm-center':['风暴资料工作台','Storm data workspace','嵐資料ワークスペース','폭풍 자료 작업대','Espace de travail des tempêtes','Sturmdaten-Arbeitsbereich','Espacio de datos de tormentas','Рабочая область данных о штормах'],
 developers:['业务数据接口管理','Data API management','業務API管理','업무 API 관리','Gestion des API','API-Verwaltung','Gestión de API','Управление API'],
 satellite:['卫星批量制图与任务','Satellite batch imagery and jobs','衛星一括作図とタスク','위성 일괄 영상 및 작업','Imagerie satellite et tâches','Satellitenbilder und Aufträge','Imágenes por satélite y tareas','Спутниковые изображения и задания'],
};
const groups = [
 ['短时预报平台','Nowcasting','短時間予報','초단기 예보','Prévision immédiate','Kürzestfristvorhersage','Pronóstico inmediato','Сверхкраткосрочный прогноз'],
 ['短期预报平台','Short-range forecasts','短期予報','단기 예보','Prévisions à court terme','Kurzfristvorhersage','Pronóstico a corto plazo','Краткосрочный прогноз'],
 ['中期延伸期预报平台','Medium and extended range','中期・延長予報','중기 및 연장 예보','Moyenne et longue échéance','Mittel- und Langfrist','Medio y largo plazo','Среднесрочный и расширенный прогноз'],
 ['台风海洋平台','Typhoon and marine','台風・海洋','태풍 및 해양','Typhons et mer','Taifune und Meer','Tifones y océano','Тайфуны и море'],
 ['农气与区域监测平台','Agriculture and regions','農業・地域監視','농업 및 지역 감시','Agriculture et régions','Agrar- und Regionalmonitoring','Agricultura y regiones','Агрометеорология и регионы'],
 ['服务产品支持平台','Services and products','サービス・製品','서비스 및 제품','Services et produits','Dienste und Produkte','Servicios y productos','Услуги и продукты'],
];
const languages:BusinessLanguage[]=['zh','en','ja','ko','fr','de','es','ru'];
export function BusinessTitle({id,fallback}:{id:string;fallback:string}){const lang=useBusinessLanguage();return <>{moduleTitles[id]?.[languages.indexOf(lang)]??fallback}</>;}
export function BusinessGroupTitle({index}:{index:number}){const lang=useBusinessLanguage();return <>{groups[index][languages.indexOf(lang)]}</>;}
export function BusinessPortalTitle(){const lang=useBusinessLanguage();return <>{['气象预报业务门户','Weather operations portal','気象予報業務ポータル','기상 예보 업무 포털','Portail des opérations météo','Wetter-Betriebsportal','Portal de operaciones meteorológicas','Портал метеорологических операций'][languages.indexOf(lang)]}</>;}
