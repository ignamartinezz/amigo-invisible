import { fail, logServerError, ok } from '@/lib/api';
import {
  buildTargetInfo,
  findParticipantByToken,
  getEventForParticipant,
} from '@/lib/participant-queries';
import { getSupabaseAdmin } from '@/lib/supabase';
import { tokenSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Único lugar del sistema donde se marca has_revealed = true.
 * Requiere que el sorteo ya esté hecho.
 */
export async function POST(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!tokenSchema.safeParse(token).success) {
    return fail(404, 'not_found', 'Este link no parece válido.');
  }

  try {
    const participant = await findParticipantByToken(token);
    if (!participant) return fail(404, 'not_found', 'Este link no parece válido.');

    const event = await getEventForParticipant(participant.event_id);
    if (!event) return fail(404, 'not_found', 'Este link no parece válido.');

    if (!event.is_drawn) {
      return fail(409, 'not_drawn', 'Todavía no se hizo el sorteo. ¡Un poquito de paciencia!');
    }

    if (!participant.has_revealed) {
      const supabase = getSupabaseAdmin();
      const { error } = await supabase
        .from('participants')
        .update({ has_revealed: true })
        .eq('id', participant.id);
      if (error) {
        logServerError('POST /api/p/[token]/reveal (update)', error);
        return fail(500, 'server_error');
      }
    }

    const target = await buildTargetInfo({ ...participant, has_revealed: true });
    if (!target) {
      return fail(
        503,
        'assignment_unavailable',
        'Tu emparejamiento todavía se está cargando. Probá refrescar en un ratito.',
      );
    }

    return ok({ revealed: true, target });
  } catch (error) {
    logServerError('POST /api/p/[token]/reveal', error);
    return fail(500, 'server_error');
  }
}
