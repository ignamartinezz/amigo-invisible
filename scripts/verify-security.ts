/**
 * Auditoría automática de seguridad — Amigo Invisible Familiar.
 *
 * Uso: npm run verify
 *
 * Node >= 22 ejecuta TypeScript con type stripping nativo; los hooks que
 * registra scripts/register-hooks.mjs neutralizan 'server-only' para poder
 * importar los módulos de servidor en un entorno de pruebas.
 */
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

// Variables de entorno ficticias: se setean ANTES de que los módulos las
// lean (la validación de env.ts es lazy, al momento de uso).
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://verify-test.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'verify-test-service-role-key';
process.env.ADMIN_SECRET = 'verify-test-admin-secret-1234';
process.env.ENCRYPTION_KEY = '0f'.repeat(32); // 64 hex chars = 32 bytes

const { encryptAssignment, decryptAssignment } = await import('../src/lib/crypto.ts');
const { buildEncryptedAssignments, cyclicAssignmentMap, validateConstraints } = await import('../src/lib/draw.ts');
const {
  joinCreateSchema,
  normalizeName,
  participantCreateSchema,
  statusCreateSchema,
  statusReactSchema,
  wishlistSchema,
} = await import('../src/lib/validation.ts');

let passed = 0;
function pass(message: string): void {
  passed += 1;
  console.log(`  ✔ ${message}`);
}

/** Recorre un directorio recolectando archivos .ts (para las auditorías). */
async function collect(dir: string, files: string[] = []): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      await collect(full, files);
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      files.push(full);
    }
  }
  return files;
}

console.log('[1/6] Cifrado AES-256-GCM con AAD…');
{
  const context = {
    eventId: '11111111-1111-4111-8111-111111111111',
    giverId: '22222222-2222-4222-8222-222222222222',
  };
  const targetId = '33333333-3333-4333-8333-333333333333';

  const payload = encryptAssignment(targetId, context);
  assert.ok(payload.startsWith('v1:'), 'formato v1:iv:tag:cipher');
  assert.equal(decryptAssignment(payload, context), targetId, 'ida y vuelta');
  pass('ida y vuelta correcta (cifrar => guardar => descifrar)');

  // Alterar 1 byte del ciphertext => AuthTag inválido.
  const parts = payload.split(':');
  const cipherHex = parts[3] as string;
  const flippedCipher = cipherHex.slice(0, -1) + (cipherHex.endsWith('0') ? '1' : '0');
  assert.throws(() =>
    decryptAssignment(`v1:${parts[1]}:${parts[2]}:${flippedCipher}`, context),
  );
  // Alterar el authTag.
  const tagHex = parts[2] as string;
  const flippedTag = tagHex.slice(0, -1) + (tagHex.endsWith('0') ? '1' : '0');
  assert.throws(() => decryptAssignment(`v1:${parts[1]}:${flippedTag}:${cipherHex}`, context));
  pass('falla al alterar 1 byte (ciphertext o authTag)');

  // AAD: otro giverId u otro eventId => no descifra.
  assert.throws(() =>
    decryptAssignment(payload, { ...context, giverId: '44444444-4444-4444-8444-444444444444' }),
  );
  assert.throws(() =>
    decryptAssignment(payload, { ...context, eventId: '55555555-5555-4555-8555-555555555555' }),
  );
  pass('falla con otro giverId o eventId (AAD vincula el ciphertext a su fila)');

  // Formato corrupto.
  assert.throws(() => decryptAssignment('v2:aa:bb:cc', context));
  assert.throws(() => decryptAssignment('v1:nothex:aa:bb', context));
  pass('rechaza payloads malformados');
}

console.log('[2/6] Sorteo cíclico (Fisher-Yates con crypto.randomInt)…');
{
  for (const n of [3, 5, 12]) {
    let selfAssignments = 0;
    let mutualPairs = 0;
    for (let iteration = 0; iteration < 1000; iteration++) {
      const ids = Array.from({ length: n }, (_, index) => `p${iteration}-${index}`);
      const map = cyclicAssignmentMap(ids);

      assert.equal(map.size, n, 'permutación completa (todos asignados)');
      const targets = [...map.values()];
      assert.equal(new Set(targets).size, n, 'sin destinatarios repetidos');

      for (const [giver, target] of map) {
        if (giver === target) selfAssignments += 1;
        if (map.get(target) === giver) mutualPairs += 1;
      }
    }
    assert.equal(selfAssignments, 0, `N=${n}: cero auto-asignaciones`);
    assert.equal(mutualPairs, 0, `N=${n}: cero pares mutuos`);
    pass(`N=${n}: 1.000 sorteos => 0 auto-asignaciones, 0 pares cerrados, permutación completa`);
  }
}

