import { fail, logServerError, ok, readJsonBody } from '@/lib/api';
import {
  findParticipantByToken,
  getEventForParticipant,
  resolveTargetId,
} from '@/lib/participant-queries';
import { countEvent } from '@/lib/rate-limit';
import { getSupabaseAdmin } from '@/lib/supabase';
import { questionSchema, tokenSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const MAX_QUESTIONS_PER_RECIPIENT = 30;

/**
 * Pregunta anónima al destinatario: requiere sorteo hecho + reveal propio.
 * No guarda sender_id: el anonimato es estructural, no cosmético.
 */
export async function POST(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!tokenSchema.safeParse(token).success) {
    return fail(404, 'not_found', 'Este link no parece válido.');
  }

  const rate = countEvent(`question:${token}`, 10, 10 * 60 * 1000);
  if (!rate.allowed) {
    return fail(429, 'rate_limited', 'Demasiadas preguntas seguidas. Esperá un rato.', {
      'Retry-After': String(rate.retryAfterSec),
    });
  }

  const parsed = questionSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return fail(400, 'bad_request', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  try {
    const supabase = getSupabaseAdmin();

    const participant = await findParticipantByToken(token);
    if (!participant) return fail(404, 'not_found', 'Este link no parece válido.');

    const event = await getEventForParticipant(participant.event_id);
    if (!event) return fail(404, 'not_found', 'Este link no parece válido.');

    if (!event.is_drawn || !participant.has_revealed) {
      return fail(403, 'not_revealed', 'Destapá a tu Amigo Invisible antes de preguntar.');
    }

    const targetId = await resolveTargetId(participant);
    if (!targetId) {
      return fail(
        503,
        'assignment_unavailable',
        'Tu emparejamiento todavía se está cargando. Probá refrescar en un ratito.',
      );
    }

    const { count, error: countError } = await supabase
      .from('questions')
      .select('id', { count: 'exact', head: true })
      .eq('recipient_id', targetId);
    if (countError) {
      logServerError('POST /api/p/[token]/questions (count)', countError);
      return fail(500, 'server_error');
    }
    if ((count ?? 0) >= MAX_QUESTIONS_PER_RECIPIENT) {
      return fail(
        422,
        'question_limit',
        `Tu Amigo Invisible ya tiene ${MAX_QUESTIONS_PER_RECIPIENT} preguntas esperando. ¡Dale un respiro!`,
      );
    }

    const { error } = await supabase.from('questions').insert({
      event_id: participant.event_id,
      recipient_id: targetId,
      question_text: parsed.data.question_text,
    });
    if (error) {
      logServerError('POST /api/p/[token]/questions', error);
      return fail(500, 'server_error');
    }

    return ok({ sent: true }, 201);
  } catch (error) {
    logServerError('POST /api/p/[token]/questions', error);
    return fail(500, 'server_error');
  }
}
