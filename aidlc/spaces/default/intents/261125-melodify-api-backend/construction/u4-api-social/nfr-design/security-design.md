# Diseño de seguridad — `u4-api-social`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/performance-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/security-requirements.md` (`NFR1.1`–`NFR1.5`, `NFR2.1`, `NFR10.1`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/scalability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/reliability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/observability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/tech-stack-decisions.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/functional-spec.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md` (`C1`–`C4`).

## Autenticación y revocación inmediata (`NFR1.1`, `NFR2.1`)

- **Guardia centralizada en `app.authenticate` (`apps/api/src/plugins/auth.ts`)**: después de verificar el JWT con `clockTolerance: 0` y validar `sub` y `handle`, `app.authenticate` consulta `prisma.user.findUnique({ where: { id: request.user.sub }, select: { deletedAt: true } })`. Si el usuario no existe o `user.deletedAt !== null`, lanza `ApiError(401, "token_expired", ...)`.
- Con este diseño único, **ningún JWT emitido previamente** puede leer o escribir en ninguna ruta protegida de `U3` o `U4` tras completarse `DELETE /users/me`. Todas las rutas de `u4-api-social` declaran `preHandler: app.authenticate`.

## Autorización por propiedad (IDOR) (`NFR1.2`)

- **Perfil propio (`/users/me`)**: `PATCH /users/me` y `DELETE /users/me` usan exclusivamente `request.user.sub`; no aceptan `userId` ni `handle` como parámetro de ruta o cuerpo.
- **Edición de opinión (`PATCH /opinions/:id`)**: comprueba existencia (`404 not_found`) y `opinion.authorId === viewerId`; de lo contrario devuelve `403 not_opinion_owner` sin modificar ni filtrar datos.

## Validación estricta de entradas en `apps/api` (`NFR1.3`)

Sin modificar `packages/contracts/` (`NFR8.2`), `u4-api-social` define esquemas locales estrictos en `apps/api`:

- `updateProfileBodySchema`: `z.strictObject` con `displayName` (`displayNameSchema.optional()`), `bio` (`z.string().nullable().optional()`, validando si no es `null` que no esté en blanco ni supere `300` grafemas y `300` caracteres UTF-16) y `avatarUrl` (`z.string().max(512).nullable().optional()`, validando mediante `new URL(val)` que el protocolo sea `http:` o `https:`). Un `.refine` exige al menos una de las tres claves definida (`Object.keys(v).length > 0`), rechazando `{}` o claves extra con `422 validation_failed`.
- `editOpinionBodySchema`: `z.strictObject({ rating: ratingSchema, text: z.string().min(1).max(2000) })`; rechaza `work` o campos desconocidos con `422` y valida `text` en dominio con `assertValidOpinionText` (`1..2000` grafemas y UTF-16, no solo espacios).
- `commentInputSchema`: reutilizado desde `@melodify/contracts/schemas`, complementado en dominio con comprobación `assertValidCommentText` (`1..1000` grafemas y UTF-16, no solo espacios) e `idempotencyKey` (`<= 128` caracteres si presente).

## Límites de peticiones por ruta (`NFR1.4`)

| Ruta | `max` | `timeWindow` | Respuesta al exceder |
|---|---|---|---|
| `PUT / DELETE /api/v1/users/:handle/follow` | `60` | `"1 minute"` | `429 rate_limited` |
| `PUT / DELETE /api/v1/opinions/:id/like` | `60` | `"1 minute"` | `429 rate_limited` |
| `POST /api/v1/opinions/:id/comments` | `30` | `"1 minute"` | `429 rate_limited` |
| `PATCH /api/v1/opinions/:id` | `30` | `"1 minute"` | `429 rate_limited` |
| `PATCH /api/v1/users/me` | `20` | `"1 minute"` | `429 rate_limited` |
| `DELETE /api/v1/users/me` | `5` | `"1 minute"` | `429 rate_limited` |

## Anonimización transaccional LFPDPPP (`NFR1.5`, `NFR10.1`)

En `DELETE /users/me`, `AuthService` (o `UsersService` dentro de una única `prisma.$transaction` con `{ maxWait: 2_000, timeout: 5_000 }`):

1. Elimina `RefreshToken` (`userId: viewerId`), `ConsentRecord` (`userId: viewerId`) y `Follow` (`OR: [{ followerId: viewerId }, { followeeId: viewerId }]`).
2. Actualiza `User` (`where: { id: viewerId, deletedAt: null }`):
   - `handle`: `"del_" + randomUUID().replace(/-/g, "").slice(0, 24)` (`28` caracteres `[a-z0-9_]`, único e irreversible).
   - `displayName`: `"Cuenta eliminada"`.
   - `bio`: `null`, `avatarUrl`: `null`.
   - `passwordHash`: `"deleted:" + randomUUID()`.
   - `deletedAt`: `new Date()`.
3. Toda consulta de lectura por `:handle` (`GET /users/:handle`, `/followers`, `/following`, `/activity`, `PUT/DELETE /follow`) filtra `deletedAt: null` y responde `404 not_found` si la cuenta fue eliminada.
