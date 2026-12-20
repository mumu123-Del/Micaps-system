import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { ensureSeeded } from '@/db/ensureSeed';
import { weatherWarnings } from '@/db/schema';

export const dynamic = 'force-dynamic';

const patchWarningSchema = z.object({
  active: z.boolean().optional(),
  status: z.enum(['draft', 'review', 'active', 'cancelled']).optional(),
  severity: z.enum(['blue', 'yellow', 'orange', 'red']).optional(),
  title: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().min(2).max(600).optional(),
});

function parseId(raw: string): number | null {
  const n = Number(raw);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const numId = parseId(id);
    if (!numId) return Response.json({ error: '无效的预警ID' }, { status: 400 });

    const body = await request.json().catch(() => null);
    const parsed = patchWarningSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: '更新参数无效', issues: parsed.error.issues }, { status: 400 });
    }

    const nextData = { ...parsed.data };
    if (nextData.status && typeof nextData.active !== 'boolean') {
      nextData.active = nextData.status !== 'cancelled';
    } else if (typeof nextData.active === 'boolean' && !nextData.status) {
      nextData.status = nextData.active ? 'active' : 'cancelled';
    }

    const [updated] = await db
      .update(weatherWarnings)
      .set(nextData)
      .where(eq(weatherWarnings.id, numId))
      .returning();

    if (!updated) return Response.json({ error: '预警记录不存在' }, { status: 404 });
    return Response.json({ warning: updated });
  } catch (err) {
    console.error('PATCH /api/warnings/[id] error:', err);
    return Response.json({ error: '更新预警状态失败' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const numId = parseId(id);
    if (!numId) return Response.json({ error: '无效的预警ID' }, { status: 400 });

    const [deleted] = await db
      .delete(weatherWarnings)
      .where(eq(weatherWarnings.id, numId))
      .returning({ id: weatherWarnings.id });

    if (!deleted) return Response.json({ error: '预警记录不存在' }, { status: 404 });
    return Response.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error('DELETE /api/warnings/[id] error:', err);
    return Response.json({ error: '删除预警失败' }, { status: 500 });
  }
}
