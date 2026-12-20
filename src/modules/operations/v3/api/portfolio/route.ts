import { db } from "@/modules/operations/v3/db";
import { alertEvents, portfolioAssets } from "@/modules/operations/v3/db/schema";
import { computeSevenSignalReport } from "@/modules/operations/v3/lib/geohazard";
import { fetchAqiPoint, fetchFloodPoint, fetchOpenMeteoPoint, geocodeLocation, getSpaceWeather, getUsgsEarthquakes } from "@/modules/operations/v3/lib/live-feeds";
import { haversineKm } from "@/modules/operations/v3/lib/utils";
import { desc } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const createSchema = z.object({
  name: z.string().min(1).max(120),
  address: z.string().min(1).max(200),
  country: z.string().max(80).optional().default(""),
  assetType: z.enum(["commercial", "residential", "industrial", "infrastructure", "energy"]).optional().default("commercial"),
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
  insuredValueUsd: z.number().positive().max(50_000_000_000),
  alertThreshold: z.number().int().min(10).max(99).optional().default(65),
});

export async function GET() {
  const assets = await db.select().from(portfolioAssets).orderBy(desc(portfolioAssets.createdAt));
  return Response.json({ assets });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = createSchema.safeParse(body);
    if (!parsed.success) return Response.json({ error: parsed.error.flatten() }, { status: 400 });
    const d = parsed.data;

    let lat = d.lat;
    let lon = d.lon;
    let country = d.country;
    if (typeof lat !== "number" || typeof lon !== "number") {
      const hits = await geocodeLocation(d.address);
      if (hits.length === 0) {
        return Response.json({ error: "Could not geocode address; provide lat/lon" }, { status: 400 });
      }
      lat = hits[0].lat;
      lon = hits[0].lon;
      country = country || hits[0].country;
    }

    const [om, flood, aqi, eq, sw] = await Promise.all([
      fetchOpenMeteoPoint(lat, lon),
      fetchFloodPoint(lat, lon),
      fetchAqiPoint(lat, lon),
      getUsgsEarthquakes("week", "2.5"),
      getSpaceWeather(),
    ]);

    const nearby = eq.quakes
      .map((q) => ({ ...q, distKm: haversineKm(lat!, lon!, q.lat, q.lon) }))
      .filter((q) => q.distKm <= 500);

    const score = computeSevenSignalReport({
      lat,
      lon,
      locationName: d.name,
      country,
      propertyValueUsd: d.insuredValueUsd,
      nearbyQuakes: nearby,
      kpIndex: sw.currentKp,
      currentTempC: om.current?.temperature_2m ?? 16,
      windGustKmh: om.current?.wind_gusts_10m ?? 25,
      precip7dMm: (om.daily?.precipitation_sum ?? []).slice(0, 7).reduce((a, b) => a + (b || 0), 0),
      currentRainMm: om.current?.precipitation ?? 0,
      riverDischargeM3s: flood.discharge[0] ?? 60,
      aqi: aqi.aqi,
      elevationM: om.elevation ?? 50,
      nearbyFiresCount: 0,
      role: "underwriter",
    });

    const [created] = await db
      .insert(portfolioAssets)
      .values({
        name: d.name,
        address: d.address,
        country,
        assetType: d.assetType,
        lat,
        lon,
        insuredValueUsd: d.insuredValueUsd,
        alertThreshold: d.alertThreshold,
        lastScore: score.compositeScore,
        lastRiskBand: score.riskBand,
      })
      .returning();

    if (score.compositeScore >= d.alertThreshold) {
      await db.insert(alertEvents).values({
        assetId: created.id,
        severity: score.compositeScore >= 75 ? "CRITICAL" : "HIGH",
        category: "portfolio",
        title: `新资产「${d.name}」风险评分 ${score.compositeScore} 触发阈值 (${d.alertThreshold})`,
        description: score.narrative,
        lat,
        lon,
        source: "Brain Engine",
      });
    }

    return Response.json({ asset: created }, { status: 201 });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
