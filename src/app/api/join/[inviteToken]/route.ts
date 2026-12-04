import { clientIp, fail, logServerError, ok, readJsonBody } from '@/lib/api';
import { findJoinEvent, registerParticipant } from '@/lib/join-service';
import { countEvent } from '@/lib/rate-limit';
import { inviteTokenSchema, joinCreateSchema } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const MAX_JOINS_PER_WINDOW = 20;
const WINDOW_MS = 15 * 60 * 1000;
const MAX_PARTICIPANTS = 50;

interface RouteContext {
  params: Promise<{ inviteToken: string }>;
}

/**
 * Inscripción pública por link compartido. Autenticación exclusiva por el
 * link de invitación del evento: nunca se exponen IDs internos, contactos,
 * claves de acceso ni emparejamientos (la lógica vive en join-service,
 * server-only).
 */
export async function GET(_request: Request, { params }: RouteContext) {
  const { inviteToken } = await params;
  if (!inviteTokenSchema.safeParse(inviteToken).success) {
    return fail(404, 'not_found', 'Este link de inscripción no parece válido.');
  }

  try {
    const result = await findJoinEvent(inviteToken);
    if (!result.ok) {
      return fail(404, 'not_found', 'Este link de inscripción no parece válido.');
    }
    return ok({
      event: {
        title: result.event.title,
        event_date: result.event.event_date ?? '',
        budget: result.event.budget ?? '',
        notes: result.event.notes ?? '',
        is_drawn: result.event.is_drawn,
        registration_open: result.event.registration_open,
      },
      registered_names: result.registeredNames,
      participant_count: result.registeredNames.length,
      max_participants: MAX_PARTICIPANTS,
    });
  } catch (error) {
    logServerError('GET /api/join/[inviteToken]', error);
    return fail(500, 'server_error');
  }
}

export async function POST(request: Request, { params }: RouteContext) {
  const { inviteToken } = await params;
  if (!inviteTokenSchema.safeParse(inviteToken).success) {
    return fail(404, 'not_found', 'Este link de inscripción no parece válido.');
  }

  // Anti-spam: máximo 20 altas cada 15 minutos por IP.
  const rate = countEvent(`join:${clientIp(request)}`, MAX_JOINS_PER_WINDOW, WINDOW_MS);
  if (!rate.allowed) {
    return fail(429, 'rate_limited', 'Demasiadas altas seguidas. Esperá un rato.', {
      'Retry-After': String(rate.retryAfterSec),
    });
  }

  const parsed = joinCreateSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return fail(400, 'bad_request', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  try {
    const result = await registerParticipant(inviteToken, parsed.data);
    if (result.ok) {
      // Solo el nombre y la lista actualizada: la clave de acceso personal
      // se genera en el servidor y nunca viaja en la respuesta.
      return ok({ ok: true, name: result.name, registered_names: result.registeredNames }, 201);
    }
    switch (result.code) {
      case 'not_found':
        return fail(404, 'not_found', 'Este link de inscripción no parece válido.');
      case 'event_drawn':
        return fail(403, 'event_drawn', 'El sorteo ya se hizo. Pedile al organizador que te mande tu link secreto.');
      case 'registration_closed':
        return fail(403, 'registration_closed', 'La inscripción está cerrada por el momento. Consultale al organizador.');
      case 'event_full':
        return fail(403, 'event_full', 'El evento llegó a su cupo de 50 personas.');
      case 'duplicate_name':
        return fail(
          409,
          'duplicate_name',
          'Ya hay alguien anotado con ese nombre. Si son dos personas distintas, agregale el apellido o un apodo',
        );
    }
  } catch (error) {
    logServerError('POST /api/join/[inviteToken]', error);
  }
  return fail(500, 'server_error');
}
