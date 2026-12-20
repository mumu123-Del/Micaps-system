import { getSpaceWeather } from "@/modules/operations/v3/lib/live-feeds";
import { generateMagnetometerStations } from "@/modules/operations/v3/lib/simulations-data";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const includeMag = searchParams.get("mag") === "1";
  const sw = await getSpaceWeather();
  if (includeMag) {
    const stations = generateMagnetometerStations(sw.currentKp);
    return Response.json({ ...sw, stations });
  }
  return Response.json(sw);
}
