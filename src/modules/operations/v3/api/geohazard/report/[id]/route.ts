import { db } from "@/modules/operations/v3/db";
import { geohazardReports } from "@/modules/operations/v3/db/schema";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const numId = parseInt(id, 10);
  if (!Number.isFinite(numId)) return Response.json({ error: "Invalid id" }, { status: 400 });
  const rows = await db.select().from(geohazardReports).where(eq(geohazardReports.id, numId)).limit(1);
  if (!rows[0]) return Response.json({ error: "Not found" }, { status: 404 });
  return Response.json({ report: rows[0] });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const numId = parseInt(id, 10);
  if (!Number.isFinite(numId)) return Response.json({ error: "Invalid id" }, { status: 400 });
  await db.delete(geohazardReports).where(eq(geohazardReports.id, numId));
  return Response.json({ ok: true });
}
