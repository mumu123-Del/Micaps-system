import { getMetarCloudBases } from '@/lib/liveWeatherServer';

export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'no-store' };

export async function GET() {
  try { return Response.json(await getMetarCloudBases(), { headers }); }
  catch { return Response.json({ error: 'NOAA AWC 机场云底暂不可用，请稍后重试' }, { status: 502, headers }); }
}
