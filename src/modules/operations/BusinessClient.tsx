'use client';

import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { DEFAULT_UNITS, type WindyModelId } from './cockpit/data/windy';
import { FALLBACK_RUN, fetchLatest } from './cockpit/data/anvilcast';
import type { SharedLocation } from './cockpit/components/unified/types';
import type { PointTab } from './cockpit/components/unified/UnifiedPointSection';
import type { RegionTab } from './cockpit/components/unified/UnifiedRegionsSection';

const MapCockpit = dynamic(() => import('./cockpit/components/unified/UnifiedMapCockpit').then(m => m.UnifiedMapCockpit), { ssr: false });
const Point = dynamic(() => import('./cockpit/components/unified/UnifiedPointSection').then(m => m.UnifiedPointSection), { ssr: false });
const Outlooks = dynamic(() => import('./cockpit/components/unified/UnifiedOutlooksSection').then(m => m.UnifiedOutlooksSection), { ssr: false });
const Regions = dynamic(() => import('./cockpit/components/unified/UnifiedRegionsSection').then(m => m.UnifiedRegionsSection), { ssr: false });
const Space = dynamic(() => import('./cockpit/components/unified/UnifiedSpaceLabsSection').then(m => m.UnifiedSpaceSection), { ssr: false });
const Labs = dynamic(() => import('./cockpit/components/unified/UnifiedSpaceLabsSection').then(m => m.UnifiedLabsSection), { ssr: false });
const InteractiveMap = dynamic(() => import('./interactive/components/windy/WindySite').then(m => m.WindySite), { ssr: false });
const ClassicForecast = dynamic(() => import('./classic/components/anvilcast/AnvilcastSite').then(m => m.AnvilcastSite), { ssr: false });
const ClassicStorm = dynamic(() => import('./classic/components/storm/StormCenterSite').then(m => m.StormCenterSite), { ssr: false });
const HazardConsole = dynamic(() => import('./interactive/components/pandita/PanditaSubViews').then(m => m.GeoAiConsole), { ssr: false });
const Assistant = dynamic(() => import('./cockpit/components/unified/UnifiedAiFooterSection').then(m => m.UnifiedAiFooterSection), { ssr: false });
const Provider = dynamic(() => import('./v3/components/AppProvider').then(m => m.AppProvider), { ssr: false });
const views = {
  forecast: dynamic(() => import('./v3/views/forecast'), { ssr: false }),
  spot: dynamic(() => import('./v3/views/spot'), { ssr: false }),
  china: dynamic(() => import('./v3/views/china'), { ssr: false }),
  geohazard: dynamic(() => import('./v3/views/geohazard'), { ssr: false }),
  simulations: dynamic(() => import('./v3/views/simulations'), { ssr: false }),
  'storm-center': dynamic(() => import('./v3/views/storm-center'), { ssr: false }),
  developers: dynamic(() => import('./v3/views/developers'), { ssr: false }),
};
export const MODULES = ['map','point','outlooks','regions','space','labs','interactive-map','compact-map','classic-forecast','classic-storm','hazard-console','assistant', ...Object.keys(views)] as const;

