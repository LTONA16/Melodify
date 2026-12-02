<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-12-01T04:50:00Z [unit u2-contracts] — U2 es `library`: solo deben existir `cicd-pipeline.md` y `traceability.json` (produces_kinds), así que no se generan `infrastructure-specification.md` ni `monitoring-design.md`; no hay recurso desplegable ni monitorización propia.
- 2026-12-01T04:50:00Z [unit u2-contracts] — La «infraestructura» de U2 es el CI del monorepo y la gobernanza del cambio de contrato (C2), no un entorno: el paquete se resuelve por fuente dentro del workspace y no se publica ni despliega.

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->
- 2026-12-01T04:50:00Z [unit u2-contracts] — Se marcan `N/A` los NFR de forma y runtime (validación, vistas, sesión, paginación, salud) porque su «infraestructura» es el propio código del paquete ejecutado por los consumidores; el CI los cubre de forma indirecta al compilar y probar, pero no hay recurso que aprovisionar.

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->

- 2026-12-01T19:47:32Z [unit u3-api-skeleton] — Diseñada la infraestructura local sin entornos remotos (`team.md` §Deployment): proceso único Node 22 / Fastify 5 en `0.0.0.0:3000` (`trustProxy: false`), `postgres:16-alpine` en Docker Compose (`55432:5432`, volumen `melodify-pgdata`, `connect_timeout=5`) y cero Redis/colas/CDN. No se genera `infrastructure-design-questions.md` al ser pasada autónoma `gate: false` con entorno y CI ya definidos. Se documenta la brecha pendiente de `ci-pipeline` (3.7): `.github/workflows/ci.yml` aún no incluye el job `api-tests` con Postgres de servicio y `TEST_DATABASE_URL` (80/80/80/70).
- 2026-12-02T02:05:34Z [unit u4-api-social] — Diseño de infraestructura completado sin nuevas preguntas al usuario (`team.md` §Deployment ya fija ejecución local con Docker `postgres:16-alpine` en puerto `55432`, sin entornos remotos ni cloud, y rollback sin migración destructiva dado que el esquema Prisma es inmutable en U4).
- 2026-12-02T02:11:19Z [unit u4-api-social] — Revisión consultiva completada. Puntos a aplicar en `code-generation` de `u4-api-social`: (1) aplicar `statement_timeout=5000` globalmente por conexión/sesión en `apps/api/src/plugins/prisma.ts` (p. ej. `options=-c%20statement_timeout%3D5000` si no está definido en la URL o verificando compatibilidad Prisma/PostgreSQL en pruebas reales), cubriendo tanto lecturas (`/activity`, `/comments`) como mutaciones; (2) mantener el flujo exacto `npm run -w @melodify/api db:generate` y `TEST_DATABASE_URL` en `unit-test-instructions.md`; (3) el job de CI Vitest + PostgreSQL corresponde a la etapa `ci-pipeline` (no se modifica `.github/workflows/ci.yml` dentro de `u4-api-social`).

- 2026-12-02T13:39:19Z [unit u5-app-adapter] — Cerrados `infrastructure-specification.md`, `monitoring-design.md`, `cicd-pipeline.md` y `traceability.json`; revisión consultiva `READY` (0 Críticos, 2 Mayores, 3 Menores). Aclaraciones clave para `code-generation`: (1) no modificar `.github/workflows/ci.yml` en `u5-app-adapter` (el job de `apps/api` pertenece a `ci-pipeline`, mientras `npm run typecheck`, `npm run lint` y `npm test` verifican el cliente móvil); (2) `GET /api/v1/health` en `ServiceAvailability` se consulta solo ante «Reintentar» manual (`WF-U5-10`) mientras lecturas `2xx` restauran `online` directamente; (3) documentar `EXPO_PUBLIC_API_URL=` en `app/.env.example` y resolver `import type` de `@melodify/contracts` en `tsconfig`/ESLint sin añadir Zod runtime ni tocar dependencias nativas de `app/package.json`.
