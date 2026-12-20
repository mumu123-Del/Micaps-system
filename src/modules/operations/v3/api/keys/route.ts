import { db } from "@/modules/operations/v3/db";
import { apiKeys, apiUsageLogs } from "@/modules/operations/v3/db/schema";
import { generateApiKey } from "@/modules/operations/v3/lib/api-auth";
import { desc } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().min(1).max(80),
  tier: z.enum(["trial", "underwriting", "enterprise"]).default("underwriting"),
});

export async function GET() {
  const keys = await db
    .select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      tier: apiKeys.tier,
      dailyQuota: apiKeys.dailyQuota,
      requestsToday: apiKeys.requestsToday,
      totalRequests: apiKeys.totalRequests,
      lastResetDate: apiKeys.lastResetDate,
      isActive: apiKeys.isActive,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .orderBy(desc(apiKeys.createdAt));

  const logs = await db
    .select()
    .from(apiUsageLogs)
    .orderBy(desc(apiUsageLogs.createdAt))
    .limit(30);

  return Response.json({ keys, logs });
}

export async function POST(req: Request) {
  const body = await req.json();
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.flatten() }, { status: 400 });

  const quotaMap = { trial: 200, underwriting: 1000, enterprise: 20000 };
  const gen = generateApiKey(parsed.data.tier);
  const [created] = await db
    .insert(apiKeys)
    .values({
      name: parsed.data.name,
      keyPrefix: gen.prefix,
      keyHash: gen.hash,
      tier: parsed.data.tier,
      dailyQuota: quotaMap[parsed.data.tier],
      lastResetDate: new Date().toISOString().slice(0, 10),
    })
    .returning({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      tier: apiKeys.tier,
      dailyQuota: apiKeys.dailyQuota,
      requestsToday: apiKeys.requestsToday,
      totalRequests: apiKeys.totalRequests,
      isActive: apiKeys.isActive,
      createdAt: apiKeys.createdAt,
    });

  return Response.json({ key: created, rawKey: gen.raw }, { status: 201 });
}
