/**
 * Helper de fetch para componentes cliente. Cliente-safe (sin imports del
 * servidor). Nunca expone el body crudo: devuelve data tipada + errorMessage.
 */

export interface ApiCallResult<T> {
  status: number;
  ok: boolean;
  data: T | null;
  errorMessage: string | null;
}

export async function apiCall<T = unknown>(url: string, init?: RequestInit): Promise<ApiCallResult<T>> {
  try {
    const response = await fetch(url, init);
    let body: unknown = null;
    try {
      body = await response.json();
    } catch {
      body = null;
    }
    let errorMessage: string | null = null;
    if (body && typeof body === 'object' && 'message' in body) {
      const message = (body as { message?: unknown }).message;
      if (typeof message === 'string') errorMessage = message;
    }
    return {
      status: response.status,
      ok: response.ok,
      data: response.ok && body !== null ? (body as T) : null,
      errorMessage: response.ok ? null : errorMessage,
    };
  } catch {
    return {
      status: 0,
      ok: false,
      data: null,
      errorMessage: 'No pudimos conectar. Revisá tu internet y probá de nuevo.',
    };
  }
}
