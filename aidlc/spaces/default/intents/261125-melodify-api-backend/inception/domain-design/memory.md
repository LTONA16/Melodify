<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
2026-11-28T19:45:00Z — Q1-Q5 se respondieron con A salvo Q3, que la persona resolvió con una opción propia: la actividad no muestra los «dejar de seguir» y sí muestra las ediciones. Se interpretó como proyección derivada del estado actual (sin tabla de eventos) porque la edición se obtiene de `updatedAt`. La descomposición elegida es la de ocho componentes; la valoración se guarda en décimas; título y artista quedan como caché de presentación; el borrado de cuenta anonimiza de inmediato.

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->
2026-11-28T19:45:00Z — No se generó un diagrama de clases ni una máquina de estados: el dominio es CRUD social sin estados propios más allá de la sesión, y el diagrama de componentes cubre la vista que la etapa pide. Los cambios de esquema que el diseño necesita se difieren a Functional Design y a una migración nueva con reversión (ADR-006), en lugar de reescribir la migración inicial.

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->
2026-11-28T19:45:00Z — Se aceptó que la actividad derivada pierda el historial completo (una opinión editada varias veces solo muestra la última edición y un «dejar de seguir» no deja rastro) a cambio de no escribir en cada mutación ni arriesgar desincronización. Se aceptó que la caché de título y artista pueda quedar desactualizada frente a Spotify a cambio de un feed legible sin sesión.

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
2026-11-28T19:45:00Z — Functional Design debe fijar los tipos y restricciones exactos de la migración nueva (rating en décimas, tipo de obra, biografía y avatar, consentimiento, longitudes de reseña y comentario) y su script de reversión. Units Generation debe decidir cómo se agrupan los ocho componentes en unidades desplegables.
