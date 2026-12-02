# Diseño de fiabilidad — u3-api-skeleton

> Proveniencia: `reliability-requirements.md` (NFR3.1–NFR3.6, NFR4.1–NFR4.3, NFR5.1–NFR5.5), `observability-requirements.md` (NFR7.4), `tech-stack-decisions.md` (NFR8.1–NFR8.4, NFR9.3), `functional-spec.md` (W1–W8, SM1 y §Fronteras), `rules.md` (BR1–BR7) y `contract-summary.md` (C1, C2, C3 y C4). U3 no promete porcentajes de disponibilidad remota (A5, NFR6, regla del equipo); su fiabilidad consiste en decir siempre la verdad sobre el estado de PostgreSQL, proteger las escrituras mediante transacciones y restricciones de base, y no quedar nunca colgado.

## Patrones de resiliencia aplicados y descartados

| Patrón | Decisión en U3 | Motivo |
|---|---|---|
| **Timeouts estrictos** | **Aplicado** en servidor HTTP (10 s), transacciones Prisma (5 s / espera 2 s), conexión PG (5 s) y sonda `/health` (2 s). | Evita peticiones colgadas si Docker o PostgreSQL se detienen (NFR3.1, NFR6.1, NFR7.4). |
| **Fail-fast en arranque** | **Aplicado** en `parseEnv` antes de abrir el puerto. | Un servicio sin `DATABASE_URL` o `JWT_ACCESS_SECRET` no debe arrancar ni fallar tarde (NFR3.6). |
| **Fallo explícito (sin degradación silenciosa)** | **Aplicado**: base caída -> `503` en `/health` y `5xx` en rutas de datos con `ErrorEnvelope`. | Nunca devolver `200` con lista vacía cuando falla la base; el respaldo de solo lectura vive en U5, no en el servidor (NFR3.5, NFR7.4). |
| **Circuit breaker / reintentos en servidor** | **Descartado** en U3. | Con una única base local y sin dependencias externas (el servicio no llama a Spotify), los reintentos ocultos multiplicarían latencia dentro del presupuesto de 10 s; el reintento es manual desde la app con «Reintentar» (C4 Q5-A). |
| **Réplicas, backups automáticos y failover** | **Descartado** en U3. | Contenedor PostgreSQL local recreable desde migraciones de U1; no hay entornos remotos (`reliability-requirements.md` §Lo que esta etapa no promete). |

## Sonda de salud acotada y veraz (NFR3.1, NFR3.5, NFR7.4)

`GET /api/v1/health` ejecuta `SELECT 1` contra `app.prisma` bajo un límite de **2 000 ms** (`HEALTH_PROBE_TIMEOUT_MS`, parametrizable en `buildApp` para pruebas rápidas):

1. Se lanza la consulta de sonda en carrera con un temporizador acotado (`clearTimeout` obligatorio en `finally` para no dejar manejadores abiertos en Vitest).
2. Si PostgreSQL responde dentro del plazo -> `200` con `healthResponseSchema` (`{ status: "ok", version, database: "up" }`).
3. Si PostgreSQL lanza error o vence el plazo de 2 s -> registra `request.log.error` con el fallo técnico y responde `503` con `apiErrorBodySchema`:
   - `code`: `"database_unavailable"` (código estable admitido por `ApiErrorCode | (string & {})` en C2 sin modificar `packages/contracts`, cerrando la decisión abierta en NFR Requirements).
   - `message`: `"La base de datos no está disponible en este momento. Inténtalo de nuevo."` (español llano, sin detalle técnico ni traza).

```mermaid
stateDiagram-v2
    [*] --> SondaEnCurso: GET /api/v1/health
    SondaEnCurso --> Sano200: SELECT 1 responde en <= 2 s
    SondaEnCurso --> Caido503: Error de conexión o timeout > 2 s
    Sano200 --> [*]: 200 HealthResponse
    Caido503 --> [*]: 503 ErrorEnvelope (database_unavailable)
```

Text fallback: al recibir `GET /api/v1/health`, el servicio ejecuta `SELECT 1` con un límite de 2 segundos; si la base contesta a tiempo devuelve `200` con `HealthResponse`; si ocurre un error de conexión o vence el plazo de 2 segundos devuelve `503` con `ErrorEnvelope` y código `database_unavailable`.

## Atomicidad y consistencia bajo concurrencia (NFR3.2–NFR3.4, NFR4.1–NFR4.3)

Todas las operaciones que escriben varias entidades o pueden competir entre dos dispositivos se apoyan en **transacciones Prisma** (`{ maxWait: 2_000, timeout: 5_000 }`) y en **restricciones de PostgreSQL** definidas por U1 — nunca en comprobaciones previas `SELECT` + `INSERT` que fallan en carrera:

