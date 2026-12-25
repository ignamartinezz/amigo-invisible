'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';

import GiftMascot from '@/components/GiftMascot';
import type { AdminEvent } from '@/lib/types';

/**
 * Pestaña "🎁 Entrega de regalos" del panel del organizador.
 *
 * Sorteo de turnos EN VIVO para el momento presencial de abrir los regalos:
 * elige aleatoriamente quién abre su regalo y adivina a su Amigo Invisible.
 *
 * Reglas duras:
 *  - 100% en cliente: sin llamadas a la API ni cambios en Supabase.
 *  - Blind Admin intacto: nunca consulta ni muestra quién es el Amigo Invisible
 *    de la persona sorteada (eso vive en el servidor y no se pide acá).
 *  - Persistencia por evento en localStorage (sanitizada contra cambios en la
 *    lista de participantes) con la clave `amigo-invisible-turn-order:${eventId}`.
 *  - Aleatoriedad con crypto.getRandomValues (Fisher-Yates no hace falta:
 *    se sortea un índice con muestreo por rechazo para evitar sesgo de módulo).
 */

interface TurnOrderState {
  currentId: string | null;
  completedIds: string[];
  /** Epoch ms de cuándo arrancó el turno actual (para el contador de 4 minutos). */
  startedAt: number | null;
}

const EMPTY_STATE: TurnOrderState = { currentId: null, completedIds: [], startedAt: null };

/** Tiempo máximo por turno para ver quién es tu Amigo Invisible. */
const TURN_TIME_MS = 4 * 60 * 1000;

function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function storageKey(eventId: string): string {
  return `amigo-invisible-turn-order:${eventId}`;
}

const ICON_PROPS = { strokeWidth: 2.5 } as const;

function sanitizeState(raw: TurnOrderState, validIds: Set<string>): TurnOrderState {
  const seen = new Set<string>();
  const completedIds: string[] = [];
  for (const id of raw.completedIds) {
    if (validIds.has(id) && !seen.has(id)) {
      seen.add(id);
      completedIds.push(id);
    }
  }
  const currentId = raw.currentId !== null && validIds.has(raw.currentId) && !seen.has(raw.currentId) ? raw.currentId : null;
  const startedAt =
    currentId !== null && typeof raw.startedAt === 'number' && Number.isFinite(raw.startedAt) && raw.startedAt > 0 ? raw.startedAt : null;
  return { currentId, completedIds, startedAt };
}

function loadState(eventId: string, validIds: Set<string>): TurnOrderState {
  try {
    const raw = window.localStorage.getItem(storageKey(eventId));
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as TurnOrderState;
    if (parsed === null || typeof parsed !== 'object' || !Array.isArray(parsed.completedIds)) return EMPTY_STATE;
    return sanitizeState(parsed, validIds);
  } catch {
    return EMPTY_STATE;
  }
}

function persistState(eventId: string, state: TurnOrderState): void {
  try {
    window.localStorage.setItem(storageKey(eventId), JSON.stringify(state));
  } catch {
    // Si localStorage no está disponible (modo privado etc.), el sorteo sigue
    // funcionando en memoria: solo se pierde al recargar.
  }
}

function clearState(eventId: string): void {
  try {
    window.localStorage.removeItem(storageKey(eventId));
  } catch {
    // ídem: sin persistencia disponible, seguimos en memoria.
  }
}

/** Índice aleatorio uniforme en [0, max) sin sesgo de módulo. */
function secureRandomIndex(max: number): number {
  if (max <= 1) return 0;
  const c = globalThis.crypto;
  if (c && typeof c.getRandomValues === 'function') {
    const limit = Math.floor(0xffffffff / max) * max;
    const buf = new Uint32Array(1);
    let value = c.getRandomValues(buf)[0];
    while (value >= limit) value = c.getRandomValues(buf)[0];
    return value % max;
  }
  return Math.floor(Math.random() * max);
}

