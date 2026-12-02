# Componentes lógicos — `u4-api-social`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/performance-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/security-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/scalability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/reliability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/observability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/tech-stack-decisions.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/functional-spec.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md` (`C1`–`C4`).

## Inventario lógico y dominios de fallo

| Componente lógico | Responsabilidad en `u4-api-social` | Dependencias | Dominio de fallo y radio de impacto |
|---|---|---|---|
| **AuthGuard (`plugins/auth.ts`)** | Verifica JWT (`clockTolerance: 0`) y comprueba en PostgreSQL que la cuenta siga activa (`deletedAt === null`). | `Prisma` (`users`) | Si la cuenta fue anonimizada o la DB falla, corta la petición en `preHandler` (`401`/`500`) sin tocar ningún dominio social. |
| **AccountProfileService (`modules/auth/service.ts` + `modules/me/routes.ts`)** | Rectifica `displayName`/`bio`/`avatarUrl` (`PATCH /users/me`) y ejecuta la anonimización transaccional (`DELETE /users/me`). | `Prisma` (`users`, `refresh_tokens`, `consent_records`, `follows`) | Aislado en transacción atómica sobre el único `viewerId`; un rollback en `DELETE /users/me` deja la cuenta íntegra sin afectar a terceros. |
| **UsersFollowService (`modules/users/*`)** | Lee perfil activo (`GET /users/:handle`), gestiona `PUT/DELETE /follow`, lista `/followers` paginados por cursor y mantiene compatible `/following`. | `Prisma` (`users`, `follows`, `opinions`), `cursor.ts` | Un error en listado de seguidores/seguidos no impide publicar ni leer el feed global. |
| **OpinionsMutationAndHydration (`modules/opinions/service.ts`)** | Añade `edit(opinionId, viewerId, input)`, fija `createdAt = updatedAt = now` en `publish`, e hidrata por lote `likeCount`, `commentCount`, `likedByMe` y `followedByMe`. | `Prisma` (`opinions`, `likes`, `comments`, `follows`), `text.ts` | Si falla una edición (`403`/`422`), la fila previa permanece inalterada; los contadores siempre se recalculan desde DB. |
| **EngagementService (`modules/engagement/*`)** | Ejecuta `like`/`unlike` idempotentes (`PUT/DELETE /opinions/:id/like`), creación de comentarios con `idempotencyKey` (`POST /opinions/:id/comments`) y listado keyset (`GET /opinions/:id/comments`). | `Prisma` (`opinions`, `likes`, `comments`, `follows`), `cursor.ts`, `text.ts` | Aislado por `opinionId`: un fallo o límite de tasa en reacciones/comentarios no afecta lectura ni autenticación. |
| **ActivityService (`modules/activity/*`)** | Proyecta y mezcla en lectura los cinco tipos vigentes (`opinion_created`, `opinion_edited`, `liked`, `commented`, `followed`) mediante fan-in paralelo con `decodeActivityCursor`. | `Prisma` (`users`, `opinions`, `likes`, `comments`, `follows`), `cursor.ts` | Solo lectura efímera: nunca escribe en DB y un timeout de consulta no corrompe ninguna entidad fuente. |
| **HttpApiBoundary (`plugins/errors.ts`, `lib/logger.ts`, `app.ts`)** | Aplica esquemas locales estrictos en `apps/api`, `@fastify/rate-limit` por ruta, redacción extendida de logs y `ErrorEnvelope` en español. | `@melodify/contracts/schemas`, `Zod`, `Pino` | Frontera única de serialización y error; evita fugas de secretos o códigos Prisma. |