| Flujo | Operación atómica diseñada | Restricción de base (C1) | Comportamiento ante carrera o fallo |
|---|---|---|---|
| **W1 Registro** (`NFR3.2`, `NFR3.3`, `NFR4.1`) | `prisma.$transaction`: crea `User`, crea `ConsentRecord` (`noticeVersion`, `acceptedAt: now`) y crea el `RefreshToken` inicial. | `users.handle` único (`P2002`) | Si `handle` ya existe o compiten dos registros simultáneos, uno confirma (`201`) y el otro revierte por completo y devuelve `409 handle_taken` con `field: "handle"`. Si falla consentimiento o refresh, no queda usuario huérfano. |
| **W3 Renovación** (`NFR3.4`, `NFR4.2`) | `prisma.$transaction`: `updateMany({ where: { id, revokedAt: null }, data: { revokedAt: now } })`, verifica `user !== null && user.deletedAt === null`, inserta nuevo `RefreshToken` en la misma `familyId`. | `refresh_tokens.tokenHash` único + actualización condicional | Si dos peticiones presentan el mismo refresh a la vez, solo una obtiene `count === 1`; la otra ejecuta `revokeFamily(familyId, now)` en una sentencia y responde `401 refresh_reused`. |
| **W5 Publicación** (`NFR3.2`, `NFR3.3`, `NFR4.1`, `NFR4.2`) | `prisma.$transaction`: (1) `tx.work.createMany({ data: [work], skipDuplicates: true })` (`INSERT ... ON CONFLICT DO NOTHING`); (2) `tx.opinion.create(...)` con `rating = Math.round(input.rating * 10)`. | `works.workId` PK + `opinions(authorId, workId)` único (`P2002`) | Si dos usuarios publican a la vez sobre la misma obra nueva, `ON CONFLICT DO NOTHING` crea una sola fila `Work` sin sobrescribir título/artista ni abortar la transacción. Si el mismo usuario publica dos veces sobre la misma obra, `P2002` revierte la transacción entera (sin obra huérfana) y devuelve `409 opinion_already_exists`. |

- **Confirmación antes de responder (NFR3.3)**: `201` y `200` se emiten solo después de resolver `await prisma.$transaction(...)`.
- **Ninguna pérdida silenciosa (NFR4.3)**: todo duplicado devuelve `409`, toda sesión vencida o quemada devuelve `401`, todo fallo de base devuelve `5xx` con sobre en español; nunca un `2xx` engañoso.

## Invariantes de datos, texto, tiempo y cursor (NFR5.1–NFR5.5)

- **Identificador de obra opaco (NFR5.1)**: `workId` se compone de forma determinista como `${work.type}:${work.externalId}` sin `trim`, sin `toLowerCase` y sin alterar ceros a la izquierda ni longitud. `externalId` se guarda y devuelve intacto.
- **Normalización única del `handle` (NFR5.2)**: `normalizeHandle` recorta espacios y convierte a minúsculas antes de validar, buscar y persistir (`Ana`, `ANA` y `ana` convergen a `ana`).
- **Instantes y reloj del servidor (NFR5.3)**: todas las marcas temporales se almacenan en columnas `timestamptz(3)` de PostgreSQL y se serializan como ISO 8601 con zona (`toISOString()`). Los servicios reciben un reloj inyectable (`now?: () => Date`) para pruebas deterministas; en ejecución real usan el reloj del servidor y nunca cabeceras del cliente. Las caducidades aplican `<=` (en el instante exacto ya no es válido, sin margen de gracia).
- **Cursor opaco y estable (NFR5.4, C3)**:
  - Formato interno: JSON compacto `{ c: createdAt.toISOString(), i: id }` codificado en `base64url` sin relleno.
  - `decodeCursor(raw)` valida base64url estricto, JSON válido, presencia exacta de `c` (fecha ISO 8601 parseable a `Date` válida) e `i` (cadena no vacía). Cualquier cursor corrupto, truncado o manipulado lanza `ApiError(422, "validation_failed", "El cursor de paginación no es válido.", { field: "cursor" })` — jamás se interpreta como primera página ni devuelve lista vacía silenciosa (BR5.3).
  - El desempate `ORDER BY createdAt DESC, id DESC` garantiza paginación sin duplicados ni huecos cuando dos opiniones comparten el mismo milisegundo.
- **Conteo de caracteres visibles en reseñas (NFR5.5, BR3.2)**:
  - Se introduce una utilidad de dominio `countVisibleChars(text)` implementada con `Intl.Segmenter(undefined, { granularity: "grapheme" })` (estándar en Node 20+, cero dependencias externas).
  - Valida que el texto no sea solo espacios/saltos (`text.trim().length > 0`) y que el conteo de grafemas esté en `1..2000`; en caso contrario responde `422` con `field: "text"`.
  - *Restricción de frontera con C1/C2*: el esquema Zod heredado de U2 (`packages/contracts/src/schemas.ts`) aplica `.max(2000)` en unidades UTF-16 y la columna `opinions.text` de U1 es `VARCHAR(2000)` (2000 puntos de código Unicode). U3 aplica `countVisibleChars` sobre lo que atraviesa el esquema y documenta esta frontera para evitar promesas falsas con cadenas de emojis compuestas que superen 2000 unidades UTF-16.

## Arranque y apagado ordenado (NFR3.6)

- **Arranque**: `loadEnv()` valida la configuración al inicio de `server.ts`; un `EnvError` detiene el proceso antes de `buildApp`/`listen`, con mensaje en español que nombra las claves faltantes o inválidas sin imprimir valores.
- **Apagado**: `SIGINT` y `SIGTERM` llaman a `app.close()`, que deja de aceptar conexiones nuevas y ejecuta el hook `onClose` de `registerPrisma` (`client.$disconnect()`), evitando conexiones colgadas en Docker y en Vitest.
