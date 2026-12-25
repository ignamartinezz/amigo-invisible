'use client';

import { useCallback, useEffect, useState } from 'react';
import { Eye, ExternalLink, LoaderCircle, Send, Sparkles } from 'lucide-react';

import EventCountdown from '@/components/EventCountdown';
import EventStatusWall from '@/components/EventStatusWall';
import GiftMascot from '@/components/GiftMascot';
import HintsTab from '@/components/participant/HintsTab';
import ThemeToggle from '@/components/ThemeToggle';
import { apiCall } from '@/lib/client-api';
import type { ParticipantPayload, SentQuestion } from '@/lib/types';

const ICON_PROPS = { strokeWidth: 2.5 } as const;

type Phase = 'loading' | 'invalid' | 'error' | 'ready';
type Tab = 'gift' | 'hints';

async function celebrate(): Promise<void> {
  try {
    const confetti = (await import('canvas-confetti')).default;
    confetti({
      particleCount: 160,
      spread: 85,
      startVelocity: 45,
      origin: { y: 0.55 },
      colors: ['#FF5C5C', '#2EC4B6', '#FFD166', '#A78BFA'],
    });
  } catch {
    // Sin confetti no pasa nada: la fiesta sigue.
  }
}

function SentQuestionBubble({ question }: { question: SentQuestion }) {
  return (
    <div className="rounded-2xl border-2 border-ink bg-cream px-3 py-2">
      <p className="text-sm font-bold">🕵️ {question.question_text}</p>
      {question.answer_text ? (
        <p className="mt-1 rounded-xl bg-mint-soft px-2 py-1 text-sm">💬 {question.answer_text}</p>
      ) : (
        <p className="mt-1 text-xs font-bold text-ink-soft">Todavía no respondió…</p>
      )}
    </div>
  );
}

