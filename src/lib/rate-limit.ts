import 'server-only';

/**
 * Rate limiter en memoria (por instancia de servidor). Suficiente para el
 * anti-brute-force del login de admin y para frenar spam de preguntas.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

function pruneExpired(now: number): void {
  if (buckets.size < 5000) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/** Lee (sin incrementar) si la clave ya acumuló `max` fallos en su ventana. */
export function isLocked(key: string, max: number): { locked: boolean; retryAfterSec: number } {
  const now = Date.now();
  pruneExpired(now);
  const bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now || bucket.count < max) {
    return { locked: false, retryAfterSec: 0 };
  }
  return { locked: true, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
}

/** Registra un intento fallido (p. ej. clave de admin incorrecta). */
export function registerFailure(key: string, windowMs: number): void {
  const now = Date.now();
  pruneExpired(now);
  const existing = buckets.get(key);
  const bucket = existing && existing.resetAt > now ? existing : { count: 0, resetAt: now + windowMs };
  bucket.count += 1;
  buckets.set(key, bucket);
}

/** Conteo genérico de eventos (para preguntas/preguntas respondidas). */
export function countEvent(key: string, max: number, windowMs: number): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  pruneExpired(now);
  const existing = buckets.get(key);
  const bucket = existing && existing.resetAt > now ? existing : { count: 0, resetAt: now + windowMs };
  bucket.count += 1;
  buckets.set(key, bucket);
  if (bucket.count > max) {
    return { allowed: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

/** Limpia el historial de una clave (p. ej. tras un login exitoso). */
export function clearKey(key: string): void {
  buckets.delete(key);
}
