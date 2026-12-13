import { getLiveRadar } from '@/lib/liveWeatherServer';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const forceParam = searchParams.get('force');
    const force = forceParam === '1' || forceParam === 'true';
    const data = await getLiveRadar(force);
    return Response.json(data, {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (err) {
    console.error('GET /api/live/radar error:', err);
    return Response.json(
      { error: err instanceof Error ? err.message : '拉取实时雷达帧列表失败' },
      { status: 502 }
    );
  }
}
