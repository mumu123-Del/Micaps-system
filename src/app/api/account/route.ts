import { adminMailbox, consumeCode, sendCode, verifyChallenge } from '@/lib/registration';
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/db';
import { webAccounts } from '@/db/schema';
import {
  encryptProfile,
  endSession,
  newSession,
  passwordHash,
  sessionCookie,
  sessionSeconds,
  usernameKey,
  verifyPassword,
} from '@/lib/webAccounts';

const username = z
  .string()
  .trim()
  .regex(/^[A-Za-z0-9_.-]{3,40}$/);
const login = z.object({ username, password: z.string().min(1).max(128) });
const register = login.extend({
  password: z.string().min(12).max(128),
  displayName: z.string().trim().max(80).default(''),
  organization: z.string().trim().max(160).default(''),
  address: z.string().trim().max(250).default(''),
});

const guard = z.object({ consent: z.literal('accepted'), challenge: z.string().min(1).max(2048) });
const adminFields = z.object({
  school: z.string().trim().min(1).max(160),
  address: z.string().trim().min(1).max(250),
  email: z.string().trim().email().max(254),
  code: z.string().regex(/^\d{8}$/),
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
      res.cookies.set(sessionCookie, '', {
        httpOnly: true,
        secure: true,
        sameSite: 'strict',
        path: '/',
        maxAge: 0,
      });
      return res;
    } catch {
      return reply('退出失败，请重试。', 503);
    }
  }
  if (!action || !['register', 'login', 'admin_register', 'admin_login', 'admin_code'].includes(action))
    return reply('未知操作。', 400);
  const admin = action.startsWith('admin_');
  if (admin && (process.env.MICAPS_WEB_PUBLIC === '1' || (action !== 'admin_login' && !adminMailbox())))
    return reply('管理员注册须在已配置的本机 HTTPS 服务进行。', 403);
  if (Date.now() - started >= limitMs) {
    count = 0;
    started = Date.now();
  }
  if (++count > 25) return reply('尝试次数过多，请稍后重试。', 429);
  if (request.headers.get('content-type')?.split(';')[0] !== 'application/json')
    return reply('请求格式错误。', 415);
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
      if (length > 4096) {
        await reader.cancel();
        return reply('提交内容过长。', 413);
      }
      chunks.push(value);
    }
    let data: unknown;
    try {
      data = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    } catch {
      return reply('无效提交。', 400);
    }
    const checked = guard.safeParse(data);
    if (!checked.success || !(await verifyChallenge(checked.data.challenge, action)))
      return reply('请确认条款并重新完成人机验证。', 403);
    if (action === 'admin_code') {
      const target = z.object({ username, email: adminFields.shape.email }).safeParse(data);
      if (!target.success || target.data.email.toLowerCase() !== adminMailbox())
        return reply('请使用指定验证邮箱。', 403);
      if (!(await sendCode(target.data.username))) return reply('请稍后再发送验证码。', 429);
      return NextResponse.json({ ok: true });
    }
    if (action === 'register' || action === 'admin_register') {
      const parsed = register.safeParse(data);
      if (!parsed.success) return reply('请检查账号格式、密码长度或选填项长度。', 400);
      const { password, ...profile } = parsed.data;
      if (admin) {
        const fields = adminFields.safeParse(data);
        if (
          !fields.success ||
          fields.data.email.toLowerCase() !== adminMailbox() ||
          !consumeCode(profile.username, fields.data.code)
        )
          return reply('请检查学校、工作地址、指定邮箱和验证码。', 403);
        Object.assign(profile, {
          school: fields.data.school,
          email: fields.data.email.toLowerCase(),
          address: fields.data.address,
        });
      } else profile.address = '';
      const id = randomUUID();
      // Public database grants exclude the role column. Viewer is the database default.
      const values = {
        id,
        usernameKey: usernameKey(profile.username),
        passwordHash: await passwordHash(password),
        profileCipher: encryptProfile(id, profile),
      };
      // Drizzle normally names every column, including role=DEFAULT. DMZ grants
      // permit only the four explicit viewer columns, not INSERT(role).
      const created = admin
        ? (
            await db
              .insert(webAccounts)
              .values({ ...values, role: 'admin' })
              .onConflictDoNothing()
              .returning({ id: webAccounts.id })
          )[0]
        : (
            await db.execute(sql`insert into public.web_accounts (id, username_key, password_hash, profile_cipher)
          values (${id}, ${values.usernameKey}, ${values.passwordHash}, ${values.profileCipher})
          on conflict do nothing returning id`)
          ).rows[0];
      if (!created) return reply('无法注册该账号，请尝试其他账号。', 409);
      return NextResponse.json(
        { ok: true, ...(admin ? { id } : {}) },
        { status: 201, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    const parsed = login.safeParse(data);
    if (!parsed.success) return reply('账号或密码有误。', 401);
    const [account] = await db
      .select({ id: webAccounts.id, passwordHash: webAccounts.passwordHash, role: webAccounts.role })
      .from(webAccounts)
      .where(eq(webAccounts.usernameKey, usernameKey(parsed.data.username)))
      .limit(1);
    if (
      !(await verifyPassword(parsed.data.password, account?.passwordHash)) ||
      account?.role !== (admin ? 'admin' : 'viewer')
    )
      return reply('账号或密码有误。', 401);
    await endSession(request.cookies.get(sessionCookie)?.value);
    const token = await newSession(account.id);
    const res = NextResponse.json({ ok: true }, { headers: { 'Cache-Control': 'no-store' } });
    res.cookies.set(sessionCookie, token, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
      maxAge: sessionSeconds,
    });
    return res;
  } catch {
    return reply('账号服务暂不可用，请稍后重试。', 503);
  } finally {
    inFlight--;
  }
}
