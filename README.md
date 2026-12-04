# 🎁 Amigo Invisible Familiar

Web app mobile-first para organizar el Amigo Invisible de la familia con **máxima privacidad**: los emparejamientos se guardan cifrados (AES-256-GCM), cada familiar entra desde su link secreto por WhatsApp, y el organizador es "ciego" (nunca puede ver quién le regala a quién).

- **Framework:** Next.js 16 (App Router) + TypeScript estricto
- **Estilos:** Tailwind CSS 4 (design system "Pasito")
- **Base de datos:** Supabase (PostgreSQL) accedida **solo desde el servidor** con la `service_role key`
- **Validación:** zod en todos los inputs
- **UI:** lucide-react + canvas-confetti, mascota SVG propia
- **Sin email:** los links y avisos se mandan manualmente por WhatsApp (`wa.me`)

## Estructura clave

```
src/
  app/
    page.tsx                      # Home pública
    admin/page.tsx                # Panel del organizador (ciego)
    p/[token]/page.tsx            # Link secreto del participante
    api/admin/                    # Route handlers del organizador
    api/p/[token]/                # Route handlers del participante
    api/join/[inviteToken]/       # Inscripción pública por link (sin datos sensibles)
    sumarse/[inviteToken]/page.tsx # Pantalla pública: anotate y anotá a tu familia
  components/
    GiftMascot.tsx                # Mascota SVG (idle/happy/detective/shrug)
    ChristmasCountdown.tsx        # Contador en vivo hasta Navidad (25/12, hora Argentina)
    ThemeProvider.tsx             # Modo claro/noche (localStorage + prefers-color-scheme)
    ThemeToggle.tsx               # Botón día/noche estilo Pasito
    admin/AdminApp.tsx            # Login + eventos + CRUD
    admin/EventDetail.tsx         # Participantes, sorteo, acciones WhatsApp
    admin/AssignmentsGraph.tsx    # Grafo circular "quién → quién" (vista del organizador)
    participant/ParticipantApp.tsx# Destapar, pistas del asignado, preguntas ninja
    participant/HintsTab.tsx      # Bandeja de preguntas + editor de wishlist
  lib/
    env.ts                        # Validación lazy de variables de entorno
    supabase.ts                   # Cliente service_role (server-only)
    crypto.ts                     # Tokens 256 bits + AES-256-GCM con AAD
    admin-auth.ts                 # Sesión HMAC, timing-safe, CSRF
    draw.ts / draw-service.ts     # Fisher-Yates + ciclo único + claim atómico
    validation.ts                 # Esquemas zod (URLs http/https, límites)
    rate-limit.ts                 # Anti fuerza bruta (login, preguntas)
scripts/verify-security.ts       # Auditoría automática (npm run verify)
supabase/schema.sql               # Esquema exacto de la base (referencia)
```

## Puesta en marcha local

Requisitos: Node.js >= 20.

```bash
npm install
cp .env.example .env.local
# Completá .env.local con los valores reales de tu proyecto Supabase.
npm run dev
```

Para generar la `ENCRYPTION_KEY` (64 caracteres hex = 32 bytes):

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Variables (todas menos `NEXT_PUBLIC_APP_URL` viajan **solo en el servidor**):

| Variable | Qué es |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | URL pública del proyecto Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key (server-only, RLS bypass) |
| `ADMIN_SECRET` | Clave del organizador para `/admin` |
| `ENCRYPTION_KEY` | 64 hex chars para AES-256-GCM de los emparejamientos |
| `NEXT_PUBLIC_APP_URL` | URL pública de la app (para armar los links de WhatsApp) |

El esquema de Supabase ya está creado en tu proyecto; `supabase/schema.sql` queda como documentación exacta de referencia. RLS está activo en las tres tablas y el acceso es únicamente server-side con la service_role key.

## Scripts

```bash
npm run dev     # desarrollo (http://localhost:3000)
npm run verify  # auditoría de seguridad (cripto, sorteo, sanitización, anti-spoiler)
npm run lint    # ESLint (flat config, next/core-web-vitals + next/typescript)
npm run build   # build de producción
npm run start   # servir el build
```

