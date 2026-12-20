import { NextRequest, NextResponse } from "next/server";
import { db } from "@/modules/operations/satellite/db";
import { imageryFrames, spectralChannels, typhoonEvents } from "@/modules/operations/satellite/db/schema";
import { ensureSeeded } from "@/modules/operations/satellite/db/seed";
import { eq } from "drizzle-orm";
import {
  generateL1bRadiometricPayload,
  renderCalibratedSatelliteSvg,
} from "@/modules/operations/satellite/lib/server-imagery-generator";
import type { DataFormatCode } from "@/modules/operations/satellite/lib/satellite-science";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await ensureSeeded();
    const { id } = await context.params;
    const frameId = Number(id);
    if (Number.isNaN(frameId)) {
      return NextResponse.json({ error: "Invalid frame id" }, { status: 400 });
    }

    const { searchParams } = new URL(req.url);
    const format =
      (searchParams.get("format") as DataFormatCode | null) || "PNG_QUANT";
    const isDownload = searchParams.get("download") === "1";

    const rows = await db
      .select({
        frame: imageryFrames,
        channel: spectralChannels,
        event: typhoonEvents,
      })
      .from(imageryFrames)
      .innerJoin(
        spectralChannels,
        eq(imageryFrames.channelKey, spectralChannels.channelKey)
      )
      .innerJoin(typhoonEvents, eq(imageryFrames.eventId, typhoonEvents.id))
      .where(eq(imageryFrames.id, frameId))
      .limit(1);

    if (rows.length === 0) {
      return NextResponse.json({ error: "Frame not found" }, { status: 404 });
    }

    const item = rows[0];

    if (format === "NETCDF4_RAW") {
      const jsonBody = generateL1bRadiometricPayload(item);
      return new NextResponse(jsonBody, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${item.frame.frameUid}.demo.json"`,
        },
      });
    }

    const svgContent = renderCalibratedSatelliteSvg(item);
    const ext = format === "GEOTIFF_L1B" ? "geo-demo.svg" : "svg";
    const headers: Record<string, string> = {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "private, no-store",
      "X-Micaps-Data-Type": "synthetic-demo",
    };

    if (isDownload || format === "GEOTIFF_L1B") {
      headers["Content-Disposition"] =
        `attachment; filename="${item.frame.frameUid}.${ext}"`;
    }

    return new NextResponse(svgContent, {
      status: 200,
      headers,
    });
  } catch (error) {
    console.error("[GET /api/operations/satellite/imagery/[id]] Error:", error);
    return NextResponse.json(
      { error: "Failed to render imagery frame" },
      { status: 500 }
    );
  }
}
