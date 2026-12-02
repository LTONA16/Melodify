<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-11-30T07:43:00Z — [unit u2-contracts] Interpreté U2 como contrato canónico con aliases aditivos, no como reescritura del paquete; `id`, `work` y `field` son las formas nuevas, y `userId`, `workId`/`workTitle`/`workArtist` y `details[]` son puentes opcionales para consumidores ya escritos. El alcance habilitador y la regla de versionado aditivo hacen compatible esta lectura con el código actual y con `contract-summary.md`.
- 2026-11-30T07:43:00Z — [unit u2-contracts] No abrí preguntas porque la unidad no tiene historias asignadas y todas las decisiones relevantes estaban fijadas en consumos y decisiones previas; repetirlas habría convertido el questions file en una confirmación innecesaria.

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->
- 2026-11-30T07:43:00Z — [unit u2-contracts] El comando de trazabilidad no escribió `traceability.json` porque no hay historias mapeadas a U2; creé la tabla con `upstream_ids` vacío y `reverse` para las veinte reglas para dejar constancia explícita de que ninguna queda huérfana.
- 2026-11-30T07:43:00Z — [unit u2-contracts] No produje `frontend-components.md` porque U2 es `library` y el propio stage lo condiciona a unidades con interfaz; los flujos de app quedan descritos solo como consumidores del contrato.

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->
- 2026-11-30T07:43:00Z — [unit u2-contracts] Elegí compatibilidad aditiva antes que romper el paquete existente: conservar aliases evita detener U3/U4/U5, y la deuda de nombres y del handle de 24 caracteres queda localizada en reglas concretas para la generación de código.
- 2026-11-30T07:43:00Z — [unit u2-contracts] Mantuve el diseño centrado en forma y significado, sin código ni SQL, para que la revision arquitectónica pueda concentrarse en coherencia entre contrato, requisitos y límites de componentes.

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
