<!-- INVARIANT: examples are single-line HTML comments so a fresh template parses to total=0 (MEMORY_EMPTY). Do NOT un-comment or split across lines. t100 guards this. -->
> This file is kept up to date automatically while the stage runs. Add observations at the review step, not by editing here directly.

## Interpretations
- 2026-11-30T05:35:00Z — [unit u1-schema-base] Interpreté la directiva reducida como autoridad sobre la lista genérica de productos del stage file: solo `security-design.md` y `traceability.json` son entregables requeridos, con el questions file como entrada permitida. Las categorías de rendimiento, escalabilidad, fiabilidad y observabilidad aplicables a U1 quedaron consolidadas en `security-design.md` para no inventar artefactos fuera de la pasada.
- 2026-11-30T05:35:00Z — [unit u1-schema-base] Leí el timeout de 10 s de C4 como límite de la petición de la app, no como timeout interno de base o de servicio; corregí así el hallazgo Minor heredado de `nfr-requirements` sin reescribir ese artefacto.

## Deviations
- 2026-11-30T05:35:00Z — [unit u1-schema-base] No generé `performance-design.md`, `scalability-design.md`, `reliability-design.md`, `observability-design.md` ni `logical-components.md`, aunque el stage file genérico los lista, porque la directiva de esta unidad `spec` no los resolvió como productos.

## Tradeoffs
- 2026-11-30T05:35:00Z — [unit u1-schema-base] Rechacé caché, circuit breaker, bulkhead, sharding, réplicas, failover y trazas distribuidas: no hay llamadas externas, entornos remotos ni objetivos numéricos medidos, y añadirlos habría inventado infraestructura. La paginación acotada y las restricciones de base son la respuesta estructural.
- 2026-11-30T05:35:00Z — [unit u1-schema-base] Mantuve los hallazgos abiertos de `functional-design` como riesgo visible para el gate final en vez de usarlos para modificar artefactos ya revisados de otra etapa.

## Open questions
- 2026-11-30T05:35:00Z — [unit u1-schema-base] Ninguna pregunta abierta. La revisión es `advisory` de una sola pasada; los hallazgos que aparezcan se entregan al humano como información para decidir, sin bucle de reparación automático.
