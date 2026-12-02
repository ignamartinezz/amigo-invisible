import { fail, logServerError, ok } from '@/lib/api';
import {
  buildParticipantPayload,
  findParticipantByToken,
  getEventForParticipant,
} from '@/lib/participant-queries';
import { tokenSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Estado completo del participante. NUNCA muta: has_revealed se marca
 * únicamente vía POST /api/p/[token]/reveal (protección anti bots de
 * preview de WhatsApp y anti GET-driven oracle).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!tokenSchema.safeParse(token).success) {
    return fail(404, 'not_found', 'Este link no parece válido.');
  }

  try {
    const participant = await findParticipantByToken(token);
    if (!participant) return fail(404, 'not_found', 'Este link no parece válido.');

    const event = await getEventForParticipant(participant.event_id);
    if (!event) return fail(404, 'not_found', 'Este link no parece válido.');

    const payload = await buildParticipantPayload(participant, event);
    return ok(payload);
  } catch (error) {
    logServerError('GET /api/p/[token]', error);
    return fail(500, 'server_error');
  }
}
