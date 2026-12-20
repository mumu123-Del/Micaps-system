import { db } from "@/modules/operations/v3/db";
import { geohazardReports } from "@/modules/operations/v3/db/schema";
import { computeSevenSignalReport, SPAIN_PARCELS } from "@/modules/operations/v3/lib/geohazard";
import {
  fetchAqiPoint,
  fetchFloodPoint,
  fetchOpenMeteoPoint,
  geocodeLocation,
  getEonetEvents,
  getSpaceWeather,
  getUsgsEarthquakes,
} from "@/modules/operations/v3/lib/live-feeds";
import { haversineKm } from "@/modules/operations/v3/lib/utils";
import { desc } from "drizzle-orm";
import { z } from "zod";

export const dynamic = "force-dynamic";

const postSchema = z.object({
  query: z.string().optional(),
  locationName: z.string().optional(),
  country: z.string().optional().default(""),
  lat: z.number().min(-90).max(90).optional(),
  lon: z.number().min(-180).max(180).optional(),
  propertyValueUsd: z.number().positive().max(10_000_000_000).optional(),
  role: z.enum(["underwriter", "policyholder"]).optional().default("underwriter"),
  reportType: z.enum(["global", "spain", "forensic"]).optional().default("global"),
  cadastralRef: z.string().optional(),
  save: z.boolean().optional().default(true),
});

export async function GET() {
  const reports = await db
    .select()
    .from(geohazardReports)
    .orderBy(desc(geohazardReports.createdAt))
    .limit(30);
  return Response.json({ reports });
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = postSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: parsed.error.flatten() }, { status: 400 });
    }
    const input = parsed.data;

    let lat = input.lat;
    let lon = input.lon;
    let locationName = input.locationName || input.query || "";
    let country = input.country || "";
    let spainParcel = input.cadastralRef
      ? SPAIN_PARCELS.find((p) => p.ref.toLowerCase() === input.cadastralRef?.toLowerCase())
      : undefined;

    if (input.reportType === "spain" && !spainParcel && input.query) {
      spainParcel = SPAIN_PARCELS.find(
        (p) =>
          p.city.toLowerCase().includes(input.query!.toLowerCase()) ||
          p.zh.includes(input.query!) ||
          p.ref.toLowerCase().includes(input.query!.toLowerCase())
      );
    }
    if (spainParcel) {
      lat = spainParcel.lat;
      lon = spainParcel.lon;
      locationName = `${spainParcel.city}, Spain`;
      country = "Spain";
    }

    if (typeof lat !== "number" || typeof lon !== "number") {
      if (!input.query) {
        return Response.json({ error: "Provide query or lat/lon" }, { status: 400 });
      }
      const hits = await geocodeLocation(input.query);
      if (hits.length === 0) {
        return Response.json({ error: "Location not found" }, { status: 404 });
      }
      lat = hits[0].lat;
      lon = hits[0].lon;
      locationName = hits[0].country ? `${hits[0].name}, ${hits[0].country}` : hits[0].name;
      country = hits[0].country;
    }

    const [om, flood, aqi, eqData, sw, eonet] = await Promise.all([
      fetchOpenMeteoPoint(lat, lon),
      fetchFloodPoint(lat, lon),
      fetchAqiPoint(lat, lon),
      getUsgsEarthquakes("month", "2.5"),
      getSpaceWeather(),
      getEonetEvents(80),
    ]);

    const nearbyQuakes = eqData.quakes
      .map((q) => ({ ...q, distKm: Math.round(haversineKm(lat!, lon!, q.lat, q.lon)) }))
      .filter((q) => q.distKm <= 500)
      .sort((a, b) => a.distKm - b.distKm)
      .slice(0, 12);

    const nearbyFires = eonet.events.filter(
      (e) => e.category === "wildfires" && haversineKm(lat!, lon!, e.lat, e.lon) <= 400
    );

    const precip7dMm = (om.daily?.precipitation_sum ?? []).slice(0, 7).reduce((a, b) => a + (b || 0), 0);
    const propVal = input.propertyValueUsd || 350000;

    const computed = computeSevenSignalReport({
      lat,
      lon,
      locationName: locationName || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
      country,
      propertyValueUsd: propVal,
      nearbyQuakes,
      kpIndex: sw.currentKp,
      currentTempC: om.current?.temperature_2m ?? 16,
      windGustKmh: om.current?.wind_gusts_10m ?? 28,
      precip7dMm,
      currentRainMm: om.current?.precipitation ?? 0,
      riverDischargeM3s: flood.discharge[0] ?? 80,
      aqi: aqi.aqi,
      elevationM: om.elevation ?? 50,
      nearbyFiresCount: nearbyFires.length,
      role: input.role,
    });

    const rawAnnex = {
      weatherCurrent: om.current,
      elevationM: om.elevation ?? 50,
      aqi,
      flood,
      spaceWeather: { kp: sw.currentKp, gScale: sw.gScale, solarWindSpeed: sw.solarWindSpeed },
      nearbyQuakes,
      nearbyFires,
      nearestVolcano: computed.nearestVolcano,
      spainParcel: spainParcel ?? null,
    };

    if (input.save) {
      const [saved] = await db
        .insert(geohazardReports)
        .values({
          reportType: input.reportType,
          role: input.role,
          locationName: locationName || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
          country,
          cadastralRef: spainParcel?.ref ?? input.cadastralRef ?? null,
          lat,
          lon,
          propertyValueUsd: propVal,
          compositeScore: computed.compositeScore,
          riskBand: computed.riskBand,
          signalsJson: computed.signals,
          economicJson: computed.economic,
          narrative: computed.narrative,
          sourcesJson: computed.sources,
          rawAnnexJson: rawAnnex,
        })
        .returning();
      return Response.json({ report: saved }, { status: 201 });
    }

    return Response.json({
      report: {
        id: 0,
        reportType: input.reportType,
        role: input.role,
        locationName,
        country,
        cadastralRef: spainParcel?.ref ?? null,
        lat,
        lon,
        propertyValueUsd: propVal,
        compositeScore: computed.compositeScore,
        riskBand: computed.riskBand,
        signalsJson: computed.signals,
        economicJson: computed.economic,
        narrative: computed.narrative,
        sourcesJson: computed.sources,
        rawAnnexJson: rawAnnex,
        createdAt: new Date().toISOString(),
      },
    });
  } catch (err) {
    return Response.json({ error: String(err) }, { status: 500 });
  }
}
