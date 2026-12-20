'use client';
import { useEffect, useMemo } from 'react';
import type { DataMode, NwpModel, StationObservation } from '@/lib/types';
import { buildSoundingProfile } from '@/lib/weatherData';
import Profile from '@/modules/profile/Profile';

type Props = {
  dataMode: DataMode;
  validTimeIso?: string | null;
  station: StationObservation;
  stations: StationObservation[];
  onChangeStation: (station: StationObservation) => void;
  baseDate: string;
  forecastHour: number;
  model: NwpModel;
  onClose: () => void;
  section?: boolean;
};
export default function SkewTModal({
  dataMode,
  validTimeIso,
  station,
  stations,
  onChangeStation,
  baseDate,
  forecastHour,
  model,
  onClose,
  section,
}: Props) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onClose]);
  const demo = useMemo(() => {
    if (dataMode !== 'demo') return;
    const hours = Array.from(new Set([...Array.from({ length: 17 }, (_, i) => i * 3), forecastHour])).sort(
      (a, b) => a - b,
    );
    const times = hours.map((h) => new Date(Date.parse(baseDate + 'T00:00Z') + h * 3600000).toISOString());
    return {
      times,
      selected: times[hours.indexOf(forecastHour)],
      levelsByTime: hours.map((h) => buildSoundingProfile(station.lat, station.lon, h, model).levels),
    };
  }, [station.lat, station.lon, baseDate, forecastHour, dataMode, model]);
  return (
    <div
      className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label="探空与垂直剖面"
        className="max-h-[95vh] w-full max-w-[1180px] overflow-auto border border-slate-400 bg-slate-950 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="profile-strip sticky top-0 z-30">
          <b>探空与垂直剖面</b>
          <select
            aria-label="剖面测站"
            value={station.id}
            onChange={(e) => {
              const s = stations.find((v) => v.id === e.target.value);
              if (s) onChangeStation(s);
            }}
          >
            {stations.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} · {s.id}
              </option>
            ))}
          </select>
          <button className="ml-auto" onClick={onClose}>
            关闭 ×
          </button>
        </div>
        <Profile
          lat={station.lat}
          lon={station.lon}
          model={model}
          valid={demo?.selected ?? validTimeIso}
          demo={demo}
          section={section}
        />
      </div>
    </div>
  );
}
