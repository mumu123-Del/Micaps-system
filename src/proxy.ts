import { adminEnabled } from '@/lib/adminEnabled';
import { NextRequest, NextResponse } from 'next/server';
import { sessionAccount, sessionCookie } from '@/lib/webAccounts';

const publicPaths = new Set(['/account','/account/register','/legal','/api/account','/favicon.ico','/robots.txt']);
const sharedApi = new Set(['/api/live/grid', '/api/live/field', '/api/live/stations', '/api/live/sounding', '/api/live/observations', '/api/live/ensemble', '/api/live/cross-section', '/api/live/radar', '/api/live/cloud', '/api/live/cloud-base', '/api/live/nexrad', '/api/idv/source', '/api/idv/volume', '/api/idv/catalog']);

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const adminPage = path === '/account/admin' || path === '/account/admin-register';
  if (adminPage && !adminEnabled()) return new NextResponse(null, { status: 404 });
  if (process.env.MICAPS_WEB_MODE !== '1') return NextResponse.next();
  const origin = process.env.MICAPS_WEB_ORIGIN;
  const method = request.method;
  const read = method === 'GET' || method === 'HEAD';
  const error = (status: number, message: string) => NextResponse.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
  if (!read && request.headers.get('origin') !== origin) return error(403, '请求来源不匹配。');
  const next = () => {
    const response = NextResponse.next();
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  };
  const publicMode = process.env.MICAPS_WEB_PUBLIC === '1';
  if (adminPage) return next();
  if (publicPaths.has(path)) return next();
  let account;
  try { account = await sessionAccount(request.cookies.get(sessionCookie)?.value); }
  catch { return error(503, '会话服务暂不可用。'); }
  if (!account) {
    if (path.startsWith('/api/')) return error(401, '请先登录。');
    const login = new URL('/account', origin);
    return NextResponse.redirect(login);
  }
  if (account.role !== 'viewer' && account.role !== 'admin') return error(403,'账号未授权。');
  if (account.role === 'admin' && !adminEnabled()) return error(403, '管理员服务未启用。');
  const force = request.nextUrl.searchParams.get('force');
  if ((publicMode||account.role==='viewer') && sharedApi.has(path) && (force === '1' || force === 'true')) {
    return error(403, '查看入口不允许绕过气象数据缓存。');
  }
  // The public listener is for weather viewing. Keep privileged operations local.
  if (path.startsWith('/api/') && !(read && sharedApi.has(path))) {
    if (publicMode || account.role !== 'admin') return error(403, '此业务接口仅限本机授权使用。');
  }
  return next();
}

export const config = {
  matcher: ['/((?!_next/static/|_next/image).*)'],
};
