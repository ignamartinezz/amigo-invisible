import { isAdminAuthenticated, isSameOrigin } from '@/lib/admin-auth';
import { fail, logServerError, ok, readJsonBody } from '@/lib/api';
import { createPrearrangement, listPrearrangements } from '@/lib/prearrangement-queries';
import { prearrangementCreateSchema, uuidSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

/**
 * Pre-arreglos del organizador (solo pre-sorteo): pares fijados que el
 * sorteo respeta al armar la cadena. Todo requiere sesión de organizador
 * y las mutaciones además chequeo CSRF por Origin.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return fail(404, 'not_found');

  try {
    const result = await listPrearrangements(id);
    return ok({ pairs: result.pairs, table_missing: result.table_missing });
  } catch (error) {
    logServerError('GET /api/admin/events/[id]/prearrangements', error);
    return fail(500, 'server_error');
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');
  if (!isSameOrigin(request)) return fail(403, 'csrf');

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return fail(404, 'not_found');

  const parsed = prearrangementCreateSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return fail(400, 'bad_request', 'Faltan o sobran datos del pre-arreglo.');
  }

  try {
    const result = await createPrearrangement(id, parsed.data.giver_id, parsed.data.target_id);
    if (result.ok) return ok({ ok: true }, 201);
    switch (result.code) {
      case 'not_found':
        return fail(404, 'not_found', 'No encontramos ese evento o alguno de los dos participantes.');
      case 'drawn':
        return fail(409, 'drawn', 'El sorteo ya se hizo: los pre-arreglos quedaron congelados.');
      case 'self':
        return fail(400, 'self', 'Nadie se puede regalar a sí mismo 😅');
      case 'giver_taken':
        return fail(409, 'giver_taken', `${result.name} ya tiene destino fijado.`);
      case 'target_taken':
        return fail(409, 'target_taken', `A ${result.name} ya le fijaron un dador.`);
      case 'mutual':
        return fail(
          409,
          'mutual',
          'Ese par quedaría mutuo (se regalarían entre sí): rompe el misterio.',
        );
      case 'table_missing':
        return fail(
          503,
          'table_missing',
          'Falta crear la tabla prearranged_pairs: corré el bloque nuevo de supabase/schema.sql en el editor SQL de Supabase.',
        );
    }
  } catch (error) {
    logServerError('POST /api/admin/events/[id]/prearrangements', error);
  }
  return fail(500, 'server_error');
}
