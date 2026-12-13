import { eq } from 'drizzle-orm';
import { db } from '@/db';
import { ensureSeeded } from '@/db/ensureSeed';
import { forecastBulletins } from '@/db/schema';

export const dynamic = 'force-dynamic';

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const numId = Number(id);
    if (!Number.isInteger(numId) || numId <= 0) {
      return Response.json({ error: '无效的简报ID' }, { status: 400 });
    }

    const [deleted] = await db
      .delete(forecastBulletins)
      .where(eq(forecastBulletins.id, numId))
      .returning({ id: forecastBulletins.id });

    if (!deleted) return Response.json({ error: '简报不存在' }, { status: 404 });
    return Response.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error('DELETE /api/bulletins/[id] error:', err);
    return Response.json({ error: '删除简报失败' }, { status: 500 });
  }
}
