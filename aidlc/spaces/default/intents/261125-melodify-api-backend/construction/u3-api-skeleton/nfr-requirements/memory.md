<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
<!-- example: 2026-05-29T10:14:32Z — chose REST over GraphQL; the consuming team only needs CRUD, revisit if subscriptions land -->
- 2026-12-01T17:15:00Z — U3 es la primera unidad `service` con proceso propio, así que la directiva declara los seis entregables NFR completos (performance, escalabilidad, fiabilidad y observabilidad además de seguridad y stack); las unidades anteriores solo produjeron dos porque su `kind` no ejecuta rutas.
- 2026-12-01T17:15:00Z — los NFR6 de rendimiento y de escalabilidad comparten grupo porque `requirements.md` los agrupa en «Rendimiento y escalabilidad»; se reparten en dos ficheros con subnúmeros disjuntos (6.1–6.4 y 6.5–6.8) para que cada uno tenga un dueño claro.
- 2026-12-01T17:15:00Z — el cuerpo del `503` de `/health` lo decide C4 y BR7.1 (sobre de error), no el `HealthResponse` degradado que devuelve hoy `modules/health/routes.ts`: la ruta cambia en Code Generation, el paquete de contratos no.

## Deviations
<!-- example: 2026-05-29T10:14:32Z — skipped the optional caching layer the stage prose suggested; the dataset is small enough that it adds risk -->
- 2026-12-01T17:15:00Z — se documentan tres brechas entre lo exigido y el código actual (`field` canónico en el sobre de error, cuerpo del `503` de salud y `LOG_LEVEL` ausente de `config/env.ts`) en lugar de escribir requisitos que el código ya cumpliera; son trabajo de Code Generation y quedan visibles para el revisor.
- 2026-12-01T17:15:00Z — no se crea `nfr-requirements-questions.md`: los objetivos numéricos que la etapa preguntaría están excluidos por A5 y NFR6, y el resto (límites de página, cursor, TTLs, límites por IP) ya está decidido en `requirements.md`, `contract-summary.md` y el código.

## Tradeoffs
<!-- example: 2026-05-29T10:14:32Z — picked TDD over BDD this run; the team is unit-first and the domain is well-understood -->
- 2026-12-01T17:15:00Z — no se fijan objetivos numéricos de latencia ni de disponibilidad: A5 y NFR6 los excluyen y un 99,x % sobre un portátil sería una cifra inventada; se fijan límites de trabajo verificables (10 s por petición, 2 s de sonda, 20/50 elementos, sin caché).
- 2026-12-01T17:15:00Z — se acepta que el `409` de `field: "handle"` revele que un handle existe, a cambio de que el acceso no distinga handle inexistente, contraseña equivocada y cuenta anonimizada.

## Open questions
<!-- example: 2026-05-29T10:14:32Z — confirm the retention window with compliance before the next stage hardens the schema -->
- 2026-12-01T17:15:00Z — `team.md` §Deployment nombra `LOG_LEVEL`, `TRUST_PROXY` y `SWAGGER_ENABLED` como variables validadas en `config/env.ts`, pero el fichero solo declara nueve variables y ninguna de esas tres. Esta etapa exige `LOG_LEVEL`; `TRUST_PROXY` se mantiene fijo en `false` y `SWAGGER_ENABLED` se resuelve con `NODE_ENV`. O el código incorpora las variables o `team.md` se corrige: conviene decidirlo antes de que el revisor lo lea como una regla incumplida.
- 2026-12-01T17:15:00Z — `ApiErrorCode` no declara un código para «base de datos no disponible»; el `503` de salud necesita uno estable. NFR Design cierra si la unión crece o si se usa un literal admitido por el tipo abierto `(string & {})`.
