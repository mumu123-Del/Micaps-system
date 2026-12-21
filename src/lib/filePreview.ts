import type { GridCatalog } from '@/app/api/idv/import/route';
import type { ArchiveGrid } from '@/lib/archiveGrid';
import { parseMeteorologicalFile, type ParsedMicapsResult } from '@/lib/micapsFormat';

export type Selection = { file: File; format: string; variables: GridCatalog['variables'] };
export type Preview = { result: ParsedMicapsResult; header: string };

async function request<T>(file: File, params = new URLSearchParams()): Promise<T> {
  const res = await fetch('/api/idv/import?' + params, {
    method: 'POST',
    body: file,
    signal: AbortSignal.timeout(60000),
  });
  if (!res.ok)
    throw Error(
      res.status === 403 ? '二进制资料仅限授权工作台' : '读取失败，请核对 IDV、JDK、变量与文件格式',
    );
  return res.json();
}

export async function inspectFile(file: File): Promise<Selection | Preview> {
  if (!file.size || file.size > 32 * 1024 * 1024) throw Error('请选择不超过 32 MiB 的非空文件');
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const prefix = String.fromCharCode(...bytes);
  const format = prefix.startsWith('GRIB')
    ? `GRIB${bytes[7]}`
    : prefix.startsWith('CDF') || prefix.startsWith('\x89HDF')
      ? 'NetCDF'
      : '';
  if (format) {
    const { variables } = await request<GridCatalog>(file);
    if (!variables.length) throw Error('没有可用格点变量');
    return { file, format, variables };
  }
  const buffer = await file.arrayBuffer();
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    text = new TextDecoder('gb18030').decode(buffer);
  }
  const result = parseMeteorologicalFile(text, file.name);
  const header = text.trim().slice(0, 200).split(/\r?\n/).slice(0, 2).join(' · ');
  return { result, header };
}

export async function loadSlice(
  source: Selection,
  index: number,
  time: number,
  level: number,
): Promise<Preview> {
  const variable = source.variables[index];
  const params = new URLSearchParams({ field: variable.id, time: String(time), level: String(level) });
  const g = await request<ArchiveGrid>(source.file, params);
  if (
    g.width < 2 ||
    g.height < 2 ||
    g.width * g.height !== g.values.length ||
    !g.dx ||
    !g.dy ||
    !g.values.some(Number.isFinite)
  )
    throw Error('所选切片没有有效格点');
  const header = [
    source.format,
    variable.name,
    g.valid,
    variable.levels.length ? `${variable.levels[level]} ${variable.levelUnit}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    header,
    result: {
      type: 'grid',
      grid: {
        id: crypto.randomUUID(),
        title: header,
        sourceFormat: source.format,
        unit: g.unit || variable.unit,
        createdAt: new Date().toISOString(),
        lats: Array.from({ length: g.height }, (_, j) => g.lat + j * g.dy),
        lons: Array.from({ length: g.width }, (_, i) => g.lon + i * g.dx),
        values: g.values.map((v) => v ?? NaN),
      },
    },
  };
}

export function describe(result: ParsedMicapsResult) {
  if (result.type === 'annotations') return result.summary;
  if (result.type === 'points') return `${result.layer.sourceFormat} · ${result.layer.points.length} 站`;
  const { lats, lons, values, unit } = result.grid;
  const min = values.reduce((m, v) => (v < m ? v : m), Infinity),
    max = values.reduce((m, v) => (v > m ? v : m), -Infinity);
  return `${lons.length} × ${lats.length} · 经度 ${lons[0]} → ${lons.at(-1)} · 纬度 ${lats[0]} → ${lats.at(-1)} · ${min} ~ ${max} ${unit}`;
}
