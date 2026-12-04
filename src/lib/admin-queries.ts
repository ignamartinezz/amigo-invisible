import 'server-only';

import { getSupabaseAdmin } from './supabase.ts';
import type { AdminEvent, AdminParticipant } from './types.ts';

interface EventRow {
  id: string;
  title: string;
  event_date: string;
  budget: string;
  notes: string;
  is_drawn: boolean;
  invite_token: string;
  registration_open: boolean;
  created_at: string;
}

interface ParticipantRow {
  id: string;
  event_id: string;
  name: string;
  phone: string | null;
  token: string;
  has_revealed: boolean;
  wishlist_items: unknown;
  wishlist_notes: string;
}

/**
 * Listado BLIND para el admin: nunca consulta assigned_to_encrypted ni
 * textos de preguntas/respuestas. Solo flags y conteos numéricos
 * (unanswered_questions_count), para evitar deducciones por descarte.
 */
export async function listEventsForAdmin(): Promise<AdminEvent[]> {
  const supabase = getSupabaseAdmin();

  const { data: events, error } = await supabase
    .from('events')
    .select('id, title, event_date, budget, notes, is_drawn, invite_token, registration_open, created_at')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error || !events) {
    throw new Error(`No se pudo leer la lista de eventos: ${error?.message ?? 'sin datos'}`);
  }
  if (events.length === 0) return [];

  const eventIds = events.map((event) => event.id);

  const { data: participants, error: participantsError } = await supabase
    .from('participants')
    .select('id, event_id, name, phone, token, has_revealed, wishlist_items, wishlist_notes')
    .in('event_id', eventIds);
  if (participantsError) {
    throw new Error(`No se pudo leer los participantes: ${participantsError.message}`);
  }

  // Solo conteo de pendientes: no seleccionamos textos de preguntas.
  const { data: pendingQuestions, error: pendingError } = await supabase
    .from('questions')
    .select('recipient_id')
    .in('event_id', eventIds)
    .is('answer_text', null);
  if (pendingError) {
    throw new Error(`No se pudo leer las preguntas pendientes: ${pendingError.message}`);
  }

  const pendingByRecipient = new Map<string, number>();
  for (const question of (pendingQuestions ?? []) as unknown as Array<{ recipient_id: string }>) {
    pendingByRecipient.set(question.recipient_id, (pendingByRecipient.get(question.recipient_id) ?? 0) + 1);
  }

  return (events as unknown as EventRow[]).map((event) => {
    const sanitized: AdminParticipant[] = ((participants ?? []) as unknown as ParticipantRow[])
      .filter((participant) => participant.event_id === event.id)
      .map((participant) => {
        const items = Array.isArray(participant.wishlist_items) ? participant.wishlist_items : [];
        return {
          id: participant.id,
          name: participant.name,
          phone: participant.phone ?? null,
          token: participant.token,
          has_revealed: participant.has_revealed,
          has_wishlist: items.length > 0 || (participant.wishlist_notes ?? '').trim().length > 0,
          unanswered_questions_count: pendingByRecipient.get(participant.id) ?? 0,
        };
      });

    return {
      id: event.id,
      title: event.title,
      event_date: event.event_date ?? '',
      budget: event.budget ?? '',
      notes: event.notes ?? '',
      is_drawn: event.is_drawn,
      invite_token: event.invite_token ?? '',
      registration_open: event.registration_open ?? true,
      created_at: event.created_at,
      participants: sanitized,
    };
  });
}