console.log('[3/6] Sanitización de URLs y teléfonos…');
{
  const badJs = wishlistSchema.safeParse({
    wishlist_items: [{ id: 'x1', text: 'Pista válida', url: 'javascript:alert(1)' }],
    wishlist_notes: '',
  });
  assert.equal(badJs.success, false, 'javascript: bloqueado');

  const badData = wishlistSchema.safeParse({
    wishlist_items: [{ id: 'x2', text: 'Pista válida', url: 'data:text/html,<script>alert(1)</script>' }],
    wishlist_notes: '',
  });
  assert.equal(badData.success, false, 'data: bloqueado');

  const badVbs = wishlistSchema.safeParse({
    wishlist_items: [{ id: 'x3', text: 'Pista válida', url: 'vbscript:msgbox(1)' }],
    wishlist_notes: '',
  });
  assert.equal(badVbs.success, false, 'vbscript: bloqueado');

  const good = wishlistSchema.safeParse({
    wishlist_items: [{ id: 'x4', text: 'Un mate 🧉', url: 'https://mercadolibre.com.ar/mate' }],
    wishlist_notes: 'Talle M',
  });
  assert.equal(good.success, true, 'https aceptado');
  assert.equal(good.data?.wishlist_items[0]?.url, 'https://mercadolibre.com.ar/mate');

  const empty = wishlistSchema.safeParse({ wishlist_items: [], wishlist_notes: '' });
  assert.equal(empty.success, true, 'wishlist vacía aceptada');

  const tooMany = wishlistSchema.safeParse({
    wishlist_items: Array.from({ length: 11 }, (_, index) => ({ id: `i${index}`, text: `Pista ${index}` })),
    wishlist_notes: '',
  });
  assert.equal(tooMany.success, false, 'máx. 10 ítems');

  const phone = participantCreateSchema.safeParse({ name: 'Prueba', phone: '++54 911 (2233) 4455-' });
  assert.equal(phone.success, true);
  assert.equal(phone.data?.phone, '5491122334455', 'solo dígitos');

  const noPhone = participantCreateSchema.safeParse({ name: 'Prueba', phone: 'sin-numero' });
  assert.equal(noPhone.success, true);
  assert.equal(noPhone.data?.phone, null, 'sin dígitos => null');

  // Regresión de phone opcional: la clave ausente debe pasar y normalizar a null.
  const absentPhone = joinCreateSchema.safeParse({ name: 'Prueba' });
  assert.equal(absentPhone.success, true, 'phone ausente aceptado (opcional)');
  assert.equal(absentPhone.data?.phone, null, 'phone ausente => null');

  pass('javascript:/data:/vbscript: rechazadas; https aceptado; teléfonos normalizados a dígitos');
}

console.log('[4/6] Auditoría estática Anti-Spoiler sobre src/app/api/admin…');
{
  const adminDir = join(import.meta.dirname, '..', 'src', 'app', 'api', 'admin');
  const files = await collect(adminDir);
  assert.ok(files.length >= 7, `se esperaban >= 7 archivos de rutas admin (hay ${files.length})`);

  const forbidden = ['decryptAssignment', 'assigned_to_encrypted', 'question_text', 'answer_text'];
  const violations: string[] = [];
  for (const file of files) {
    const content = await readFile(file, 'utf8');
    for (const token of forbidden) {
      if (content.includes(token)) {
        violations.push(`${file} contiene "${token}"`);
      }
    }
  }
  assert.deepEqual(violations, [], 'ningún archivo admin debe exponer datos prohibidos');

  // Excepción explícita (decisión del dueño del producto): la vista
  // privilegiada de emparejamientos vive SOLO en su endpoint dedicado;
  // ninguna otra ruta admin puede consultarla.
  const unauthorizedImporters: string[] = [];
  for (const file of files) {
    if (file.includes('assignments')) continue;
    const content = await readFile(file, 'utf8');
    if (content.includes('assignments-queries')) {
      unauthorizedImporters.push(file);
    }
  }
  assert.deepEqual(
    unauthorizedImporters,
    [],
    'solo la ruta /assignments puede consultar los emparejamientos descifrados',
  );
  pass(
    `${files.length} archivos auditados: sin datos prohibidos y emparejamientos solo desde su endpoint explícito`,
  );
}

