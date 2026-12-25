'use client';

import { useState } from 'react';
import { LoaderCircle, Plus, Send, Trash2 } from 'lucide-react';

import { apiCall } from '@/lib/client-api';
import type { ParticipantPayload, WishlistItem } from '@/lib/types';

const ICON_PROPS = { strokeWidth: 2.5 } as const;

interface HintsTabProps {
  token: string;
  payload: ParticipantPayload;
  onRefresh: () => Promise<void>;
}

const MAX_ITEMS = 10;

export default function HintsTab({ token, payload, onRefresh }: HintsTabProps) {
  const { me, received_questions } = payload;

  const [items, setItems] = useState<WishlistItem[]>(me.wishlist_items);
  const [notes, setNotes] = useState(me.wishlist_notes);
  const [saving, setSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [answeringId, setAnsweringId] = useState<string | null>(null);
  const [answerError, setAnswerError] = useState<string | null>(null);

  // El estado local nace del payload y se re-sincroniza por remount (el padre
  // le pasa una key nueva en cada refresh), no con un efecto.

  const addItem = () => {
    if (items.length >= MAX_ITEMS) return;
    setItems((current) => [...current, { id: crypto.randomUUID(), text: '', url: '' }]);
  };

  const updateItem = (id: string, patch: Partial<WishlistItem>) => {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  };

  const removeItem = (id: string) => {
    setItems((current) => current.filter((item) => item.id !== id));
  };

  const handleSave = async () => {
    if (saving) return;
    // Las pistas vacías no viajan al servidor.
    const clean = items
      .map((item) => ({ id: item.id, text: item.text.trim(), url: (item.url ?? '').trim() }))
      .filter((item) => item.text.length > 0)
      .slice(0, MAX_ITEMS);

    setSaving(true);
    setSaveError(null);
    const result = await apiCall(`/api/p/${token}/wishlist`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wishlist_items: clean, wishlist_notes: notes.trim() }),
    });
    setSaving(false);
    if (result.ok) {
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 2200);
      await onRefresh();
    } else {
      setSaveError(result.errorMessage ?? 'No se pudieron guardar tus pistas.');
    }
  };

  const handleAnswer = async (questionId: string) => {
    const text = (answers[questionId] ?? '').trim();
    if (!text || answeringId) return;
    setAnsweringId(questionId);
    setAnswerError(null);
    const result = await apiCall(`/api/p/${token}/questions/${questionId}/answer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answer_text: text }),
    });
    setAnsweringId(null);
    if (result.ok) {
      setAnswers((current) => {
        const next = { ...current };
        delete next[questionId];
        return next;
      });
      await onRefresh();
    } else {
      setAnswerError(result.errorMessage ?? 'No se pudo enviar la respuesta.');
    }
  };

  return (
    <section className="mt-5 space-y-4">
      {/* Bandeja de preguntas recibidas */}
      <div className="pasito-card px-5 py-5">
        <p className="font-display text-lg font-bold">🕵️ Tu Amigo Invisible te pregunta</p>
        {received_questions.length === 0 ? (
          <p className="mt-2 text-sm text-ink-soft">Todavía no te llegó ninguna pregunta. ¡Tranqui!</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {received_questions.map((question) => (
              <li key={question.id} className="rounded-2xl border-2 border-ink bg-lilac-soft px-3 py-3">
                <p className="text-sm font-bold">🤫 {question.question_text}</p>
                {question.answer_text ? (
                  <p className="mt-2 rounded-xl bg-mint-soft px-2 py-1 text-sm">
                    💬 Tu respuesta: {question.answer_text}
                  </p>
                ) : (
                  <>
                    <textarea
                      className="pasito-input mt-2"
                      placeholder="Escribí tu respuesta…"
                      rows={2}
                      maxLength={300}
                      value={answers[question.id] ?? ''}
                      onChange={(changeEvent) =>
                        setAnswers((current) => ({ ...current, [question.id]: changeEvent.target.value }))
                      }
                    />
                    <button
                      type="button"
                      onClick={() => void handleAnswer(question.id)}
                      disabled={answeringId === question.id || !(answers[question.id] ?? '').trim()}
                      className="pasito-btn pasito-btn-mint pasito-btn-sm mt-2"
                    >
                      {answeringId === question.id ? (
                        <LoaderCircle {...ICON_PROPS} className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send {...ICON_PROPS} className="h-4 w-4" />
                      )}
                      Responder
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
        {answerError && <p className="mt-2 text-sm font-bold text-coral">{answerError}</p>}
      </div>

      {/* Editor de wishlist */}
      <div className="pasito-card bg-mint-soft px-5 py-5">
        <p className="font-display text-lg font-bold">💝 Sugerencias para mi regalo 🎁</p>
        <p className="mt-1 text-xs text-ink-soft">Ayudá a tu Amigo Invisible: hasta 10 pistas con link opcional.</p>

        <ul className="mt-3 space-y-2">
          {items.map((item) => (
            <li key={item.id} className="space-y-1 rounded-2xl border-2 border-ink bg-cream px-3 py-2">
              <div className="flex items-center gap-2">
                <input
                  className="pasito-input"
                  placeholder="Ej.: Un mate de calabaza"
                  value={item.text}
                  onChange={(changeEvent) => updateItem(item.id, { text: changeEvent.target.value })}
                  maxLength={200}
                />
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  className="pasito-btn pasito-btn-sm pasito-btn-coral shrink-0"
                  aria-label="Quitar pista"
                >
                  <Trash2 {...ICON_PROPS} className="h-4 w-4" />
                </button>
              </div>
              <input
                className="pasito-input text-sm"
                placeholder="Link opcional (https://…)"
                value={item.url ?? ''}
                onChange={(changeEvent) => updateItem(item.id, { url: changeEvent.target.value })}
                maxLength={500}
                inputMode="url"
              />
            </li>
          ))}
        </ul>

        {items.length < MAX_ITEMS ? (
          <button type="button" onClick={addItem} className="pasito-btn pasito-btn-sm mt-3">
            <Plus {...ICON_PROPS} className="h-4 w-4" /> Agregar pista
          </button>
        ) : (
          <p className="mt-3 text-sm font-bold text-ink-soft">Máximo {MAX_ITEMS} pistas.</p>
        )}

        <textarea
          className="pasito-input mt-3"
          placeholder="Talles, gustos o qué NO regalar"
          value={notes}
          onChange={(changeEvent) => setNotes(changeEvent.target.value)}
          maxLength={500}
          rows={3}
        />
        {saveError && <p className="mt-2 text-sm font-bold text-coral">{saveError}</p>}
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="pasito-btn pasito-btn-mint mt-3 w-full"
        >
          {saving ? <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" /> : null}
          {savedFlash ? '¡Guardado!' : 'Guardar mis pistas'}
        </button>
      </div>
    </section>
  );
}
