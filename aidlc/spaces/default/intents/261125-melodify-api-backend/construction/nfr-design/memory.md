<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-11-30T23:12:00Z [unit u2-contracts] — Ran this library unit artifact-only: the directive is a gate:false autonomous per-unit body with clear inputs, so no human questions were raised; decisions are recorded in the artifacts and traceability instead. U2 is a `library`, so only security-design, logical-components and traceability are kind-applicable.
- 2026-11-30T23:12:00Z [unit u2-contracts] — Chose strict request schemas (reject unknown fields) and permissive response schemas (ignore unknown fields), so additive evolution under /api/v1 does not break old consumers (NFR9.1).
- 2026-12-01T19:38:18Z [unit u3-api-skeleton] — Ejecutada la pasada de diseño NFR de `u3-api-skeleton` sin preguntas nuevas al usuario: los presupuestos de tiempo, límites por IP, estrategia sin caché y decisiones de stack ya venían cerrados en `nfr-requirements`, `contract-summary.md` y el código base de `apps/api`. U3 es `service`, así que produce los seis documentos de diseño más `traceability.json`.
- 2026-12-01T19:38:18Z [unit u3-api-skeleton] — Para el `503` de `/api/v1/health` (pregunta abierta de `nfr-requirements`), se elige el literal `"database_unavailable"` admitido por `ApiErrorCode | (string & {})` en `packages/contracts/src/errors.ts`, evitando modificar U2 o generar migraciones fuera de U1.

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->
- 2026-12-01T19:38:18Z [unit u3-api-skeleton] — Se descartan circuit breaker, reintentos automáticos en servidor, Redis/caché distribuida, escalado horizontal y métricas/trazas distribuidas porque la regla permanente del equipo prohíbe entornos remotos y U3 corre como proceso único local en portátil frente a PostgreSQL en Docker.
- 2026-12-01T19:38:18Z [unit u3-api-skeleton] — No se crea `nfr-design-questions.md` al ser una pasada autónoma `gate: false` con todos los parámetros de NFR ya definidos en la etapa previa.

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->
- 2026-12-01T19:38:18Z [unit u3-api-skeleton] — Se acepta la frontera de `visibleText(1, 2000)` en `packages/contracts` (`.max(2000)` en UTF-16) y `VARCHAR(2000)` en PostgreSQL mientras U3 añade `Intl.Segmenter` en dominio para validar caracteres visibles (`NFR5.5`), documentando el caso extremo de más de 1000 emojis con pares subrogados en lugar de reabrir U1 o U2.
- 2026-12-01T19:38:18Z [unit u3-api-skeleton] — `trustProxy` permanece fijo en `false` y `LOG_LEVEL` se añade a `config/env.ts`; no se introduce `TRUST_PROXY` ni `SWAGGER_ENABLED` como variables para no debilitar el rate-limit por IP ni permitir habilitar Swagger UI en producción.

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
- 2026-12-01T19:38:18Z [unit u3-api-skeleton] — `team.md` §Deployment sigue listando `TRUST_PROXY` y `SWAGGER_ENABLED` como variables en `config/env.ts`; aunque el diseño NFR fija ambos comportamientos en código para cumplir `NFR1.7` y `NFR9.2`, conviene decidir si `team.md` se ajusta o si `env.ts` los acepta solo como validaciones restrictivas en futuras unidades.
