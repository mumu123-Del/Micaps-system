import { NextRequest, NextResponse } from "next/server";
import { db } from "@/modules/operations/satellite/db";
import { batchDownloadJobs, imageryFrames } from "@/modules/operations/satellite/db/schema";
import { ensureSeeded } from "@/modules/operations/satellite/db/seed";
import { desc, eq, inArray } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureSeeded();
    const jobs = await db
      .select()
      .from(batchDownloadJobs)
      .orderBy(desc(batchDownloadJobs.createdAt), desc(batchDownloadJobs.id));
    return NextResponse.json({ jobs });
  } catch (error) {
    console.error("[GET /api/operations/satellite/jobs] Error:", error);
    return NextResponse.json({ error: "Failed to load jobs" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const rawIds = Array.isArray(body.frameIds) ? body.frameIds : [];
    const frameIds = rawIds
      .map((n: unknown) => Number(n))
      .filter((n: number) => Number.isInteger(n) && n > 0);

    if (frameIds.length === 0) {
      return NextResponse.json(
        { error: "请先选择至少1帧云图再创建批量任务单" },
        { status: 400 }
      );
    }

    const frames = await db
      .select()
      .from(imageryFrames)
      .where(inArray(imageryFrames.id, frameIds));

    if (frames.length === 0) {
      return NextResponse.json({ error: "观测帧不存在" }, { status: 404 });
    }

    const dataFormat = body.dataFormat || "PNG_QUANT";
    const deliveryMode = body.deliveryMode || "ZIP_STREAM";
    const namingTemplate = body.namingTemplate || "BY_CHANNEL_DIR";
    const uniqueChannels = Array.from(new Set(frames.map((f) => f.channelKey)));
    const uniqueSats = Array.from(new Set(frames.map((f) => f.satellite)));
    const uniqueEvents = Array.from(new Set(frames.map((f) => f.eventCode)));

    const totalKb = frames.reduce((acc, f) => {
      if (dataFormat === "NETCDF4_RAW") return acc + f.sizeKbNetcdf;
      if (dataFormat === "GEOTIFF_L1B") return acc + f.sizeKbGeotiff;
      return acc + f.sizeKbPng;
    }, 0);

    const jobCode = `JOB-${Date.now().toString().slice(-6)}-${frames.length}F`;
    const title =
      typeof body.title === "string" && body.title.trim()
        ? body.title.trim()
        : `${uniqueEvents.join("+")} · ${uniqueChannels.length}通道 × ${frames.length}帧 批量下载单`;

    const [created] = await db
      .insert(batchDownloadJobs)
      .values({
        jobCode,
        title,
        eventCode: uniqueEvents[0] ?? "MULTI",
        satelliteFilter: uniqueSats.join(" / "),
        channelsJson: uniqueChannels,
        frameIdsJson: frames.map((f) => f.id),
        frameCount: frames.length,
        dataFormat,
        deliveryMode,
        namingTemplate,
        totalEstimatedMb: Number((totalKb / 1024).toFixed(1)),
        status: "READY",
      })
      .returning();

    return NextResponse.json({ job: created }, { status: 201 });
  } catch (error) {
    console.error("[POST /api/operations/satellite/jobs] Error:", error);
    return NextResponse.json(
      { error: "创建批量下载任务失败" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  try {
    await ensureSeeded();
    const id = Number(req.nextUrl.searchParams.get("id"));
    if (Number.isNaN(id) || id <= 0) {
      return NextResponse.json({ error: "Invalid job id" }, { status: 400 });
    }
    await db.delete(batchDownloadJobs).where(eq(batchDownloadJobs.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[DELETE /api/operations/satellite/jobs] Error:", error);
    return NextResponse.json({ error: "删除任务失败" }, { status: 500 });
  }
}
