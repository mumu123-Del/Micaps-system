import { db } from "@/modules/operations/v3/db";
import { alertEvents } from "@/modules/operations/v3/db/schema";
import { desc, eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  const alerts = await db.select().from(alertEvents).orderBy(desc(alertEvents.createdAt)).limit(40);
  return Response.json({ alerts });
}

export async function PATCH(req: Request) {
  const body = (await req.json().catch(() => ({}))) as { id?: number; markAll?: boolean };
  if (body.markAll) {
    await db.update(alertEvents).set({ isRead: true });
    return Response.json({ ok: true });
  }
  if (typeof body.id === "number") {
    await db.update(alertEvents).set({ isRead: true }).where(eq(alertEvents.id, body.id));
    return Response.json({ ok: true });
  }
  return Response.json({ error: "Provide id or markAll" }, { status: 400 });
}