export default function ParticipantApp({ token }: { token: string }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [payload, setPayload] = useState<ParticipantPayload | null>(null);
  const [tab, setTab] = useState<Tab>('gift');
  const [hidden, setHidden] = useState(false);
  const [revealing, setRevealing] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [questionError, setQuestionError] = useState<string | null>(null);
  const [sendingQuestion, setSendingQuestion] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const load = useCallback(async () => {
    const result = await apiCall<ParticipantPayload>(`/api/p/${token}`);
    if (result.ok && result.data) {
      setPayload(result.data);
      setPhase('ready');
      setRefreshKey((key) => key + 1);
    } else if (result.status === 404) {
      setPhase('invalid');
    } else {
      setPhase('error');
    }
  }, [token]);

  // Carga inicial con el patrón IIFE async: react-hooks v7 no permite llamar
  // desde un efecto a una función del componente que haga setState.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await apiCall<ParticipantPayload>(`/api/p/${token}`);
      if (cancelled) return;
      if (result.ok && result.data) {
        setPayload(result.data);
        setPhase('ready');
        setRefreshKey((key) => key + 1);
      } else if (result.status === 404) {
        setPhase('invalid');
      } else {
        setPhase('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const unanswered = payload?.received_questions.filter((questionItem) => !questionItem.answer_text).length ?? 0;

  const handleReveal = async () => {
    if (revealing) return;
    setRevealing(true);
    setRevealError(null);
    const result = await apiCall<{ revealed: boolean }>(`/api/p/${token}/reveal`, { method: 'POST' });
    setRevealing(false);
    if (result.ok) {
      await celebrate();
      await load();
    } else {
      setRevealError(result.errorMessage ?? 'No pudimos destapar tu asignación. Probá de nuevo.');
    }
  };

  const handleAskQuestion = async () => {
    if (sendingQuestion || !question.trim()) return;
    setSendingQuestion(true);
    setQuestionError(null);
    const result = await apiCall(`/api/p/${token}/questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question_text: question.trim() }),
    });
    setSendingQuestion(false);
    if (result.ok) {
      setQuestion('');
      await load();
    } else {
      setQuestionError(result.errorMessage ?? 'No se pudo mandar la pregunta.');
    }
  };

  if (phase === 'loading') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
        <LoaderCircle {...ICON_PROPS} className="h-10 w-10 animate-spin text-ink-soft" />
      </main>
    );
  }

  if (phase === 'invalid') {
    return (
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <section className="pasito-card px-6 py-8 text-center">
          <div className="flex justify-center">
            <GiftMascot mood="shrug" size={140} />
          </div>
          <h1 className="font-display mt-4 text-2xl font-bold">Uy… este link no es válido 🙈</h1>
          <p className="mt-2 text-ink-soft">
            Puede que esté mal copiado o que el evento se haya borrado. Pedile al organizador que te reenvíe tu
            link secreto por WhatsApp.
          </p>
        </section>
      </main>
    );
  }

  if (phase === 'error' || !payload) {
    return (
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <section className="pasito-card px-6 py-8 text-center">
          <div className="flex justify-center">
            <GiftMascot mood="shrug" size={120} />
          </div>
          <h1 className="font-display mt-4 text-xl font-bold">No pudimos cargar tu link 😅</h1>
          <p className="mt-2 text-ink-soft">Probá refrescar la página en un momento.</p>
          <button type="button" onClick={() => void load()} className="pasito-btn pasito-btn-mint mt-4">
            Reintentar
          </button>
        </section>
      </main>
    );
  }

  const { event, me, target } = payload;

  return (
    <main className="mx-auto max-w-md px-4 pb-16 pt-6">
      <header>
        <div className="flex items-start justify-between gap-3">
          <h1 className="font-display min-w-0 flex-1 break-words text-3xl font-bold">¡Hola, {me.name}!</h1>
          <ThemeToggle />
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <span className="pasito-chip pasito-chip-data bg-coral-soft">🎁 {event.title}</span>
          {event.event_date && <span className="pasito-chip pasito-chip-data">📅 {event.event_date}</span>}
          {event.budget && <span className="pasito-chip pasito-chip-data">💰 {event.budget}</span>}
        </div>
      </header>

      <div className="mt-4">
        <EventCountdown compact eventDate={event.event_date} eventTitle={event.title} />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setTab('gift')}
          className={`pasito-btn ${tab === 'gift' ? 'bg-coral-soft' : ''}`}
        >
          🎁 A quién regalo
        </button>
        <button
          type="button"
          onClick={() => setTab('hints')}
          className={`pasito-btn relative ${tab === 'hints' ? 'bg-mint-soft' : ''}`}
        >
          💝 Sugerencias para mi regalo 🎁
          {unanswered > 0 && (
            <span className="badge-pop absolute -right-2 -top-2 flex h-7 min-w-7 items-center justify-center rounded-full border-2 border-ink bg-coral px-1.5 text-sm font-extrabold text-white">
              {unanswered}
            </span>
          )}
        </button>
      </div>

      {tab === 'gift' ? (
        <section className="mt-5 space-y-4">
          {!event.is_drawn ? (
            <div className="pasito-card bg-sunny-soft px-5 py-6 text-center">
              <div className="flex justify-center">
                <GiftMascot mood="idle" size={120} />
              </div>
              <p className="font-display mt-2 text-lg font-bold">Todavía no se hizo el sorteo…</p>
              <p className="mt-1 text-ink-soft">
                Pero ya podés ir tirando pistas de regalo para tu Amigo Invisible 🎁
              </p>
              <button type="button" onClick={() => setTab('hints')} className="pasito-btn pasito-btn-mint mt-4">
                <Sparkles {...ICON_PROPS} className="h-5 w-5" /> Cargar mis sugerencias 💝
              </button>
            </div>
          ) : !me.has_revealed ? (
            <div className="pasito-card bg-coral-soft px-5 py-6 text-center">
              <div className="mascot-vibrate flex justify-center">
                <GiftMascot mood="idle" size={130} />
              </div>
              <p className="font-display mt-2 text-xl font-bold">Tu Amigo Invisible te está esperando…</p>
              <p className="mt-1 text-ink-soft">
                Tocá el botón cuando estés solo/a y sin curiosos mirando la pantalla 👀
              </p>
              {revealError && <p className="mt-2 text-sm font-bold text-coral">{revealError}</p>}
              <button
                type="button"
                onClick={() => void handleReveal()}
                disabled={revealing}
                className="pasito-btn pasito-btn-coral mt-4 w-full text-xl"
              >
                {revealing ? (
                  <LoaderCircle {...ICON_PROPS} className="h-6 w-6 animate-spin" />
                ) : (
                  '🎁'
                )}
                {revealing ? 'Destapando…' : '¡Destapar mi Amigo Invisible!'}
              </button>
            </div>
          ) : target ? (
            <>
              <div className={`pasito-card px-5 py-6 text-center ${hidden ? '' : 'bg-sunny-soft'}`}>
                {hidden ? (
                  <>
                    <div className="flex justify-center">
                      <GiftMascot mood="shrug" size={110} />
                    </div>
                    <p className="font-display mt-2 text-lg font-bold">🙈 ¡Oculto!</p>
                    <p className="mt-1 text-sm text-ink-soft">Nadie está mirando… ¿no?</p>
                    <button type="button" onClick={() => setHidden(false)} className="pasito-btn pasito-btn-sunny mt-4">
                      <Eye {...ICON_PROPS} className="h-5 w-5" /> 👀 Volver a ver
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-sm font-extrabold uppercase tracking-wide text-ink-soft">Le regalás a</p>
                    <p className="font-display mt-1 text-4xl font-bold text-coral">{target.name} 🎁</p>
                    <button type="button" onClick={() => setHidden(true)} className="pasito-btn pasito-btn-sm mt-4">
                      🙈 Ocultar (viene alguien)
                    </button>
                  </>
                )}
              </div>

              {event.notes && <p className="pasito-card bg-cream px-4 py-3 text-sm">{event.notes}</p>}

              <div className="pasito-card px-5 py-5">
                <p className="font-display text-lg font-bold">✨ Pistas de {target.name}</p>
                {target.wishlist_items.length === 0 && !target.wishlist_notes ? (
                  <div className="mt-3 text-center">
                    <div className="flex justify-center">
                      <GiftMascot mood="shrug" size={90} />
                    </div>
                    <p className="mt-2 text-sm text-ink-soft">
                      Todavía no tiró pistas… ¡mandale una pregunta anónima para apurarlo!
                    </p>
                  </div>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {target.wishlist_items.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 rounded-2xl border-2 border-ink bg-lilac-soft px-3 py-2"
                      >
                        <span className="font-bold">{item.text}</span>
                        {item.url && (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer nofollow"
                            className="pasito-btn pasito-btn-sm"
                            aria-label="Abrir link del regalo"
                          >
                            <ExternalLink {...ICON_PROPS} className="h-4 w-4" />
                          </a>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
                {target.wishlist_notes && (
                  <p className="mt-3 rounded-2xl border-2 border-ink bg-cream px-3 py-2 text-sm">
                    🗒️ {target.wishlist_notes}
                  </p>
                )}
              </div>

              <div className="pasito-card bg-lilac-soft px-5 py-5">
                <div className="flex items-center gap-3">
                  <GiftMascot mood="detective" size={72} />
                  <div>
                    <p className="font-display text-lg font-bold">Preguntar en modo ninja 🕵️</p>
                    <p className="text-xs text-ink-soft">Tu nombre nunca viaja con la pregunta.</p>
                  </div>
                </div>
                <textarea
                  className="pasito-input mt-3"
                  placeholder={`Ej.: ¿Qué talle usás, ${target.name}? 😜`}
                  value={question}
                  onChange={(changeEvent) => setQuestion(changeEvent.target.value)}
                  maxLength={300}
                  rows={3}
                />
                <div className="mt-1 flex items-center justify-between gap-2">
                  {questionError ? (
                    <p className="text-sm font-bold text-coral">{questionError}</p>
                  ) : (
                    <span />
                  )}
                  <span className="text-xs font-bold text-ink-soft">{question.length}/300</span>
                </div>
                <button
                  type="button"
                  onClick={() => void handleAskQuestion()}
                  disabled={sendingQuestion || !question.trim()}
                  className="pasito-btn pasito-btn-mint mt-3 w-full"
                >
                  {sendingQuestion ? (
                    <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" />
                  ) : (
                    <Send {...ICON_PROPS} className="h-5 w-5" />
                  )}
                  {sendingQuestion ? 'Mandando…' : 'Mandar pregunta'}
                </button>

                {target.sent_questions.length > 0 && (
                  <div className="mt-4 space-y-2">
                    <p className="font-bold">Tus preguntas:</p>
                    {target.sent_questions.map((sentQuestion, index) => (
                      <SentQuestionBubble key={`${sentQuestion.created_at}-${index}`} question={sentQuestion} />
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="pasito-card px-5 py-6 text-center">
              <div className="flex justify-center">
                <GiftMascot mood="shrug" size={110} />
              </div>
              <p className="font-display mt-2 text-lg font-bold">
                Ya destapaste, pero tu emparejamiento se está cargando.
              </p>
              <button type="button" onClick={() => void load()} className="pasito-btn mt-4">
                Refrescar
              </button>
            </div>
          )}
        </section>
      ) : (
        <HintsTab key={refreshKey} token={token} payload={payload} onRefresh={load} />
      )}

      {/* Recuadro siempre visible: chismes y estados anónimos de la familia */}
      <EventStatusWall token={token} />
    </main>
  );
}
