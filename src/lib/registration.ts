import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import { adminEnabled } from './adminEnabled';
import { createTransport } from 'nodemailer';

// Pin only the requested mailbox. Supply the actual address outside the repository.
const mailboxDigest = 'a48f2385629325b3e144cef74ecc33a3d31e727ce312bed06e2a46437ec32ab0';
const digest = (value: string) => createHash('sha256').update(value).digest();
export function adminMailbox() {
  const address = process.env.MICAPS_ADMIN_EMAIL?.trim().toLowerCase();
  if (!adminEnabled() || !address || digest(address).toString('hex') !== mailboxDigest)
    return;
  return address;
}
export async function verifyChallenge(token: string, action: string) {
  const secret = process.env.MICAPS_TURNSTILE_SECRET;
  if (!secret || !process.env.MICAPS_WEB_ORIGIN || !token || token.length > 2048) return false;
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret, response: token }),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return false;
  const result = await res.json();
  return (
    result.success === true &&
    result.action === action &&
    result.hostname === new URL(process.env.MICAPS_WEB_ORIGIN).hostname
  );
}
// A single HTTPS process serves the only administrator mailbox. Restart invalidates codes.
let challenge: { username: string; hash: Buffer; until: number; attempts: number } | undefined;
let nextSend = 0;
export async function sendCode(username: string) {
  const to = adminMailbox(),
    host = process.env.MICAPS_SMTP_HOST,
    user = process.env.MICAPS_SMTP_USER,
    pass = process.env.MICAPS_SMTP_PASSWORD;
  if (!to || !host || !user || !pass) throw Error('Mail not configured');
  if (Date.now() < nextSend) return false;
  nextSend = Date.now() + 60000;
  challenge = undefined;
  const code = String(randomInt(10000000, 100000000));
  const transport = createTransport({
    host,
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 6000,
    greetingTimeout: 6000,
    socketTimeout: 8000,
  });
  await transport.sendMail({
    from: user,
    to,
    subject: 'MICAPS 管理员注册确认',
    text: `账号 ${username} 的验证码：${code}。仅限管理员注册，5 分钟内有效。请勿转发。如非本人申请请忽略。`,
  });
  challenge = { username, hash: digest(code), until: Date.now() + 300000, attempts: 5 };
  return true;
}
export function consumeCode(username: string, code: string) {
  const current = challenge;
  if (!current || Date.now() >= current.until || current.username !== username || current.attempts <= 0)
    return false;
  current.attempts--;
  if (!timingSafeEqual(current.hash, digest(code))) return false;
  challenge = undefined;
  return true;
}
