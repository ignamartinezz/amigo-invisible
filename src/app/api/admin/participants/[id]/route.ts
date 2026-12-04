import { isAdminAuthenticated, isSameOrigin } from '@/lib/admin-auth';
import { fail, logServerError, ok, readJsonBody } from '@/lib/api';
import { getSupabaseAdmin } from '@/lib/supabase';
import { normalizeName, participantCreateSchema, uuidSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/** Edición de nombre/WhatsApp de un participante (solo pre-sorteo). */
export async function PATCH(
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
      return fail(403, 'event_drawn', 'El sorteo ya se hizo: no se pueden editar participantes.');
    }

    // Mismo criterio anti-duplicado que la inscripción pública.
    const { data: rawRows } = await supabase
      .from('participants')
      .select('id, name')
      .eq('event_id', participant.event_id);
    const rows = (rawRows ?? []) as Array<{ id: string; name: string }>;
    const normalized = normalizeName(parsed.data.name);
    if (rows.some((row) => row.id !== participant.id && normalizeName(row.name) === normalized)) {
      return fail(
        409,
        'duplicate_name',
        'Ya hay alguien anotado con ese nombre. Si son dos personas distintas, agregale el apellido o un apodo',
      );
    }

    const { error } = await supabase
      .from('participants')
      .update({ name: parsed.data.name, phone: parsed.data.phone })
      .eq('id', id);
    if (error) {
      logServerError('PATCH /api/admin/participants/[id]', error);
      return fail(500, 'server_error');
    }

    return ok({ ok: true });
  } catch (error) {
    logServerError('PATCH /api/admin/participants/[id]', error);
    return fail(500, 'server_error');
  }
}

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
