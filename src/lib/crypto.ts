import 'server-only';

import crypto from 'node:crypto';

import { getServerEnv } from './env.ts';

/**
 * Tokens de acceso de participantes: 256 bits de entropía, URL-safe.
 */
export function generateParticipantToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Token de invitación pública del evento (link /sumarse/...): 24 bytes,
 * URL-safe. Lo genera siempre el servidor, nunca el cliente.
 */
export function generateInviteToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

function encryptionKey(): Buffer {
  const { ENCRYPTION_KEY } = getServerEnv();
  // Validada en env.ts: exactamente 64 hex chars => 32 bytes.
  return Buffer.from(ENCRYPTION_KEY, 'hex');
}

export interface AssignmentContext {
  eventId: string;
  giverId: string;
}

/**
 * AAD que vincula criptográficamente un emparejamiento a su fila exacta
 * (evento + dador): un ciphertext robado de otra fila/evento no descifra.
 */
function aadString(context: AssignmentContext): string {
  return `${context.eventId}:${context.giverId}`;
}

/**
 * Cifra el id del destinatario con AES-256-GCM.
 * Formato guardado: v1:ivHex:authTagHex:cipherHex
 */
export function encryptAssignment(targetId: string, context: AssignmentContext): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(), iv, { authTagLength: 16 });
  cipher.setAAD(Buffer.from(aadString(context), 'utf8'));
  const encrypted = Buffer.concat([cipher.update(targetId, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

const PAYLOAD_RE = /^v1:([0-9a-f]{24}):([0-9a-f]{32}):([0-9a-f]{1,512})$/;

/**
 * Descifra un emparejamiento validando formato, AAD y AuthTag.
 * Lanza ante cualquier alteración (1 byte cambia => AuthTag inválido).
 */
export function decryptAssignment(payload: string, context: AssignmentContext): string {
  const match = PAYLOAD_RE.exec(payload);
  if (!match) {
    throw new Error('[amigo-invisible] Formato de asignación cifrada inválido.');
  }
  const [, ivHex, authTagHex, cipherHex] = match;

  const decipher = crypto.createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivHex, 'hex'), {
    authTagLength: 16,
  });
  decipher.setAAD(Buffer.from(aadString(context), 'utf8'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  try {
    const plain = Buffer.concat([decipher.update(Buffer.from(cipherHex, 'hex')), decipher.final()]);
    return plain.toString('utf8');
  } catch {
    throw new Error('[amigo-invisible] Asignación alterada o contexto (evento/dador) incorrecto.');
  }
}