`npm run verify` ejecuta seis suites: ida y vuelta AES-256-GCM con AAD (falla al alterar 1 byte o cambiar evento/dador), 1.000 sorteos cíclicos por N ∈ {3, 5, 12} (0 auto-asignaciones, 0 pares mutuos), sanitización de URLs (`javascript:`/`data:`/`vbscript:` bloqueados), auditoría estática anti-spoiler sobre `src/app/api/admin/`, auditoría de la inscripción pública, y sorteos con pre-arreglos (fijados respetados, permutación completa, sin autoregalos ni mutuos, round-trip cifrado).

## Deploy a Vercel

El repo ya está vinculado a Vercel. Antes del primer push:

1. En **Vercel → Settings → Environment Variables** cargá las 5 variables de arriba (para Production y Preview). `NEXT_PUBLIC_APP_URL` tiene que ser la URL final (p. ej. `https://amigo-invisible.vercel.app` o tu dominio custom).
2. Push inicial:

```bash
git add -A
git commit -m "feat: Amigo Invisible Familiar (Next.js + Supabase, listo para Vercel)"
git push origin main
```

3. Vercel detecta Next.js solo. Si cambiás `NEXT_PUBLIC_APP_URL` después del primer deploy, hace falta un redeploy para que se inlinee en el cliente.

## Seguridad (resumen)

- **Aislamiento server-only:** `env.ts`, `supabase.ts`, `crypto.ts`, `admin-auth.ts` importan `server-only`; nunca hay clientes Supabase en el navegador.
- **Emparejamientos cifrados:** cada asignación se guarda como `v1:iv:tag:cipher` con AES-256-GCM y **AAD `eventId:giverId`**: un ciphertext copiado a otra fila/evento no descifra. El destino se descifra solo en memoria al servirlo.
- **Tokens de 256 bits** (`randomBytes(32).base64url`) y `Referrer-Policy: no-referrer` para que el link secreto no se filtre en el header `Referer` al visitar wishlist externas.
- **Admin ciego por defecto:** ningún endpoint devuelve `assigned_to_encrypted`, destinos descifrados ni textos de preguntas/respuestas — con una excepción explícita pedida por el dueño del producto: `GET /api/admin/events/[id]/assignments` (sesión de organizador, solo post-sorteo) descifra los emparejamientos en memoria para el grafo "Quién → quién" del panel.
- **Login endurecido:** SHA-256 + `timingSafeEqual` (sin filtrar el largo), rate limit 10 intentos/15 min por IP, demora artificial de 400 ms en fallos, cookie de sesión HMAC-SHA256 de 24 h (`httpOnly`, `sameSite: lax`, `secure` en producción) y chequeo CSRF por `Origin` en todas las mutaciones.
- **Sorteo a prueba de carreras:** Fisher-Yates con `crypto.randomInt`, ciclo único (sin auto-asignaciones ni pares cerrados), y claim atómico (`update ... where is_drawn = false`) que impide el doble sorteo.
- **Pre-arreglos del organizador:** la tabla opcional `prearranged_pairs` fija pares antes del sorteo; el algoritmo respeta los fijados, completa el resto sin autoregalos ni nuevos pares mutuos y fusiona ciclos cuando la geometría lo permite. Sin migrar la tabla, todo degrada a sorteo clásico.
- **Anti-bots de WhatsApp:** `has_revealed` **nunca** se marca en un GET; únicamente vía `POST /api/p/[token]/reveal` al tocar el botón.
- **Inputs acotados:** zod en todos los cuerpos y parámetros; URLs solo `http`/`https`; teléfonos solo dígitos (≤16); máx. 50 participantes, 10 pistas, 500 chars de notas, 300 chars por pregunta/respuesta, 30 preguntas por destinatario y rate limits en preguntas/respuestas.
- **Anti-spoiler por descarte:** el panel no muestra "respuestas nuevas sin leer", solo el número de pendientes por participante.
- **Headers + no-index:** CSP restrictiva, `X-Frame-Options: DENY`, `nosniff`, Permissions-Policy, HSTS, `robots.txt` con `Disallow: /` y metadata `robots: noindex, nofollow` en todas las páginas.
