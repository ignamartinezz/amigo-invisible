import { isAdminAuthenticated, isSameOrigin } from '@/lib/admin-auth';
import { fail, logServerError, ok } from '@/lib/api';
import { deleteEventStatus } from '@/lib/statuses-queries';
import { uuidSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/** Moderación: borra un estado anónimo del muro (sesión + CSRF). */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');
  if (!isSameOrigin(request)) return fail(403, 'csrf');

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return fail(404, 'not_found');

  try {
    const result = await deleteEventStatus(id);
    if (!result.ok) {
      if (result.code === 'table_missing') {
        return fail(
          503,
          'table_missing',
          'Falta crear la tabla event_statuses: corré el bloque nuevo de supabase/schema.sql en el editor SQL de Supabase.',
        );
      }
      return fail(500, 'server_error');
    }
    if (result.data === 'not_found') return fail(404, 'not_found', 'Ese estado ya no existe.');
    return ok({ ok: true });
  } catch (error) {
    logServerError('DELETE /api/admin/statuses/[id]', error);
    return fail(500, 'server_error');
  }
}
