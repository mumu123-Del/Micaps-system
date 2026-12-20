import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';
import { webAccounts } from '@/db/schema';
import { encryptProfile, endSession, newSession, passwordHash, sessionCookie, sessionSeconds, usernameKey, verifyPassword } from '@/lib/webAccounts';

const username = z.string().trim().regex(/^[A-Za-z0-9_.-]{3,40}$/);
const login = z.object({ username, password: z.string().min(1).max(128) });
const register = login.extend({
  password: z.string().min(12).max(128),
  displayName: z.string().trim().max(80).default(''),
  organization: z.string().trim().max(160).default(''),
  address: z.string().trim().max(250).default(''),
});

const limitMs = 60_000;
let count = 0;
let started = Date.now();
let inFlight = 0;
function reply(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: NextRequest) {
  if (process.env.MICAPS_WEB_MODE !== '1') return reply('账号功能只在 HTTPS 网页端可用。', 404);
  if (request.headers.get('origin') !== process.env.MICAPS_WEB_ORIGIN) return reply('请求来源不匹配。', 403);
  const action = request.nextUrl.searchParams.get('action');
  if (action === 'logout') {
    try {
      await endSession(request.cookies.get(sessionCookie)?.value);
      const res = new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
      res.cookies.set(sessionCookie, '', { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: 0 });
      return res;
    } catch { return reply('退出失败，请重试。', 503); }
  }
  if (action !== 'register' && action !== 'login') return reply('未知操作。', 400);
  if (Date.now() - started >= limitMs) { count = 0; started = Date.now(); }
  if (++count > 25) return reply('尝试次数过多，请稍后重试。', 429);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json') return reply('请求格式错误。', 415);
  if (inFlight >= 2) return reply('账号服务繁忙，请重试。', 429);
  inFlight++;
  try {
    const reader = request.body?.getReader();
    if (!reader) return reply('请求格式错误。', 400);
    const chunks: Uint8Array[] = [];
    let length = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 4096) { await reader.cancel(); return reply('提交内容过长。', 413); }
      chunks.push(value);
    }
    let data: unknown;
    try { data = JSON.parse(Buffer.concat(chunks).toString('utf8')); }
    catch { return reply('无效提交。', 400); }
    if (action === 'register') {
      const parsed = register.safeParse(data);
      if (!parsed.success) return reply('请检查账号格式、密码长度或选填项长度。', 400);
      const { password, ...profile } = parsed.data;
      const id = randomUUID();
      const [created] = await db.insert(webAccounts).values({ id, usernameKey: usernameKey(profile.username), passwordHash: await passwordHash(password), profileCipher: encryptProfile(id, profile) }).onConflictDoNothing().returning({ id: webAccounts.id });
      if (!created) return reply('无法注册该账号，请尝试其他账号。', 409);
      return NextResponse.json({ ok: true }, { status: 201, headers: { 'Cache-Control': 'no-store' } });
    }
    const parsed = login.safeParse(data);
    if (!parsed.success) return reply('账号或密码有误。', 401);
    const [account] = await db.select({ id: webAccounts.id, passwordHash: webAccounts.passwordHash, role: webAccounts.role }).from(webAccounts).where(eq(webAccounts.usernameKey, usernameKey(parsed.data.username))).limit(1);
    if (!await verifyPassword(parsed.data.password, account?.passwordHash) || (process.env.MICAPS_WEB_PUBLIC === '1' && account.role !== 'viewer')) return reply('账号或密码有误。', 401);
    await endSession(request.cookies.get(sessionCookie)?.value);
    const token = await newSession(account.id);
    const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    res.cookies.set(sessionCookie, token, { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: sessionSeconds });
    return res;
  } catch {
    return reply('账号服务暂不可用，请稍后重试。', 503);
  } finally { inFlight--; }
}
