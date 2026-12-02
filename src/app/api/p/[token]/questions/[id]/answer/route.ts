import { fail, logServerError, ok, readJsonBody } from '@/lib/api';
import { findParticipantByToken } from '@/lib/participant-queries';
import { countEvent } from '@/lib/rate-limit';
import { getSupabaseAdmin } from '@/lib/supabase';
import { answerSchema, tokenSchema, uuidSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string; id: string }> },
) {
  const { token, id } = await params;
  if (!tokenSchema.safeParse(token).success || !uuidSchema.safeParse(id).success) {
    return fail(404, 'not_found', 'Este link no parece válido.');
  }

  const rate = countEvent(`answer:${token}`, 30, 10 * 60 * 1000);
  if (!rate.allowed) {
    return fail(429, 'rate_limited', 'Demasiadas respuestas seguidas. Esperá un rato.', {
      'Retry-After': String(rate.retryAfterSec),
    });
  }

  const parsed = answerSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return fail(400, 'bad_request', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  try {
    const supabase = getSupabaseAdmin();

    const participant = await findParticipantByToken(token);
    if (!participant) return fail(404, 'not_found', 'Este link no parece válido.');

    const { data: rawQuestion } = await supabase
      .from('questions')
      .select('id, recipient_id')
      .eq('id', id)
      .maybeSingle();
    const question = rawQuestion as { id: string; recipient_id: string } | null;

    // 404 genérico: no confirmamos la existencia de preguntas ajenas.
    if (!question || question.recipient_id !== participant.id) {
      return fail(404, 'not_found', 'Esa pregunta no está disponible.');
    }

    const { error } = await supabase
      .from('questions')
      .update({ answer_text: parsed.data.answer_text, answered_at: new Date().toISOString() })
      .eq('id', question.id);
    if (error) {
      logServerError('POST /api/p/[token]/questions/[id]/answer', error);
      return fail(500, 'server_error');
    }

    return ok({ answered: true });
  } catch (error) {
    logServerError('POST /api/p/[token]/questions/[id]/answer', error);
    return fail(500, 'server_error');
  }
}
