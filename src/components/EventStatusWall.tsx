'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { LoaderCircle, Send } from 'lucide-react';

import { apiCall } from '@/lib/client-api';
import type { EventStatus, EventStatusMood, StatusReactionEmoji } from '@/lib/types';
import GiftMascot from '@/components/GiftMascot';

/**
 * Muro de estados anónimos del evento (recuadro siempre visible debajo de
 * la pestaña activa en /p/[token]). Compositor rápido + reacciones tocables
 * con toggle optimista (rollback si falla la API) + "ver todos / mostrar
 * menos". Estética Pasito en Modo Claro y Modo Noche.
 */

const MOODS: EventStatusMood[] = ['👀', '🎁', '😂', '🎄', '🔥', '🤫'];

const REACTION_EMOJIS: StatusReactionEmoji[] = ['😂', '👀', '🔥', '🎁'];

/** Fondo pastel por mood (tokens translúcidos legibles en ambos modos). */
const MOOD_BG: Record<EventStatusMood, string> = {
  '👀': 'bg-lilac-soft',
  '🎁': 'bg-coral-soft',
  '😂': 'bg-sunny-soft',
  '🎄': 'bg-mint-soft',
  '🔥': 'bg-coral-soft',
  '🤫': 'bg-lilac-soft',
};

const PLACEHOLDERS = [
  'Ej: Ya compré el regalo, preparate 👀',
  'Ej: Dudo entre dos cosas, ayudaaa',
  'Ej: El que sepa algo que hable ahora o calle para siempre 🤫',
  'Ej: Ojalá me toque alguien que cocine bien',
];

const REACTIONS_KEY = 'amigo-invisible-reactions';
const MAX_CHARS = 180;
const DEFAULT_VISIBLE = 4;

interface StatusReactionState {
  [statusId: string]: Set<StatusReactionEmoji>;
}

