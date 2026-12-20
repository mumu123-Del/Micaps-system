import type { NextRequest } from 'next/server';

// These migrated modules are local operational tools, not DMZ public APIs.
export function operationGuard(request: NextRequest): Response | null {
  const headers = { 'Cache-Control': 'no-store' };
  if (process.env.MICAPS_WEB_PUBLIC === '1') {
    return Response.json({ error: '此业务接口不在公网只读资料白名单内。' }, { status: 403, headers });
  }
  if (!['GET', 'HEAD'].includes(request.method)) {
    const origin = request.headers.get('origin');
    const expected = process.env.MICAPS_WEB_MODE === '1' ? (process.env.MICAPS_WEB_ORIGIN || request.nextUrl.origin) : request.nextUrl.origin;
    let localOrigin = false;
    if (process.env.MICAPS_WEB_MODE !== '1' && origin) {
      try {
        const source = new URL(origin);
        // Next may normalize the internal URL hostname; compare the browser Origin to Host,
        // not to forwarded headers. The local listener already enforces loopback Host.
        localOrigin = source.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(source.hostname) && source.host === request.headers.get('host');
      } catch { localOrigin = false; }
    }
    if (origin !== expected && !localOrigin) return Response.json({ error: '请求来源不匹配。' }, { status: 403, headers });
    const length = Number(request.headers.get('content-length'));
    if (Number.isFinite(length) && length > 128 * 1024) return Response.json({ error: '请求体过大。' }, { status: 413, headers });
  }
  return null;
}
