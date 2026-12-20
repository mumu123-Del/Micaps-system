import { db } from "@/modules/operations/v3/db";
import { apiKeys } from "@/modules/operations/v3/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const numId = parseInt(id, 10);
  if (!Number.isFinite(numId)) return Response.json({ error: "Invalid id" }, { status: 400 });
  const body = (await req.json().catch(() => ({}))) as { isActive?: boolean };
  const [updated] = await db
    .update(apiKeys)
    .set({ isActive: Boolean(body.isActive) })
    .where(eq(apiKeys.id, numId))
    .returning({ id: apiKeys.id, isActive: apiKeys.isActive });
  return Response.json({ key: updated });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const numId = parseInt(id, 10);
  if (!Number.isFinite(numId)) return Response.json({ error: "Invalid id" }, { status: 400 });
  await db.delete(apiKeys).where(eq(apiKeys.id, numId));
  return Response.json({ ok: true });
}
