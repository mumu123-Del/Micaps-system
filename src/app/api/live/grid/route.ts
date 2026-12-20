import { PRESSURE_IDS } from '@/lib/pressureLevels';
import { z } from 'zod';
import { getLiveGrid } from '@/lib/liveWeatherServer';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  model: z.enum(['OBS', 'ECMWF', 'GRAPES']).default('OBS'),
  level: z.enum(PRESSURE_IDS).default('surface'),
  region: z.string().regex(/^(?:east-asia|[0-8]-(?:[0-9]|1[01]))$/).default('east-asia'),
  force: z.enum(['0', '1', 'true', 'false']).optional(),
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = querySchema.safeParse({
      model: searchParams.get('model') ?? 'OBS',
      level: searchParams.get('level') ?? 'surface',
      region: searchParams.get('region') ?? undefined,
      force: searchParams.get('force') ?? undefined,
    });
    if (!parsed.success) {
      return Response.json({ error: '无效的网格查询参数' }, { status: 400 });
    }
    const force = parsed.data.force === '1' || parsed.data.force === 'true';
    const data = await getLiveGrid(parsed.data.model, parsed.data.level, force, parsed.data.region);
    return Response.json(data, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('GET /api/live/grid error:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : '拉取实时气象网格失败' },
      { status: 502 }
    );
  }
}
