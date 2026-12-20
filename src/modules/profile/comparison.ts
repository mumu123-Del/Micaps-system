import type { LiveSoundingPayload } from '@/lib/types';
import type { ModelId, SoundingLevel } from './types/sounding';
import { utc } from './reference';
import { computeLayerVerification } from './utils/thermo';

export const sources = {
  GFS: ['OBS', 'gfs_global', 'NOAA GFS'],
  ECMWF: ['ECMWF', 'ecmwf_ifs025', 'ECMWF IFS'],
  CMA_GFS: ['GRAPES', 'cma_grapes_global', 'CMA-GFS'],
} as const;
export const modelIds = Object.keys(sources) as ModelId[];

export function matchingProfile(
  data: LiveSoundingPayload | null,
  id: ModelId,
  lat: number,
  lon: number,
  time: string,
  allowSnapshot = false,
) {
  const [model, upstream] = sources[id];
  if (
    !data ||
    (data.stale && !allowSnapshot) ||
    data.model !== model ||
    data.upstreamModel !== upstream ||
    data.lat !== Number(lat.toFixed(5)) ||
    data.lon !== Number(lon.toFixed(5))
  )
    return null;
  const index = data.times.findIndex((t) => utc(t) === utc(time));
  const levels = data.levelsByTime[index];
  return levels?.length ? levels : null;
}

export function compareProfiles(reference: SoundingLevel[], models: Record<ModelId, SoundingLevel[]>) {
  const pressures = reference
    .map((l) => l.pressure)
    .filter((p) => modelIds.every((id) => models[id].some((level) => level.pressure === p)));
  if (!pressures.length) return null;
  return modelIds.map((id) => ({ id, ...computeLayerVerification(reference, models[id], pressures) }));
}
