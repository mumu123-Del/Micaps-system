import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { ensureSeeded } from '@/db/ensureSeed';
import { stations } from '@/db/schema';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  isFavorite: z.boolean().optional(),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const body = await request.json().catch(() => ({}));
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: '参数格式无效', issues: parsed.error.issues }, { status: 400 });
    }

    const existing = await db.select().from(stations).where(eq(stations.id, id)).limit(1);
    if (existing.length === 0) {
      return Response.json({ error: '未找到指定区站号' }, { status: 404 });
    }

    const nextFav =
      typeof parsed.data.isFavorite === 'boolean'
        ? parsed.data.isFavorite
        : !existing[0].isFavorite;

    const [updated] = await db
      .update(stations)
      .set({ isFavorite: nextFav })
      .where(eq(stations.id, id))
      .returning();

    return Response.json({ station: updated });
  } catch (err) {
    console.error('PATCH /api/stations/[id]/favorite error:', err);
    return Response.json({ error: '更新关注站点失败' }, { status: 500 });
  }
}
