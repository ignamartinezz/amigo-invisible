'use client';

import { useState } from 'react';
import { Dices, Link2, LoaderCircle, MessageCircle, Pencil, Plus, Trash2, X } from 'lucide-react';

import GiftDeliveryTab from '@/components/GiftDeliveryTab';

import AssignmentsGraph from '@/components/admin/AssignmentsGraph';
import GiftMascot from '@/components/GiftMascot';
import { apiCall } from '@/lib/client-api';
import type {
  AdminEvent,
  AdminParticipant,
  AdminPrearrangement,
  AssignmentPair,
  EventStatus,
} from '@/lib/types';
import { inviteMessage, joinLink, joinMessage, participantLink, preDrawMessage, questionPingMessage, whatsappUrl } from '@/lib/whatsapp';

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
  const [inviteBusy, setInviteBusy] = useState(false);
  const [confirmRenew, setConfirmRenew] = useState(false);
  const [editingParticipant, setEditingParticipant] = useState<AdminParticipant | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [adminTab, setAdminTab] = useState<'manage' | 'delivery'>('manage');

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

  const handleToggleRegistration = async () => {
    if (inviteBusy) return;
    setInviteBusy(true);
    const result = await apiCall(`/api/admin/events/${event.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ registration_open: !event.registration_open }),
    });
    setInviteBusy(false);
    if (result.ok) {
      await onRefresh();
      showToast(event.registration_open ? 'Inscripción pausada ⏸️' : '¡Inscripción abierta! 🟢');
    } else {
      showToast(result.errorMessage ?? 'No se pudo cambiar el estado de la inscripción.');
    }
  };

  const handleRegenerateInvite = async () => {
    if (inviteBusy) return;
    setInviteBusy(true);
    const result = await apiCall(`/api/admin/events/${event.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ regenerate_invite_token: true }),
    });
    setInviteBusy(false);
    setConfirmRenew(false);
    if (result.ok) {
      await onRefresh();
      showToast(
        event.invite_token
          ? '¡Link renovado! Compartí el nuevo.'
          : '¡Link generado! Compartilo con la familia.',
      );
    } else {
      showToast(result.errorMessage ?? 'No se pudo renovar el link.');
    }
  };

  const copyJoinLink = async () => {
    try {
      await navigator.clipboard.writeText(joinLink(event.invite_token));
      showToast('¡Link de inscripción copiado!');
    } catch {
      showToast('No pudimos copiar el link. Probá de nuevo.');
    }
  };

  const openEdit = (participant: AdminParticipant) => {
    setEditingParticipant(participant);
    setEditName(participant.name);
    setEditPhone(participant.phone ?? '');
    setEditError(null);
  };

  const handleSaveEdit = async () => {
    if (!editingParticipant || savingEdit || !editName.trim()) return;
    setSavingEdit(true);
    setEditError(null);
    const result = await apiCall(`/api/admin/participants/${editingParticipant.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: editName.trim(), phone: editPhone.trim() }),
    });
    setSavingEdit(false);
    if (result.ok) {
      setEditingParticipant(null);
      await onRefresh();
      showToast('¡Participante actualizado!');
    } else {
      setEditError(result.errorMessage ?? 'No se pudo actualizar.');
    }
  };

  const [viewTab, setViewTab] = useState<'board' | 'graph'>('board');
  const [pairs, setPairs] = useState<AssignmentPair[] | null>(null);
  const [pairsError, setPairsError] = useState<string | null>(null);
  const [loadingPairs, setLoadingPairs] = useState(false);

  const openGraphTab = async () => {
    setViewTab('graph');
    if (pairs !== null || loadingPairs) return;
    setLoadingPairs(true);
    setPairsError(null);
    const result = await apiCall<{ pairs: AssignmentPair[] }>(
      `/api/admin/events/${event.id}/assignments`,
    );
    setLoadingPairs(false);
    const data = result.data;
    if (result.ok && data) {
      setPairs(data.pairs);
    } else {
      setPairsError(result.errorMessage ?? 'No se pudo leer los emparejamientos.');
    }
  };

  const [prearrOpen, setPrearrOpen] = useState(false);
  const [prearrLoaded, setPrearrLoaded] = useState(false);
  const [prearrBusy, setPrearrBusy] = useState(false);
  const [prearrError, setPrearrError] = useState<string | null>(null);
  const [prearrTableMissing, setPrearrTableMissing] = useState(false);
  const [prearr, setPrearr] = useState<AdminPrearrangement[]>([]);
  const [prearrGiver, setPrearrGiver] = useState('');
  const [prearrTarget, setPrearrTarget] = useState('');

  const refreshPrearr = async () => {
    setPrearrBusy(true);
    setPrearrError(null);
    const result = await apiCall<{ pairs: AdminPrearrangement[]; table_missing: boolean }>(
      `/api/admin/events/${event.id}/prearrangements`,
    );
    setPrearrBusy(false);
    const data = result.data;
    if (result.ok && data) {
      setPrearr(data.pairs);
      setPrearrTableMissing(data.table_missing);
      setPrearrLoaded(true);
    } else {
      setPrearrError(result.errorMessage ?? 'No se pudo leer los pre-arreglos.');
    }
  };

  const togglePrearr = async () => {
    const next = !prearrOpen;
    setPrearrOpen(next);
    if (next && !prearrLoaded) await refreshPrearr();
  };

  const handleAddPrearr = async () => {
    if (!prearrGiver || !prearrTarget || prearrGiver === prearrTarget || prearrBusy) return;
    setPrearrBusy(true);
    setPrearrError(null);
    const result = await apiCall(`/api/admin/events/${event.id}/prearrangements`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ giver_id: prearrGiver, target_id: prearrTarget }),
    });
    setPrearrBusy(false);
    if (result.ok) {
      setPrearrGiver('');
      setPrearrTarget('');
      await refreshPrearr();
    } else {
      setPrearrError(result.errorMessage ?? 'No se pudo fijar el pre-arreglo.');
    }
  };

  const handleRemovePrearr = async (pair: AdminPrearrangement) => {
    if (prearrBusy) return;
    setPrearrBusy(true);
    setPrearrError(null);
    const result = await apiCall(`/api/admin/prearrangements/${pair.id}`, { method: 'DELETE' });
    setPrearrBusy(false);
    if (result.ok) {
      await refreshPrearr();
    } else {
      setPrearrError(result.errorMessage ?? 'No se pudo borrar el pre-arreglo.');
    }
  };

  // ==================== Muro de estados anónimos (moderación) ====================
  const [muroOpen, setMuroOpen] = useState(false);
  const [muroLoaded, setMuroLoaded] = useState(false);
  const [muroBusy, setMuroBusy] = useState(false);
  const [muroError, setMuroError] = useState<string | null>(null);
  const [muroTableMissing, setMuroTableMissing] = useState(false);
  const [muro, setMuro] = useState<EventStatus[]>([]);
  const [muroConfirmId, setMuroConfirmId] = useState<string | null>(null);

  const refreshMuro = async () => {
    setMuroBusy(true);
    setMuroError(null);
    const result = await apiCall<{ statuses: EventStatus[] }>(
      `/api/admin/events/${event.id}/statuses`,
    );
    setMuroBusy(false);
    if (result.ok && result.data) {
      setMuro(result.data.statuses);
      setMuroTableMissing(false);
      setMuroLoaded(true);
    } else {
      setMuroTableMissing(result.status === 503);
      setMuroError(result.errorMessage ?? 'No se pudo leer el muro de estados.');
    }
  };

  const toggleMuro = async () => {
    const next = !muroOpen;
    setMuroOpen(next);
    if (next && !muroLoaded) await refreshMuro();
  };

  const handleBorrarEstado = async (status: EventStatus) => {
    if (muroBusy) return;
    setMuroBusy(true);
    setMuroError(null);
    const result = await apiCall(`/api/admin/statuses/${status.id}`, { method: 'DELETE' });
    setMuroBusy(false);
    setMuroConfirmId(null);
    if (result.ok) {
      setMuro((prev) => prev.filter((item) => item.id !== status.id));
    } else {
      setMuroError(result.errorMessage ?? 'No se pudo borrar el estado.');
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
        {event.event_date && <span className="pasito-chip pasito-chip-data">📅 {event.event_date}</span>}
        {event.budget && <span className="pasito-chip pasito-chip-data">💰 {event.budget}</span>}
        {event.is_drawn ? (
          <span className="pasito-chip bg-mint-soft">🎲 Sorteado</span>
        ) : (
          <span className="pasito-chip bg-sunny-soft">⏳ Sin sortear</span>
        )}
      </div>
      {event.notes && <p className="pasito-card bg-cream mt-3 px-4 py-3 text-sm">{event.notes}</p>}

      {/* Selector de pestañas del evento: gestión vs entrega de regalos */}
      <div className="mt-4 grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setAdminTab('manage')}
          className={`pasito-btn ${adminTab === 'manage' ? 'bg-coral-soft' : ''}`}
        >
          📋 Gestión y seguimiento
        </button>
        <button
          type="button"
          onClick={() => setAdminTab('delivery')}
          className={`pasito-btn ${adminTab === 'delivery' ? 'bg-mint-soft' : ''}`}
        >
          🎁 Entrega de regalos
        </button>
      </div>

      {adminTab === 'delivery' ? (
        <GiftDeliveryTab event={event} />
      ) : (
        <>
      {/* Muro de estados anónimos: público y anónimo, visible antes y después del sorteo */}
      <div className="pasito-card mt-4 px-5 py-4">
        <button
          type="button"
          onClick={() => void toggleMuro()}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <span className="font-display font-bold">
            📣 Muro de estados anónimos {muroLoaded && muro.length > 0 && `(${muro.length})`}
          </span>
          <span className="text-xs font-bold text-ink-soft">{muroOpen ? 'ocultar ▲' : 'ver ▼'}</span>
        </button>
        {muroOpen && (
          <div className="mt-3">
            <p className="text-sm text-ink-soft">
              Mensajes que la familia publicó anónimamente en la vista del evento. Son públicos por
              diseño: no revelan nada del sorteo ni de quién los escribió.
            </p>
            {muroTableMissing && (
              <p className="mt-3 rounded-2xl border-2 border-ink bg-sunny-soft px-3 py-2 text-xs font-bold">
                ⚠️ Falta crear la tabla <span className="font-mono">event_statuses</span> en Supabase:
                corré el bloque nuevo de supabase/schema.sql en el editor SQL. Sin la tabla el muro
                queda vacío, pero todo lo demás funciona igual.
              </p>
            )}
            {muroError && !muroTableMissing && (
              <p className="mt-3 text-sm font-bold text-coral">{muroError}</p>
            )}
            {muroBusy && muroOpen && (
              <div className="mt-3 flex justify-center">
                <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" />
              </div>
            )}
            {!muroBusy && muroLoaded && muro.length === 0 && (
              <p className="mt-3 text-sm text-ink-soft">Todavía no hay estados publicados.</p>
            )}
            {muro.length > 0 && (
              <ul className="mt-3 space-y-2">
                {muro.map((status) => {
                  const resumen = Object.entries(status.reactions)
                    .filter(([, count]) => (count ?? 0) > 0)
                    .map(([emoji, count]) => `${emoji}×${count}`)
                    .join(' · ');
                  const confirmado = muroConfirmId === status.id;
                  return (
                    <li
                      key={status.id}
                      className="flex items-start justify-between gap-2 rounded-2xl border-2 border-ink px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="break-words font-bold">
                          <span className="mr-1">{status.mood}</span>
                          {status.content}
                        </p>
                        <p className="mt-0.5 text-xs text-ink-soft">
                          {tiempoRelativoEstado(status.created_at)}
                          {resumen && ` · ${resumen}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => (confirmado ? void handleBorrarEstado(status) : setMuroConfirmId(status.id))}
                        disabled={muroBusy}
                        className={`pasito-btn pasito-btn-sm shrink-0 ${confirmado ? 'pasito-btn-coral' : ''}`}
                        aria-label="Borrar estado"
                      >
                        {confirmado ? '¿Seguro?' : 'Borrar'}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </div>

      {!event.is_drawn ? (
        <>
          <div className="pasito-card mt-4 bg-sunny-soft px-5 py-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-display font-bold">📩 Link para que se anote la familia</p>
              <span
                className={`pasito-chip ${event.registration_open ? 'bg-mint-soft' : 'bg-lilac-soft'}`}
              >
                {event.registration_open ? 'Inscripción abierta 🟢' : 'Inscripción pausada ⏸️'}
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {event.invite_token ? (
                <>
                  <a
                    href={whatsappUrl(null, joinMessage(event.title, joinLink(event.invite_token)))}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="pasito-btn pasito-btn-sm pasito-btn-mint"
                  >
                    <MessageCircle {...ICON_PROPS} className="h-4 w-4" /> Compartir en grupo de WhatsApp
                  </a>
                  <button
                    type="button"
                    onClick={() => void copyJoinLink()}
                    className="pasito-btn pasito-btn-sm"
                  >
                    <Link2 {...ICON_PROPS} className="h-4 w-4" /> Copiar link
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRenew(true)}
                    className="pasito-btn pasito-btn-sm"
                  >
                    Renovar link
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleRegenerateInvite()}
                  disabled={inviteBusy}
                  className="pasito-btn pasito-btn-sm pasito-btn-mint"
                >
                  <Plus {...ICON_PROPS} className="h-4 w-4" /> Generar link de inscripción
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleToggleRegistration()}
                disabled={inviteBusy}
                className="pasito-btn pasito-btn-sm"
              >
                {event.registration_open ? 'Pausar inscripción' : 'Abrir inscripción'}
              </button>
            </div>
            {event.invite_token && (
              <p className="mt-2 break-all rounded-xl bg-cream px-2 py-1 text-[11px] font-bold text-ink-soft">
                {joinLink(event.invite_token)}
              </p>
            )}
          </div>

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
                        onClick={() => openEdit(participant)}
                        className="pasito-btn pasito-btn-sm"
                        aria-label={`Editar a ${participant.name}`}
                      >
                        <Pencil {...ICON_PROPS} className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void copyLink(participant)}
                        className="pasito-btn pasito-btn-sm"
                        aria-label={`Copiar link de ${participant.name}`}
                      >
                        <Link2 {...ICON_PROPS} className="h-4 w-4" />
                      </button>
                      <a
                        href={whatsappUrl(participant.phone, preDrawMessage(participant.name, event.title, participantLink(participant.token)))}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                        className="pasito-btn pasito-btn-sm pasito-btn-mint"
                        aria-label={`Mandar link de pistas por WhatsApp a ${participant.name}`}
                      >
                        <MessageCircle {...ICON_PROPS} className="h-4 w-4" />
                      </a>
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

          <div className="pasito-card mt-4 px-5 py-4">
            <button
              type="button"
              onClick={() => void togglePrearr()}
              className="flex w-full items-center justify-between gap-2 text-left"
            >
              <span className="font-display font-bold">
                🎯 Pre-arreglos {prearr.length > 0 && `(${prearr.length})`}
              </span>
              <span className="text-xs font-bold text-ink-soft">
                {prearrOpen ? 'ocultar ▲' : 'ver ▼'}
              </span>
            </button>
            {prearrOpen && (
              <div className="mt-3">
                <p className="text-sm text-ink-soft">
                  ¿Alguien ya le compró el regalo a otro? Fijá quién le regala a quién y el sorteo
                  lo respeta al armar la cadena del resto.
                </p>
                {prearrTableMissing && (
                  <p className="mt-3 rounded-2xl border-2 border-ink bg-sunny-soft px-3 py-2 text-xs font-bold">
                    ⚠️ Falta crear la tabla <span className="font-mono">prearranged_pairs</span> en
                    Supabase: corré el bloque nuevo de supabase/schema.sql en el editor SQL. Sin eso
                    el sorteo funciona igual, pero ignorando los pre-arreglos.
                  </p>
                )}
                <div className="mt-3 space-y-3">
                  <select
                    className="pasito-input"
                    value={prearrGiver}
                    onChange={(changeEvent) => setPrearrGiver(changeEvent.target.value)}
                    aria-label="Quién regala"
                  >
                    <option value="">Quién regala…</option>
                    {event.participants
                      .filter((participant) => !prearr.some((pair) => pair.giver_id === participant.id))
                      .map((participant) => (
                        <option key={participant.id} value={participant.id}>
                          {participant.name}
                        </option>
                      ))}
                  </select>
                  <select
                    className="pasito-input"
                    value={prearrTarget}
                    onChange={(changeEvent) => setPrearrTarget(changeEvent.target.value)}
                    aria-label="A quién le regala"
                  >
                    <option value="">Le regala a…</option>
                    {event.participants
                      .filter(
                        (participant) =>
                          !prearr.some((pair) => pair.target_id === participant.id) &&
                          participant.id !== prearrGiver &&
                          !prearr.some(
                            (pair) => pair.giver_id === participant.id && pair.target_id === prearrGiver,
                          ),
                      )
                      .map((participant) => (
                        <option key={participant.id} value={participant.id}>
                          {participant.name}
                        </option>
                      ))}
                  </select>
                  {prearrError && <p className="text-sm font-bold text-coral">{prearrError}</p>}
                  <button
                    type="button"
                    onClick={() => void handleAddPrearr()}
                    disabled={
                      prearrBusy || !prearrGiver || !prearrTarget || prearrGiver === prearrTarget
                    }
                    className="pasito-btn pasito-btn-mint w-full"
                  >
                    {prearrBusy ? (
                      <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" />
                    ) : null}
                    Fijar pre-arreglo
                  </button>
                </div>
                {prearr.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {prearr.map((pair) => (
                      <li
                        key={pair.id}
                        className="flex items-center justify-between gap-2 rounded-2xl border-2 border-ink px-3 py-2 text-sm"
                      >
                        <span className="min-w-0">
                          <span className="font-bold">{pair.giver_name}</span>{' '}
                          <span className="font-extrabold text-coral">🎁 →</span>{' '}
                          <span className="font-bold">{pair.target_name}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleRemovePrearr(pair)}
                          disabled={prearrBusy}
                          className="pasito-btn pasito-btn-sm pasito-btn-coral shrink-0"
                          aria-label={`Borrar pre-arreglo de ${pair.giver_name}`}
                        >
                          <Trash2 {...ICON_PROPS} className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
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
          <div className="mt-4 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setViewTab('board')}
              className={`pasito-btn ${viewTab === 'board' ? 'bg-coral-soft' : ''}`}
            >
              📋 Tablero
            </button>
            <button
              type="button"
              onClick={() => void openGraphTab()}
              className={`pasito-btn ${viewTab === 'graph' ? 'bg-lilac-soft' : ''}`}
            >
              🔗 Quién → quién
            </button>
          </div>

          {viewTab === 'board' ? (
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
          ) : (
            <div className="pasito-card mt-4 px-4 py-4">
              <p className="font-display text-lg font-bold">🔗 Quién le regala a quién</p>
              <p className="mt-1 text-xs font-bold text-ink-soft">
                👀 Vista solo del organizador: acá se rompe tu propia sorpresa. No la compartas ni la
                dejes abierta con curiosos cerca.
              </p>
              {loadingPairs && (
                <div className="mt-4 flex justify-center">
                  <LoaderCircle {...ICON_PROPS} className="h-8 w-8 animate-spin text-ink-soft" />
                </div>
              )}
              {pairsError && <p className="mt-3 text-sm font-bold text-coral">{pairsError}</p>}
              {pairs && <AssignmentsGraph pairs={pairs} />}
            </div>
          )}
        </>
      )}

      {editingParticipant && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="pasito-card badge-pop w-full max-w-sm px-5 py-5">
            <h3 className="font-display text-lg font-bold">Editar a {editingParticipant.name}</h3>
            <div className="mt-3 space-y-3">
              <input
                className="pasito-input"
                placeholder="Nombre y apellido"
                value={editName}
                onChange={(changeEvent) => setEditName(changeEvent.target.value)}
                maxLength={80}
              />
              <input
                className="pasito-input"
                placeholder="WhatsApp (opcional, ej.: 5491122334455)"
                value={editPhone}
                onChange={(changeEvent) => setEditPhone(changeEvent.target.value)}
                maxLength={40}
                inputMode="tel"
              />
              {editError && <p className="text-sm font-bold text-coral">{editError}</p>}
              <button
                type="button"
                onClick={() => void handleSaveEdit()}
                disabled={savingEdit || !editName.trim()}
                className="pasito-btn pasito-btn-coral w-full"
              >
                {savingEdit ? <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" /> : null}
                {savingEdit ? 'Guardando…' : 'Guardar cambios'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmRenew && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
        >
          <div className="pasito-card badge-pop w-full max-w-sm px-5 py-5 text-center">
            <h3 className="font-display text-lg font-bold">¿Renovar el link de inscripción?</h3>
            <p className="mt-2 text-sm text-ink-soft">
              El link actual deja de funcionar. Ideal si el enlace se compartió en un chat equivocado.
            </p>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setConfirmRenew(false)} className="pasito-btn flex-1">
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleRegenerateInvite()}
                disabled={inviteBusy}
                className="pasito-btn pasito-btn-coral flex-1"
              >
                {inviteBusy ? (
                  <LoaderCircle {...ICON_PROPS} className="h-5 w-5 animate-spin" />
                ) : null}
                Sí, renovar
              </button>
            </div>
          </div>
        </div>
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
            {prearrLoaded && prearr.length > 0 && (
              <p className="mt-2 text-sm font-bold">
                🎯 Se van a respetar tus {prearr.length} pre-arreglo(s) tal cual los fijaste.
              </p>
            )}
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
        </>
      )}
    </section>
  );
}

/** Hora relativa rioplatense: recién / hace N min / hace N hs / ayer. */
function tiempoRelativoEstado(createdAt: string): string {
  const then = new Date(createdAt).getTime();
  if (Number.isNaN(then)) return '';
  const min = Math.floor((Date.now() - then) / 60_000);
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const hs = Math.floor(min / 60);
  if (hs < 24) return hs === 1 ? 'hace 1 hs' : `hace ${hs} hs`;
  const dias = Math.floor(min / (60 * 24));
  if (dias === 1) return 'ayer';
  return `hace ${dias} días`;
}
