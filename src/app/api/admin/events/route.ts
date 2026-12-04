import { isAdminAuthenticated, isSameOrigin } from '@/lib/admin-auth';
import { listEventsForAdmin } from '@/lib/admin-queries';
import { fail, logServerError, ok, readJsonBody } from '@/lib/api';
import { generateInviteToken } from '@/lib/crypto';
import { getSupabaseAdmin } from '@/lib/supabase';
import { eventCreateSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');

  try {
    const events = await listEventsForAdmin();
    return ok({ events });
  } catch (error) {
    logServerError('GET /api/admin/events', error);
    return fail(500, 'server_error');
  }
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');
  if (!isSameOrigin(request)) return fail(403, 'csrf');

  const parsed = eventCreateSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return fail(400, 'bad_request', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from('events')
      .insert({
        title: parsed.data.title,
        event_date: parsed.data.event_date,
        budget: parsed.data.budget,
        notes: parsed.data.notes,
        invite_token: generateInviteToken(),
        // Explícito: no dependemos del DEFAULT de la columna en la base.
        registration_open: true,
      })
      .select('id, title, event_date, budget, notes, is_drawn, registration_open, invite_token, created_at')
      .single();

    if (error || !data) {
      logServerError('POST /api/admin/events', error ?? 'sin datos');
      return fail(500, 'server_error', 'No se pudo crear el evento.');
    }

    return ok({ event: { ...data, participants: [] } }, 201);
  } catch (error) {
    logServerError('POST /api/admin/events', error);
    return fail(500, 'server_error');
  }
}
