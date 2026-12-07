import 'server-only';

import { getSupabaseAdmin } from './supabase.ts';
import type { EventStatus, EventStatusMood, StatusReactionEmoji } from './types.ts';

/**
 * Service del muro de estados anónimos (tabla `event_statuses`).
 *
 * Anonimato estructural: la tabla NO tiene participant_id ni sender_id, y
 * este service nunca recibe ni guarda el id del participante — recibe el
 * event_id ya resuelto por la ruta. Tampoco existe registro de quién
 * reaccionó: la RPC ajusta conteos con atomicidad en la base.
 */

export const STATUS_EMOJIS: readonly StatusReactionEmoji[] = ['😂', '👀', '🔥', '🎁'] as const;

/** Normaliza el jsonb de reacciones a conteos >= 0 solo con emojis válidos. */
function normalizeReactions(value: unknown): EventStatus['reactions'] {
  const out: EventStatus['reactions'] = {};
  if (value == null || typeof value !== 'object') return out;
  for (const emoji of STATUS_EMOJIS) {
    const raw = (value as Record<string, unknown>)[emoji];
    const n = typeof raw === 'number' && Number.isFinite(raw) ? Math.max(0, Math.floor(raw)) : 0;
    if (n > 0) out[emoji] = n;
  }
  return out;
}

interface StatusRow {
  id: string;
  content: string;
  mood: string;
  reactions: unknown;
  created_at: string;
}

function toEventStatus(row: StatusRow): EventStatus {
  return {
    id: row.id,
    content: row.content,
    mood: (row.mood ?? '👀') as EventStatusMood,
    reactions: normalizeReactions(row.reactions),
    created_at: row.created_at,
  };
}

/** Detecta tabla/RPC faltante (PGRST205 / does not exist / schema cache). */
function isTableMissing(message: string): boolean {
  return (
    message.includes('PGRST205') ||
    message.includes('does not exist') ||
    message.includes('schema cache') ||
    message.includes('Could not find the table') ||
    message.includes('Could not find the function')
  );
}

export type StatusResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: 'table_missing' | 'error' };

/** Últimos `limit` estados del evento (created_at desc). Público y anónimo. */
export async function listEventStatuses(eventId: string, limit = 50): Promise<StatusResult<EventStatus[]>> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('event_statuses')
    .select('id, content, mood, reactions, created_at')
    .eq('event_id', eventId)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) {
    if (isTableMissing(error.message)) return { ok: false, code: 'table_missing' };
    throw new Error(`No se pudo leer el muro de estados: ${error.message}`);
  }
  const rows = (data ?? []) as StatusRow[];
  return { ok: true, data: rows.map(toEventStatus) };
}

/** Inserta un estado. Solo event_id + content + mood: nada de autoría. */
export async function createEventStatus(
  eventId: string,
  content: string,
  mood: EventStatusMood,
): Promise<StatusResult<EventStatus>> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('event_statuses')
    .insert({ event_id: eventId, content, mood })
    .select('id, content, mood, reactions, created_at')
    .single();
  if (error) {
    if (isTableMissing(error.message)) return { ok: false, code: 'table_missing' };
    throw new Error(`No se pudo guardar el estado: ${error.message}`);
  }
  return { ok: true, data: toEventStatus(data as StatusRow) };
}

/**
 * Reacción tocable: delega la atomicidad en la RPC `adjust_status_reaction`
 * (ajuste de conteo en una sentencia, imposible la carrera del
 * read-modify-write desde el backend). Devuelve el estado actualizado o
 * null si la RPC no encontró el estado (404 en la ruta).
 */
export async function adjustStatusReaction(
  statusId: string,
  eventId: string,
  emoji: StatusReactionEmoji,
  delta: 1 | -1,
): Promise<StatusResult<EventStatus | null>> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase.rpc('adjust_status_reaction', {
    p_status_id: statusId,
    p_event_id: eventId,
    p_emoji: emoji,
    p_delta: delta,
  });
  if (error) {
    if (isTableMissing(error.message)) return { ok: false, code: 'table_missing' };
    throw new Error(`No se pudo registrar la reacción: ${error.message}`);
  }
  const row = (data ?? null) as StatusRow | null;
  if (!row) return { ok: true, data: null };
  return { ok: true, data: toEventStatus(row) };
}

/** Borrado de moderación (admin). Devuelve not_found si ya no existe. */
export async function deleteEventStatus(statusId: string): Promise<StatusResult<'deleted' | 'not_found'>> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('event_statuses')
    .delete()
    .eq('id', statusId)
    .select('id')
    .maybeSingle();
  if (error) {
    if (isTableMissing(error.message)) return { ok: false, code: 'table_missing' };
    throw new Error(`No se pudo borrar el estado: ${error.message}`);
  }
  return { ok: true, data: data ? 'deleted' : 'not_found' };
}