export default function BusinessClient({ module }: { module: string }) {
  const router = useRouter();
  const search = useSearchParams();
  const [loc, setLoc] = useState<SharedLocation>({ label: '深圳', lat: 22.55, lon: 114.06 });
  const [model, setModel] = useState<WindyModelId>('ecmwf_ifs025');
  const [favorites, setFavorites] = useState<SharedLocation[]>([]);
  const [pointTab, setPointTab] = useState<PointTab>('meteogram');
  const [regionTab, setRegionTab] = useState<RegionTab>('china');
  const [run, setRun] = useState(FALLBACK_RUN);
  const [runs, setRuns] = useState([FALLBACK_RUN]);
  const [clock] = useState(() => new Date());
  const [sharedReady, setSharedReady] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const valid = (p: SharedLocation) => p && typeof p.label === 'string' && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 85 && Math.abs(p.lon) <= 180;
      try {
        const saved = JSON.parse(sessionStorage.getItem('micaps-operation-location') || 'null');
        const lat = Number(search.get('lat')), lon = Number(search.get('lon'));
        const requested = { label: search.get('label') || '选择地点', lat, lon };
        if (search.has('lat') && search.has('lon') && valid(requested)) setLoc(requested);
        else if (valid(saved)) setLoc(saved);
        const stored = JSON.parse(localStorage.getItem('micaps-operation-favorites') || '[]');
        if (Array.isArray(stored)) setFavorites(stored.filter(valid).slice(0, 100));
      } catch { /* Storage may be disabled; in-memory operation remains available. */ }
      setSharedReady(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    if (!sharedReady) return;
    try { sessionStorage.setItem('micaps-operation-location', JSON.stringify(loc)); localStorage.setItem('micaps-operation-favorites', JSON.stringify(favorites)); } catch { /* Keep local UI functional. */ }
  }, [loc, favorites, sharedReady]);
  const [hour, setHour] = useState(clock.getUTCHours());
  const baseDate = new Date(Date.UTC(clock.getUTCFullYear(), clock.getUTCMonth(), clock.getUTCDate()));
  const selectedISO = new Date(baseDate.getTime() + hour * 3600000).toISOString();
  const favored = favorites.some(p => p.lat === loc.lat && p.lon === loc.lon);
  const toggleFavorite = () => setFavorites(old => favored ? old.filter(p => p.lat !== loc.lat || p.lon !== loc.lon) : [...old, loc]);
  useEffect(() => {
    let active = true;
    if (['outlooks','point','assistant'].includes(module)) void fetchLatest(false).then(data => { if (active) { setRun(data.currentRun); setRuns(data.runs); } });
    return () => { active = false; };
  }, [module]);
  const View = views[module as keyof typeof views];
  if (View) return <div className="ops-v3"><Provider><View /></Provider></div>;
  return <div className="ops-interactive ops-cockpit ops-dark">
    {module === 'map' && <MapCockpit selectedLoc={loc} onSelectLoc={setLoc} favorites={favorites} onToggleFav={toggleFavorite} model={model} onModelChange={setModel} units={DEFAULT_UNITS} totalHour={hour} onTotalHourChange={setHour} baseDate={baseDate} nowHour={clock.getUTCHours()} selectedISO={selectedISO} flySignal={null} onJumpSection={id => { const target = ({ point:'point', outlooks:'outlooks', regions:'regions', space:'space', labs:'labs' } as Record<string,string>)[id]; if (target) router.push('/operations/'+target+'?'+new URLSearchParams({ lat: String(loc.lat), lon: String(loc.lon), label: loc.label })); }} onStatsUpdate={() => {}} />}
    {module === 'point' && <Point selectedLoc={loc} onSelectLoc={setLoc} isFav={favored} onToggleFav={toggleFavorite} model={model} onModelChange={setModel} units={DEFAULT_UNITS} syncHourISO={selectedISO} run={run} theme="dark" activeTab={pointTab} onTabChange={setPointTab} />}
    {module === 'outlooks' && <Outlooks runs={runs} run={run} onRunChange={setRun} theme="dark" onPickSpot={p => { setLoc(p); router.push('/operations/point?'+new URLSearchParams({ lat: String(p.lat), lon: String(p.lon), label: p.label })); }} />}
    {module === 'regions' && <Regions activeTab={regionTab} onTabChange={setRegionTab} />}
    {module === 'space' && <Space />}{module === 'labs' && <Labs />}
    {module === 'interactive-map' && <InteractiveMap onPick={p => setLoc(p)} height="76vh" />}
    {module === 'compact-map' && <InteractiveMap onPick={p => setLoc(p)} height="76vh" />}
    {module === 'classic-forecast' && <ClassicForecast />}{module === 'classic-storm' && <ClassicStorm embedded />}
    {module === 'hazard-console' && <HazardConsole />}
    {module === 'assistant' && <Assistant run={run} selectedLoc={loc} onSelectLoc={setLoc} />}
  </div>;
}