console.log('[5/6] Inscripción pública: auditoría de leak y normalización…');
{
  // Las rutas /api/join deben ser ciegas: ni claves de acceso, ni contactos,
  // ni emparejamientos, ni textos de preguntas.
  const joinDir = join(import.meta.dirname, '..', 'src', 'app', 'api', 'join');
  const joinFiles = await collect(joinDir);
  assert.ok(joinFiles.length >= 1, 'se esperaba al menos la ruta /api/join');

  const leaks: string[] = [];
  for (const file of joinFiles) {
    const content = await readFile(file, 'utf8');
    if (/\btoken\b|\bphone\b|assigned_to_encrypted|question_text|answer_text/i.test(content)) {
      leaks.push(file);
    }
  }
  assert.deepEqual(
    leaks,
    [],
    'ningún archivo de /api/join puede tocar claves de acceso, contactos ni emparejamientos',
  );
  pass('rutas /api/join libres de token/phone/asignaciones/textos (la lógica vive en libs server-only)');

  assert.equal(normalizeName('Martín'), normalizeName('  martin  '), 'duplicado con acento, mayúsculas y espacios');
  assert.equal(normalizeName('Martín'), 'martin');
  assert.equal(normalizeName('María  José'), normalizeName('maria josé'), 'duplicado multi-palabra');
  assert.notEqual(normalizeName('Martín'), normalizeName('Martín Gómez'), 'agregar apellido no es duplicado');
  assert.notEqual(normalizeName('Ana'), normalizeName('Beto'), 'nombres distintos');
  pass('normalización detecta "Martín" == "  martin  " y distingue apellidos distintos');
}

console.log('[6/6] Sorteos con pre-arreglos (constraints del organizador)…');
{
  // Validador: rechaza autoregalos, repetidos, mutuos y desconocidos.
  {
    const ids = ['a', 'b', 'c', 'd'];
    assert.equal(validateConstraints(ids, [{ giverId: 'a', targetId: 'b' }]), null, 'válido aceptado');
    assert.notEqual(
      validateConstraints(ids, [{ giverId: 'a', targetId: 'a' }]),
      null,
      'autoregalo rechazado',
    );
    assert.notEqual(
      validateConstraints(ids, [
        { giverId: 'a', targetId: 'b' },
        { giverId: 'a', targetId: 'c' },
      ]),
      null,
      'dador repetido rechazado',
    );
    assert.notEqual(
      validateConstraints(ids, [
        { giverId: 'a', targetId: 'b' },
        { giverId: 'c', targetId: 'b' },
      ]),
      null,
      'destino repetido rechazado',
    );
    assert.notEqual(
      validateConstraints(ids, [
        { giverId: 'a', targetId: 'b' },
        { giverId: 'b', targetId: 'a' },
      ]),
      null,
      'par mutuo rechazado',
    );
    assert.notEqual(
      validateConstraints(ids, [{ giverId: 'a', targetId: 'zzz' }]),
      null,
      'id desconocido rechazado',
    );
    pass('validador de pre-arreglos: autoregalo, repetidos, mutuos y desconocidos rechazados');
  }

  // Propiedades sobre muchos sorteos con pre-arreglos aleatorios.
  {
    const cases: Array<[number, number]> = [
      [4, 1],
      [6, 2],
      [8, 3],
      [10, 4],
      [12, 5],
      [15, 7],
      [9, 0],
    ];
    for (const [n, k] of cases) {
      for (let iteration = 0; iteration < 300; iteration++) {
        const ids = Array.from({ length: n }, (_, index) => `q${iteration}-${index}`);
        // k pre-arreglos válidos: inyección parcial sin autoregalos ni mutuos.
        const pool = [...ids];
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
        const constraints =
          k > 0 && k * 2 <= n
            ? Array.from({ length: k }, (_, index) => ({
                giverId: pool[index] as string,
                targetId: pool[k + index] as string,
              }))
            : [];
        const map = cyclicAssignmentMap(ids, constraints);

        assert.equal(map.size, n, 'permutación completa');
        assert.equal(new Set([...map.values()]).size, n, 'sin destinos repetidos');
        for (const constraint of constraints) {
          assert.equal(map.get(constraint.giverId), constraint.targetId, 'pre-arreglo respetado');
        }
        for (const [giver, target] of map) {
          assert.ok(giver !== target, 'sin autoregalos');
          assert.ok(map.get(target) !== giver, 'sin pares mutuos');
        }
      }
      pass(
        `N=${n} con ${k} pre-arreglo(s): 300 sorteos => fijados respetados, permutación, sin autoregalos ni mutuos`,
      );
    }
  }

  // Cadena forzada cerrada (A→B→C→A) + 3 libres: completa sin romperse.
  {
    const ids = ['x1', 'x2', 'x3', 'y1', 'y2', 'y3'];
    const forced = [
      { giverId: 'x1', targetId: 'x2' },
      { giverId: 'x2', targetId: 'x3' },
      { giverId: 'x3', targetId: 'x1' },
    ];
    const map = cyclicAssignmentMap(ids, forced);
    assert.equal(map.get('x1'), 'x2');
    assert.equal(map.get('x2'), 'x3');
    assert.equal(map.get('x3'), 'x1');
    for (const [giver, target] of map) {
      assert.ok(giver !== target, 'sin autoregalos');
      assert.ok(map.get(target) !== giver, 'sin pares mutuos');
    }
    pass('cadena forzada cerrada + 3 libres: completa sin autoregalos ni mutuos');
  }

  // Round-trip cifrado con pre-arreglos (mismo AAD de siempre).
  {
    const eventId = '66666666-6666-4666-8666-666666666666';
    const ids = ['g1', 'g2', 'g3', 'g4', 'g5', 'g6'];
    const constraints = [{ giverId: 'g1', targetId: 'g4' }];
    const encrypted = buildEncryptedAssignments(ids, eventId, constraints);
    assert.equal(encrypted.size, ids.length, 'cifra todos');
    assert.equal(
      decryptAssignment(encrypted.get('g1') as string, { eventId, giverId: 'g1' }),
      'g4',
      'par fijado cifrado y descifrable con su AAD',
    );
    for (const [giver, payload] of encrypted) {
      const target = decryptAssignment(payload, { eventId, giverId: giver });
      assert.ok(ids.includes(target), 'destino válido');
      assert.ok(target !== giver, 'sin autoregalos');
    }
    pass('cifrado con pre-arreglos: ida y vuelta con AAD eventId:giverId');
  }
}

