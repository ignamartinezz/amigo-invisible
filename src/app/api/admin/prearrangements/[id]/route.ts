import { isAdminAuthenticated, isSameOrigin } from '@/lib/admin-auth';
import { fail, logServerError, ok } from '@/lib/api';
import { deletePrearrangement } from '@/lib/prearrangement-queries';
import { uuidSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/** Borra un pre-arreglo (solo pre-sorteo, sesión + CSRF). */
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');
  if (!isSameOrigin(request)) return fail(403, 'csrf');

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return fail(404, 'not_found');

  try {
    const result = await deletePrearrangement(id);
    if (result.ok) return ok({ ok: true });
    if (result.code === 'not_found') {
      return fail(404, 'not_found', 'Ese pre-arreglo ya no existe.');
    }
    if (result.code === 'drawn') {
      return fail(409, 'drawn', 'El sorteo ya se hizo: quedaron congelados.');
    }
    return fail(
      503,
      'table_missing',
      'Falta crear la tabla prearranged_pairs: corré el bloque nuevo de supabase/schema.sql en el editor SQL de Supabase.',
    );
  } catch (error) {
    logServerError('DELETE /api/admin/prearrangements/[id]', error);
    return fail(500, 'server_error');
  }
}
