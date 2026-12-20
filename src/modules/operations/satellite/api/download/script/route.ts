import { NextRequest, NextResponse } from "next/server";
import { db } from "@/modules/operations/satellite/db";
import {
  batchDownloadJobs,
  imageryFrames,
  spectralChannels,
  typhoonEvents,
} from "@/modules/operations/satellite/db/schema";
import { ensureSeeded } from "@/modules/operations/satellite/db/seed";
import { asc, eq, inArray } from "drizzle-orm";
import type { DataFormatCode, NamingTemplateCode } from "@/modules/operations/satellite/lib/satellite-science";
import { buildBatchCliScript } from "@/modules/operations/satellite/lib/server-imagery-generator";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    await ensureSeeded();
    const body = await req.json();
    const rawIds = Array.isArray(body.frameIds) ? body.frameIds : [];
    const frameIds = rawIds
      .map((n: unknown) => Number(n))
      .filter((n: number) => Number.isInteger(n) && n > 0)
      .slice(0, 650);

    if (frameIds.length === 0) {
      return NextResponse.json(
        { error: "请至少选择1帧卫星云图后再生成批量脚本" },
        { status: 400 }
      );
    }

    const mode: "ARIA2_SCRIPT" | "WGET_SH" | "PYTHON_SDK" =
      body.mode || "ARIA2_SCRIPT";
    const format: DataFormatCode = body.format || "PNG_QUANT";
    const namingTemplate: NamingTemplateCode =
      body.namingTemplate || "BY_CHANNEL_DIR";
    const recordJob = Boolean(body.recordJob);

    const items = await db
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
      .where(inArray(imageryFrames.id, frameIds))
      .orderBy(asc(imageryFrames.obsTime), asc(imageryFrames.channelKey));

    if (items.length === 0) {
      return NextResponse.json(
        { error: "未找到所选观测帧数据" },
        { status: 404 }
      );
    }

    const result = buildBatchCliScript({
      mode,
      origin: req.nextUrl.origin,
      items,
      format,
      namingTemplate,
    });

    if (recordJob) {
      const uniqueChannels = Array.from(
        new Set(items.map((x) => x.channel.channelKey))
      );
      const uniqueSats = Array.from(
        new Set(items.map((x) => x.channel.satellite))
      );
      const uniqueEvents = Array.from(new Set(items.map((x) => x.event.code)));
      const totalKb = items.reduce((acc, x) => {
        if (format === "NETCDF4_RAW") return acc + x.frame.sizeKbNetcdf;
        if (format === "GEOTIFF_L1B") return acc + x.frame.sizeKbGeotiff;
        return acc + x.frame.sizeKbPng;
      }, 0);

      await db.insert(batchDownloadJobs).values({
        jobCode: `SC-${Date.now().toString().slice(-6)}-${items.length}F`,
        title: `${uniqueEvents.join("+")} · ${mode === "ARIA2_SCRIPT" ? "aria2c高速脚本" : mode === "PYTHON_SDK" ? "Python并发脚本" : "Wget/Curl脚本"} (${items.length}帧)`,
        eventCode: uniqueEvents[0] ?? "MULTI",
        satelliteFilter: uniqueSats.join(" / "),
        channelsJson: uniqueChannels,
        frameIdsJson: items.map((i) => i.frame.id),
        frameCount: items.length,
        dataFormat: format,
        deliveryMode: mode,
        namingTemplate,
        totalEstimatedMb: Number((totalKb / 1024).toFixed(1)),
        status: "READY",
      });
    }

    return NextResponse.json({
      filename: result.filename,
      content: result.content,
      frameCount: items.length,
    });
  } catch (error) {
    console.error("[POST /api/operations/satellite/download/script] Error:", error);
    return NextResponse.json(
      { error: "生成批量下载脚本失败" },
      { status: 500 }
    );
  }
}
