<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-11-29T05:58:44Z — U1 y U2 quedan como unidades habilitadoras sin fila de historia propia; el sensor de trazabilidad enumera historias, no unidades, y exige que cada historia mapee a una unidad declarada, no al revés.
- 2026-11-29T05:58:44Z — El checkpoint de esqueleto se ancla a `u3-api-skeleton`, porque U1 (esquema) y U2 (contratos) no corren por sí solas y no pueden demostrar el recorrido real.

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->
- 2026-11-29T05:58:44Z — US6.2 abarca consentimiento (U3) y rectificación/borrado (U4); el mapa de historias nombra ambas unidades y la trazabilidad fija `u4-api-social` como destino único por ser la parte mayor (borrado y rectificación).

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
- 2026-11-29T05:58:44Z — Delivery Planning (2.9) elige la secuencia concreta; Q5-A registra preferencia por orden topológico estricto, pero la DAG admite construir U1 y U2 en paralelo.
