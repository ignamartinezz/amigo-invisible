import { isAdminAuthenticated, isSameOrigin } from '@/lib/admin-auth';
import { fail, logServerError, ok } from '@/lib/api';
import { getSupabaseAdmin } from '@/lib/supabase';
import { uuidSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');
  if (!isSameOrigin(request)) return fail(403, 'csrf');

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return fail(404, 'not_found');

  try {
    const supabase = getSupabaseAdmin();

    const { data: rawParticipant } = await supabase
      .from('participants')
      .select('id, event_id')
      .eq('id', id)
      .maybeSingle();
    const participant = rawParticipant as { id: string; event_id: string } | null;
    if (!participant) return fail(404, 'not_found', 'No encontramos ese participante.');

    const { data: rawEvent } = await supabase
      .from('events')
      .select('id, is_drawn')
      .eq('id', participant.event_id)
      .maybeSingle();
    const event = rawEvent as { id: string; is_drawn: boolean } | null;
    if (!event) return fail(404, 'not_found');
    if (event.is_drawn) {
      return fail(409, 'event_drawn', 'El sorteo ya se hizo: no se pueden borrar participantes.');
    }

    const { error } = await supabase.from('participants').delete().eq('id', id);
    if (error) {
      logServerError('DELETE /api/admin/participants/[id]', error);
      return fail(500, 'server_error');
    }

    return ok({ deleted: true });
  } catch (error) {
    logServerError('DELETE /api/admin/participants/[id]', error);
    return fail(500, 'server_error');
  }
}
