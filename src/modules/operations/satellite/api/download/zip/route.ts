import { NextRequest, NextResponse } from "next/server";
import JSZip from "jszip";
import { db } from "@/modules/operations/satellite/db";
import {
  batchDownloadJobs,
  imageryFrames,
  spectralChannels,
  typhoonEvents,
} from "@/modules/operations/satellite/db/schema";
import { ensureSeeded } from "@/modules/operations/satellite/db/seed";
import { asc, eq, inArray } from "drizzle-orm";
import {
  buildArchiveRelativePath,
  DataFormatCode,
  getFormatExtension,
  NamingTemplateCode,
} from "@/modules/operations/satellite/lib/satellite-science";
import {
  EnrichedFrame,
  generateL1bRadiometricPayload,
  generateWorldFileTfw,
  renderCalibratedSatelliteSvg,
} from "@/modules/operations/satellite/lib/server-imagery-generator";

export const dynamic = "force-dynamic";

async function buildZipBuffer(params: {
  items: EnrichedFrame[];
  format: DataFormatCode;
  namingTemplate: NamingTemplateCode;
  origin: string;
}): Promise<Uint8Array> {
  const { items, format, namingTemplate, origin } = params;
  const zip = new JSZip();
  zip.file('DATA-TYPE.txt', 'Generated demonstration imagery and metadata. Not observed satellite radiance, native GeoTIFF or NetCDF.\n');
  const ext = getFormatExtension(format);

  const csvRows: string[] = [
    [
      "Frame_ID",
      "WMO_UID",
      "Event_Code",
      "Event_Name_ZH",
      "Satellite",
      "Sensor",
      "Channel_Code",
      "Channel_Name",
      "Wavelength",
      "Resolution_km",
      "Obs_Time_UTC",
      "Center_Lat_N",
      "Center_Lon_E",
      "Vmax_ms",
      "Pmin_hPa",
      "Min_TBB_K",
      "Archive_Relative_Path",
    ].join(","),
  ];

  const stacItems: Array<Record<string, unknown>> = [];
  const aria2Lines: string[] = [
    "# AetherSat Direct Mirror URLs (aria2c -i aria2_mirror_urls.txt -x 16)",
  ];

  for (const entry of items) {
    const { frame, channel, event } = entry;
    const obsIso = new Date(frame.obsTime).toISOString();
    const relPath = buildArchiveRelativePath({
      frameUid: frame.frameUid,
      channelKey: channel.channelKey,
      obsTimeIso: obsIso,
      namingTemplate,
      ext,
    });

    if (format === "NETCDF4_RAW") {
      zip.file(relPath, generateL1bRadiometricPayload(entry));
    } else {
      zip.file(relPath, renderCalibratedSatelliteSvg(entry));
      if (format === "GEOTIFF_L1B") {
        const tfwPath = relPath.replace(/\.geo-demo\.svg$/, ".tfw");
        zip.file(tfwPath, generateWorldFileTfw(event));
      }
    }

    csvRows.push(
      [
        frame.id,
        frame.frameUid,
        event.code,
        `"${event.nameZh}"`,
        channel.satellite,
        channel.sensor,
        channel.bandCode,
        `"${channel.nameZh}"`,
        `"${channel.wavelength}"`,
        channel.resolutionKm,
        obsIso,
        frame.centerLat,
        frame.centerLon,
        frame.typhoonWindMs,
        frame.typhoonPressureHpa,
        frame.minTbbK,
        `"${relPath}"`,
      ].join(",")
    );

    stacItems.push({
      stac_version: "1.0.0",
      type: "Feature",
      id: frame.frameUid,
      bbox: [event.bboxWest, event.bboxSouth, event.bboxEast, event.bboxNorth],
      properties: {
        datetime: obsIso,
        platform: channel.satellite,
        instruments: [channel.sensor],
        "eo:bands": [
          {
            name: channel.bandCode,
            common_name: channel.category,
            center_wavelength: channel.wavelength,
            gsd: channel.resolutionKm * 1000,
          },
        ],
        "sat:min_tbb_kelvin": frame.minTbbK,
        "tc:code": event.code,
        "tc:vmax_ms": frame.typhoonWindMs,
        "tc:pmin_hpa": frame.typhoonPressureHpa,
      },
      assets: {
        data: {
          href: `./${relPath}`,
          type:
            format === "NETCDF4_RAW" ? "application/json" : "image/svg+xml",
          roles: ["data", "visual"],
        },
      },
    });

    aria2Lines.push(`${origin}/api/operations/satellite/imagery/${frame.id}?format=${format}`);
    aria2Lines.push(`  out=${relPath}`);
  }

  if (format === "GEOTIFF_L1B") {
    zip.file(
      "WGS84_EPSG4326.prj",
      'GEOGCS["GCS_WGS_1984",DATUM["D_WGS_1984",SPHEROID["WGS_1984",6378137.0,298.257223563]],PRIMEM["Greenwich",0.0],UNIT["Degree",0.0174532925199433]]'
    );
  }

  // UTF-8 BOM for clean spreadsheet import
  zip.file("manifest.csv", "\uFEFF" + csvRows.join("\n"));
  zip.file(
    "STAC_collection.json",
    JSON.stringify(
      {
        stac_version: "1.0.0",
        type: "FeatureCollection",
        title: "AetherSat Multi-Channel Satellite & Typhoon Imagery Archive",
        generated_at: new Date().toISOString(),
        total_frames: items.length,
        data_format: format,
        naming_template: namingTemplate,
        features: stacItems,
      },
      null,
      2
    )
  );
  zip.file("aria2_mirror_urls.txt", aria2Lines.join("\n"));
  zip.file(
    "README_AETHERSAT.txt",
    [
      "========================================================================",
      "  寰宇星云 AetherSat — 静止气象卫星与台风多通道遥感批量归档数据包",
      "========================================================================",
      `打包时间 (UTC): ${new Date().toISOString()}`,
      `总计帧数      : ${items.length} 帧`,
      `数据产品等级  : ${format}`,
      `目录组织规则  : ${namingTemplate}`,
      "",
      "文件清单说明:",
      "  1. manifest.csv          - 全量帧定标参数与台风中心强度元数据索引表 (支持Excel/Pandas直接读取)",
      "  2. STAC_collection.json  - 符合 OGC STAC 1.0.0 规范的时空资产目录文件",
      "  3. aria2_mirror_urls.txt - 支持 aria2c 16线程断点续传的直连镜像地址列表",
      "  4. *.svg / *.nc.json     - 对应波段通道科学色标定量渲染云图或 L1B 亮温格点产品",
      "========================================================================",
    ].join("\n")
  );

  return zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 5 },
  });
}

