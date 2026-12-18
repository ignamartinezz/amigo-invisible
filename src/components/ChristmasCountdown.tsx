'use client';

import { useEffect, useState } from 'react';

type CountdownParts = { days: number; hours: number; minutes: number; seconds: number };

interface ChristmasCountdownProps {
  /** Versión compacta para vistas con contenido denso (participante/admin). */
  compact?: boolean;
}

/** Intercambio del Amigo Invisible: 01/01/2027 a las 00:00:00 hora Argentina (UTC-3). */
const TARGET_ISO = '2027-01-01T00:00:00-03:00';
const TARGET_END_ISO = '2027-01-02T00:00:00-03:00';

function resolveTarget(now: Date): { target: Date; festive: boolean } {
  const start = new Date(TARGET_ISO);
  const endOfEvent = new Date(TARGET_END_ISO);
  const timestamp = now.getTime();
  if (timestamp < start.getTime()) return { target: start, festive: false };
  if (timestamp < endOfEvent.getTime()) return { target: start, festive: true };
  // Pasado el día del intercambio: dejo el contador en cero en el mismo objetivo.
  return { target: start, festive: false };
}

function partsUntil(target: Date, now: Date): CountdownParts {
  const diff = Math.max(0, target.getTime() - now.getTime());
  return {
    days: Math.floor(diff / 86_400_000),
    hours: Math.floor(diff / 3_600_000) % 24,
    minutes: Math.floor(diff / 60_000) % 60,
    seconds: Math.floor(diff / 1_000) % 60,
  };
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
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

/**
 * Contador en vivo hasta Navidad (25/12 00:00 hora Argentina, UTC-3).
 * Cero mismatch de hidratación: durante el SSR no se calcula ningún número
 * con Date.now(); hasta montar en cliente se muestra un placeholder de la
 * misma altura ("--").
 */
export default function ChristmasCountdown({ compact = false }: ChristmasCountdownProps) {
  const [parts, setParts] = useState<CountdownParts | null>(null);
  const [festive, setFestive] = useState(false);

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const { target, festive: isFestive } = resolveTarget(now);
      setFestive(isFestive);
      setParts(isFestive ? null : partsUntil(target, now));
    };
    // Primer cálculo diferido (nunca en el cuerpo del efecto) + tics de 1 s.
    const first = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, []);

  if (festive) {
    return (
      <button
        type="button"
        onClick={() => void tinyConfetti()}
        className="pasito-card w-full bg-sunny-soft px-4 py-4 text-center"
        aria-label="¡Llegó el día del intercambio! Tocá para tirar confeti"
      >
        <p className="font-display text-lg font-bold">
          🎄 ¡Llegó el día! ¡Arrancó el intercambio del Amigo Invisible! 🎁
        </p>
        <p className="mt-1 text-xs font-bold text-ink-soft">Tocá para un toque de confeti ✨</p>
      </button>
    );
  }

  const boxes: Array<{ label: string; value: string }> = [
    { label: 'DÍAS', value: parts ? pad(parts.days) : '--' },
    { label: 'HS', value: parts ? pad(parts.hours) : '--' },
    { label: 'MIN', value: parts ? pad(parts.minutes) : '--' },
    { label: 'SEG', value: parts ? pad(parts.seconds) : '--' },
  ];

  return (
    <section className="pasito-card bg-coral-soft px-4 py-4" aria-label="Cuánto falta para el intercambio del Amigo Invisible">
      <p className={`font-display text-center font-bold ${compact ? 'text-sm' : 'text-base'}`}>
        ⏳ CUENTA REGRESIVA ⏳
      </p>
      <div className={`mt-3 grid grid-cols-4 ${compact ? 'gap-1.5' : 'gap-2'}`}>
        {boxes.map((box) => (
          <div
            key={box.label}
            className={`rounded-2xl border-2 border-ink bg-cream text-center shadow-[0_3px_0_var(--p-hard-shadow)] ${
              compact ? 'px-1 py-1.5' : 'px-2 py-2.5'
            }`}
          >
            <p className={`font-display font-bold ${compact ? 'text-2xl' : 'text-3xl'}`}>{box.value}</p>
            <p className={`font-extrabold uppercase text-ink-soft ${compact ? 'text-[10px]' : 'text-xs'}`}>
              {box.label}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
