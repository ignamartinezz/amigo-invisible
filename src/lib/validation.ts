import { z } from 'zod';

/**
 * Validación central con zod. Todos los cuerpos JSON y parámetros pasan
 * por acá antes de tocar la base de datos.
 */

export const uuidSchema = z.uuid('Tiene que ser un id válido.');

export const secretSchema = z.object({
  secret: z.string().min(1, 'Ingresá la clave del organizador.').max(200, 'La clave es demasiado larga.'),
});

const trimmedText = (max: number, label: string) =>
  z.string().trim().min(1, `${label}: completá el campo.`).max(max, `${label}: máximo ${max} caracteres.`);

export const eventCreateSchema = z.object({
  title: trimmedText(100, 'El título'),
  event_date: z.string().trim().max(40, 'La fecha: máximo 40 caracteres.').default(''),
  budget: z.string().trim().max(60, 'El presupuesto: máximo 60 caracteres.').default(''),
  notes: z.string().trim().max(500, 'Las notas: máximo 500 caracteres.').default(''),
});

export const eventPatchSchema = eventCreateSchema.partial();

/**
 * Teléfonos: se limpia dejando solo dígitos (máx. 16). Vacío o ausente => null.
 */
export const phoneSchema = z
  .union([z.string().max(40), z.null(), z.undefined()])
  .transform((value) => {
    if (value == null) return null;
    const digits = value.replace(/\D+/g, '').slice(0, 16);
    return digits.length === 0 ? null : digits;
  });

export const participantCreateSchema = z.object({
  name: trimmedText(80, 'El nombre'),
  phone: phoneSchema,
});

/**
 * URLs de wishlist: solo http/https (bloquea javascript:, data:, vbscript:).
 * La cadena vacía se normaliza a undefined.
 */
const httpUrlString = z
  .string()
  .trim()
  .max(500, 'El link: máximo 500 caracteres.')
  .refine(
    (value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'El link tiene que empezar con http:// o https://.' },
  );

export const wishlistItemSchema = z.object({
  id: z.string().trim().min(1, 'El ítem necesita id.').max(100),
  text: z.string().trim().min(1, 'La pista no puede estar vacía.').max(200, 'Máximo 200 caracteres por pista.'),
  url: z
    .union([z.literal(''), httpUrlString])
    .optional()
    .transform((value) => (value === '' || value === undefined ? undefined : value)),
});

export const wishlistSchema = z.object({
  wishlist_items: z.array(wishlistItemSchema).max(10, 'Máximo 10 pistas de regalo.'),
  wishlist_notes: z.string().trim().max(500, 'Las notas: máximo 500 caracteres.').default(''),
});

export const questionSchema = z.object({
  question_text: z.string().trim().min(1, 'Escribí la pregunta.').max(300, 'Máximo 300 caracteres.'),
});

export const answerSchema = z.object({
  answer_text: z.string().trim().min(1, 'Escribí la respuesta.').max(300, 'Máximo 300 caracteres.'),
});

/** Tokens de participantes: base64url de 32 bytes (43 chars típicos). */
export const tokenSchema = z.string().trim().min(30, 'Token inválido.').max(200, 'Token inválido.');
