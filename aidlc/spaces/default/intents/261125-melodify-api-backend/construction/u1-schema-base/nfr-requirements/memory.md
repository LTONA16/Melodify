<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-11-30T05:22:00Z — U1 es `spec`, así que sus NFR detallados son invariantes que habilitan a U3/U4, no comportamientos que U1 ejecuta; el esquema conserva huellas, offsets, unicidades y consentimiento sin añadir rutas.

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->
- 2026-11-30T05:22:00Z — La etapa prevé seis ficheros NFR, pero la directiva de la unidad solo declara `security-requirements.md` y `tech-stack-decisions.md`; las categorías performance, escalabilidad, fiabilidad y observabilidad se documentan dentro de esos dos entregables para no inventar artefactos no autorizados.

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->
- 2026-11-30T05:22:00Z — No se fijan SLO numéricos: A5 y NFR6 excluyen objetivos de latencia y disponibilidad; se prefieren límites estructurales verificables (20/50 elementos, timeout de 10 s, sin caché).

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
None.
