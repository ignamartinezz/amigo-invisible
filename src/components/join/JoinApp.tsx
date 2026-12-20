'use client';

import { useEffect, useState } from 'react';
import { LoaderCircle, Send } from 'lucide-react';

import EventCountdown from '@/components/EventCountdown';
import GiftMascot from '@/components/GiftMascot';
import ThemeToggle from '@/components/ThemeToggle';
import { apiCall } from '@/lib/client-api';
import type { JoinEventPayload } from '@/lib/types';

const ICON_PROPS = { strokeWidth: 2.5 } as const;

type Phase = 'loading' | 'invalid' | 'ready';

const SOFT_STYLES = ['bg-coral-soft', 'bg-mint-soft', 'bg-sunny-soft', 'bg-lilac-soft'];

/** Chips festivos con los nombres anotados (solo nombres, nunca contactos). */
function RegisteredChips({ names }: { names: string[] }) {
  if (names.length === 0) {
    return <p className="mt-3 text-sm text-ink-soft">Todavía no se anotó nadie. ¡Sé el primero!</p>;
  }
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {names.map((registeredName, index) => (
        <span key={`${registeredName}-${index}`} className={`pasito-chip ${SOFT_STYLES[index % 4]}`}>
          {registeredName}
        </span>
      ))}
    </div>
  );
}

/**
 * Pantalla pública de inscripción por link compartido. Cero datos sensibles:
 * el backend solo manda título/fecha/presupuesto/notas, estado y nombres.
 */
export default function JoinApp({ inviteToken }: { inviteToken: string }) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [payload, setPayload] = useState<JoinEventPayload | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Carga inicial con el patrón IIFE async dentro del efecto (nada de
  // setState en el cuerpo: cada re-render no vuelve a pedir datos).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const result = await apiCall<JoinEventPayload>(`/api/join/${inviteToken}`);
      if (cancelled) return;
      if (result.ok && result.data) {
        setPayload(result.data);
        setPhase('ready');
      } else {
        setPhase('invalid');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [inviteToken]);

  const handleSubmit = async () => {
    if (submitting || name.trim().length < 2) return;
    setSubmitting(true);
    setError(null);
    setBanner(null);
    const result = await apiCall<{ ok: boolean; name: string; registered_names: string[] }>(
      `/api/join/${inviteToken}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), phone: phone.trim() }),
      },
    );
    setSubmitting(false);
    const data = result.data;
    if (result.ok && data) {
      setPayload((current) =>
        current
          ? {
              ...current,
              registered_names: data.registered_names,
              participant_count: data.registered_names.length,
            }
          : current,
      );
      // Multi-alta sin fricción: banner alegre y inputs listos para el siguiente.
      setBanner(`¡Listo! Sumamos a ${data.name} 🎉`);
      setName('');
      setPhone('');
    } else {
      setError(result.errorMessage ?? 'No pudimos anotarte. Probá de nuevo en un momento.');
    }
  };

  if (phase === 'loading') {
    return (
      <main className="relative mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
        <LoaderCircle {...ICON_PROPS} className="h-10 w-10 animate-spin text-ink-soft" />
      </main>
    );
  }

  if (phase === 'invalid' || !payload) {
    return (
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <section className="pasito-card px-6 py-8 text-center">
          <div className="flex justify-center">
            <GiftMascot mood="shrug" size={140} />
          </div>
          <h1 className="font-display mt-4 text-2xl font-bold">Uy… este link no funciona 🙈</h1>
          <p className="mt-2 text-ink-soft">
            No existe o fue renovado por el organizador. Pedile a quien te lo mandó que te reenvíe el link nuevo.
          </p>
        </section>
      </main>
    );
  }

  const { event, registered_names: names, participant_count } = payload;
  const closedByDraw = event.is_drawn;
  const closedByPause = !event.registration_open;

  return (
    <main className="relative mx-auto min-h-dvh max-w-md px-4 pb-16 pt-6">
      <div className="absolute right-4 top-4">
        <ThemeToggle />
      </div>

      <div className="flex justify-center">
        <GiftMascot mood="idle" size={110} />
      </div>
      <h1 className="font-display mt-2 break-words text-center text-3xl font-bold">{event.title}</h1>
      <div className="mt-3 flex flex-wrap justify-center gap-2">
        {event.event_date && <span className="pasito-chip pasito-chip-data">📅 {event.event_date}</span>}
        {event.budget && <span className="pasito-chip pasito-chip-data">💰 {event.budget}</span>}
        <span className="pasito-chip bg-lilac-soft">👥 {participant_count}/50 anotados</span>
      </div>
      {event.notes && <p className="pasito-card bg-cream mt-3 px-4 py-3 text-sm">{event.notes}</p>}

      <div className="mt-4">
        <EventCountdown compact eventDate={event.event_date} eventTitle={event.title} />
      </div>

      {closedByDraw || closedByPause ? (
        <div className="pasito-card mt-4 bg-sunny-soft px-5 py-6 text-center">
          <div className="flex justify-center">
            <GiftMascot mood={closedByDraw ? 'happy' : 'idle'} size={110} />
          </div>
          {closedByDraw ? (
            <p className="font-display mt-2 text-lg font-bold">
              🔒 ¡El sorteo ya se hizo! Esperá que el organizador te mande tu link secreto por WhatsApp 🎁
            </p>
          ) : (
            <p className="font-display mt-2 text-lg font-bold">
              ⏸️ La lista de inscripción está cerrada por el momento. Consultale al organizador
            </p>
          )}
        </div>
      ) : (
        <div className="pasito-card mt-4 bg-mint-soft px-5 py-5">
          <p className="font-display text-lg font-bold">Anotar a alguien</p>
          <p className="mt-1 text-sm text-ink-soft">
            Anotate vos y, si querés, también podés anotar a otros familiares (pareja, abuelos, chicos, etc.)
          </p>
          <div className="mt-3 space-y-3">
            <input
              className="pasito-input"
              placeholder="Nombre o apodo (ej.: Tío Martín)"
              value={name}
              onChange={(changeEvent) => setName(changeEvent.target.value)}
              maxLength={60}
            />
            <input
              className="pasito-input"
              placeholder="WhatsApp (opcional): 5491122334455"
              value={phone}
              onChange={(changeEvent) => setPhone(changeEvent.target.value)}
              maxLength={40}
              inputMode="tel"
            />
            <p className="text-xs font-bold text-ink-soft">
              El WhatsApp sirve para que el organizador te mande tu link secreto más rápido.
            </p>
            {error && <p className="text-sm font-bold text-coral">{error}</p>}
            {banner && (
              <p className="badge-pop rounded-2xl border-2 border-ink bg-sunny-soft px-3 py-2 text-sm font-bold">
                {banner}
              </p>
            )}
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={submitting || name.trim().length < 2}
              className="pasito-btn pasito-btn-mint w-full"
            >
              {submitting ? (
                <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" />
              ) : (
                <Send {...ICON_PROPS} className="h-5 w-5" />
              )}
              {submitting ? 'Anotando…' : '✨ Anotar en el sorteo'}
            </button>
            <p className="text-xs font-bold text-ink-soft">
              Cuando el organizador inicie el juego, te va a mandar tu link secreto por WhatsApp.
            </p>
          </div>
        </div>
      )}

      <div className="pasito-card mt-4 px-5 py-5">
        <p className="font-display font-bold">Ya están anotados ({names.length})</p>
        <RegisteredChips names={names} />
      </div>
    </main>
  );
}
