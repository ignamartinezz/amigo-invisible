import { createAdminSession, isAdminAuthenticated, clearAdminSession, isSameOrigin, verifyAdminSecret } from '@/lib/admin-auth';
import { clientIp, fail, logServerError, ok, readJsonBody } from '@/lib/api';
import { clearKey, isLocked, registerFailure } from '@/lib/rate-limit';
import { secretSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000;

/** Demora artificial mínima en intentos fallidos (anti timing/oracle). */
const artificialDelay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function POST(request: Request) {
  const ip = clientIp(request);
  const key = `admin-login:${ip}`;

  // Anti fuerza bruta: máx. 10 intentos cada 15 minutos por IP.
  const lock = isLocked(key, MAX_ATTEMPTS);
  if (lock.locked) {
    const minutes = Math.max(1, Math.ceil(lock.retryAfterSec / 60));
    return fail(429, 'rate_limited', `Demasiados intentos. Esperá ${minutes} minuto(s) y probá de nuevo.`, {
      'Retry-After': String(lock.retryAfterSec),
    });
  }

  // Chequeo CSRF (si el navegador manda Origin, tiene que ser el nuestro).
  if (!isSameOrigin(request)) return fail(403, 'csrf');

  try {
    const body = await readJsonBody(request);
    const parsed = secretSchema.safeParse(body);
    if (!parsed.success) {
      registerFailure(key, WINDOW_MS);
      await artificialDelay(400);
      return fail(400, 'bad_request', 'Ingresá la clave del organizador.');
    }

    if (!verifyAdminSecret(parsed.data.secret)) {
      registerFailure(key, WINDOW_MS);
      await artificialDelay(400);
      return fail(401, 'invalid_secret');
    }

    clearKey(key);
    await createAdminSession();
    return ok({ authenticated: true });
  } catch (error) {
    logServerError('POST /api/admin/auth', error);
    const isEnvMissing = error instanceof Error && error.message.includes('Variables de entorno');
    if (isEnvMissing) {
      return fail(
        503,
        'server_config',
        'El servidor todavía no está configurado (faltan variables de entorno). Mirá el README.',
      );
    }
    return fail(500, 'server_error');
  }
}

export async function DELETE(request: Request) {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');
  if (!isSameOrigin(request)) return fail(403, 'csrf');

  await clearAdminSession();
  return ok({ authenticated: false });
}
