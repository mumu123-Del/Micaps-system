export const runtime = 'nodejs';
const limit = 32 * 1024 * 1024;

export async function POST(request: Request) {
  const { MICAPS_WEB_PUBLIC, MICAPS_WEB_MODE, MICAPS_WEB_ORIGIN, MICAPS_METEO_TOKEN } = process.env;
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (MICAPS_WEB_PUBLIC === '1' || !origin || !host ||
      ![`http://${host}`, `https://${host}`].includes(origin) ||
      (MICAPS_WEB_MODE === '1' ? origin !== MICAPS_WEB_ORIGIN : !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host))) {
    return new Response(null, { status: 403 });
  }
  if (!MICAPS_METEO_TOKEN || MICAPS_METEO_TOKEN.length < 32) return new Response(null, { status: 503 });
  const params = new URL(request.url).searchParams;
  const kind = params.get('kind') || '';
  if (!['convert', 'cmp', 'radar', 'volume', 'awx', 'himawari'].includes(kind)) return new Response(null, { status: 400 });
  const size = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(size) || size <= 0 || size > limit || !request.body) return new Response(null, { status: 413 });
  const base = process.env.MICAPS_METEO_CONTAINER === '1' ? 'http://meteo:8765' : 'http://127.0.0.1:8765';
  try {
    const init: RequestInit & { duplex: 'half' } = {
      method: 'POST', body: request.body, duplex: 'half', redirect: 'error', cache: 'no-store',
      headers: { Authorization: `Bearer ${MICAPS_METEO_TOKEN}`, 'Content-Type': 'application/octet-stream' },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(200000)]),
    };
    const response = await fetch(`${base}/v1/${kind}?${params}`, init);
    if (!response.ok) return new Response(null, { status: response.status });
    return new Response(response.body, { headers: {
      'Content-Type': 'application/x-netcdf', 'Cache-Control': 'no-store',
      'Content-Disposition': 'attachment; filename="result.nc"',
    } });
  } catch {
    return new Response(null, { status: 503 });
  }
}
