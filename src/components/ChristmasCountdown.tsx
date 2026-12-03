'use client';

import { useEffect, useState } from 'react';

type CountdownParts = { days: number; hours: number; minutes: number; seconds: number };

interface ChristmasCountdownProps {
  /** Versión compacta para vistas con contenido denso (participante/admin). */
  compact?: boolean;
}

/** 25 de diciembre a las 00:00:00 hora Argentina (UTC-3). */
function christmasStart(year: number): Date {
  return new Date(`${year}-12-25T00:00:00-03:00`);
}

/**
 * Objetivo dinámico: antes del 25/12 apunta a este año; durante TODO el
 * 25/12 mantiene el estado de festejo; pasado el 25 apunta al 25/12 del
 * próximo año (así sirve también para ediciones futuras).
 */
function resolveTarget(now: Date): { target: Date; festive: boolean } {
  const year = now.getUTCFullYear();
  const start = christmasStart(year);
  const endOfChristmas = new Date(`${year}-12-26T00:00:00-03:00`);
  const timestamp = now.getTime();
  if (timestamp < start.getTime()) return { target: start, festive: false };
  if (timestamp < endOfChristmas.getTime()) return { target: start, festive: true };
  return { target: christmasStart(year + 1), festive: false };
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
        aria-label="¡Llegó Navidad! Tocá para tirar confeti"
      >
        <p className="font-display text-lg font-bold">
          🎄 ¡Llegó Navidad! ¡Arrancó el Amigo Invisible! 🎁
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
    <section className="pasito-card bg-coral-soft px-4 py-4" aria-label="Cuánto falta para Navidad">
      <p className={`font-display font-bold ${compact ? 'text-sm' : 'text-base'}`}>
        ⏳ Falta esto para arrancar el juego:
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
