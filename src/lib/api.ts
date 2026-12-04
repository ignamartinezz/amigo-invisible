import 'server-only';

import { NextResponse } from 'next/server';

/** Todos los Route Handlers de /api/* responden sin caché. */
export const NO_STORE = 'no-store, no-cache, must-revalidate';

const DEFAULT_MESSAGES: Record<string, string> = {
  unauthorized: 'Necesitás entrar como organizador para hacer eso.',
  csrf: 'Pedido rechazado por política de origen (CSRF).',
  invalid_secret: 'Esa clave no es. Probá de nuevo.',
  rate_limited: 'Demasiados intentos. Esperá un rato y volvé a probar.',
  not_found: 'No encontramos lo que buscás.',
  bad_request: 'Algún dato quedó raro. Revisá y probá de nuevo.',
  server_error: 'Algo se rompió de nuestro lado. Probá de nuevo en un momento.',
};

export function ok(data: unknown, status = 200): NextResponse {
  const response = NextResponse.json(data, { status });
  response.headers.set('Cache-Control', NO_STORE);
  return response;
}

export function fail(status: number, code: string, message?: string, extraHeaders?: Record<string, string>): NextResponse {
  const response = NextResponse.json(
    { error: code, message: message ?? DEFAULT_MESSAGES[code] ?? DEFAULT_MESSAGES.server_error },
    { status },
  );
  response.headers.set('Cache-Control', NO_STORE);
  if (extraHeaders) {
    for (const [key, value] of Object.entries(extraHeaders)) {
      response.headers.set(key, value);
    }
  }
  return response;
}

/** Lee el body JSON con tope de tamaño; null si no es JSON válido. */
export async function readJsonBody(request: Request): Promise<unknown | null> {
  try {
    const text = await request.text();
    if (!text || text.length > 128_000) return null;
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

/** IP del cliente detrás del proxy (Vercel pone x-forwarded-for). */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    const first = forwarded.split(',')[0]?.trim();
    if (first) return first;
  }
  return request.headers.get('x-real-ip')?.trim() ?? 'unknown';
}

export function logServerError(scope: string, error: unknown): void {
  let message: string;
  if (error instanceof Error) {
    message = error.message;
  } else {
    try {
      message = JSON.stringify(error);
    } catch {
      message = String(error);
    }
  }
  console.error(`[amigo-invisible] ${scope}: ${message}`);
}
