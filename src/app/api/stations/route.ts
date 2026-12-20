import { asc, desc } from 'drizzle-orm';
import { db } from '@/db';
import { ensureSeeded } from '@/db/ensureSeed';
import { stations } from '@/db/schema';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await ensureSeeded();
    const rows = await db
      .select()
      .from(stations)
      .orderBy(desc(stations.isFavorite), asc(stations.region), asc(stations.id));
    return Response.json({ stations: rows });
  } catch (err) {
    console.error('GET /api/stations error:', err);
    return Response.json({ error: '加载站点列表失败' }, { status: 500 });
  }
}
