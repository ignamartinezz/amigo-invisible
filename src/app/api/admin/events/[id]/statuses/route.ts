import { isAdminAuthenticated } from '@/lib/admin-auth';
import { fail, logServerError, ok } from '@/lib/api';
import { listEventStatuses } from '@/lib/statuses-queries';
import { uuidSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Muro de estados para el panel del organizador. Los estados son públicos
 * y anónimos: mostrarlos acá no revela nada del sorteo ni de quién escribió.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return fail(404, 'not_found');

  try {
    const result = await listEventStatuses(id, 50);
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
    return ok({ statuses: result.data });
  } catch (error) {
    logServerError('GET /api/admin/events/[id]/statuses', error);
    return fail(500, 'server_error');
  }
}
