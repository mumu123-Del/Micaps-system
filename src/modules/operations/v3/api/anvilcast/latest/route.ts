import { getAnvilcastLatest } from "@/modules/operations/v3/lib/live-feeds";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getAnvilcastLatest();
  return Response.json(data);
}
