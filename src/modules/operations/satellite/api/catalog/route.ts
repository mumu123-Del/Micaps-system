import { NextResponse } from "next/server";
import { db } from "@/modules/operations/satellite/db";
import {
  typhoonEvents,
  spectralChannels,
  channelPresets,
  imageryFrames,
} from "@/modules/operations/satellite/db/schema";
import { ensureSeeded } from "@/modules/operations/satellite/db/seed";
import { asc, desc, sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureSeeded();

    const [events, channels, presets, statsRows] = await Promise.all([
      db.select().from(typhoonEvents).orderBy(asc(typhoonEvents.id)),
      db
        .select()
        .from(spectralChannels)
        .orderBy(asc(spectralChannels.sortOrder), asc(spectralChannels.id)),
      db
        .select()
        .from(channelPresets)
        .orderBy(desc(channelPresets.isBuiltin), asc(channelPresets.id)),
      db
        .select({
          totalFrames: sql<number>`count(*)::int`,
          totalPngKb: sql<number>`coalesce(sum(${imageryFrames.sizeKbPng}), 0)::bigint`,
          totalGeotiffKb: sql<number>`coalesce(sum(${imageryFrames.sizeKbGeotiff}), 0)::bigint`,
          totalNetcdfKb: sql<number>`coalesce(sum(${imageryFrames.sizeKbNetcdf}), 0)::bigint`,
        })
        .from(imageryFrames),
    ]);

    const stat = statsRows[0];

    return NextResponse.json({
      events,
      channels,
      presets,
      stats: {
        totalFrames: Number(stat?.totalFrames ?? 0),
        satellitesCount: 3,
        channelsCount: channels.length,
        eventsCount: events.length,
        totalNetcdfGb: Number(
          (Number(stat?.totalNetcdfKb ?? 0) / (1024 * 1024)).toFixed(2)
        ),
        totalGeotiffGb: Number(
          (Number(stat?.totalGeotiffKb ?? 0) / (1024 * 1024)).toFixed(2)
        ),
      },
    });
  } catch (error) {
    console.error("[GET /api/operations/satellite/catalog] Error:", error);
    return NextResponse.json(
      { error: "Failed to load satellite catalog" },
      { status: 500 }
    );
  }
}
