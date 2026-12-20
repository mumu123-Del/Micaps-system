import { getEonetEvents } from "@/modules/operations/v3/lib/live-feeds";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const limit = Math.min(120, Math.max(5, parseInt(searchParams.get("limit") || "60", 10) || 60));
  const category = searchParams.get("category");
  const data = await getEonetEvents(limit);
  const events = category ? data.events.filter((e) => e.category === category) : data.events;
  return Response.json({ events, count: events.length, source: data.source });
}
