import { createCipheriv, createDecipheriv, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { and, eq, gt, lte } from 'drizzle-orm';
import { db } from '@/db';
import { webAccounts, webSessions } from '@/db/schema';

export const sessionCookie = '__Host-micaps_session';
export const sessionSeconds = 8 * 60 * 60;
function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N: 65536, r: 8, p: 2, maxmem: 96 * 1024 * 1024 }, (error, result) => error ? reject(error) : resolve(result));
  });
}
export type Profile = { username: string; displayName: string; organization: string; address: string; school?: string; email?: string };

function key(purpose: string) {
  const secret = process.env.MICAPS_ACCOUNT_KEY ?? '';
  if (!/^[a-f0-9]{64}$/i.test(secret)) throw new Error('Account encryption key missing');
  return createHmac('sha256', Buffer.from(secret, 'hex')).update(purpose).digest();
}

export function usernameKey(username: string) {
  return createHmac('sha256', key('account-lookup-v1')).update(username.toLowerCase()).digest('hex');
}

export async function passwordHash(password: string, salt = randomBytes(16).toString('hex')) {
  const hash = await derive(password, Buffer.from(salt, 'hex'));
  return `${salt}:${hash.toString('hex')}`;
}

export async function verifyPassword(password: string, digest?: string) {
  const computed = await passwordHash(password, digest?.split(':')[0] ?? 'a71ea9e8f0ee0e05a71ea9e8f0ee0e05');
  return !!digest && timingSafeEqual(Buffer.from(computed), Buffer.from(digest));
}

export function encryptProfile(id: string, profile: Profile) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key('account-profile-v1'), nonce);
  cipher.setAAD(Buffer.from(id));
  const data = Buffer.concat([cipher.update(JSON.stringify(profile), 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), data]).toString('base64');
}

export function decryptProfile(id: string, value: string): Profile {
  const bytes = Buffer.from(value, 'base64');
  const decipher = createDecipheriv('aes-256-gcm', key('account-profile-v1'), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(id));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8'));
}

function tokenHash(token: string) {
  return createHmac('sha256', key('account-session-v1')).update(token).digest('hex');
}

export async function newSession(accountId: string) {
  const token = randomBytes(32).toString('hex');
  await db.delete(webSessions).where(lte(webSessions.expiresAt, new Date()));
  await db.insert(webSessions).values({ accountId, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + sessionSeconds * 1000) });
  return token;
}

export async function endSession(token?: string) {
  if (token && /^[a-f0-9]{64}$/.test(token)) await db.delete(webSessions).where(eq(webSessions.tokenHash, tokenHash(token)));
}

export async function sessionAccount(token?: string) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return undefined;
  const [account] = await db.select({ id: webAccounts.id, role: webAccounts.role })
    .from(webSessions).innerJoin(webAccounts, eq(webSessions.accountId, webAccounts.id))
    .where(and(eq(webSessions.tokenHash, tokenHash(token)), gt(webSessions.expiresAt, new Date()))).limit(1);
  return account;
}
