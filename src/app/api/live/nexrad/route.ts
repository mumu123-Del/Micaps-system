import { z } from 'zod';
import { CLOUD_STEPS } from '@/lib/cloudGrid';
import { RADAR_PRODUCTS, RADAR_SITES, type RadarSite } from '@/lib/nexradGrid';
import { getNexradGrid } from '@/lib/liveWeatherServer';

const schema = z.object({ site: z.string().refine((s): s is RadarSite => Object.hasOwn(RADAR_SITES, s)), product: z.enum(RADAR_PRODUCTS), step: z.enum(CLOUD_STEPS) });
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };
export async function GET(request: Request) {
  const parsed = schema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return Response.json({ error: '无效的雷达查询参数' }, { status: 400, headers });
  const { site, product, step } = parsed.data;
  try { return Response.json(await getNexradGrid(site as RadarSite, product, step), { headers }); }
  catch (error) {
    console.warn('NEXRAD grid unavailable', site, product, error);
    return Response.json({ error: '该站近期 NEXRAD 数值产品暂不可用' }, { status: 502, headers });
  }
}
