import { NextRequest, NextResponse } from "next/server";
import { db } from "@/modules/operations/satellite/db";
import { imageryFrames } from "@/modules/operations/satellite/db/schema";
import { ensureSeeded } from "@/modules/operations/satellite/db/seed";
import { and, asc, eq, gte, ilike, inArray, lte, SQL } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await ensureSeeded();

    const { searchParams } = new URL(req.url);
    const eventCode = searchParams.get("eventCode");
    const satellite = searchParams.get("satellite");
    const channelsParam = searchParams.get("channels");
    const startTime = searchParams.get("startTime");
    const endTime = searchParams.get("endTime");
    const stepHoursParam = searchParams.get("stepHours");
    const maxTbbKParam = searchParams.get("maxTbbK");
    const search = searchParams.get("search")?.trim();

    const conditions: SQL[] = [];

    if (eventCode && eventCode !== "ALL") {
      conditions.push(eq(imageryFrames.eventCode, eventCode));
    }

    if (satellite && satellite !== "ALL") {
      conditions.push(eq(imageryFrames.satellite, satellite));
    }

    if (channelsParam !== null && channelsParam.trim() !== "") {
      const keys = channelsParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (keys.length > 0) {
        conditions.push(inArray(imageryFrames.channelKey, keys));
      }
    } else if (channelsParam === "") {
      // Explicitly empty channel selection returns empty set cleanly
      return NextResponse.json({
        frames: [],
        summary: {
          count: 0,
          timestampsCount: 0,
          totalMbPng: 0,
          totalMbGeotiff: 0,
          totalMbNetcdf: 0,
        },
      });
    }

    if (startTime) {
      const dt = new Date(startTime);
      if (!Number.isNaN(dt.getTime())) {
        conditions.push(gte(imageryFrames.obsTime, dt));
      }
    }

    if (endTime) {
      const dt = new Date(endTime);
      if (!Number.isNaN(dt.getTime())) {
        conditions.push(lte(imageryFrames.obsTime, dt));
      }
    }

    if (maxTbbKParam) {
      const maxTbb = Number(maxTbbKParam);
      if (!Number.isNaN(maxTbb) && maxTbb > 0) {
        conditions.push(lte(imageryFrames.minTbbK, maxTbb));
      }
    }

    if (search) {
      conditions.push(ilike(imageryFrames.frameUid, `%${search}%`));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    let rows = await db
      .select()
      .from(imageryFrames)
      .where(whereClause)
      .orderBy(asc(imageryFrames.obsTime), asc(imageryFrames.channelKey));

    // Temporal subsampling filter (e.g., stepHours = 4 or 6)
    const stepHours = stepHoursParam ? Number(stepHoursParam) : 0;
    if (stepHours > 2 && rows.length > 0) {
      rows = rows.filter((r) => {
        const utcHour = new Date(r.obsTime).getUTCHours();
        return utcHour % stepHours === 0;
      });
    }

    let totalKbPng = 0;
    let totalKbGeotiff = 0;
    let totalKbNetcdf = 0;
    const uniqueTimestamps = new Set<string>();

    for (const r of rows) {
      totalKbPng += r.sizeKbPng;
      totalKbGeotiff += r.sizeKbGeotiff;
      totalKbNetcdf += r.sizeKbNetcdf;
      uniqueTimestamps.add(new Date(r.obsTime).toISOString());
    }

    return NextResponse.json({
      frames: rows,
      summary: {
        count: rows.length,
        timestampsCount: uniqueTimestamps.size,
        totalMbPng: Number((totalKbPng / 1024).toFixed(1)),
        totalMbGeotiff: Number((totalKbGeotiff / 1024).toFixed(1)),
        totalMbNetcdf: Number((totalKbNetcdf / 1024).toFixed(1)),
      },
    });
  } catch (error) {
    console.error("[GET /api/operations/satellite/frames] Error:", error);
    return NextResponse.json(
      { error: "Failed to query imagery frames" },
      { status: 500 }
    );
  }
}
