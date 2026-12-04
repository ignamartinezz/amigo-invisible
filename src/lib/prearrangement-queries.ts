import 'server-only';

import { getSupabaseAdmin } from './supabase.ts';
import type { AdminPrearrangement } from './types.ts';

/**
 * Pre-arreglos del organizador: pares fijados ANTES del sorteo que el
 * algoritmo respeta al completar la cadena. La tabla prearranged_pairs es
 * opcional hasta correr la migración: si no existe, todo degrada amable
 * (listas vacías / sorteo sin constraints) en vez de romperse.
 */

/** ¿El error es porque todavía no existe la tabla (migración pendiente)? */
export function isMissingTableError(error: { message: string; code?: string }): boolean {
  return error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message);
}

export type PrearrangementFailure =
  | { ok: false; code: 'not_found' }
  | { ok: false; code: 'drawn' }
  | { ok: false; code: 'self' }
  | { ok: false; code: 'giver_taken'; name: string }
  | { ok: false; code: 'target_taken'; name: string }
  | { ok: false; code: 'mutual' }
  | { ok: false; code: 'table_missing' };

export async function listPrearrangements(
  eventId: string,
): Promise<{ ok: true; pairs: AdminPrearrangement[]; table_missing: boolean }> {
  const supabase = getSupabaseAdmin();

  const { data: rawPairs, error } = await supabase
    .from('prearranged_pairs')
    .select('id, giver_id, target_id')
    .eq('event_id', eventId);
  if (error && isMissingTableError(error)) {
    return { ok: true, pairs: [], table_missing: true };
  }
  if (error) throw new Error(`No se pudo leer los pre-arreglos: ${error.message}`);

  const { data: rawParticipants, error: participantsError } = await supabase
    .from('participants')
    .select('id, name')
    .eq('event_id', eventId);
  if (participantsError) {
    throw new Error(`No se pudo leer los participantes: ${participantsError.message}`);
  }
  const names = new Map(
    ((rawParticipants ?? []) as Array<{ id: string; name: string }>).map(
      (participant) => [participant.id, participant.name] as const,
    ),
  );

  const pairs: AdminPrearrangement[] = [];
  for (const row of (rawPairs ?? []) as Array<{
    id: string;
    giver_id: string;
    target_id: string;
  }>) {
    const giverName = names.get(row.giver_id);
    const targetName = names.get(row.target_id);
    if (!giverName || !targetName) continue;
    pairs.push({
      id: row.id,
      giver_id: row.giver_id,
      giver_name: giverName,
      target_id: row.target_id,
      target_name: targetName,
    });
  }
  return { ok: true, pairs, table_missing: false };
}

export async function createPrearrangement(
  eventId: string,
  giverId: string,
  targetId: string,
): Promise<{ ok: true } | PrearrangementFailure> {
  const supabase = getSupabaseAdmin();

  const { data: rawEvent } = await supabase
    .from('events')
    .select('id, is_drawn')
    .eq('id', eventId)
    .maybeSingle();
  const event = rawEvent as { id: string; is_drawn: boolean } | null;
  if (!event) return { ok: false, code: 'not_found' };
  if (event.is_drawn) return { ok: false, code: 'drawn' };

  if (giverId === targetId) return { ok: false, code: 'self' };

  const { data: rawParticipants, error: participantsError } = await supabase
    .from('participants')
    .select('id, name')
    .eq('event_id', eventId)
    .in('id', [giverId, targetId]);
  if (participantsError) {
    throw new Error(`No se pudo leer los participantes: ${participantsError.message}`);
  }
  const participants = (rawParticipants ?? []) as Array<{ id: string; name: string }>;
  if (participants.length !== 2) return { ok: false, code: 'not_found' };
  const names = new Map(participants.map((participant) => [participant.id, participant.name] as const));

  const { data: rawPairs, error: pairsError } = await supabase
    .from('prearranged_pairs')
    .select('giver_id, target_id')
    .eq('event_id', eventId);
  if (pairsError && isMissingTableError(pairsError)) return { ok: false, code: 'table_missing' };
  if (pairsError) throw new Error(`No se pudo leer los pre-arreglos: ${pairsError.message}`);
  const existing = (rawPairs ?? []) as Array<{ giver_id: string; target_id: string }>;

  if (existing.some((pair) => pair.giver_id === giverId)) {
    return { ok: false, code: 'giver_taken', name: names.get(giverId) ?? '' };
  }
  if (existing.some((pair) => pair.target_id === targetId)) {
    return { ok: false, code: 'target_taken', name: names.get(targetId) ?? '' };
  }
  if (existing.some((pair) => pair.giver_id === targetId && pair.target_id === giverId)) {
    return { ok: false, code: 'mutual' };
  }

  const { error: insertError } = await supabase.from('prearranged_pairs').insert({
    event_id: eventId,
    giver_id: giverId,
    target_id: targetId,
  });
  if (insertError && isMissingTableError(insertError)) return { ok: false, code: 'table_missing' };
  if (insertError) throw new Error(`No se pudo guardar el pre-arreglo: ${insertError.message}`);
  return { ok: true };
}

export async function deletePrearrangement(
  pairId: string,
): Promise<{ ok: true } | { ok: false; code: 'not_found' | 'drawn' | 'table_missing' }> {
  const supabase = getSupabaseAdmin();

  const { data: rawPair, error } = await supabase
    .from('prearranged_pairs')
    .select('id, event_id')
    .eq('id', pairId)
    .maybeSingle();
  if (error && isMissingTableError(error)) return { ok: false, code: 'table_missing' };
  if (error) throw new Error(`No se pudo leer el pre-arreglo: ${error.message}`);
  const pair = rawPair as { id: string; event_id: string } | null;
  if (!pair) return { ok: false, code: 'not_found' };

  const { data: rawEvent } = await supabase
    .from('events')
    .select('is_drawn')
    .eq('id', pair.event_id)
    .maybeSingle();
  if ((rawEvent as { is_drawn: boolean } | null)?.is_drawn) {
    return { ok: false, code: 'drawn' };
  }

  const { error: deleteError } = await supabase
    .from('prearranged_pairs')
    .delete()
    .eq('id', pairId);
  if (deleteError) throw new Error(`No se pudo borrar el pre-arreglo: ${deleteError.message}`);
  return { ok: true };
}
