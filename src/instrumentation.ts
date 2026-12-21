export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs' && process.env.NEXT_PHASE !== 'phase-production-build' &&
      process.env.MICAPS_LIVE_REFRESH !== '0' && process.env.DATABASE_URL) {
    const { startWeatherRefresh } = await import('./lib/weatherRefreshServer');
    startWeatherRefresh();
  }
}
