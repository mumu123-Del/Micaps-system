import L from 'leaflet';
import { useEffect, useMemo, type RefObject } from 'react';
import { useDisplayGrid } from './GridSelector';
import { fields, sample } from '@/lib/archiveGrid';
import { extractIsolines } from '@/modules/profile/utils/contour';

export function useArchiveDisplay(ref: RefObject<L.Map | null>) {
  const archive = useDisplayGrid();
  const { grid, field, lines, opacity, source } = archive ?? {};
  const display = useMemo(() => {
    if (field) return fields[field];
    let min = Infinity,
      max = -Infinity;
    for (const value of grid?.values ?? [])
      if (value !== null && Number.isFinite(value)) {
        min = Math.min(min, value);
        max = Math.max(max, value);
      }
    if (!Number.isFinite(min)) {
      min = 0;
      max = 1;
    }
    return [
      grid?.field ?? '',
      grid?.unit ?? '',
      min,
      Math.max(min + 1, max),
      Math.max(1, (max - min) / 10),
    ] as const;
  }, [field, grid]);
  useEffect(() => {
    const map = ref.current;
    if (!map || !grid) return;
    const [name, unit, min, max, step] = display;
    const color = (v: number) =>
      `hsl(${230 * (1 - Math.max(0, Math.min(1, (v - min) / (max - min))))} 70% 48%)`;
    const pane = L.layerGroup().addTo(map);
    const tooltip = L.tooltip({ direction: 'top', offset: [0, -10] });
    function probe(e: L.LeafletMouseEvent) {
      if (!map || !grid) return;
      const v = sample(grid, e.latlng.lat, e.latlng.lng);
      tooltip
        .setLatLng(e.latlng)
        .setContent(`${name} ${v ?? '—'} ${unit}`)
        .addTo(map);
    }
    function clear() {
      tooltip.remove();
    }
    if (lines) {
      const cols = Array.from({ length: grid.width + (grid.wrap !== false ? 1 : 0) }, (_, i) =>
        Array.from(
          { length: grid.height },
          (_, j) => sample(grid, grid.lat + j * grid.dy, grid.lon + i * grid.dx) ?? NaN,
        ),
      );
      const renderer = L.canvas({ pane: 'overlayPane' });
      for (let v = min; v <= max; v += step) {
        for (const line of extractIsolines(cols, v)) {
          const coords = line.points.map(
            (p) => [grid.lat + p.y * grid.dy, grid.lon + p.x * grid.dx] as L.LatLngTuple,
          );
          for (const offset of [-360, 0])
            L.polyline(
              coords.map(([lat, lon]) => [lat, lon + offset] as L.LatLngTuple),
              { renderer, interactive: false, weight: 1.8, color: color(v), opacity },
            ).addTo(pane);
        }
      }
      pane.on('remove', () => renderer.remove());
    } else {
      const draw = (pos: L.Coords) => {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const ctx = c.getContext('2d')!;
        const lon = Array.from(
          { length: 256 },
          (_, x) => map.unproject([pos.x * 256 + x + 0.5, 0], pos.z).lng,
        );
        for (let y = 0; y < 256; y++) {
          const lat = map.unproject([0, pos.y * 256 + y + 0.5], pos.z).lat;
          for (let x = 0; x < 256;) {
            const v = sample(grid, lat, lon[x]);
            let end = x + 1;
            while (end < 256 && sample(grid, lat, lon[end]) === v) end++;
            if (v !== null) {
              ctx.fillStyle = color(v);
              ctx.fillRect(x, y, end - x, 1);
            }
            x = end;
          }
        }
        return c;
      };
      class Raster extends L.GridLayer {
        createTile = draw;
      }
      new Raster({ opacity, zIndex: 385 }).addTo(pane);
    }
    map.on('mousemove', probe).on('mouseout', clear);
    return () => {
      map.off('mousemove', probe).off('mouseout', clear);
      clear();
      pane.remove();
    };
  }, [ref, grid, display, opacity, lines]);
  return grid
    ? `${source === 'aifs-online' ? '在线' : '档案'} ${source?.toUpperCase()} · ${display[0]} · ${grid.valid || '无时间轴'}（独立时次）`
    : null;
}
