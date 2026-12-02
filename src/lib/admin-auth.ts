import 'server-only';

import crypto from 'node:crypto';
import { cookies } from 'next/headers';

import { getServerEnv } from './env.ts';

export const ADMIN_SESSION_COOKIE = 'admin_session';
export const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 horas

function sessionKey(): Buffer {
  const { ADMIN_SECRET } = getServerEnv();
  return crypto.createHash('sha256').update(`admin-session:${ADMIN_SECRET}`).digest();
}

/**
 * Compara el secret contra ADMIN_SECRET sin filtrar ni el largo:
 * ambos se hashean con SHA-256 antes del timingSafeEqual.
 */
export function verifyAdminSecret(secret: string): boolean {
  const { ADMIN_SECRET } = getServerEnv();
  const provided = crypto.createHash('sha256').update(secret, 'utf8').digest();
  const expected = crypto.createHash('sha256').update(ADMIN_SECRET, 'utf8').digest();
  return provided.length === expected.length && crypto.timingSafeEqual(provided, expected);
}

function signExpiry(exp: number): string {
  return crypto.createHmac('sha256', sessionKey()).update(String(exp)).digest('hex');
}

export async function createAdminSession(): Promise<void> {
  const exp = Date.now() + SESSION_TTL_MS;
  const value = `${exp}.${signExpiry(exp)}`;
  const store = await cookies();
  store.set(ADMIN_SESSION_COOKIE, value, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_MS / 1000,
  });
}

export async function clearAdminSession(): Promise<void> {
  const store = await cookies();
  store.set(ADMIN_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}

const SESSION_RE = /^(\d+)\.([0-9a-f]{64})$/;

export async function isAdminAuthenticated(): Promise<boolean> {
  const store = await cookies();
  const raw = store.get(ADMIN_SESSION_COOKIE)?.value;
  if (!raw) return false;

  const match = SESSION_RE.exec(raw);
  if (!match) return false;

  const exp = Number(match[1]);
  if (!Number.isSafeInteger(exp) || exp <= Date.now()) return false;

  const expected = signExpiry(exp);
  const provided = Buffer.from(match[2], 'utf8');
  const reference = Buffer.from(expected, 'utf8');
  return provided.length === reference.length && crypto.timingSafeEqual(provided, reference);
}

/**
 * Protección CSRF: en métodos mutantes, si el navegador manda Origin, tiene
 * que coincidir con el host de la request o con NEXT_PUBLIC_APP_URL.
 * Si no viene Origin (mismo origen via curl, apps nativas) se permite.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return true;

  const host = request.headers.get('host');
  const appUrl = process.env.NEXT_PUBLIC_APP_URL;
  try {
    const originUrl = new URL(origin);
    if (host && originUrl.host === host) return true;
    if (appUrl) {
      const configured = new URL(appUrl);
      if (configured.origin === originUrl.origin) return true;
    }
  } catch {
    return false;
  }
  return false;
}