async function celebrationBurst(): Promise<void> {
  try {
    const confetti = (await import('canvas-confetti')).default;
    confetti({ particleCount: 90, spread: 75, startVelocity: 38, scalar: 0.9, origin: { y: 0.45 }, colors: ['#FF5C5C', '#2EC4B6', '#FFD166', '#A78BFA'] });
  } catch {
    // Sin confetti la fiesta sigue igual.
  }
}

/** Cadencia de la animación de suspenso: rápido al principio, frena al final (~1,2 s). */
const SPIN_DELAYS_MS = [70, 70, 70, 70, 80, 90, 100, 120, 150, 190, 240, 300];

interface GiftDeliveryTabProps {
  event: AdminEvent;
}

export default function GiftDeliveryTab({ event }: GiftDeliveryTabProps) {
  const participants = useMemo(
    () => event.participants.map((participant) => ({ id: participant.id, name: participant.name })),
    [event.participants],
  );
  const total = participants.length;

  const [order, setOrder] = useState<TurnOrderState>(EMPTY_STATE);
  const [spinning, setSpinning] = useState(false);
  const [rollingName, setRollingName] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [nowMs, setNowMs] = useState<number | null>(null);
  const spinTimer = useRef<number | null>(null);

  // Carga + sanitización por evento (solo en cliente, diferida al menos un tick
  // para no disparar renders en cascada durante el montaje).
  useEffect(() => {
    const load = window.setTimeout(() => {
      const validIds = new Set(participants.map((participant) => participant.id));
      let loaded = loadState(event.id, validIds);
      // Entradas del formato anterior (sin startedAt): el reloj arranca ahora.
      if (loaded.currentId !== null && loaded.startedAt === null) {
        loaded = { ...loaded, startedAt: Date.now() };
        persistState(event.id, loaded);
      }
      setOrder(loaded);
    }, 0);
    return () => {
      window.clearTimeout(load);
      if (spinTimer.current !== null) window.clearTimeout(spinTimer.current);
    };
  }, [event.id, participants]);

  const completed = useMemo(
    () =>
      order.completedIds
        .map((id) => participants.find((participant) => participant.id === id))
        .filter((participant): participant is { id: string; name: string } => participant !== null),
    [order.completedIds, participants],
  );
  const current = useMemo(
    () => participants.find((participant) => participant.id === order.currentId) ?? null,
    [order.currentId, participants],
  );
  const pending = useMemo(
    () => participants.filter((participant) => !order.completedIds.includes(participant.id) && participant.id !== order.currentId),
    [order.currentId, order.completedIds, participants],
  );

  const drawnCount = completed.length + (current ? 1 : 0);
  const turnPosition = Math.min(completed.length + 1, total);
  const finished = total > 0 && pending.length === 0 && current !== null;
  const progressPercent = total === 0 ? 0 : Math.round((drawnCount / total) * 100);
  const canReset = order.currentId !== null || order.completedIds.length > 0;

  // Reloj del turno: tickea solo mientras hay un turno activo (4 minutos máx).
  const timerActive = current !== null && order.startedAt !== null && !spinning && rollingName === null && pending.length > 0;
  useEffect(() => {
    if (!timerActive) return;
    const tick = () => setNowMs(Date.now());
    const first = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(interval);
    };
  }, [timerActive]);

  const commitNext = (nextId: string): void => {
    setOrder((prev) => {
      const next: TurnOrderState = {
        currentId: nextId,
        completedIds: prev.currentId ? [...prev.completedIds, prev.currentId] : [...prev.completedIds],
        startedAt: Date.now(),
      };
      persistState(event.id, next);
      return next;
    });
  };

  const handleSpin = (): void => {
    if (spinning || pending.length === 0) return;
    const pool = pending;
    setConfirmReset(false);
    setSpinning(true);

    let step = 0;
    const tick = () => {
      setRollingName(pool[step % pool.length].name);
      step += 1;
      if (step < SPIN_DELAYS_MS.length) {
        spinTimer.current = window.setTimeout(tick, SPIN_DELAYS_MS[step - 1]);
      } else {
        // Fin del suspenso: elección segura y definitiva.
        const winner = pool[secureRandomIndex(pool.length)];
        spinTimer.current = null;
        setRollingName(null);
        setSpinning(false);
        commitNext(winner.id);
        void celebrationBurst();
      }
    };
    spinTimer.current = window.setTimeout(tick, SPIN_DELAYS_MS[0]);
  };

  const handleReset = (): void => {
    if (spinTimer.current !== null) window.clearTimeout(spinTimer.current);
    spinTimer.current = null;
    setSpinning(false);
    setRollingName(null);
    setConfirmReset(false);
    setOrder(EMPTY_STATE);
    clearState(event.id);
  };

  // ---------- Estados de vista ----------

  if (total < 2) {
    return (
      <div className="pasito-card mt-4 bg-lilac-soft px-5 py-8 text-center">
        <div className="flex justify-center">
          <GiftMascot mood="shrug" size={130} />
        </div>
        <p className="font-display mt-3 text-lg font-bold">Todavía no hay familia suficiente 🎁</p>
        <p className="mt-1 text-ink-soft">
          Cargá al menos 2 participantes en la pestaña de gestión para poder sortear los turnos de entrega.
        </p>
      </div>
    );
  }

  const buttonLabel =
    pending.length === 0
      ? '🎉 ¡Ya pasaron todos!'
      : drawnCount === 0
        ? '🎲 Sortear primer turno'
        : pending.length === 1
          ? '🎲 Último turno'
          : '🎲 Sortear siguiente nombre';

  const showFinal = finished && !spinning;
  const showWinner = current !== null && !spinning && rollingName === null;

  const remainingMs =
    timerActive && order.startedAt !== null && nowMs !== null
      ? Math.max(0, TURN_TIME_MS - (nowMs - order.startedAt))
      : TURN_TIME_MS;
  const timeUp = timerActive && remainingMs === 0;

  return (
    <div className="mt-4 space-y-4">
      {!event.is_drawn && (
        <p className="pasito-chip bg-sunny-soft w-full text-center">
          ⏳ Este evento todavía no se sorteó: la pestaña está pensada para el momento de la entrega, pero podés probarla.
        </p>
      )}

      {/* Encabezado y progreso */}
      <div className="pasito-card px-4 py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="pasito-chip bg-mint-soft">Turno {turnPosition} de {total}</span>
          <button
            type="button"
            onClick={() => setConfirmReset((prev) => !prev)}
            disabled={!canReset || spinning}
            className="pasito-btn pasito-btn-sm"
            aria-label="Reiniciar el orden de turnos"
          >
            <RefreshCw {...ICON_PROPS} className="h-4 w-4" /> Reiniciar orden
          </button>
        </div>
        <div
          className="mt-3 h-4 w-full overflow-hidden rounded-full border-2 border-ink bg-cream"
          role="progressbar"
          aria-valuenow={progressPercent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Progreso de la entrega: ${drawnCount} de ${total} personas ya pasaron`}
        >
          <div className="h-full rounded-full bg-mint transition-[width] duration-500" style={{ width: `${progressPercent}%` }} />
        </div>
        {confirmReset && (
          <div className="mt-3 rounded-2xl border-2 border-ink bg-cream px-3 py-3 text-center">
            <p className="text-sm font-bold">¿Seguro querés reiniciar todos los turnos?</p>
            <div className="mt-2 flex flex-wrap justify-center gap-2">
              <button type="button" onClick={handleReset} className="pasito-btn pasito-btn-sm pasito-btn-coral">
                Sí, reiniciar
              </button>
              <button type="button" onClick={() => setConfirmReset(false)} className="pasito-btn pasito-btn-sm">
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Escenario principal */}
      <div className="pasito-card bg-sunny-soft px-4 py-6 text-center">
        {spinning ? (
          <>
            <div className="mascot-vibrate flex justify-center">
              <GiftMascot mood="idle" size={130} />
            </div>
            <p className="font-display mt-2 break-words text-3xl font-bold sm:text-4xl" aria-live="polite">
              {rollingName ?? '…'}
            </p>
            <p className="mt-1 text-sm font-bold text-ink-soft">Girando la bolsa de regalos… 🎲</p>
          </>
        ) : showFinal ? (
          <>
            <div className="flex justify-center">
              <GiftMascot mood="happy" size={140} />
            </div>
            <p className="font-display mt-2 text-2xl font-bold">🎉 ¡Ya pasaron todos! ¡Feliz Navidad! 🎄</p>
            <p className="mt-1 text-sm font-bold text-ink-soft">Si quieren hacer otra vuelta, tocá “Reiniciar orden”.</p>
          </>
        ) : showWinner ? (
          <>
            <div className="flex justify-center">
              <GiftMascot mood="happy" size={140} />
            </div>
            <p className="font-display mt-2 break-words text-4xl font-bold sm:text-5xl" aria-live="assertive">
              {current.name}
            </p>
            <p className="mt-2 text-base font-bold text-ink-soft">
              ¡Te toca abrir tu regalo y adivinar quién es tu Amigo Invisible! 🕵️‍♂️🎁
            </p>
            {timerActive && (
              <div className="mt-3 flex flex-col items-center gap-1">
                <p
                  className={`font-display text-3xl font-bold tabular-nums ${timeUp ? 'animate-pulse text-coral' : remainingMs > 60_000 ? 'text-mint' : remainingMs > 30_000 ? 'text-sunny' : 'text-coral'}`}
                  aria-live="off"
                >
                  {timeUp ? '⏰ ¡Tiempo!' : `⏳ ${formatRemaining(remainingMs)}`}
                </p>
                <p className="text-xs font-bold text-ink-soft">
                  {timeUp ? 'Se acabó el turno: pasá al siguiente nombre.' : 'Tenés 4 minutos para ver quién es tu Amigo Invisible.'}
                </p>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex justify-center">
              <GiftMascot mood="idle" size={140} />
            </div>
            <p className="font-display mt-2 text-xl font-bold">¿Quién arranca a abrir su regalo y adivinar su Amigo Invisible?</p>
            <p className="mt-1 text-sm font-bold text-ink-soft">Tocá el botón y que empiece la fiesta 🎉</p>
          </>
        )}
      </div>

      {/* Botón protagonista */}
      <button
        type="button"
        onClick={handleSpin}
        disabled={spinning || pending.length === 0}
        className="pasito-btn pasito-btn-coral min-h-16 w-full text-xl"
      >
        {buttonLabel}
        {pending.length > 1 && !spinning && (
          <span className="ml-2 text-sm font-extrabold opacity-80">Quedan {pending.length} personas</span>
        )}
      </button>

      {/* Historial y pendientes */}
      <div className="pasito-card px-4 py-4">
        {completed.length > 0 && (
          <>
            <p className="font-display font-bold">Ya abrieron su regalo</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {completed.map((participant, index) => (
                <li key={participant.id} className="pasito-chip bg-cream">
                  #{index + 1} {participant.name}
                </li>
              ))}
            </ul>
          </>
        )}
        {current && (
          <ul className={`flex flex-wrap gap-2 ${completed.length > 0 ? 'mt-2' : ''}`}>
            <li className="pasito-chip bg-sunny-soft border-ink" aria-current="true">
              ➜ #{completed.length + 1} {current.name}
            </li>
          </ul>
        )}
        {completed.length === 0 && current === null && (
          <p className="text-sm font-bold text-ink-soft">Todavía no abrió nadie: el historial aparece acá a medida que pasen.</p>
        )}
        {pending.length > 0 && (
          <>
            <p className="font-display mt-3 font-bold">Faltan pasar ({pending.length})</p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {pending.map((participant) => (
                <li key={participant.id} className="pasito-chip bg-lilac-soft">
                  {participant.name}
                </li>
              ))}
            </ul>
          </>
        )}
        {pending.length === 0 && <p className="font-display mt-3 font-bold">La bolsa está vacía 🎁✨</p>}
      </div>
    </div>
  );
}
