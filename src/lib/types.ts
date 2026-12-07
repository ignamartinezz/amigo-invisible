/**
 * Tipos compartidos entre servidor y cliente.
 * Este archivo NO importa nada del servidor (es cliente-safe).
 */

export interface WishlistItem {
  id: string;
  text: string;
  url?: string;
}

export interface SentQuestion {
  question_text: string;
  answer_text: string | null;
  created_at: string;
  answered_at: string | null;
}

export interface ReceivedQuestion {
  id: string;
  question_text: string;
  answer_text: string | null;
  created_at: string;
  answered_at: string | null;
}

export interface TargetInfo {
  name: string;
  wishlist_items: WishlistItem[];
  wishlist_notes: string;
  sent_questions: SentQuestion[];
}

export interface ParticipantPayload {
  event: {
    title: string;
    event_date: string;
    budget: string;
    notes: string;
    is_drawn: boolean;
  };
  me: {
    name: string;
    has_revealed: boolean;
    wishlist_items: WishlistItem[];
    wishlist_notes: string;
  };
  target: TargetInfo | null;
  received_questions: ReceivedQuestion[];
}

/** Participante sanitizado para el panel del organizador (BLIND admin). */
export interface AdminParticipant {
  id: string;
  name: string;
  phone: string | null;
  token: string;
  has_revealed: boolean;
  has_wishlist: boolean;
  unanswered_questions_count: number;
}

export interface AdminEvent {
  id: string;
  title: string;
  event_date: string;
  budget: string;
  notes: string;
  is_drawn: boolean;
  invite_token: string;
  registration_open: boolean;
  created_at: string;
  participants: AdminParticipant[];
}

/** Estado público de un evento por su link de invitación (/sumarse). */
export interface JoinEventPayload {
  event: {
    title: string;
    event_date: string;
    budget: string;
    notes: string;
    is_drawn: boolean;
    registration_open: boolean;
  };
  registered_names: string[];
  participant_count: number;
  max_participants: number;
}

/** Vista privilegiada del organizador (solo post-sorteo). */
export interface AssignmentPair {
  giver: string;
  target: string;
  has_revealed: boolean;
}

/** Pre-arreglo del organizador: par fijado antes del sorteo. */
export interface AdminPrearrangement {
  id: string;
  giver_id: string;
  giver_name: string;
  target_id: string;
  target_name: string;
}

/**
 * Estado anónimo del muro (tabla event_statuses). Anonimato estructural:
 * no existe columna de autor ni de quien reacciona, y el payload del API
 * tampoco los lleva. `reactions` son conteos por emoji (jsonb).
 */
export type EventStatusMood = '👀' | '🎁' | '😂' | '🎄' | '🔥' | '🤫';
export type StatusReactionEmoji = '😂' | '👀' | '🔥' | '🎁';

export interface EventStatus {
  id: string;
  content: string;
  mood: EventStatusMood;
  reactions: Partial<Record<StatusReactionEmoji, number>>;
  created_at: string;
}

export interface ApiError {
  error: string;
  message: string;
}
