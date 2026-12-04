import 'server-only';

import { decryptAssignment } from './crypto.ts';
import { getSupabaseAdmin } from './supabase.ts';
import type { ParticipantPayload, ReceivedQuestion, TargetInfo, WishlistItem } from './types.ts';

export interface ParticipantRow {
  id: string;
  event_id: string;
  name: string;
  has_revealed: boolean;
  wishlist_items: unknown;
  wishlist_notes: string;
  assigned_to_encrypted: string | null;
}

export interface EventRow {
  id: string;
  title: string;
  event_date: string;
  budget: string;
  notes: string;
  is_drawn: boolean;
}

function asWishlistItems(value: unknown): WishlistItem[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is WishlistItem => {
    if (item == null || typeof item !== 'object') return false;
    const candidate = item as Record<string, unknown>;
    return typeof candidate.id === 'string' && typeof candidate.text === 'string';
  });
}

export async function findParticipantByToken(token: string): Promise<ParticipantRow | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('participants')
    .select('id, event_id, name, has_revealed, wishlist_items, wishlist_notes, assigned_to_encrypted')
    .eq('token', token)
    .maybeSingle();
  if (error) {
    // Un error de base nunca se reporta como "link inválido".
    throw new Error(`No se pudo leer el participante: ${error.message}`);
  }
  return (data as ParticipantRow | null) ?? null;
}

export async function getEventForParticipant(eventId: string): Promise<EventRow | null> {
  const supabase = getSupabaseAdmin();
  const { data, error } = await supabase
    .from('events')
    .select('id, title, event_date, budget, notes, is_drawn')
    .eq('id', eventId)
    .maybeSingle();
  if (error) {
    throw new Error(`No se pudo leer el evento: ${error.message}`);
  }
  return (data as EventRow | null) ?? null;
}

/**
 * Descifra (en memoria) el id del destinatario del participante.
 * Devuelve null si la fila no tiene asignación o el descifrado falla.
 */
export async function resolveTargetId(participant: ParticipantRow): Promise<string | null> {
  if (!participant.assigned_to_encrypted) return null;

  try {
    return decryptAssignment(participant.assigned_to_encrypted, {
      eventId: participant.event_id,
      giverId: participant.id,
    });
  } catch (error) {
    console.error(
      '[amigo-invisible] No se pudo descifrar la asignación:',
      error instanceof Error ? error.message : String(error),
    );
    return null;
  }
}

/**
 * Descifra EN MEMORIA el emparejamiento y arma la info del destinatario.
 * Nunca persiste nada: el GET no marca has_revealed (solo el POST /reveal).
 */
export async function buildTargetInfo(participant: ParticipantRow): Promise<TargetInfo | null> {
  const targetId = await resolveTargetId(participant);
  if (!targetId) return null;

  const supabase = getSupabaseAdmin();
  const { data: target, error: targetError } = await supabase
    .from('participants')
    .select('name, wishlist_items, wishlist_notes')
    .eq('id', targetId)
    .maybeSingle();
  if (targetError) {
    throw new Error(`No se pudo leer el destinatario: ${targetError.message}`);
  }
  if (!target) return null;

  // El único que puede preguntarle al destinatario es su dador asignado:
  // todas las preguntas recibidas son de este participante (anonimato).
  const { data: sent, error: sentError } = await supabase
    .from('questions')
    .select('question_text, answer_text, created_at, answered_at')
    .eq('recipient_id', targetId)
    .order('created_at', { ascending: false })
    .limit(30);
  if (sentError) {
    throw new Error(`No se pudo leer las preguntas enviadas: ${sentError.message}`);
  }

  return {
    name: target.name,
    wishlist_items: asWishlistItems(target.wishlist_items),
    wishlist_notes: target.wishlist_notes ?? '',
    sent_questions: (sent as TargetInfo['sent_questions'] | null) ?? [],
  };
}

export async function buildParticipantPayload(participant: ParticipantRow, event: EventRow): Promise<ParticipantPayload> {
  const supabase = getSupabaseAdmin();

  let target: TargetInfo | null = null;
  if (event.is_drawn && participant.has_revealed) {
    target = await buildTargetInfo(participant);
  }

  const { data: received, error: receivedError } = await supabase
    .from('questions')
    .select('id, question_text, answer_text, created_at, answered_at')
    .eq('recipient_id', participant.id)
    .order('created_at', { ascending: false })
    .limit(30);
  if (receivedError) {
    throw new Error(`No se pudo leer las preguntas recibidas: ${receivedError.message}`);
  }

  return {
    event: {
      title: event.title,
      event_date: event.event_date ?? '',
      budget: event.budget ?? '',
      notes: event.notes ?? '',
      is_drawn: event.is_drawn,
    },
    me: {
      name: participant.name,
      has_revealed: participant.has_revealed,
      wishlist_items: asWishlistItems(participant.wishlist_items),
      wishlist_notes: participant.wishlist_notes ?? '',
    },
    target,
    received_questions: (received as ReceivedQuestion[] | null) ?? [],
  };
}
