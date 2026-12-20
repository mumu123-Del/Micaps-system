import { verifyAndCountApiKey } from "@/modules/operations/v3/lib/api-auth";
import { getRegionDaySummary } from "@/modules/operations/v3/lib/anvilcast";
import { computeSevenSignalReport } from "@/modules/operations/v3/lib/geohazard";
import {
  fetchAqiPoint,
  fetchFloodPoint,
  fetchOpenMeteoPoint,
  getAnvilcastLatest,
  getSpaceWeather,
  getUsgsEarthquakes,
} from "@/modules/operations/v3/lib/live-feeds";
import { haversineKm } from "@/modules/operations/v3/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ endpoint: string }> }) {
  const { endpoint } = await ctx.params;
  const auth = await verifyAndCountApiKey(req, `/api/operations/v3/v1/${endpoint}`);
  if (!auth.ok) {
    return Response.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);

  if (endpoint === "usage") {
    return Response.json({
      key: auth.key,
      remainingToday: Math.max(0, auth.key.dailyQuota - auth.key.requestsToday),
    });
  }

  if (endpoint === "earthquakes") {
    const period = (searchParams.get("period") as "day" | "week" | "month") || "day";
    const safePeriod = ["day", "week", "month"].includes(period) ? period : "day";
    const data = await getUsgsEarthquakes(safePeriod, "2.5");
    return Response.json({ count: data.quakes.length, source: data.source, quakes: data.quakes.slice(0, 50) });
  }

  if (endpoint === "space-weather") {
    return Response.json(await getSpaceWeather());
  }

  if (endpoint === "forecast") {
    const latest = await getAnvilcastLatest();
    const region = searchParams.get("region") || "usa";
    const day = Math.max(1, Math.min(14, parseInt(searchParams.get("day") || "1", 10) || 1));
    return Response.json({
      latestRun: latest.currentRun,
      summary: getRegionDaySummary(latest.currentRun, region, day),
    });
  }

  if (endpoint === "risk") {
    const lat = parseFloat(searchParams.get("lat") || "35.68");
    const lon = parseFloat(searchParams.get("lon") || "139.69");
    const value = parseFloat(searchParams.get("value") || "500000");
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      return Response.json({ error: "Invalid lat/lon" }, { status: 400 });
    }
    const [om, flood, aqi, eq, sw] = await Promise.all([
      fetchOpenMeteoPoint(lat, lon),
      fetchFloodPoint(lat, lon),
      fetchAqiPoint(lat, lon),
      getUsgsEarthquakes("week", "2.5"),
      getSpaceWeather(),
    ]);
    const nearby = eq.quakes
      .map((q) => ({ ...q, distKm: haversineKm(lat, lon, q.lat, q.lon) }))
      .filter((q) => q.distKm <= 500);
    const report = computeSevenSignalReport({
      lat,
      lon,
      locationName: searchParams.get("name") || `${lat}, ${lon}`,
      country: "",
      propertyValueUsd: Number.isFinite(value) ? value : 500000,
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
    return Response.json({ lat, lon, ...report });
  }

  return Response.json(
    {
      error: "Unknown endpoint",
      available: ["/api/operations/v3/v1/risk", "/api/operations/v3/v1/earthquakes", "/api/operations/v3/v1/space-weather", "/api/operations/v3/v1/forecast", "/api/operations/v3/v1/usage"],
    },
    { status: 404 }
  );
}
