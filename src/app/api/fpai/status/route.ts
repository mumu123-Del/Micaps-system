const HEALTH = 'http://127.0.0.1:8080/api/health';

export async function GET() {
  const headers = { 'Cache-Control': 'no-store' };
  try {
    const response = await fetch(HEALTH, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(6500) });
    if (!response.ok) throw new Error('FPAI health request failed');
    const data: { reachable?: unknown; models_loaded?: unknown } = await response.json();
    if (typeof data.reachable !== 'boolean') throw new Error('Invalid FPAI health payload');
    return Response.json({ platform: 'online', inference: data.reachable ? 'online' : 'offline', loadedModels: data.reachable && Array.isArray(data.models_loaded) ? data.models_loaded.length : null }, { headers });
  } catch {
    return Response.json({ platform: 'unavailable', inference: 'unknown', loadedModels: null }, { headers, status: 503 });
  }
}
