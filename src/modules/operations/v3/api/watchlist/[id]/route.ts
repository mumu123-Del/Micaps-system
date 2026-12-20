import { db } from "@/modules/operations/v3/db";
import { savedLocations } from "@/modules/operations/v3/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const numId = parseInt(id, 10);
  if (!Number.isFinite(numId)) return Response.json({ error: "Invalid id" }, { status: 400 });
  await db.delete(savedLocations).where(eq(savedLocations.id, numId));
  return Response.json({ ok: true });
}
