<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
2026-11-30T06:50:00Z — U1 se mantuvo como unidad `spec`: esquema, migración, reversión y pruebas de base; sin rutas, repositorios ni lógica de negocio.

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->
2026-11-30T06:50:00Z — `users.test.ts` se ajustó lo mínimo para compilar con `Work.type`/`externalId` y el rating en décimas, y las aserciones de unicidad pasaron a verificar `23505` porque Prisma no expone el nombre del índice en `$executeRaw`.

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->
2026-11-30T06:50:00Z — No se introdujo `citext`: el servicio normaliza el handle antes de escribir. `externalId` queda opaco y la reversión de `handle` puede fallar con valores de 25 a 30 caracteres, por lo que exige autorización del PR.

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
2026-11-30T06:50:00Z — Confirmar antes de U3/U4 si C1 exige unicidad de `(type, externalId)` en la base, porque WF-4 resolverá obras por ese par y el esquema actual no la impone.
