import { pool } from '@/db';
import { getLiveGrid, getLiveRadar, getLiveStations } from './liveWeatherServer';

const state = globalThis as typeof globalThis & { micapsRefreshStarted?: boolean };

async function refresh() {
  const client = await pool.connect();
  let discard = false;
  try {
    const lock = await client.query('SELECT pg_try_advisory_lock(40712851) AS acquired');
    if (!lock.rows[0].acquired) return;
    try {
      const results = await Promise.allSettled([
        getLiveStations('OBS'), getLiveGrid('OBS', 'surface'), getLiveRadar(),
      ]);
      const status = results.map(r => r.status === 'rejected' ? 'failed' : r.value.stale ? 'stale' : r.value.cached ? 'cached' : 'fresh');
      console.info('[live] stations/grid/radar:', status.join('/'));
    } finally {
      await client.query('SELECT pg_advisory_unlock(40712851)');
    }
  } catch (error) {
    discard = true;
    throw error;
  } finally {
    client.release(discard);
  }
}

export function startWeatherRefresh() {
  if (state.micapsRefreshStarted) return;
  state.micapsRefreshStarted = true;
  async function tick() {
    try { await refresh(); } catch { console.warn('[live] refresh unavailable; verify PostgreSQL and weather_cache'); }
    setTimeout(tick, 300000).unref();
  }
  setTimeout(tick, 1000).unref();
}
