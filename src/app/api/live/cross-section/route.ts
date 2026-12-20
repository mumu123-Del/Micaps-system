import { z } from 'zod';
import { getLiveCrossSection } from '@/lib/liveWeatherServer';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  lat1: z.coerce.number().min(-80).max(80),
  lon1: z.coerce.number().min(-180).max(180),
  lat2: z.coerce.number().min(-80).max(80),
  lon2: z.coerce.number().min(-180).max(180),
  timeIdx: z.coerce.number().int().min(0).max(16).default(0),
  model: z.enum(['OBS', 'ECMWF', 'GRAPES']).default('OBS'),
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = querySchema.safeParse({
      lat1: searchParams.get('lat1'),
      lon1: searchParams.get('lon1'),
      lat2: searchParams.get('lat2'),
      lon2: searchParams.get('lon2'),
      timeIdx: searchParams.get('timeIdx') ?? '0',
      model: searchParams.get('model') ?? 'OBS',
    });
    if (!parsed.success) {
      return Response.json({ error: '无效的剖面起终点参数' }, { status: 400 });
    }
    const { lat1, lon1, lat2, lon2, timeIdx, model } = parsed.data;
    const data = await getLiveCrossSection([lat1, lon1], [lat2, lon2], timeIdx, model);
    return Response.json(data, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('GET /api/live/cross-section error:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : '拉取实时垂直剖面失败' },
      { status: 502 }
    );
  }
}
