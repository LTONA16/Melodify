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