/** Hora relativa rioplatense: recién / hace N min / hace N hs / ayer. */
function tiempoRelativo(createdAt: string): string {
  const then = new Date(createdAt).getTime();
  if (Number.isNaN(then)) return '';
  const diffMs = Date.now() - then;
  const min = Math.floor(diffMs / 60_000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const hs = Math.floor(min / 60);
  if (hs < 24) return hs === 1 ? 'hace 1 hs' : `hace ${hs} hs`;
  const dias = Math.floor(min / (60 * 24));
  if (dias === 1) return 'ayer';
  return `hace ${dias} días`;
}

function leerReacciones(): StatusReactionState {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(REACTIONS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string[]>;
    const out: StatusReactionState = {};
    for (const [key, emojis] of Object.entries(parsed)) {
      if (!Array.isArray(emojis)) continue;
      const set = new Set<StatusReactionEmoji>();
      for (const emoji of emojis) {
        if ((REACTION_EMOJIS as string[]).includes(emoji)) set.add(emoji as StatusReactionEmoji);
      }
      if (set.size > 0) out[key.split(':')[0]] = set;
    }
    return out;
  } catch {
    return {};
  }
}

function guardarReacciones(state: StatusReactionState): void {
  try {
    const flat: Record<string, string[]> = {};
    for (const [statusId, emojis] of Object.entries(state)) {
      for (const emoji of emojis) {
        const key = `${statusId}:${emoji}`;
        flat[key] = [emoji];
      }
    }
    window.localStorage.setItem(REACTIONS_KEY, JSON.stringify(flat));
  } catch {
    // localStorage lleno o bloqueado: la UI sigue igual (solo se pierde el highlight).
  }
}

interface EventStatusWallProps {
  token: string;
}

export default function EventStatusWall({ token }: EventStatusWallProps) {
  const [statuses, setStatuses] = useState<EventStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [tableMissing, setTableMissing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [mood, setMood] = useState<EventStatusMood>('👀');
  const [content, setContent] = useState('');
  const [sending, setSending] = useState(false);
  const [postError, setPostError] = useState<string | null>(null);

  const [showAll, setShowAll] = useState(false);
  const [myReactions, setMyReactions] = useState<StatusReactionState>({});

  const cargar = useCallback(async () => {
    const result = await apiCall<{ statuses: EventStatus[] }>(`/api/p/${token}/statuses`);
    setMyReactions(leerReacciones());
    setLoading(false);
    if (result.ok && result.data) {
      setStatuses(result.data.statuses);
      setTableMissing(false);
      return;
    }
    if (result.status === 503) setTableMissing(true);
    setLoadError(result.errorMessage ?? 'No se pudo cargar el muro.');
  }, [token]);

  // Carga inicial con el patrón IIFE async: react-hooks v7 no permite llamar
  // desde un efecto a una función del componente que haga setState.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await apiCall<{ statuses: EventStatus[] }>(`/api/p/${token}/statuses`);
      if (cancelled) return;
      setMyReactions(leerReacciones());
      setLoading(false);
      if (result.ok && result.data) {
        setStatuses(result.data.statuses);
        setTableMissing(false);
        return;
      }
      if (result.status === 503) setTableMissing(true);
      setLoadError(result.errorMessage ?? 'No se pudo cargar el muro.');
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const puedenPublicar = content.trim().length >= 2 && !sending;

  const publicar = async () => {
    if (!puedenPublicar) return;
    setSending(true);
    setPostError(null);
    // Optimista: lo cuelgo al tope enseguida; si la API falla, lo saco.
    const provisional: EventStatus = {
      id: `tmp-${Date.now()}`,
      content: content.trim(),
      mood,
      reactions: {},
      created_at: new Date().toISOString(),
    };
    setStatuses((prev) => [provisional, ...prev]);
    const result = await apiCall<EventStatus>(`/api/p/${token}/statuses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: content.trim(), mood }),
    });
    setSending(false);
    if (result.ok && result.data) {
      setContent('');
      setStatuses((prev) =>
        prev.map((status) => (status.id === provisional.id ? result.data! : status)),
      );
    } else {
      setStatuses((prev) => prev.filter((status) => status.id !== provisional.id));
      setPostError(result.errorMessage ?? 'No se pudo publicar el estado.');
    }
  };

  const reaccionar = async (status: EventStatus, emoji: StatusReactionEmoji) => {
    const activo = myReactions[status.id]?.has(emoji) ?? false;
    const action = activo ? 'remove' : 'add';

    // Optimista: ajusto el highlight y el conteo ya mismo (con rollback).
    const prevSet = myReactions[status.id] ?? new Set<StatusReactionEmoji>();
    const nextSet = new Set(prevSet);
    if (action === 'add') nextSet.add(emoji);
    else nextSet.delete(emoji);
    const nextMine: StatusReactionState = { ...myReactions, [status.id]: nextSet };
    setMyReactions(nextMine);
    guardarReacciones(nextMine);
    setStatuses((prev) =>
      prev.map((item) => {
        if (item.id !== status.id) return item;
        const base = item.reactions[emoji] ?? 0;
        const nextCount = Math.max(0, base + (action === 'add' ? 1 : -1));
        const reactions = { ...item.reactions };
        if (nextCount > 0) reactions[emoji] = nextCount;
        else delete reactions[emoji];
        return { ...item, reactions };
      }),
    );

    const result = await apiCall<{ id: string; reactions: EventStatus['reactions'] }>(
      `/api/p/${token}/statuses/${status.id}/react`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ emoji, action }),
      },
    );
    if (result.ok && result.data) {
      // El servidor manda los conteos reales: sincronizo.
      setStatuses((prev) =>
        prev.map((item) =>
          item.id === status.id ? { ...item, reactions: result.data!.reactions ?? {} } : item,
        ),
      );
      return;
    }
    if (result.status === 404) {
      // El estado se borró (moderación): lo saco de la lista.
      setStatuses((prev) => prev.filter((item) => item.id !== status.id));
    } else {
      // Rollback: revierto el highlight y me re-sincronizo con el servidor.
      setMyReactions({ ...myReactions, [status.id]: prevSet });
      void cargar();
    }
  };

  const placeholder = useMemo(
    () => PLACEHOLDERS[statuses.length % PLACEHOLDERS.length],
    [statuses.length],
  );

  const visibles = showAll ? statuses : statuses.slice(0, DEFAULT_VISIBLE);

  return (
    <section aria-label="Muro de estados anónimos" className="mt-5">
      <div className="pasito-card px-5 py-5">
        <h2 className="font-display text-xl font-bold">📣 Chismes y estados anónimos</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Dejá un mensaje para toda la familia sin decir quién sos
        </p>

        {/* Compositor rápido */}
        <div className="mt-4">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Mood del estado">
            {MOODS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                role="radio"
                aria-checked={mood === emoji}
                onClick={() => setMood(emoji)}
                className={`pasito-chip pasito-chip-data select-none text-xl ${mood === emoji ? 'bg-sunny-soft ring-2 ring-ink' : ''}`}
              >
                {emoji}
              </button>
            ))}
          </div>
          <div className="mt-3">
            <textarea
              value={content}
              onChange={(changeEvent) => setContent(changeEvent.target.value.slice(0, MAX_CHARS))}
              placeholder={placeholder}
              rows={2}
              maxLength={MAX_CHARS}
              className="pasito-input w-full resize-none"
              aria-label="Tu estado anónimo"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className={`text-xs font-bold ${content.length > MAX_CHARS - 20 ? 'text-coral' : 'text-ink-soft'}`}>
                {content.length}/{MAX_CHARS}
              </span>
              <button
                type="button"
                onClick={() => void publicar()}
                disabled={!puedenPublicar}
                className="pasito-btn pasito-btn-mint pasito-btn-sm"
              >
                {sending ? (
                  <LoaderCircle className="h-5 w-5 animate-spin" strokeWidth={2.5} />
                ) : (
                  <Send className="h-5 w-5" strokeWidth={2.5} />
                )}
                🕵️ Publicar en secreto
              </button>
            </div>
            {postError && <p className="mt-2 text-sm font-bold text-coral">{postError}</p>}
          </div>
        </div>

        {/* Lista de estados */}
        <div className="mt-4">
          {loading ? (
            <div className="flex justify-center py-6">
              <LoaderCircle className="h-7 w-7 animate-spin text-ink-soft" strokeWidth={2.5} />
            </div>
          ) : tableMissing ? (
            <p className="pasito-card bg-sunny-soft px-4 py-3 text-sm font-bold">
              El muro todavía no está listo en la base: falta crear la tabla event_statuses
              en Supabase. Avisale al organizador 😉
            </p>
          ) : statuses.length === 0 ? (
            <div className="py-5 text-center">
              <div className="flex justify-center">
                <GiftMascot mood="detective" size={110} />
              </div>
              <p className="mt-2 text-sm font-bold">Todavía nadie tiró ningún estado…</p>
              <p className="text-sm text-ink-soft">¡rompé el hielo en secreto! 🕵️</p>
            </div>
          ) : (
            <>
              {loadError && <p className="mb-2 text-xs font-bold text-coral">{loadError}</p>}
              <ul className="space-y-2">
                {visibles.map((status) => (
                  <li key={status.id} className={`rounded-2xl border-2 border-ink px-3 py-2 ${MOOD_BG[status.mood] ?? 'bg-lilac-soft'}`}>
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 break-words text-sm font-bold">
                        <span className="mr-1 text-lg">{status.mood}</span>
                        {status.content}
                      </p>
                      <span className="shrink-0 text-xs text-ink-soft">
                        {tiempoRelativo(status.created_at)}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {REACTION_EMOJIS.map((emoji) => {
                        const count = status.reactions[emoji] ?? 0;
                        const activa = myReactions[status.id]?.has(emoji) ?? false;
                        return (
                          <button
                            key={emoji}
                            type="button"
                            onClick={() => void reaccionar(status, emoji)}
                            aria-pressed={activa}
                            aria-label={`${actionLabel(emoji)} ${emoji}`}
                            className={`rounded-full border-2 border-ink px-2 py-0.5 text-xs font-bold transition-transform active:scale-95 ${
                              activa ? 'bg-sunny text-ink' : 'bg-surface'
                            }`}
                          >
                            {emoji}
                            {count > 0 && <span className="ml-1">{count}</span>}
                          </button>
                        );
                      })}
                    </div>
                  </li>
                ))}
              </ul>
              {statuses.length > DEFAULT_VISIBLE && (
                <div className="mt-3 text-center">
                  <button
                    type="button"
                    onClick={() => setShowAll((prev) => !prev)}
                    className="pasito-btn pasito-btn-sm"
                  >
                    {showAll ? 'Mostrar menos' : `Ver todos los estados (${statuses.length})`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function actionLabel(emoji: StatusReactionEmoji): string {
  switch (emoji) {
    case '😂':
      return 'Reír';
    case '👀':
      return 'Sospechar';
    case '🔥':
      return 'Encender';
    case '🎁':
      return 'Regalar';
  }
}
