import { sql } from 'drizzle-orm';
import { db } from './index';
import { forecastBulletins, stations, synopticAnalyses, weatherWarnings } from './schema';
import {
  buildSeedAnalyses,
  SEED_BULLETINS,
  SEED_STATIONS,
  SEED_WARNINGS,
} from './seedData';

let seededPromise: Promise<void> | null = null;

async function runSeed() {
  // Check station table count; seed idempotently using onConflictDoNothing for stations
  const [{ count: stCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(stations);

  if (stCount === 0) {
    await db.insert(stations).values(SEED_STATIONS).onConflictDoNothing();
  }

  const [{ count: anCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(synopticAnalyses);

  let firstAnalysisId: number | null = null;
  if (anCount === 0) {
    const inserted = await db
      .insert(synopticAnalyses)
      .values(buildSeedAnalyses())
      .returning({ id: synopticAnalyses.id });
    firstAnalysisId = inserted[0]?.id ?? null;
  }

  const [{ count: warnCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(weatherWarnings);

  if (warnCount === 0) {
    await db.insert(weatherWarnings).values(SEED_WARNINGS);
  }

  const [{ count: bulCount }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(forecastBulletins);

  if (bulCount === 0) {
    await db.insert(forecastBulletins).values(
      SEED_BULLETINS.map((b, i) => ({
        ...b,
        analysisId: i === 0 ? firstAnalysisId : null,
      }))
    );
  }
}

export async function ensureSeeded(): Promise<void> {
  if (!seededPromise) {
    seededPromise = runSeed().catch((err) => {
      seededPromise = null;
      throw err;
    });
  }
  await seededPromise;
}
