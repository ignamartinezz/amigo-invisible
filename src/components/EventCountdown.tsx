'use client';

import { useEffect, useMemo, useState } from 'react';

import { parseEventDate } from '@/lib/event-date';

type CountdownParts = { days: number; hours: number; minutes: number; seconds: number };

interface EventCountdownProps {
  /** Fecha del evento tal cual la guardó el organizador (DD/MM/AAAA, AAAA-MM-DD, con hora opcional). */
  eventDate: string | null | undefined;
  /** Versión compacta para vistas con contenido denso (participante/admin). */
  compact?: boolean;
  /** Título del evento para el mensaje del día del intercambio. */
  eventTitle?: string;
}

/**
 * Cuenta regresiva PROPIA de cada evento: usa la fecha que el organizador cargó
 * en `event_date`. Si el evento no tiene fecha (o no se entiende), no se
 * muestra nada. Cero mismatch de hidratación: durante el SSR no se calcula
 * ningún número con Date.now(); hasta montar en cliente se muestra "--".
 */
export default function EventCountdown({ eventDate, compact = false, eventTitle }: EventCountdownProps) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    const first = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, []);

  // El parseo depende solo del texto (nunca de Date.now()): SSR y cliente coinciden.
  const parsed = useMemo(() => parseEventDate(eventDate), [eventDate]);

  if (!parsed) return null; // Sin fecha válida: no hay contador para este evento.

  if (now === null) {
    return (
      <section className="pasito-card bg-coral-soft px-4 py-4" aria-label="Cuenta regresiva del evento">
        <p className={`font-display text-center font-bold ${compact ? 'text-sm' : 'text-base'}`}>⏳ CUENTA REGRESIVA ⏳</p>
        <div className={`mt-3 grid grid-cols-4 ${compact ? 'gap-1.5' : 'gap-2'}`}>
          {['DÍAS', 'HS', 'MIN', 'SEG'].map((label) => (
            <div key={label} className={`rounded-2xl border-2 border-ink bg-cream text-center shadow-[0_3px_0_var(--p-hard-shadow)] ${compact ? 'px-1 py-1.5' : 'px-2 py-2.5'}`}>
              <p className={`font-display font-bold ${compact ? 'text-2xl' : 'text-3xl'}`}>--</p>
              <p className={`font-extrabold uppercase text-ink-soft ${compact ? 'text-[10px]' : 'text-xs'}`}>{label}</p>
            </div>
          ))}
        </div>
      </section>
    );
  }

  const { start, dayEnd } = parsed;
  const timestamp = now.getTime();
  const festive = timestamp >= start.getTime() && timestamp < dayEnd.getTime();
  const diff = Math.max(0, start.getTime() - timestamp);
  const parts: CountdownParts = {
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor(diff / 3_600_000) % 24,
    minutes: Math.floor(diff / 60_000) % 60,
    seconds: Math.floor(diff / 1_000) % 60,
  };

  if (festive) {
    return (
      <button
        type="button"
        onClick={() => void tinyConfetti()}
        className="pasito-card w-full bg-sunny-soft px-4 py-4 text-center"
        aria-label="¡Llegó el día del intercambio! Tocá para tirar confeti"
      >
        <p className="font-display text-lg font-bold">🎄 ¡Llegó el día! ¡Arrancó el intercambio{eventTitle ? ` de ${eventTitle}` : ''}! 🎁</p>
        <p className="mt-1 text-xs font-bold text-ink-soft">Tocá para un toque de confeti ✨</p>
      </button>
    );
  }

  const pad = (value: number) => String(value).padStart(2, '0');
  const boxes: Array<{ label: string; value: string }> = [
    { label: 'DÍAS', value: pad(parts.days) },
    { label: 'HS', value: pad(parts.hours) },
    { label: 'MIN', value: pad(parts.minutes) },
    { label: 'SEG', value: pad(parts.seconds) },
  ];

  return (
    <section className="pasito-card bg-coral-soft px-4 py-4" aria-label="Cuenta regresiva del evento">
      <p className={`font-display text-center font-bold ${compact ? 'text-sm' : 'text-base'}`}>⏳ CUENTA REGRESIVA ⏳</p>
      <div className={`mt-3 grid grid-cols-4 ${compact ? 'gap-1.5' : 'gap-2'}`}>
        {boxes.map((box) => (
          <div
            key={box.label}
            className={`rounded-2xl border-2 border-ink bg-cream text-center shadow-[0_3px_0_var(--p-hard-shadow)] ${
              compact ? 'px-1 py-1.5' : 'px-2 py-2.5'
            }`}
          >
            <p className={`font-display font-bold ${compact ? 'text-2xl' : 'text-3xl'}`}>{box.value}</p>
            <p className={`font-extrabold uppercase text-ink-soft ${compact ? 'text-[10px]' : 'text-xs'}`}>{box.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

async function tinyConfetti(): Promise<void> {
  try {
    const confetti = (await import('canvas-confetti')).default;
    confetti({
      particleCount: 45,
      spread: 60,
      startVelocity: 32,
      scalar: 0.8,
      origin: { y: 0.4 },
      colors: ['#FF5C5C', '#2EC4B6', '#FFD166', '#A78BFA'],
    });
  } catch {
    // Sin confetti la fiesta sigue igual.
  }
}
