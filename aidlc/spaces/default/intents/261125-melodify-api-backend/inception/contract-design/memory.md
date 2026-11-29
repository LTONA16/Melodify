<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-11-29T06:18:50Z — U3 y U4 forman un único servicio desplegable (Q4-A), así que la API pública `/api/v1` se documenta como una sola frontera con propiedad repartida por ruta, no como dos contratos externos.
- 2026-11-29T06:18:50Z — El contrato de base de datos (C1) se modela como `shared-schema` y no como OpenAPI porque U1 no expone una API; lo que cruza es el esquema físico.

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->
- 2026-11-29T06:18:50Z — No se preguntaron mecanismo de integración, propiedad del esquema ni reparto de rutas públicas ya decididos en etapas previas; solo se abrieron los cinco puntos realmente abiertos (versionado, sobre de error, cursor, autenticación por ruta, timeout/reintento).

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->
- 2026-11-29T06:18:50Z — Se fijó un OpenAPI representativo y completo por ruta en lugar de un subconjunto; el coste es un artefacto largo, el beneficio es que Functional Design y la app no tengan que renegociar formas.

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
- 2026-11-29T06:18:50Z — Ninguna: las cinco preguntas de la etapa quedaron resueltas con la opción recomendada (Q1-A a Q5-A).
