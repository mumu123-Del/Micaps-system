import crypto from "crypto";
import { db } from "@/modules/operations/v3/db";
import { apiKeys, apiUsageLogs } from "@/modules/operations/v3/db/schema";
import { eq } from "drizzle-orm";

export function hashApiKey(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export function generateApiKey(tier: string): { raw: string; prefix: string; hash: string } {
  const random = crypto.randomBytes(20).toString("hex");
  const raw = `sp_${tier.slice(0, 3)}_${random}`;
  return {
    raw,
    prefix: `${raw.slice(0, 14)}...`,
    hash: hashApiKey(raw),
  };
}

export async function verifyAndCountApiKey(req: Request, endpoint: string) {
  const start = Date.now();
  const raw =
    req.headers.get("x-api-key") ||
    req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    new URL(req.url).searchParams.get("api_key");

  if (!raw) {
    return { ok: false as const, status: 401, error: "Missing x-api-key header" };
  }

  const hash = hashApiKey(raw.trim());
  const rows = await db.select().from(apiKeys).where(eq(apiKeys.keyHash, hash)).limit(1);
  const key = rows[0];
  if (!key || !key.isActive) {
    return { ok: false as const, status: 401, error: "Invalid or revoked API key" };
  }

  const today = new Date().toISOString().slice(0, 10);
  const usedToday = key.lastResetDate === today ? key.requestsToday : 0;
  if (usedToday >= key.dailyQuota) {
    await db.insert(apiUsageLogs).values({
      apiKeyId: key.id,
      endpoint,
      statusCode: 429,
      latencyMs: Date.now() - start,
    });
    return { ok: false as const, status: 429, error: "Daily quota exceeded" };
  }

  await db
    .update(apiKeys)
    .set({
      requestsToday: usedToday + 1,
      totalRequests: key.totalRequests + 1,
      lastResetDate: today,
    })
    .where(eq(apiKeys.id, key.id));

  await db.insert(apiUsageLogs).values({
    apiKeyId: key.id,
    endpoint,
    statusCode: 200,
    latencyMs: Math.max(1, Date.now() - start),
  });

  return {
    ok: true as const,
    key: {
      id: key.id,
      name: key.name,
      tier: key.tier,
      dailyQuota: key.dailyQuota,
      requestsToday: usedToday + 1,
      totalRequests: key.totalRequests + 1,
    },
  };
}
