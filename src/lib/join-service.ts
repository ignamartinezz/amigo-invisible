import 'server-only';

import { getSupabaseAdmin } from './supabase.ts';
import { generateParticipantToken } from './crypto.ts';
import { normalizeName } from './validation.ts';

const MAX_PARTICIPANTS = 50;

export interface JoinEventRow {
  id: string;
  title: string;
  event_date: string;
  budget: string;
  notes: string;
  is_drawn: boolean;
  registration_open: boolean;
}

export type JoinLookupResult =
  | { ok: true; event: JoinEventRow; registeredNames: string[] }
  | { ok: false; code: 'not_found' };

/** Busca el evento por su link de invitación (sin exponer datos internos). */
export async function findJoinEvent(inviteToken: string): Promise<JoinLookupResult> {
  const supabase = getSupabaseAdmin();

  const { data: rawEvent, error } = await supabase
    .from('events')
    .select('id, title, event_date, budget, notes, is_drawn, registration_open')
    .eq('invite_token', inviteToken)
    .maybeSingle();
  if (error) {
    // Nunca enmascarar un error de base como "link inválido".
    throw new Error(`No se pudo leer el evento por su link: ${error.message}`);
  }
  const event = rawEvent as JoinEventRow | null;
  if (!event) return { ok: false, code: 'not_found' };

  const registeredNames = await listRegisteredNames(event.id);
  return { ok: true, event, registeredNames };
}

/** Solo los nombres de quienes ya se anotaron (nunca IDs ni contactos). */
export async function listRegisteredNames(eventId: string): Promise<string[]> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('participants')
    .select('name')
    .eq('event_id', eventId)
    .order('created_at', { ascending: true })
    .limit(MAX_PARTICIPANTS);
  if (error) {
    throw new Error(`No se pudo leer los nombres anotados: ${error.message}`);
  }
  return ((data ?? []) as Array<{ name: string }>).map((row) => row.name);
}

export type RegistrationResult =
  | { ok: true; name: string; registeredNames: string[] }
  | {
      ok: false;
      code: 'not_found' | 'event_drawn' | 'registration_closed' | 'event_full' | 'duplicate_name';
    };

/**
 * Autoinscripción de un familiar. La clave de acceso personal se genera
 * acá (server-only) y NUNCA viaja en la respuesta: quien anota a otro no
 * debe ver su link secreto.
 */
export async function registerParticipant(
  inviteToken: string,
  input: { name: string; phone: string | null },
): Promise<RegistrationResult> {
  const supabase = getSupabaseAdmin();

  const { data: rawEvent, error: eventError } = await supabase
    .from('events')
    .select('id, is_drawn, registration_open')
    .eq('invite_token', inviteToken)
    .maybeSingle();
  if (eventError) {
    throw new Error(`No se pudo leer el evento por su link: ${eventError.message}`);
  }
  const event = rawEvent as { id: string; is_drawn: boolean; registration_open: boolean } | null;
  if (!event) return { ok: false, code: 'not_found' };
  if (event.is_drawn) return { ok: false, code: 'event_drawn' };
  if (!event.registration_open) return { ok: false, code: 'registration_closed' };

  const { count, error: countError } = await supabase
    .from('participants')
    .select('id', { count: 'exact', head: true })
    .eq('event_id', event.id);
  if (countError) {
    throw new Error(`No se pudo contar los anotados: ${countError.message}`);
  }
  if ((count ?? 0) >= MAX_PARTICIPANTS) return { ok: false, code: 'event_full' };

  // Duplicados: comparación normalizada (sin acentos, minúsculas, espacios).
  const existingNames = await listRegisteredNames(event.id);
  const normalized = normalizeName(input.name);
  if (existingNames.some((existing) => normalizeName(existing) === normalized)) {
    return { ok: false, code: 'duplicate_name' };
  }

  const { data: rawInserted, error } = await supabase
    .from('participants')
    .insert({
      event_id: event.id,
      name: input.name,
      phone: input.phone,
      token: generateParticipantToken(),
    })
    .select('name')
    .single();
  const inserted = rawInserted as { name: string } | null;
  if (error || !inserted) {
    throw new Error(`No se pudo anotar al participante: ${error?.message ?? 'sin datos'}`);
  }

  const registeredNames = await listRegisteredNames(event.id);
  return { ok: true, name: inserted.name, registeredNames };
}
