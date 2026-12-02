import 'server-only';

import { buildEncryptedAssignments } from './draw.ts';
import { getSupabaseAdmin } from './supabase.ts';

export type DrawFailureCode = 'not_found' | 'already_drawn' | 'not_enough';

export type DrawResult =
  | { ok: true; assigned: number }
  | { ok: false; code: DrawFailureCode; participantCount?: number };

/**
 * Sorteo seguro:
 * 1. Requiere evento sin sortear y >= 3 participantes.
 * 2. Claim atómico del evento (update ... where is_drawn = false) para
 *    prevenir dobles sorteos por doble clic o condiciones de carrera.
 * 3. Escribe los emparejamientos cifrados (AES-256-GCM + AAD) por fila.
 */
export async function runDraw(eventId: string): Promise<DrawResult> {
  const supabase = getSupabaseAdmin();

  const { data: event } = await supabase
    .from('events')
    .select('id, is_drawn')
    .eq('id', eventId)
    .maybeSingle();
  if (!event) return { ok: false, code: 'not_found' };
  if (event.is_drawn) return { ok: false, code: 'already_drawn' };

  const { data: participants } = await supabase
    .from('participants')
    .select('id')
    .eq('event_id', eventId);
  if (!participants || participants.length < 3) {
    return { ok: false, code: 'not_enough', participantCount: participants?.length ?? 0 };
  }

  // Claim atómico: solo un request logra pasar el update condicional.
  const { data: claimed } = await supabase
    .from('events')
    .update({ is_drawn: true })
    .eq('id', eventId)
    .eq('is_drawn', false)
    .select('id')
    .maybeSingle();
  if (!claimed) return { ok: false, code: 'already_drawn' };

  const assignments = buildEncryptedAssignments(
    ((participants ?? []) as unknown as Array<{ id: string }>).map((participant) => participant.id),
    eventId,
  );

  let assigned = 0;
  for (const [giverId, payload] of assignments) {
    const { error } = await supabase
      .from('participants')
      .update({ assigned_to_encrypted: payload })
      .eq('id', giverId);
    if (error) {
      throw new Error(`No se pudo guardar la asignación de un participante: ${error.message}`);
    }
    assigned += 1;
  }

  return { ok: true, assigned };
}
