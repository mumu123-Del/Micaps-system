import { db } from "@/modules/operations/satellite/db";
import {
  batchDownloadJobs,
  channelPresets,
  imageryFrames,
  spectralChannels,
  typhoonEvents,
} from "@/modules/operations/satellite/db/schema";
import { ensureSeeded } from "@/modules/operations/satellite/db/seed";
import { asc, desc, eq, sql } from "drizzle-orm";
import SatellitePlatformApp from "@/modules/operations/satellite/components/SatellitePlatformApp";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  await ensureSeeded();

  const [events, channels, presets, jobs, statsRows] = await Promise.all([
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
      .select()
      .from(batchDownloadJobs)
      .orderBy(desc(batchDownloadJobs.createdAt), desc(batchDownloadJobs.id)),
    db
      .select({
        totalFrames: sql<number>`count(*)::int`,
        totalGeotiffKb: sql<number>`coalesce(sum(${imageryFrames.sizeKbGeotiff}), 0)::bigint`,
        totalNetcdfKb: sql<number>`coalesce(sum(${imageryFrames.sizeKbNetcdf}), 0)::bigint`,
      })
      .from(imageryFrames),
  ]);

  const defaultEventCode = events[0]?.code ?? "TY2411";
  const initialFrames = await db
    .select()
    .from(imageryFrames)
    .where(eq(imageryFrames.eventCode, defaultEventCode))
    .orderBy(asc(imageryFrames.obsTime), asc(imageryFrames.channelKey));

  const stat = statsRows[0];

  return (
    <SatellitePlatformApp
      initialEvents={events}
      initialChannels={channels}
      initialPresets={presets}
      initialFrames={initialFrames}
      initialJobs={jobs}
      initialStats={{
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
      }}
    />
  );
}
