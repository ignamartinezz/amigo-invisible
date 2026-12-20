'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Dices, LoaderCircle, Lock, LogOut, Pencil, Plus, Trash2, X } from 'lucide-react';

import EventCountdown from '@/components/EventCountdown';
import EventDetail from '@/components/admin/EventDetail';
import GiftMascot from '@/components/GiftMascot';
import ThemeToggle from '@/components/ThemeToggle';
import Toast from '@/components/Toast';
import { apiCall } from '@/lib/client-api';
import type { AdminEvent } from '@/lib/types';

const ICON_PROPS = { strokeWidth: 2.5 } as const;

type Phase = 'loading' | 'login' | 'ready';

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
    >
      <div className="pasito-card badge-pop w-full max-w-sm px-5 py-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="font-display text-lg font-bold">{title}</h3>
          <button type="button" onClick={onClose} className="pasito-btn pasito-btn-sm" aria-label="Cerrar">
            <X {...ICON_PROPS} className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}

export default function AdminApp() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [events, setEvents] = useState<AdminEvent[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [secret, setSecret] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2400);
  }, []);

  const loadEvents = useCallback(async (): Promise<AdminEvent[]> => {
    const result = await apiCall<{ events: AdminEvent[] }>('/api/admin/events');
    if (result.ok && result.data) {
      setEvents(result.data.events);
      return result.data.events;
    }
    if (result.status === 401) setPhase('login');
    return [];
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const session = await apiCall<{ authenticated: boolean }>('/api/admin/session');
      if (cancelled) return;
      if (session.ok && session.data?.authenticated) {
        await loadEvents();
        if (!cancelled) setPhase('ready');
      } else {
        setPhase('login');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadEvents]);

  const handleLogin = async () => {
    if (!secret.trim() || busy) return;
    setBusy(true);
    setLoginError(null);
    const result = await apiCall<{ authenticated: boolean }>('/api/admin/auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ secret }),
    });
    setBusy(false);
    if (result.ok) {
      setSecret('');
      await loadEvents();
      setPhase('ready');
      return;
    }
    setSecret('');
    setLoginError(result.errorMessage ?? 'Esa clave no es. Probá de nuevo.');
  };

  const handleLogout = async () => {
    await apiCall<{ authenticated: boolean }>('/api/admin/auth', { method: 'DELETE' });
    setPhase('login');
    setEvents([]);
    setSelectedId(null);
    setSecret('');
  };

  // Crear evento
  const [showCreate, setShowCreate] = useState(false);
  const [title, setTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [budget, setBudget] = useState('');
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const handleCreateEvent = async () => {
    if (creating || !title.trim()) return;
    setCreating(true);
    setCreateError(null);
    const result = await apiCall<{ event: AdminEvent }>('/api/admin/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        event_date: eventDate.trim(),
        budget: budget.trim(),
        notes: notes.trim(),
      }),
    });
    setCreating(false);
    if (result.ok && result.data) {
      setShowCreate(false);
      setTitle('');
      setEventDate('');
      setBudget('');
      setNotes('');
      const refreshed = await loadEvents();
      const created = result.data.event;
      if (created?.id) setSelectedId(created.id);
      else if (refreshed[0]) setSelectedId(refreshed[0].id);
      showToast('¡Evento creado!');
    } else {
      setCreateError(result.errorMessage ?? 'No se pudo crear el evento.');
    }
  };

  // Editar evento
  const [editingEvent, setEditingEvent] = useState<AdminEvent | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editBudget, setEditBudget] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const openEdit = (event: AdminEvent) => {
    setEditingEvent(event);
    setEditTitle(event.title);
    setEditDate(event.event_date);
    setEditBudget(event.budget);
    setEditNotes(event.notes);
    setEditError(null);
  };

  const handleSaveEdit = async () => {
    if (!editingEvent || savingEdit || !editTitle.trim()) return;
    setSavingEdit(true);
    setEditError(null);
    const result = await apiCall(`/api/admin/events/${editingEvent.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: editTitle.trim(),
        event_date: editDate.trim(),
        budget: editBudget.trim(),
        notes: editNotes.trim(),
      }),
    });
    setSavingEdit(false);
    if (result.ok) {
      setEditingEvent(null);
      await loadEvents();
      showToast('¡Datos actualizados!');
    } else {
      setEditError(result.errorMessage ?? 'No se pudo actualizar el evento.');
    }
  };

  // Borrar evento
  const [deletingEvent, setDeletingEvent] = useState<AdminEvent | null>(null);
  const [deleting, setDeleting] = useState(false);

  const handleDeleteEvent = async () => {
    if (!deletingEvent || deleting) return;
    setDeleting(true);
    const result = await apiCall(`/api/admin/events/${deletingEvent.id}`, { method: 'DELETE' });
    setDeleting(false);
    if (result.ok) {
      if (selectedId === deletingEvent.id) setSelectedId(null);
      setDeletingEvent(null);
      await loadEvents();
      showToast('Evento borrado.');
    } else {
      setDeletingEvent(null);
      showToast(result.errorMessage ?? 'No se pudo borrar el evento.');
    }
  };

  const selected = events.find((event) => event.id === selectedId) ?? null;

  if (phase === 'loading') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center px-4">
        <LoaderCircle {...ICON_PROPS} className="h-10 w-10 animate-spin text-ink-soft" />
      </main>
    );
  }

  if (phase === 'login') {
    return (
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col justify-center px-4 py-10">
        <div className="absolute right-4 top-4">
          <ThemeToggle />
        </div>
        <section className="pasito-card px-6 py-8 text-center">
          <div className="flex justify-center">
            <GiftMascot mood="detective" size={130} />
          </div>
          <h1 className="font-display mt-3 text-2xl font-bold">Panel del organizador</h1>
          <p className="mt-2 text-sm text-ink-soft">Poné la clave secreta para entrar.</p>
          <input
            type="password"
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void handleLogin();
            }}
            placeholder="Clave del organizador"
            className="pasito-input mt-5 text-center"
            autoComplete="current-password"
            maxLength={200}
          />
          {loginError && <p className="mt-3 text-sm font-bold text-coral">{loginError}</p>}
          <button
            type="button"
            onClick={() => void handleLogin()}
            disabled={busy || !secret.trim()}
            className="pasito-btn pasito-btn-coral mt-4 w-full"
          >
            {busy ? (
              <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" />
            ) : (
              <Lock {...ICON_PROPS} className="h-5 w-5" />
            )}
            {busy ? 'Entrando…' : 'Entrar'}
          </button>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-md px-4 pb-16 pt-6">
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold">Panel del organizador</h1>
        <div className="flex shrink-0 items-center gap-2">
          <ThemeToggle />
          <button type="button" onClick={() => void handleLogout()} className="pasito-btn pasito-btn-sm">
            <LogOut {...ICON_PROPS} className="h-4 w-4" /> Salir
          </button>
        </div>
      </header>

      {selected && (
        <div className="mt-3">
          <EventCountdown compact eventDate={selected.event_date} eventTitle={selected.title} />
        </div>
      )}

      {selected ? (
        <EventDetail
          event={selected}
          onBack={() => setSelectedId(null)}
          onRefresh={loadEvents}
          showToast={showToast}
        />
      ) : (
        <section className="mt-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-bold">Eventos</h2>
            <button
              type="button"
              onClick={() => setShowCreate((value) => !value)}
              className="pasito-btn pasito-btn-sm pasito-btn-mint"
            >
              <Plus {...ICON_PROPS} className="h-4 w-4" /> Nuevo evento
            </button>
          </div>

          {showCreate && (
            <div className="pasito-card mt-4 space-y-3 px-5 py-5">
              <input
                className="pasito-input"
                placeholder="Título (ej.: Navidad de la familia)"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={100}
              />
              <input
                className="pasito-input"
                placeholder="Fecha del intercambio (ej.: 01/01/2027 o 01/01/2027 20:00)"
                value={eventDate}
                onChange={(event) => setEventDate(event.target.value)}
                maxLength={40}
              />
              <input
                className="pasito-input"
                placeholder="Presupuesto (ej.: $15.000 aprox.)"
                value={budget}
                onChange={(event) => setBudget(event.target.value)}
                maxLength={60}
              />
              <textarea
                className="pasito-input"
                placeholder="Notas (opcional)"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                maxLength={500}
              />
              {createError && <p className="text-sm font-bold text-coral">{createError}</p>}
              <button
                type="button"
                onClick={() => void handleCreateEvent()}
                disabled={creating || !title.trim()}
                className="pasito-btn pasito-btn-coral w-full"
              >
                {creating ? (
                  <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" />
                ) : (
                  <Dices {...ICON_PROPS} className="h-5 w-5" />
                )}
                {creating ? 'Creando…' : 'Crear evento'}
              </button>
            </div>
          )}

          {events.length === 0 ? (
            <div className="pasito-card mt-4 px-6 py-8 text-center">
              <div className="flex justify-center">
                <GiftMascot mood="shrug" size={110} />
              </div>
              <p className="mt-3 font-bold">Todavía no hay eventos.</p>
              <p className="mt-1 text-sm text-ink-soft">Creá el primero con el botón de arriba 👆</p>
            </div>
          ) : (
            <ul className="mt-4 space-y-3">
              {events.map((event) => (
                <li key={event.id} className="pasito-card px-4 py-4">
                  <button type="button" onClick={() => setSelectedId(event.id)} className="block w-full text-left">
                    <p className="font-display text-lg font-bold">{event.title}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {event.event_date && <span className="pasito-chip pasito-chip-data">📅 {event.event_date}</span>}
                      <span className="pasito-chip">👥 {event.participants.length}</span>
                      {event.is_drawn ? (
                        <span className="pasito-chip bg-mint-soft">🎲 Sorteado</span>
                      ) : (
                        <span className="pasito-chip bg-sunny-soft">⏳ Sin sortear</span>
                      )}
                    </div>
                  </button>
                  <div className="mt-3 flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(event)}
                      className="pasito-btn pasito-btn-sm"
                      aria-label={`Editar ${event.title}`}
                    >
                      <Pencil {...ICON_PROPS} className="h-4 w-4" /> Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingEvent(event)}
                      className="pasito-btn pasito-btn-sm pasito-btn-coral"
                      aria-label={`Borrar ${event.title}`}
                    >
                      <Trash2 {...ICON_PROPS} className="h-4 w-4" /> Borrar
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {editingEvent && (
        <Modal title="Editar evento" onClose={() => setEditingEvent(null)}>
          <div className="space-y-3">
            <input
              className="pasito-input"
              placeholder="Título"
              value={editTitle}
              onChange={(event) => setEditTitle(event.target.value)}
              maxLength={100}
            />
            <input
              className="pasito-input"
              placeholder="Fecha del intercambio (ej.: 01/01/2027 o 01/01/2027 20:00)"
              value={editDate}
              onChange={(event) => setEditDate(event.target.value)}
              maxLength={40}
            />
            <input
              className="pasito-input"
              placeholder="Presupuesto"
              value={editBudget}
              onChange={(event) => setEditBudget(event.target.value)}
              maxLength={60}
            />
            <textarea
              className="pasito-input"
              placeholder="Notas"
              value={editNotes}
              onChange={(event) => setEditNotes(event.target.value)}
              maxLength={500}
            />
            {editError && <p className="text-sm font-bold text-coral">{editError}</p>}
            <button
              type="button"
              onClick={() => void handleSaveEdit()}
              disabled={savingEdit || !editTitle.trim()}
              className="pasito-btn pasito-btn-coral w-full"
            >
              {savingEdit ? <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" /> : null}
              {savingEdit ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </Modal>
      )}

      {deletingEvent && (
        <Modal title={`¿Borrar "${deletingEvent.title}"?`} onClose={() => setDeletingEvent(null)}>
          <p className="text-sm text-ink-soft">
            Se borran también sus participantes y todas las preguntas. No hay vuelta atrás.
          </p>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={() => setDeletingEvent(null)} className="pasito-btn flex-1">
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteEvent()}
              disabled={deleting}
              className="pasito-btn pasito-btn-coral flex-1"
            >
              {deleting ? (
                <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" />
              ) : (
                <Trash2 {...ICON_PROPS} className="h-5 w-5" />
              )}
              {deleting ? 'Borrando…' : 'Sí, borrar'}
            </button>
          </div>
        </Modal>
      )}

      <Toast message={toast} />
    </main>
  );
}
