import { isAdminAuthenticated, isSameOrigin } from '@/lib/admin-auth';
import { fail, logServerError, ok, readJsonBody } from '@/lib/api';
import { generateInviteToken } from '@/lib/crypto';
import { getSupabaseAdmin } from '@/lib/supabase';
import { eventPatchSchema, uuidSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');
  if (!isSameOrigin(request)) return fail(403, 'csrf');

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return fail(404, 'not_found');

  const parsed = eventPatchSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return fail(400, 'bad_request', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  const { regenerate_invite_token: regenerate, registration_open, ...metadata } = parsed.data;
  const updates: Record<string, unknown> = Object.fromEntries(
    Object.entries(metadata).filter(([, value]) => value !== undefined),
  );
  if (registration_open !== undefined) {
    updates.registration_open = registration_open;
  }

  try {
    const supabase = getSupabaseAdmin();

    if (regenerate === true) {
      // Renovar el link de inscripción: solo pre-sorteo.
      const { data: rawEvent } = await supabase
        .from('events')
        .select('id, is_drawn')
        .eq('id', id)
        .maybeSingle();
      const event = rawEvent as { id: string; is_drawn: boolean } | null;
      if (!event) return fail(404, 'not_found', 'No encontramos ese evento.');
      if (event.is_drawn) {
        return fail(403, 'event_drawn', 'El sorteo ya se hizo: no se puede renovar el link de inscripción.');
      }
      updates.invite_token = generateInviteToken();
    }

    if (Object.keys(updates).length === 0) {
      return fail(400, 'bad_request', 'No hay nada que actualizar.');
    }

    const { data, error } = await supabase
      .from('events')
      .update(updates)
      .eq('id', id)
      .select('id, title, event_date, budget, notes, is_drawn, registration_open, invite_token')
      .maybeSingle();

    if (error) {
      logServerError('PATCH /api/admin/events/[id]', error);
      return fail(500, 'server_error');
    }
    if (!data) return fail(404, 'not_found', 'No encontramos ese evento.');

    return ok({ event: data });
  } catch (error) {
    logServerError('PATCH /api/admin/events/[id]', error);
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
    // La cascada (participants, questions) la resuelve el esquema de Supabase.
    const { error } = await supabase.from('events').delete().eq('id', id);
    if (error) {
      logServerError('DELETE /api/admin/events/[id]', error);
      return fail(500, 'server_error');
    }
    return ok({ deleted: true });
  } catch (error) {
    logServerError('DELETE /api/admin/events/[id]', error);
    return fail(500, 'server_error');
  }
}
