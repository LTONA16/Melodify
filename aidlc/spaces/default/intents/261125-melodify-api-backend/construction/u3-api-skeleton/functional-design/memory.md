<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-12-01T16:50:00Z — la forma publicada de una opinión la decide `packages/contracts` (`opinionId`, `author: AuthorView`, `work` obligatorio), no el OpenAPI de `contract-summary.md`: el paquete ya está construido y publicado por U2 y el contrato de inception es anterior.
- 2026-12-01T16:50:00Z — U3 se diseña como unidad `service`: las pantallas ya existen en la app y conectarlas es trabajo de U5 (`unit-of-work-story-map.md`), aunque `unit-of-work.md` las nombre al describir el tramo.
- 2026-12-01T16:50:00Z — la caché de presentación de la obra (FR3.1, enmienda del 2026-11-28) se escribe al publicar la primera opinión y no se reescribe: una segunda opinión sobre la misma obra reutiliza título y artista ya guardados.

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
- 2026-12-01T16:50:00Z — Q1: cuánto de la app entra en U3 cuando `unit-of-work.md` nombra las pantallas del tramo y `unit-of-work-story-map.md` se las da a U5.
- 2026-12-01T16:50:00Z — Q2: si el acceso valida el formato del `handle` (`422` con campo) o responde siempre `401` para no revelar la política de registro.
- 2026-12-01T16:50:00Z — Q3: qué límite de intentos fallidos entra ahora, porque `requirements.md` no lo fija y el servicio ya trae `@fastify/rate-limit`.
