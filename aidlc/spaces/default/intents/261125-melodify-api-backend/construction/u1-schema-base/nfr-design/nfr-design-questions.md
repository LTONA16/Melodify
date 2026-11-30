# Preguntas — NFR Design — u1-schema-base

> Proveniencia: `security-requirements.md` y `tech-stack-decisions.md` de `nfr-requirements/`; `functional-spec.md`; `contract-summary.md` (C1 y C4); y las reglas activas del espacio. La directiva de esta pasada reduce los productos a `security-design.md` y `traceability.json`, y la unidad es `spec`.

## Open questions

None.

## Decisiones heredadas

- No se introduce ningún objetivo numérico de latencia ni disponibilidad: `requirements.md` NFR6 y la respuesta A5 lo excluyen, y `tech-stack-decisions.md` confirma que la paginación acotada sustituye a un SLO inventado.
- El stack queda cerrado: PostgreSQL 16 local en Docker, Prisma 6.19.3, Fastify 5, JWT con `@fastify/jwt`, Argon2id con `@node-rs/argon2`, Zod y Vitest; no se añaden dependencias ni servicios.
- No hay caché, circuit breaker, bulkhead, sharding, réplicas ni entornos remotos: no hay llamadas externas en U1 y el volumen es local y acotado.
- El timeout de 10 s pertenece a la petición de la app descrita en C4; los timeouts internos de base de datos y de las operaciones de servicio los definen U3 y U4, sin fijar aquí cifras nuevas.
- La verificación sigue siendo el recorrido real entre dos dispositivos en la misma red local con el servicio y PostgreSQL en el portátil; el diseño no sustituye esa prueba.

## Supuestos aplicados

- Los `NFRx.y` se trazan a soluciones de diseño `DSx.y` dentro de `security-design.md`; el hecho de que U1 no ejecute una capacidad no la elimina: la convierte en una restricción que U3 y U4 consumen.
- La directiva no pide `performance-design.md`, `scalability-design.md`, `reliability-design.md`, `observability-design.md` ni `logical-components.md`; sus contenidos aplicables quedan consolidados en `security-design.md` para no inventar productos fuera de la pasada.
- Los hallazgos abiertos de `functional-design` se mantienen visibles para el gate final; este diseño no reescribe ese artefacto y no usa un hallazgo como autorización para cambiar su contenido.
