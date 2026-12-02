import { isAdminAuthenticated, isSameOrigin } from '@/lib/admin-auth';
import { fail, logServerError, ok, readJsonBody } from '@/lib/api';
import { generateParticipantToken } from '@/lib/crypto';
import { getSupabaseAdmin } from '@/lib/supabase';
import { participantCreateSchema, uuidSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const MAX_PARTICIPANTS = 50;

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');
  if (!isSameOrigin(request)) return fail(403, 'csrf');

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return fail(404, 'not_found');

  const parsed = participantCreateSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return fail(400, 'bad_request', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  try {
    const supabase = getSupabaseAdmin();

    const { data: rawEvent } = await supabase
      .from('events')
      .select('id, is_drawn')
      .eq('id', id)
      .maybeSingle();
    const event = rawEvent as { id: string; is_drawn: boolean } | null;
    if (!event) return fail(404, 'not_found', 'No encontramos ese evento.');
    if (event.is_drawn) {
      return fail(409, 'event_drawn', 'El sorteo ya se hizo: no se pueden agregar participantes.');
    }

    const { count, error: countError } = await supabase
      .from('participants')
      .select('id', { count: 'exact', head: true })
      .eq('event_id', id);
    if (countError) {
      logServerError('POST /api/admin/events/[id]/participants (count)', countError);
      return fail(500, 'server_error');
    }
    if ((count ?? 0) >= MAX_PARTICIPANTS) {
      return fail(422, 'participant_limit', `Máximo ${MAX_PARTICIPANTS} participantes por evento.`);
    }

    // Token de acceso: 256 bits de entropía, URL-safe.
    const token = generateParticipantToken();
    const { data: rawParticipant, error } = await supabase
      .from('participants')
      .insert({
        event_id: id,
        name: parsed.data.name,
        phone: parsed.data.phone,
        token,
      })
      .select('id, name, phone, token, has_revealed')
      .single();

    const participant = rawParticipant as
      | { id: string; name: string; phone: string | null; token: string; has_revealed: boolean }
      | null;
    if (error || !participant) {
      logServerError('POST /api/admin/events/[id]/participants', error ?? 'sin datos');
      return fail(500, 'server_error', 'No se pudo agregar al participante.');
    }

    return ok(
      {
        participant: {
          id: participant.id,
          name: participant.name,
          phone: participant.phone,
          token: participant.token,
          has_revealed: participant.has_revealed,
          has_wishlist: false,
          unanswered_questions_count: 0,
        },
      },
      201,
    );
  } catch (error) {
    logServerError('POST /api/admin/events/[id]/participants', error);
    return fail(500, 'server_error');
  }
}
