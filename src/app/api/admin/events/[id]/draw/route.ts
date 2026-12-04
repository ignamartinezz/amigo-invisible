import { isAdminAuthenticated, isSameOrigin } from '@/lib/admin-auth';
import { fail, logServerError, ok } from '@/lib/api';
import { runDraw } from '@/lib/draw-service';
import { uuidSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!(await isAdminAuthenticated())) return fail(401, 'unauthorized');
  if (!isSameOrigin(request)) return fail(403, 'csrf');

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return fail(404, 'not_found');

  try {
    const result = await runDraw(id);
    if (!result.ok) {
      if (result.code === 'not_found') {
        return fail(404, 'not_found', 'No encontramos ese evento.');
      }
      if (result.code === 'already_drawn') {
        return fail(409, 'already_drawn', 'Este evento ya tiene su sorteo hecho.');
      }
      if (result.code === 'bad_constraints') {
        return fail(
          422,
          'bad_constraints',
          `Los pre-arreglos dejan al sorteo sin salida: ${result.message ?? 'revisalos y probá de nuevo.'}`,
        );
      }
      return fail(
        400,
        'not_enough',
        `Se necesitan al menos 3 participantes para sortear (hay ${result.participantCount ?? 0}).`,
      );
    }
    return ok({ drawn: true, assigned: result.assigned });
  } catch (error) {
    logServerError('POST /api/admin/events/[id]/draw', error);
    return fail(
      500,
      'server_error',
      'El sorteo quedó marcado pero hubo un problema guardando las asignaciones. Escribinos si pasa algo raro.',
    );
  }
}
