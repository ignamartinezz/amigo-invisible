/**
 * Parser de la fecha de un evento (campo libre `event_date` de la tabla events).
 *
 * Acepta, en hora Argentina (UTC-3):
 *   - AAAA-MM-DD            (o AAAA-MM-DDTHH:MM[:SS], AAAA-MM-DD HH:MM)
 *   - DD/MM/AAAA, DD-MM-AAAA, DD.MM.AAAA  (con hora opcional HH:MM[:SS])
 *
 * Devuelve null si está vacía o no se reconoce, para que la cuenta regresiva
 * simplemente no se muestre en vez de romper la vista. Es seguro de importar
 * tanto en el servidor (validación zod) como en el cliente (componentes).
 */

export interface ParsedEventDate {
  /** Inicio del evento con la hora indicada (00:00 si no se especificó). */
  start: Date;
  /** 00:00 del día del evento. */
  dayStart: Date;
  /** 00:00 del día siguiente (fin de la ventana de "llegó el día"). */
  dayEnd: Date;
}

const AR_OFFSET_MS = 3 * 60 * 60 * 1000; // Argentina = UTC-3

const ISO_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;
const LATAM_RE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:[ ](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/;

function build(year: number, month: number, day: number, hour: number, minute: number, second: number): ParsedEventDate | null {
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) return null;
  const dayStart = new Date(Date.UTC(year, month - 1, day, 3, 0, 0)); // 00:00 ART
  // Date.UTC normaliza desbordes (31/02 -> 2/3): verifico round-trip.
  if (dayStart.getUTCDate() !== day || dayStart.getUTCMonth() !== month - 1) return null;
  const start = new Date(Date.UTC(year, month - 1, day, hour + 3, minute, second));
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
  return { start, dayStart, dayEnd };
}

export function parseEventDate(text: string | null | undefined): ParsedEventDate | null {
  const raw = (text ?? '').trim();
  if (!raw) return null;

  const iso = ISO_RE.exec(raw);
  if (iso) {
    return build(Number(iso[1]), Number(iso[2]), Number(iso[3]), Number(iso[4] ?? 0), Number(iso[5] ?? 0), Number(iso[6] ?? 0));
  }
  const latam = LATAM_RE.exec(raw);
  if (latam) {
    return build(Number(latam[3]), Number(latam[2]), Number(latam[1]), Number(latam[4] ?? 0), Number(latam[5] ?? 0), Number(latam[6] ?? 0));
  }
  return null;
}

/** Etiqueta amigable para mostrar junto al input de fecha en el admin. */
export const EVENT_DATE_FORMAT_HINT = 'Formato: DD/MM/AAAA o AAAA-MM-DD (hora opcional HH:MM). De acá sale la cuenta regresiva del evento.';
