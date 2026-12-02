<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
- 2026-12-02T01:49:09Z [unit u4-api-social] — Requisitos no funcionales generados sin nuevas preguntas al usuario (`Q1-A`..`Q5-A` y `technology-stack.md` cubren todas las restricciones). Se fijaron límites explícitos de `statement_timeout`/`connect_timeout`, `createdAt === updatedAt` en `publish`, compatibilidad de grafemas con `@db.VarChar(1000)` y validación de prefijos de `tieKey` en el cursor de actividad.
- 2026-12-02T01:54:53Z [unit u4-api-social] — Revisión consultiva completada. Puntos clave a diseñar explícitamente en `nfr-design` / `infrastructure-design`: (1) documentar con precisión que `Like(userId)`, `Comment(authorId, createdAt, id)` y `Follow(followeeId, createdAt, followerId)` filtran/ordenan en memoria/PG sobre consultas `take: limit + 1` porque `schema.prisma` es inmutable en U4; (2) ampliar `REDACTED_PATHS` en `logger.ts` para `req.body.text`, `req.body.bio`, `req.body.avatarUrl`, `req.body.displayName`, `req.body.idempotencyKey`; (3) precisar el mecanismo de `statement_timeout` (`<= 5_000 ms`) y los límites numéricos de `@fastify/rate-limit` por ruta; (4) precisar el punto exacto de verificación `deletedAt === null` (en `app.authenticate` o helper común de visor activo) y envolver `decodeCursor` en un validador específico `decodeActivityCursor` para prefijos `oc:|oe:|lk:|cm:|fl:`.

- 2026-12-02T13:16:30Z [unit u5-app-adapter] — Cerrados `performance-requirements.md`, `security-requirements.md`, `tech-stack-decisions.md` y `traceability.json` sin nuevas preguntas; revisión consultiva `READY` (0 Críticos, 2 Mayores, 4 Menores). Puntos a resolver explícitamente en `nfr-design`: (1) `ViewMapper` mapea `OpinionView.id` -> `opinionId` y cubre las tres variantes `WorkType` (`cancion`/`album`/`artista` vs `track`/`album`); (2) manejar `FollowingList` no paginada en `GET /users/:handle/following` frente a `CursorPage` en `/followers`; (3) definir resolución de `EXPO_PUBLIC_API_URL` (origen base + `/api/v1`) y fallback seguro cuando falte o sea inválida; (4) mantener `packages/app-shell` intacto y usar `@melodify/contracts` solo vía `import type` sin Zod runtime ni dependencias nativas nuevas.
