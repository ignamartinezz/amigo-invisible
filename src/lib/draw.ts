import 'server-only';

import crypto from 'node:crypto';

import { encryptAssignment } from './crypto.ts';

/**
 * Fisher-Yates con entropía criptográfica (crypto.randomInt).
 */
export function fisherYatesShuffle<T>(items: readonly T[]): T[] {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Asignación en ciclo único: shuffled[i] le regala a shuffled[(i + 1) % n].
 * Con n >= 3 garantiza 0 auto-asignaciones y 0 pares cerrados de a dos,
 * sin necesidad de exclusiones.
 */
export function cyclicAssignmentMap(participantIds: readonly string[]): Map<string, string> {
  const shuffled = fisherYatesShuffle(participantIds);
  const n = shuffled.length;
  const map = new Map<string, string>();
  for (let i = 0; i < n; i++) {
    map.set(shuffled[i], shuffled[(i + 1) % n]);
  }
  return map;
}

/**
 * Emparejamientos cifrados: giverId -> payload AES-256-GCM con AAD eventId:giverId.
 */
export function buildEncryptedAssignments(participantIds: readonly string[], eventId: string): Map<string, string> {
  const plain = cyclicAssignmentMap(participantIds);
  const encrypted = new Map<string, string>();
  for (const [giverId, targetId] of plain) {
    encrypted.set(giverId, encryptAssignment(targetId, { eventId, giverId }));
  }
  return encrypted;
}
