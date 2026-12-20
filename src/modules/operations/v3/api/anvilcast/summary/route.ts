import { DEFAULT_RUN, getRegionDaySummary, MAX_DAYS, REGION_BY_ID } from "@/modules/operations/v3/lib/anvilcast";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const run = searchParams.get("run") || DEFAULT_RUN;
  const region = searchParams.get("region") || "usa";
  const dayParam = searchParams.get("day");

  if (!REGION_BY_ID[region]) {
    return Response.json({ error: "Unknown region" }, { status: 400 });
  }

  if (dayParam === "all") {
    const days = Array.from({ length: MAX_DAYS }, (_, i) => getRegionDaySummary(run, region, i + 1));
    return Response.json({ run, region, days });
  }

  const day = Math.max(1, Math.min(MAX_DAYS, parseInt(dayParam || "1", 10) || 1));
  return Response.json(getRegionDaySummary(run, region, day));
}
