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

export interface DrawConstraint {
  giverId: string;
  targetId: string;
}

/**
 * Asignación en ciclo único: shuffled[i] le regala a shuffled[(i + 1) % n].
 * Con n >= 3 garantiza 0 auto-asignaciones y 0 pares cerrados de a dos,
 * sin necesidad de exclusiones.
 *
 * Con pre-arreglos (constraints, opcional): respeta los pares fijados por
 * el organizador y completa el resto evitando autoregalos y pares mutuos;
 * cuando la geometría lo permite, fusiona los ciclos en uno solo.
 */
export function cyclicAssignmentMap(
  participantIds: readonly string[],
  constraints: readonly DrawConstraint[] = [],
): Map<string, string> {
  const shuffled = fisherYatesShuffle(participantIds);
  const n = shuffled.length;
  if (constraints.length > 0) {
    return constrainedAssignmentMap(shuffled, constraints);
  }
  const map = new Map<string, string>();
  for (let i = 0; i < n; i++) {
    map.set(shuffled[i], shuffled[(i + 1) % n]);
  }
  return map;
}

/**
 * Valida pre-arreglos: ids conocidos, sin autoregalos, dador único,
 * destino único y sin pares mutuos (A→B y B→A destruye el misterio).
 * Devuelve mensaje de error o null si todo bien.
 */
export function validateConstraints(
  participantIds: readonly string[],
  constraints: readonly DrawConstraint[],
): string | null {
  const known = new Set(participantIds);
  const givers = new Set<string>();
  const targets = new Set<string>();
  const forced = new Map<string, string>();
  for (const constraint of constraints) {
    if (!known.has(constraint.giverId) || !known.has(constraint.targetId)) {
      return 'Un pre-arreglo apunta a alguien que no está en el evento.';
    }
    if (constraint.giverId === constraint.targetId) {
      return 'Nadie puede regalarse a sí mismo.';
    }
    if (givers.has(constraint.giverId)) return 'Un dador tiene dos destinos fijados.';
    if (targets.has(constraint.targetId)) return 'Un destino tiene dos dadores fijados.';
    // Par mutuo directo: existe A→B y también B→A (las cadenas más largas
    // están permitidas: solo el intercambio de a dos rompe el misterio).
    if (forced.get(constraint.targetId) === constraint.giverId) {
      return 'Dos pre-arreglos quedan mutuos (A→B y B→A): rompe el misterio.';
    }
    givers.add(constraint.giverId);
    targets.add(constraint.targetId);
    forced.set(constraint.giverId, constraint.targetId);
  }
  return null;
}

function constrainedAssignmentMap(
  ids: readonly string[],
  constraints: readonly DrawConstraint[],
): Map<string, string> {
  const problem = validateConstraints(ids, constraints);
  if (problem) throw new Error(`Pre-arreglos inválidos: ${problem}`);

  const forced = new Map<string, string>();
  for (const constraint of constraints) {
    forced.set(constraint.giverId, constraint.targetId);
  }
  const usedTargets = new Set(forced.values());
  const openGivers = ids.filter((id) => !forced.has(id));
  const openTargets = ids.filter((id) => !usedTargets.has(id));

  // Completado aleatorio con reintentos; si se traba, backtracking.
  let solution: Map<string, string> | null = null;
  for (let attempt = 0; attempt < 300 && !solution; attempt++) {
    solution = tryRandomCompletion(openGivers, openTargets, forced);
  }
  if (!solution) {
    solution = backtrackCompletion(openGivers, openTargets, forced);
  }
  if (!solution) {
    throw new Error('Los pre-arreglos dejan al sorteo sin salida: probá sacar alguno.');
  }

  const full = new Map<string, string>([...forced, ...solution]);
  mergeIntoSingleCycle(full, forced);
  assertValidPermutation(ids, full, forced);
  return full;
}

/** Completado goloso aleatorio: falla rápido si se traba (y se reintenta). */
function tryRandomCompletion(
  openGivers: readonly string[],
  openTargets: readonly string[],
  forced: ReadonlyMap<string, string>,
): Map<string, string> | null {
  const remaining = new Set(openTargets);
  const result = new Map<string, string>();
  for (const giver of fisherYatesShuffle(openGivers)) {
    const candidates = fisherYatesShuffle([...remaining]).filter(
      (target) =>
        target !== giver && result.get(target) !== giver && forced.get(target) !== giver,
    );
    if (candidates.length === 0) return null;
    const target = candidates[0] as string;
    result.set(giver, target);
    remaining.delete(target);
  }
  return result;
}