async function fetchEnrichedFrames(frameIds: number[]): Promise<EnrichedFrame[]> {
  if (frameIds.length === 0) return [];
  return db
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
}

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
        { error: "请至少选择1帧卫星云图后再执行批量打包下载" },
        { status: 400 }
      );
    }

    const format: DataFormatCode = body.format || "PNG_QUANT";
    const namingTemplate: NamingTemplateCode =
      body.namingTemplate || "BY_CHANNEL_DIR";
    const recordJob = Boolean(body.recordJob);
    const customTitle =
      typeof body.jobTitle === "string" && body.jobTitle.trim()
        ? body.jobTitle.trim()
        : null;

    const items = await fetchEnrichedFrames(frameIds);
    if (items.length === 0) {
      return NextResponse.json(
        { error: "未找到匹配的卫星云图观测帧" },
        { status: 404 }
      );
    }

    const origin = req.nextUrl.origin;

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

      const jobCode = `DL-${Date.now().toString().slice(-6)}-${items.length}F`;
      await db.insert(batchDownloadJobs).values({
        jobCode,
        title:
          customTitle ??
          `${uniqueEvents.join("+")} · ${uniqueChannels.length}通道 × ${items.length}帧 ZIP直连归档`,
        eventCode: uniqueEvents[0] ?? "MULTI",
        satelliteFilter: uniqueSats.join(" / "),
        channelsJson: uniqueChannels,
        frameIdsJson: items.map((i) => i.frame.id),
        frameCount: items.length,
        dataFormat: format,
        deliveryMode: "ZIP_STREAM",
        namingTemplate,
        totalEstimatedMb: Number((totalKb / 1024).toFixed(1)),
        status: "COMPLETED",
      });
    }

    const zipBytes = await buildZipBuffer({
      items,
      format,
      namingTemplate,
      origin,
    });

    const filename = `AetherSat_${items[0].event.code}_${items.length}Frames_${format}.zip`;

    return new NextResponse(Buffer.from(zipBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Length": String(zipBytes.byteLength),
      },
    });
  } catch (error) {
    console.error("[POST /api/operations/satellite/download/zip] Error:", error);
    return NextResponse.json(
      { error: "生成批量 ZIP 归档包失败" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  try {
    await ensureSeeded();
    const jobId = Number(req.nextUrl.searchParams.get("jobId"));
    if (Number.isNaN(jobId) || jobId <= 0) {
      return NextResponse.json({ error: "Invalid jobId" }, { status: 400 });
    }

    const jobs = await db
      .select()
      .from(batchDownloadJobs)
      .where(eq(batchDownloadJobs.id, jobId))
      .limit(1);

    if (jobs.length === 0) {
      return NextResponse.json({ error: "Job not found" }, { status: 404 });
    }

    const job = jobs[0];
    const items = await fetchEnrichedFrames(job.frameIdsJson || []);
    if (items.length === 0) {
      return NextResponse.json({ error: "Job has no frames" }, { status: 404 });
    }

    const zipBytes = await buildZipBuffer({
      items,
      format: (job.dataFormat as DataFormatCode) || "PNG_QUANT",
      namingTemplate:
        (job.namingTemplate as NamingTemplateCode) || "BY_CHANNEL_DIR",
      origin: req.nextUrl.origin,
    });

    return new NextResponse(Buffer.from(zipBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${job.jobCode}_${items.length}Frames.zip"`,
      },
    });
  } catch (error) {
    console.error("[GET /api/operations/satellite/download/zip] Error:", error);
    return NextResponse.json(
      { error: "Failed to stream job ZIP" },
      { status: 500 }
    );
  }
}