console.log('[7/7] Muro de estados anónimos: validadores + anonimato estructural…');
{
  // Texto vacío / de 1 caracter / solo espacios => rechazado.
  assert.ok(!statusCreateSchema.safeParse({ content: '' }).success, 'texto vacío rechazado');
  assert.ok(!statusCreateSchema.safeParse({ content: 'a' }).success, 'texto de 1 caracter rechazado');
  assert.ok(!statusCreateSchema.safeParse({ content: '   ' }).success, 'solo espacios rechazado');
  pass('estados vacíos o de menos de 2 caracteres se rechazan');

  // Tope de 180 caracteres: 181 rechazado, 180 aceptado.
  assert.ok(!statusCreateSchema.safeParse({ content: 'x'.repeat(181) }).success, '181 caracteres rechazado');
  assert.ok(statusCreateSchema.safeParse({ content: 'x'.repeat(180) }).success, '180 caracteres aceptado');
  pass('el tope de 180 caracteres se respeta (181 rechazado, 180 aceptado)');

  // Trim antes de guardar.
  const conEspacios = statusCreateSchema.safeParse({ content: '  hola familia  ' });
  assert.ok(conEspacios.success && conEspacios.data.content === 'hola familia', 'trim aplicado');
  pass('el texto se recorta con trim antes de guardarse');

  // Mood: enum estricto, default 👀.
  assert.ok(!statusCreateSchema.safeParse({ content: 'hola', mood: '😈' }).success, 'mood fuera de lista rechazado');
  assert.ok(!statusCreateSchema.safeParse({ content: 'hola', mood: null }).success, 'mood null explícito rechazado');
  const sinMood = statusCreateSchema.safeParse({ content: 'hola' });
  assert.ok(sinMood.success && sinMood.data.mood === '👀', 'mood default 👀');
  pass('mood: enum estricto de 6 emojis, default 👀');

  // Reacciones: emoji fuera de lista y action inválida => rechazado.
  assert.ok(
    !statusReactSchema.safeParse({ emoji: '🎄', action: 'add' }).success,
    'emoji de reacción fuera de lista rechazado (🎄 es mood, no reacción)',
  );
  assert.ok(!statusReactSchema.safeParse({ emoji: '😂', action: 'toggle' }).success, 'action inválida rechazada');
  assert.ok(statusReactSchema.safeParse({ emoji: '😂', action: 'remove' }).success, 'reacción válida aceptada');
  pass('reacciones: emoji enum estricto y action add/remove');

  // Anonimato estructural: las rutas del muro no pueden nombrar autoría.
  const statusesDir = join(import.meta.dirname, '..', 'src', 'app', 'api', 'p', '[token]', 'statuses');
  const statusFiles = await collect(statusesDir);
  const prohibidas = ['participant_id', 'sender_id', 'giver_id', 'participant.id'];
  for (const file of statusFiles) {
    const source = await readFile(file, 'utf8');
    for (const token of prohibidas) {
      assert.ok(!source.includes(token), `${file} no debe mencionar ${token} (anonimato estructural)`);
    }
  }
  pass(`ninguna ruta del muro (${statusFiles.length} archivos) guarda participant_id/sender_id`);
}

console.log(`\n✅ Verificación completa: 7/7 suites en verde (${passed} checks).`);
