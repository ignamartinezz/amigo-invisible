import { clientIp, fail, logServerError, ok, readJsonBody } from '@/lib/api';
import { findParticipantByToken, getEventForParticipant } from '@/lib/participant-queries';
import { countEvent } from '@/lib/rate-limit';
import { createEventStatus, listEventStatuses } from '@/lib/statuses-queries';
import { statusCreateSchema, tokenSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const MAX_STATUSES_PER_WINDOW = 5;
const STATUS_WINDOW_MS = 10 * 60 * 1000;
const MAX_LISTED = 50;

function tableMissing() {
  return fail(
    503,
    'table_missing',
    'Falta crear la tabla event_statuses: corré el bloque nuevo de supabase/schema.sql en el editor SQL de Supabase.',
  );
}

/**
 * Muro de estados anónimos del evento. Disponible antes y después del
 * sorteo: los estados son públicos y anónimos, no revelan nada del sorteo.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!tokenSchema.safeParse(token).success) {
    return fail(404, 'not_found', 'Este link no parece válido.');
  }

  try {
    const participant = await findParticipantByToken(token);
    if (!participant) return fail(404, 'not_found', 'Este link no parece válido.');

    const result = await listEventStatuses(participant.event_id, MAX_LISTED);
    if (!result.ok) {
      if (result.code === 'table_missing') return tableMissing();
      return fail(500, 'server_error');
    }
    return ok({ statuses: result.data });
  } catch (error) {
    logServerError('GET /api/p/[token]/statuses', error);
    return fail(500, 'server_error');
  }
}

/**
 * Publica un estado anónimo. Se valida el token para obtener el event_id
 * y nada más: el id del participante NUNCA llega a la tabla ni al log.
 */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!tokenSchema.safeParse(token).success) {
    return fail(404, 'not_found', 'Este link no parece válido.');
  }

  // Rate limit por token+IP: máx. 5 estados cada 10 minutos.
  const rate = countEvent(`status:${token}:${clientIp(request)}`, MAX_STATUSES_PER_WINDOW, STATUS_WINDOW_MS);
  if (!rate.allowed) {
    return fail(429, 'rate_limited', 'Demasiados estados seguidos. Esperá un rato.', {
      'Retry-After': String(rate.retryAfterSec),
    });
  }

  const parsed = statusCreateSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return fail(400, 'bad_request', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  try {
    const participant = await findParticipantByToken(token);
    if (!participant) return fail(404, 'not_found', 'Este link no parece válido.');

    const event = await getEventForParticipant(participant.event_id);
    if (!event) return fail(404, 'not_found', 'Este link no parece válido.');

    // Anonimato por construcción: solo { event_id, content, mood }.
    const result = await createEventStatus(event.id, parsed.data.content, parsed.data.mood);
    if (!result.ok) {
      if (result.code === 'table_missing') return tableMissing();
      return fail(500, 'server_error');
    }
    return ok(result.data, 201);
  } catch (error) {
    logServerError('POST /api/p/[token]/statuses', error);
    return fail(500, 'server_error');
  }
}
