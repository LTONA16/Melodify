# Diseño de rendimiento — `u4-api-social`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/performance-requirements.md` (`NFR5.1`, `NFR6.1`–`NFR6.4`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/security-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/scalability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/reliability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/observability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/tech-stack-decisions.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/functional-spec.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md` (`C1`–`C4`).

## Estrategias de acceso a datos y consultas sin N+1

### Hidratación en lote de `OpinionView` (`NFR6.3`)

Para cumplir `BR3.2` y `NFR6.3` sin consultas `1 + N` en `GET /opinions/:id`, `GET /works/:type/:externalId/opinions`, `GET /feed`, `POST /opinions` y `PATCH /opinions/:id`, `OpinionsService` introduce un hidratador compartido que, dada una página de filas (`<= 50` opiniones), ejecuta en paralelo (`Promise.all`) cuatro consultas acotadas por `in`:

1. `prisma.like.groupBy({ by: ["opinionId"], where: { opinionId: { in: opinionIds } }, _count: { _all: true } })`
2. `prisma.comment.groupBy({ by: ["opinionId"], where: { opinionId: { in: opinionIds } }, _count: { _all: true } })`
3. `prisma.like.findMany({ where: { userId: viewerId, opinionId: { in: opinionIds } }, select: { opinionId: true } })`
4. `prisma.follow.findMany({ where: { followerId: viewerId, followeeId: { in: activeAuthorIds } }, select: { followeeId: true } })`

Las cuentas anonimizadas (`deletedAt != null`) siempre devuelven `followedByMe: false` y el alias `"Cuenta eliminada"` / `"cuenta_eliminada"` sin consultar `Follow`.

### Paginación acotada y aprovechamiento de índices (`NFR6.1`, `NFR6.2`)

- Todos los listados paginados nuevos (`/opinions/:id/comments`, `/users/:handle/followers`, `/users/:handle/activity`) usan `paginationQuerySchema` (`default: 20`, `max: 50`) y solicitan `take: limit + 1`. Si la consulta retorna `limit + 1` registros, se recorta a `limit` y se codifica `nextCursor` con el último elemento emitido; en caso contrario `nextCursor` es `null`.
- Restricción honesta de índices bajo `schema.prisma` inmutable (`NFR8.2`):
  - `Comment`: aprovecha `@@index([opinionId, createdAt, id])` en `GET /opinions/:id/comments` para recorrer comentarios por opinión ordenada.
  - `Opinion`: aprovecha `@@index([authorId, createdAt(sort: Desc), id(sort: Desc)])` para `opinion_created` y `@@index([authorId, updatedAt(sort: Desc), id(sort: Desc)])` para `opinion_edited` en `/activity`.
  - `Like` y `Comment` por autor/usuario y `Follow` por `followeeId`: dado que el esquema U1 está congelado en U4, `Like(userId)`, `Comment(authorId)` y `Follow(followeeId)` se filtran y ordenan en PostgreSQL sobre ese subconjunto con `take: limit + 1`, evitando barridos N+1 en aplicación y manteniéndose ágiles para el volumen local de dos dispositivos.
- Normalización de `handle` (`NFR5.1`): antes de consultar `users.handle` (índice único case-sensitive de minúsculas), `normalizeHandle(handle)` convierte a minúsculas en O(n) sobre `3..30` caracteres.
- Consultas en paralelo (`NFR6.4`): `GET /users/:handle`, `followState`, hidratación de opiniones y las cinco fuentes de `/activity` se ejecutan con `Promise.all` dentro del presupuesto `requestTimeout: 10_000 ms`.
