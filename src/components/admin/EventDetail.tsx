'use client';

import { useState } from 'react';
import { Dices, Link2, LoaderCircle, MessageCircle, Plus, Trash2, X } from 'lucide-react';

import GiftMascot from '@/components/GiftMascot';
import { apiCall } from '@/lib/client-api';
import type { AdminEvent, AdminParticipant } from '@/lib/types';
import { inviteMessage, participantLink, questionPingMessage, whatsappUrl } from '@/lib/whatsapp';

const ICON_PROPS = { strokeWidth: 2.5 } as const;

interface EventDetailProps {
  event: AdminEvent;
  onBack: () => void;
  onRefresh: () => Promise<AdminEvent[]>;
  showToast: (message: string) => void;
}

export default function EventDetail({ event, onBack, onRefresh, showToast }: EventDetailProps) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [confirmDraw, setConfirmDraw] = useState(false);
  const [drawing, setDrawing] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  const total = event.participants.length;
  const revealed = event.participants.filter((participant) => participant.has_revealed).length;
  const withWishlist = event.participants.filter((participant) => participant.has_wishlist).length;
  const pendingQuestions = event.participants.reduce(
    (sum, participant) => sum + participant.unanswered_questions_count,
    0,
  );

  const copyLink = async (participant: AdminParticipant) => {
    try {
      await navigator.clipboard.writeText(participantLink(participant.token));
      showToast('¡Link copiado!');
    } catch {
      showToast('No pudimos copiar el link. Probá de nuevo.');
    }
  };

  const handleAdd = async () => {
    if (adding || !name.trim()) return;
    setAdding(true);
    setAddError(null);
    const result = await apiCall(`/api/admin/events/${event.id}/participants`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: name.trim(), phone: phone.trim() }),
    });
    setAdding(false);
    if (result.ok) {
      setName('');
      setPhone('');
      await onRefresh();
    } else {
      setAddError(result.errorMessage ?? 'No se pudo agregar al participante.');
    }
  };

  const handleRemove = async (participant: AdminParticipant) => {
    if (removingId) return;
    setRemovingId(participant.id);
    const result = await apiCall(`/api/admin/participants/${participant.id}`, { method: 'DELETE' });
    setRemovingId(null);
    if (result.ok) {
      await onRefresh();
    } else {
      showToast(result.errorMessage ?? 'No se pudo borrar al participante.');
    }
  };

  const handleDraw = async () => {
    if (drawing) return;
    setDrawing(true);
    const result = await apiCall<{ drawn: boolean; assigned: number }>(
      `/api/admin/events/${event.id}/draw`,
      { method: 'POST' },
    );
    setDrawing(false);
    setConfirmDraw(false);
    if (result.ok) {
      await onRefresh();
      showToast('¡Sorteo listo! Ya podés mandar los links por WhatsApp.');
    } else {
      showToast(result.errorMessage ?? 'No se pudo hacer el sorteo.');
    }
  };

  return (
    <section className="mt-5">
      <button type="button" onClick={onBack} className="pasito-btn pasito-btn-sm">
        <X {...ICON_PROPS} className="h-4 w-4" /> Volver
      </button>

      <h2 className="font-display mt-4 text-2xl font-bold">{event.title}</h2>
      <div className="mt-2 flex flex-wrap gap-2">
        {event.event_date && <span className="pasito-chip">📅 {event.event_date}</span>}
        {event.budget && <span className="pasito-chip">💰 {event.budget}</span>}
        {event.is_drawn ? (
          <span className="pasito-chip bg-mint-soft">🎲 Sorteado</span>
        ) : (
          <span className="pasito-chip bg-sunny-soft">⏳ Sin sortear</span>
        )}
      </div>
      {event.notes && <p className="pasito-card bg-cream mt-3 px-4 py-3 text-sm">{event.notes}</p>}

      {!event.is_drawn ? (
        <>
          <div className="pasito-card mt-4 px-5 py-5">
            <p className="font-display font-bold">Agregar participante</p>
            <div className="mt-3 space-y-3">
              <input
                className="pasito-input"
                placeholder="Nombre y apellido"
                value={name}
                onChange={(changeEvent) => setName(changeEvent.target.value)}
                maxLength={80}
              />
              <input
                className="pasito-input"
                placeholder="WhatsApp (opcional, ej.: 5491122334455)"
                value={phone}
                onChange={(changeEvent) => setPhone(changeEvent.target.value)}
                maxLength={40}
                inputMode="tel"
              />
              {addError && <p className="text-sm font-bold text-coral">{addError}</p>}
              <button
                type="button"
                onClick={() => void handleAdd()}
                disabled={adding || !name.trim()}
                className="pasito-btn pasito-btn-mint w-full"
              >
                {adding ? (
                  <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" />
                ) : (
                  <Plus {...ICON_PROPS} className="h-5 w-5" />
                )}
                {adding ? 'Agregando…' : 'Agregar'}
              </button>
            </div>
          </div>

          <div className="pasito-card mt-4 px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-display font-bold">Participantes ({total})</p>
              <span className="pasito-chip">Máx. 50</span>
            </div>
            {total === 0 ? (
              <p className="mt-3 text-sm text-ink-soft">
                Todavía no hay nadie cargado. Agregá al menos 3 para poder sortear.
              </p>
            ) : (
              <ul className="mt-3 space-y-2">
                {event.participants.map((participant) => (
                  <li
                    key={participant.id}
                    className="flex items-center justify-between gap-2 rounded-2xl border-2 border-ink px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold">{participant.name}</p>
                      {participant.phone && <p className="text-xs text-ink-soft">📱 {participant.phone}</p>}
                    </div>
                    <div className="flex shrink-0 gap-2">
                      <button
                        type="button"
                        onClick={() => void copyLink(participant)}
                        className="pasito-btn pasito-btn-sm"
                        aria-label={`Copiar link de ${participant.name}`}
                      >
                        <Link2 {...ICON_PROPS} className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRemove(participant)}
                        disabled={removingId === participant.id}
                        className="pasito-btn pasito-btn-sm pasito-btn-coral"
                        aria-label={`Borrar a ${participant.name}`}
                      >
                        {removingId === participant.id ? (
                          <LoaderCircle {...ICON_PROPS} className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 {...ICON_PROPS} className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <button
            type="button"
            onClick={() => setConfirmDraw(true)}
            disabled={total < 3}
            className="pasito-btn pasito-btn-coral mt-4 w-full"
          >
            <Dices {...ICON_PROPS} className="h-6 w-6" />
            Hacer el sorteo ahora
          </button>
          {total < 3 && (
            <p className="mt-2 text-center text-sm font-bold text-coral">
              Necesitás al menos 3 participantes ({total}/3).
            </p>
          )}
        </>
      ) : (
        <>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="pasito-chip bg-coral-soft">
              👀 {revealed}/{total} ya espiaron
            </span>
            <span className="pasito-chip bg-mint-soft">
              📝 {withWishlist}/{total} cargaron wishlist
            </span>
            <span className="pasito-chip bg-sunny-soft">
              🔔 {pendingQuestions} pregunta(s) sin responder
            </span>
          </div>

          <ul className="mt-4 space-y-3">
            {event.participants.map((participant) => {
              const url = participantLink(participant.token);
              return (
                <li key={participant.id} className="pasito-card px-4 py-4">
                  <p className="font-display text-lg font-bold">{participant.name}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {participant.has_revealed ? (
                      <span className="pasito-chip bg-mint-soft">Ya espió ✅</span>
                    ) : (
                      <span className="pasito-chip bg-sunny-soft">Sin abrir 👀</span>
                    )}
                    {participant.has_wishlist ? (
                      <span className="pasito-chip bg-mint-soft">Wishlist lista 📝</span>
                    ) : (
                      <span className="pasito-chip bg-lilac-soft">Sin pistas ⏳</span>
                    )}
                    {participant.unanswered_questions_count > 0 && (
                      <span className="pasito-chip bg-coral-soft">
                        🔔 {participant.unanswered_questions_count} pregunta(s) sin responder
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <a
                      href={whatsappUrl(participant.phone, inviteMessage(participant.name, event.title, url))}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      className="pasito-btn pasito-btn-sm pasito-btn-mint"
                    >
                      <MessageCircle {...ICON_PROPS} className="h-4 w-4" /> Enviar link por WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => void copyLink(participant)}
                      className="pasito-btn pasito-btn-sm"
                    >
                      <Link2 {...ICON_PROPS} className="h-4 w-4" /> Copiar link
                    </button>
                    {participant.unanswered_questions_count > 0 && (
                      <a
                        href={whatsappUrl(participant.phone, questionPingMessage(participant.name, url))}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="pasito-btn pasito-btn-sm pasito-btn-sunny"
                      >
                        <MessageCircle {...ICON_PROPS} className="h-4 w-4" /> Avisar pregunta por WhatsApp
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {confirmDraw && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="pasito-card badge-pop w-full max-w-sm px-5 py-5 text-center">
            <div className="flex justify-center">
              <GiftMascot mood="detective" size={100} />
            </div>
            <h3 className="font-display mt-2 text-lg font-bold">¿Hacer el sorteo ahora?</h3>
            <p className="mt-2 text-sm text-ink-soft">
              Una vez sorteado no se puede deshacer, ni agregar ni borrar participantes.
            </p>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setConfirmDraw(false)} className="pasito-btn flex-1">
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleDraw()}
                disabled={drawing}
                className="pasito-btn pasito-btn-coral flex-1"
              >
                {drawing ? (
                  <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" />
                ) : (
                  <Dices {...ICON_PROPS} className="h-5 w-5" />
                )}
                {drawing ? 'Sorteando…' : '¡Sortear!'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
