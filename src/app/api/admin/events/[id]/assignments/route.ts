import { isAdminAuthenticated } from '@/lib/admin-auth';
import { listAssignments } from '@/lib/assignments-queries';
import { fail, logServerError, ok } from '@/lib/api';
import { uuidSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * ÚNICA vía del admin para ver emparejamientos descifrados (excepción
 * explícita al admin ciego, opt-in por endpoint). Requiere sesión de
 * organizador y sorteo hecho. Cache-Control: no-store heredado de ok().
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return fail(404, 'not_found');

  try {
    const result = await listAssignments(id);
    if (!result.ok) {
      if (result.code === 'not_found') return fail(404, 'not_found', 'No encontramos ese evento.');
      return fail(409, 'not_drawn', 'Todavía no hay sorteo: los emparejamientos no existen.');
    }
    return ok({ pairs: result.pairs });
  } catch (error) {
    logServerError('GET /api/admin/events/[id]/assignments', error);
    return fail(500, 'server_error');
  }
}
