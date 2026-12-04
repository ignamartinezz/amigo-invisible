import 'server-only';

import { decryptAssignment } from './crypto.ts';
import { getSupabaseAdmin } from './supabase.ts';
import type { AssignmentPair } from './types.ts';

export type AssignmentsResult =
  | { ok: true; pairs: AssignmentPair[] }
  | { ok: false; code: 'not_found' | 'not_drawn' };

/**
 * VISTA PRIVILEGIADA DEL ORGANIZADOR (excepción explícita al admin ciego,
 * pedida por el dueño del producto). Descifra los emparejamientos EN MEMORIA
 * y solo post-sorteo. Ningún otro endpoint de admin consulta estos datos:
 * la auditoría de scripts/verify-security.ts lo exige.
 */
export async function listAssignments(eventId: string): Promise<AssignmentsResult> {
  const supabase = getSupabaseAdmin();

  const { data: rawEvent, error: eventError } = await supabase
    .from('events')
    .select('id, is_drawn')
    .eq('id', eventId)
    .maybeSingle();
  if (eventError) {
    throw new Error(`No se pudo leer el evento: ${eventError.message}`);
  }
  const event = rawEvent as { id: string; is_drawn: boolean } | null;
  if (!event) return { ok: false, code: 'not_found' };
  if (!event.is_drawn) return { ok: false, code: 'not_drawn' };

  const { data: rawParticipants, error } = await supabase
    .from('participants')
    .select('id, name, assigned_to_encrypted, has_revealed')
    .eq('event_id', eventId);
  if (error) {
    throw new Error(`No se pudo leer los participantes: ${error.message}`);
  }
  const rows = (rawParticipants ?? []) as Array<{
    id: string;
    name: string;
    assigned_to_encrypted: string | null;
    has_revealed: boolean;
  }>;

  const namesById = new Map(rows.map((row) => [row.id, row.name] as const));
  const pairs: AssignmentPair[] = [];
  for (const row of rows) {
    if (!row.assigned_to_encrypted) continue;
    let targetId: string;
    try {
      targetId = decryptAssignment(row.assigned_to_encrypted, {
        eventId,
        giverId: row.id,
      });
    } catch {
      // Fila ilegible (p. ej. un sorteo interrumpido): no rompe la vista.
      continue;
    }
    const targetName = namesById.get(targetId);
    if (!targetName) continue;
    pairs.push({ giver: row.name, target: targetName, has_revealed: row.has_revealed });
  }

  return { ok: true, pairs };
}
