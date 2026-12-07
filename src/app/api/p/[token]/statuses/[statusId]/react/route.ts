import { clientIp, fail, logServerError, ok, readJsonBody } from '@/lib/api';
import { findParticipantByToken } from '@/lib/participant-queries';
import { countEvent } from '@/lib/rate-limit';
import { adjustStatusReaction } from '@/lib/statuses-queries';
import { statusReactSchema, tokenSchema, uuidSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const MAX_REACTIONS_PER_MINUTE = 40;
const REACTION_WINDOW_MS = 60 * 1000;

function tableMissing() {
  return fail(
    503,
    'table_missing',
    'Falta crear la RPC adjust_status_reaction: corré el bloque nuevo de supabase/schema.sql en el editor SQL de Supabase.',
  );
}

/**
 * Reacción tocable sobre un estado anónimo. La RPC ajusta el conteo de
 * forma atómica; no se registra quién reaccionó (ni acá ni en la base).
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string; statusId: string }> },
) {
  const { token, statusId } = await params;
  if (!tokenSchema.safeParse(token).success || !uuidSchema.safeParse(statusId).success) {
    return fail(404, 'not_found', 'Este link no parece válido.');
  }

  // Anti-abuso: máx. 40 toques por minuto por token+IP.
  const rate = countEvent(`react:${token}:${clientIp(request)}`, MAX_REACTIONS_PER_MINUTE, REACTION_WINDOW_MS);
  if (!rate.allowed) {
    return fail(429, 'rate_limited', 'Demasiados toques seguidos. Esperá un rato.', {
      'Retry-After': String(rate.retryAfterSec),
    });
  }

  const parsed = statusReactSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return fail(400, 'bad_request', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  try {
    const participant = await findParticipantByToken(token);
    if (!participant) return fail(404, 'not_found', 'Este link no parece válido.');

    const result = await adjustStatusReaction(
      statusId,
      participant.event_id,
      parsed.data.emoji,
      parsed.data.action === 'add' ? 1 : -1,
    );
    if (!result.ok) {
      if (result.code === 'table_missing') return tableMissing();
      return fail(500, 'server_error');
    }
    if (!result.data) return fail(404, 'not_found', 'Ese estado ya no existe.');
    return ok({ id: result.data.id, reactions: result.data.reactions });
  } catch (error) {
    logServerError('POST /api/p/[token]/statuses/[statusId]/react', error);
    return fail(500, 'server_error');
  }
}
