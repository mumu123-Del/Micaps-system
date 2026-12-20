import { z } from 'zod';
import { getLiveSounding } from '@/lib/liveWeatherServer';

export const dynamic = 'force-dynamic';

const querySchema = z.object({
  lat: z.coerce.number().min(-80).max(80),
  lon: z.coerce.number().min(-180).max(180),
  model: z.enum(['OBS', 'ECMWF', 'GRAPES']).default('OBS'),
  force: z.enum(['0', '1', 'true', 'false']).optional(),
});

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const parsed = querySchema.safeParse({
      lat: searchParams.get('lat'),
      lon: searchParams.get('lon'),
      model: searchParams.get('model') ?? 'OBS',
      force: searchParams.get('force') ?? undefined,
    });
    if (!parsed.success) {
      return Response.json({ error: '无效的探空经纬度或模式参数' }, { status: 400 });
    }
    const force = parsed.data.force === '1' || parsed.data.force === 'true';
    const data = await getLiveSounding(parsed.data.lat, parsed.data.lon, parsed.data.model, force);
    return Response.json(data, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('GET /api/live/sounding error:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : '拉取实时探空廓线失败' },
      { status: 502 }
    );
  }
}
