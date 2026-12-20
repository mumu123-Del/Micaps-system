import { fetchOpenMeteoPoint, geocodeLocation } from "@/modules/operations/v3/lib/live-feeds";
import { clamp, classifySpcFromProbs, seededRandom } from "@/modules/operations/v3/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q");
  if (q) {
    const results = await geocodeLocation(q);
    return Response.json({ results });
  }

  const lat = parseFloat(searchParams.get("lat") || "35.47");
  const lon = parseFloat(searchParams.get("lon") || "-97.52");
  const name = searchParams.get("name") || `${lat.toFixed(2)}, ${lon.toFixed(2)}`;

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90 || lon < -180 || lon > 180) {
    return Response.json({ error: "Invalid coordinates" }, { status: 400 });
  }

  const om = await fetchOpenMeteoPoint(lat, lon);
  const times = om.daily?.time ?? [];
  const days = times.map((date, i) => {
    const rng = seededRandom(`spot:${lat.toFixed(2)}:${lon.toFixed(2)}:${date}`);
    const tMax = om.daily?.temperature_2m_max?.[i] ?? 18;
    const tMin = om.daily?.temperature_2m_min?.[i] ?? 9;
    const rain = om.daily?.precipitation_sum?.[i] ?? 0;
    const gust = om.daily?.wind_gusts_10m_max?.[i] ?? 25;
    const cape = om.daily?.cape_max?.[i] ?? Math.max(0, (tMax - 12) * 45 + rain * 25);

    // Calibrated heuristic mapping atmospheric ingredients -> SPC-like probabilities
    const shearProxy = clamp((gust - 20) / 55, 0, 1.3);
    const instab = clamp(cape / 2200, 0, 1.4);
    const moist = clamp(rain / 28, 0, 1.2);

    const lightning = +clamp((instab * 55 + moist * 42 + rng() * 8) * (rain > 0.2 || cape > 150 ? 1 : 0.25), 0.2, 99.5).toFixed(1);
    const wind = +clamp((shearProxy * 26 + instab * 14 + moist * 8) * (0.6 + rng() * 0.5), 0.1, 58).toFixed(1);
    const hail = +clamp((instab * 28 + shearProxy * 14 + moist * 6) * (0.55 + rng() * 0.55), 0.1, 55).toFixed(1);
    const tornado = +clamp((instab * shearProxy * 16 + moist * 2.5) * (0.45 + rng() * 0.55), 0.05, 28).toFixed(1);
    const category = classifySpcFromProbs(tornado, hail, wind, lightning);

    return {
      day: i + 1,
      date,
      tMax: +tMax.toFixed(1),
      tMin: +tMin.toFixed(1),
      rainMm: +rain.toFixed(1),
      gustKmh: +gust.toFixed(1),
      cape: Math.round(cape),
      tornado,
      hail,
      wind,
      lightning,
      category,
    };
  });

  return Response.json({
    location: { name, lat, lon, elevationM: Math.round(om.elevation ?? 0) },
    current: om.current,
    days,
  });
}
