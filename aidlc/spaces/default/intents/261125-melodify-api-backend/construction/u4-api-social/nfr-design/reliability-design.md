# Diseño de fiabilidad — `u4-api-social`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/performance-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/security-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/scalability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/reliability-requirements.md` (`NFR3.1`–`NFR3.3`, `NFR4.1`–`NFR4.2`, `NFR5.2`–`NFR5.3`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/observability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/tech-stack-decisions.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/functional-spec.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md` (`C1`–`C4`).

## Jerarquía de timeouts y configuración PostgreSQL (`NFR3.1`)

| Capa | Parámetro | Valor | Mecanismo de aplicación |
|---|---|---|---|
| HTTP Fastify | `requestTimeout` / `connectionTimeout` / `keepAliveTimeout` | `10_000 ms` / `5_000 ms` / `5_000 ms` | Ya configurados en `apps/api/src/app.ts`; cortan peticiones colgadas antes del límite de 10 s del móvil (`C4`). |
| Transacción Prisma | `{ maxWait, timeout }` | `2_000 ms` / `5_000 ms` | Aplicado en `DELETE /users/me` y en la resolución atómica de `POST /opinions/:id/comments` si requiere transacción. |
| Conexión y sentencia PostgreSQL | `connect_timeout` / `statement_timeout` | `5 s` / `5_000 ms` | En `apps/api/src/plugins/prisma.ts` (o helper de construcción de URL en el arranque cuando no exista), añadir/asegurar `connect_timeout=5` y `statement_timeout=5000` en los parámetros de conexión, además de documentarlo en `.env.example`. Cualquier timeout de consulta se mapea a `500`/`503` con `ErrorEnvelope` en español. |

## Atomicidad e idempotencia (`NFR3.2`, `NFR3.3`, `NFR4.1`, `NFR4.2`)

- **Borrado atómico (`NFR3.2`)**: `DELETE /users/me` ejecuta las eliminaciones (`RefreshToken`, `ConsentRecord`, `Follow`) y la anonimización de `User` en una sola `prisma.$transaction`. Si cualquier operación falla, PostgreSQL hace rollback completo.
- **Listas vacías vs errores (`NFR3.3`)**: todas las lecturas de colección devuelven `200` con `items: [], nextCursor: null` (o `following: []`); errores de dominio/infraestructura devuelven HTTP `4xx`/`5xx` con `ErrorEnvelope`.
- **Idempotencia de reacciones y seguimientos (`NFR4.1`)**:
  - `PUT /opinions/:id/like`: `prisma.like.upsert({ where: { opinionId_userId: { opinionId, userId } }, create: { opinionId, userId }, update: {} })`.
  - `DELETE /opinions/:id/like`: `prisma.like.deleteMany({ where: { opinionId, userId } })`.
  - `PUT/DELETE /users/:handle/follow`: mantiene `upsert` / `deleteMany` existentes en `users/service.ts` añadiendo filtro `deletedAt: null` al buscar el perfil destino.
- **Idempotencia de comentarios (`NFR4.1`)**:
  - Si `idempotencyKey` viene informada en `POST /opinions/:id/comments`, `EngagementService` consulta primero `prisma.comment.findUnique({ where: { authorId_opinionId_idempotencyKey: { authorId: viewerId, opinionId, idempotencyKey } } })`.
  - Si no existe, intenta `prisma.comment.create(...)`; si dos peticiones idénticas compiten en paralelo y la segunda recibe `Prisma.PrismaClientKnownRequestError` (`P2002`), re-consulta el comentario único por esa clave compuesta y lo devuelve sin crear duplicado ni devolver `500`.
- **Reloj único en `opinions/service.ts` `publish` (`NFR4.2`)**: al crear una opinión en `U3`, pasar explícitamente `const now = new Date()` en `createdAt: now, updatedAt: now` dentro de `tx.opinion.create({ data: { ..., createdAt: now, updatedAt: now } })`. Así ninguna opinión recién publicada tendrá nunca `updatedAt > createdAt` por deriva de reloj entre columnas, garantizando que `opinion_edited` solo aparezca tras `PATCH /opinions/:id`.

## Validación exacta de textos y cursores (`NFR5.2`, `NFR5.3`)

- **Grafemas y cota física (`NFR5.2`)**:
  - `assertValidCommentText(text)`: exige texto no solo espacios, `countVisibleChars(text)` en `1..1000` **y** `text.length <= 1000` (compatibilidad con `@db.VarChar(1000)` de U1), lanzando `ApiError(422, "validation_failed", ..., undefined, "text")`.
  - `assertValidBio(bio)`: cuando `bio !== null`, exige no solo espacios en blanco (`bio.trim().length > 0`) y `countVisibleChars(bio) <= 300`, lanzando `422` (`field: "bio"`) si está vacía `""` o en blanco; el cliente envía `null` para limpiar la biografía.
  - `assertValidOpinionText(text)` (ya en `apps/api/src/lib/text.ts`): verifica `1..2000` grafemas y `text.length <= 2000` (`@db.VarChar(2000)`).
- **Validador específico `decodeActivityCursor(raw)` (`NFR5.3`)**: reutiliza `decodeCursor(raw)` de `C3` (`apps/api/src/lib/cursor.ts`) sin alterar el contrato compartido y comprueba además que `id` inicie con `oc:`, `oe:`, `lk:`, `cm:` o `fl:` seguido de payload no vacío; ante cualquier fallo lanza `ApiError(422, "validation_failed", ..., undefined, "cursor")`.
