import { db } from "@/modules/operations/v3/db";
import { savedLocations } from "@/modules/operations/v3/db/schema";
import { desc } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().min(1).max(120),
  country: z.string().max(80).optional().default(""),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  regionCode: z.string().max(16).optional().default("gl"),
  notes: z.string().max(240).optional().default(""),
});

export async function GET() {
  const rows = await db.select().from(savedLocations).orderBy(desc(savedLocations.createdAt));
  return Response.json({ locations: rows });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const [created] = await db.insert(savedLocations).values(parsed.data).returning();
    return Response.json({ location: created }, { status: 201 });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
