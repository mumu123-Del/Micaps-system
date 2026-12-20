import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db';
import { gridEdits } from '@/db/schema';

export const dynamic = 'force-dynamic';

const patchSchema = z.object({
  status: z.enum(['draft', 'submitted']).optional(),
  title: z.string().trim().min(1).max(140).optional(),
  notes: z.string().max(600).optional(),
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
    const { id } = await context.params;
    const numId = parseId(id);
    if (!numId) return Response.json({ error: '无效的格点订正ID' }, { status: 400 });

    const body = await request.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) return Response.json({ error: '参数无效' }, { status: 400 });

    const [updated] = await db
      .update(gridEdits)
      .set({ ...parsed.data, updatedAt: new Date() })
      .where(eq(gridEdits.id, numId))
      .returning();

    if (!updated) return Response.json({ error: '记录不存在' }, { status: 404 });
    return Response.json({ gridEdit: updated });
  } catch (err) {
    console.error('PATCH /api/grid-edits/[id] error:', err);
    return Response.json({ error: '更新格点订正状态失败' }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const numId = parseId(id);
    if (!numId) return Response.json({ error: '无效的格点订正ID' }, { status: 400 });

    const [deleted] = await db
      .delete(gridEdits)
      .where(eq(gridEdits.id, numId))
      .returning({ id: gridEdits.id });

    if (!deleted) return Response.json({ error: '记录不存在' }, { status: 404 });
    return Response.json({ ok: true, id: deleted.id });
  } catch (err) {
    console.error('DELETE /api/grid-edits/[id] error:', err);
    return Response.json({ error: '删除格点订正失败' }, { status: 500 });
  }
}
