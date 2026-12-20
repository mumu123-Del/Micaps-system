import { getUsgsEarthquakes } from "@/modules/operations/v3/lib/live-feeds";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const period = (searchParams.get("period") as "day" | "week" | "month") || "day";
  const minMag = (searchParams.get("minMag") as "2.5" | "4.5") || "2.5";
  const region = searchParams.get("region");

  let bbox: { minLat: number; maxLat: number; minLon: number; maxLon: number } | undefined;
  if (region === "china") bbox = { minLat: 18, maxLat: 54, minLon: 73, maxLon: 136 };
  if (region === "japan") bbox = { minLat: 24, maxLat: 46, minLon: 123, maxLon: 149 };
  if (region === "europe") bbox = { minLat: 35, maxLat: 70, minLon: -12, maxLon: 40 };

  const safePeriod = ["day", "week", "month"].includes(period) ? period : "day";
  const safeMag = ["2.5", "4.5"].includes(minMag) ? minMag : "2.5";
  const data = await getUsgsEarthquakes(safePeriod, safeMag, bbox);
  return Response.json({ ...data, count: data.quakes.length });
}
