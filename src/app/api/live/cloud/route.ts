import { z } from 'zod';
import { CLOUD_STEPS } from '@/lib/cloudGrid';
import { getCloudGrid } from '@/lib/liveWeatherServer';

export const dynamic = 'force-dynamic';
const schema = z.object({
  model: z.enum(['OBS', 'ECMWF', 'GRAPES']),
  lat: z.string().trim().min(1).transform(Number).pipe(z.number().min(-85).max(85)),
  lon: z.string().trim().min(1).transform(Number).pipe(z.number().min(-180).max(180)),
  step: z.enum(CLOUD_STEPS),
});
const headers = { 'Cache-Control': 'no-store' };

export async function GET(request: Request) {
  const input = schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!input.success) return Response.json({ error: '无效云量参数' }, { status: 400, headers });
  const { model, lat, lon, step } = input.data;
  try { return Response.json(await getCloudGrid(model, lat, lon, step), { headers }); }
  catch { return Response.json({ error: '模式云量暂不可用，请稍后重试或切换模式' }, { status: 502, headers }); }
}