/** Fallback exhaustivo con presupuesto de pasos (casos trancados). */
function backtrackCompletion(
  openGivers: readonly string[],
  openTargets: readonly string[],
  forced: ReadonlyMap<string, string>,
): Map<string, string> | null {
  let steps = 0;
  const used = new Set<string>();
  const result = new Map<string, string>();
  const recurse = (index: number): boolean => {
    if (index === openGivers.length) return true;
    steps += 1;
    if (steps > 250_000) return false;
    const giver = openGivers[index] as string;
    for (const target of openTargets) {
      if (used.has(target) || target === giver) continue;
      if (result.get(target) === giver || forced.get(target) === giver) continue;
      used.add(target);
      result.set(giver, target);
      if (recurse(index + 1)) return true;
      result.delete(giver);
      used.delete(target);
    }
    return false;
  };
  return recurse(0) ? result : null;
}

function findCycles(full: ReadonlyMap<string, string>): string[][] {
  const seen = new Set<string>();
  const cycles: string[][] = [];
  for (const start of full.keys()) {
    if (seen.has(start)) continue;
    const cycle: string[] = [];
    let current: string | undefined = start;
    while (current !== undefined && !seen.has(current)) {
      seen.add(current);
      cycle.push(current);
      current = full.get(current);
    }
    if (cycle.length > 0) cycles.push(cycle);
  }
  return cycles;
}

/**
 * Intercambia destinos entre dos ciclos distintos (sin tocar pares
 * forzados) para fusionarlos: con pocos pre-arreglos el resultado vuelve
 * a ser un único gran ciclo. Si no hay intercambio válido, se acepta.
 */
function mergeIntoSingleCycle(
  full: Map<string, string>,
  forced: ReadonlyMap<string, string>,
): void {
  for (;;) {
    const cycles = findCycles(full);
    if (cycles.length <= 1) return;
    let merged = false;
    for (let i = 0; i < cycles.length && !merged; i++) {
      for (let j = i + 1; j < cycles.length && !merged; j++) {
        for (const a of cycles[i] ?? []) {
          if (forced.has(a)) continue;
          const b = full.get(a) as string;
          for (const c of cycles[j] ?? []) {
            if (forced.has(c)) continue;
            const d = full.get(c) as string;
            if (a === d || c === b) continue;
            // No crear pares mutuos con lo que ya está fijado.
            if (full.get(d) === a || full.get(b) === c) continue;
            full.set(a, d);
            full.set(c, b);
            merged = true;
            break;
          }
          if (merged) break;
        }
      }
    }
    if (!merged) return;
  }
}

function assertValidPermutation(
  ids: readonly string[],
  full: ReadonlyMap<string, string>,
  forced: ReadonlyMap<string, string>,
): void {
  const targets = [...full.values()];
  if (full.size !== ids.length || new Set(targets).size !== ids.length) {
    throw new Error('Bug: el sorteo con pre-arreglos no es una permutación.');
  }
  for (const id of ids) {
    const target = full.get(id);
    if (target === undefined || target === id) {
      throw new Error('Bug: autoregalo o participante sin destino.');
    }
    if (full.get(target) === id) {
      throw new Error('Bug: par mutuo inesperado.');
    }
  }
  for (const [giver, target] of forced) {
    if (full.get(giver) !== target) {
      throw new Error('Bug: un pre-arreglo no se respetó.');
    }
  }
}

/**
 * Emparejamientos cifrados: giverId -> payload AES-256-GCM con AAD eventId:giverId.
 */
export function buildEncryptedAssignments(
  participantIds: readonly string[],
  eventId: string,
  constraints: readonly DrawConstraint[] = [],
): Map<string, string> {
  const plain = cyclicAssignmentMap(participantIds, constraints);
  const encrypted = new Map<string, string>();
  for (const [giverId, targetId] of plain) {
    encrypted.set(giverId, encryptAssignment(targetId, { eventId, giverId }));
  }
  return encrypted;
}
