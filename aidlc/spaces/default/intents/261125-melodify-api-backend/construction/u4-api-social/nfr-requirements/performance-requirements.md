# Requisitos de rendimiento — `u4-api-social`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/functional-spec.md` (`WF-U4-01`–`WF-U4-08`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/rules.md` (`BR1.1`–`BR6.2`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md` (`NFR5`, `NFR6`, `A5`, `FR4.3`, `FR5.3`, `FR6.2`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md` (`C1`, `C2`, `C3`, `C4`).
- `aidlc/spaces/default/codekb/Melodify/technology-stack.md`: PostgreSQL 16 en Docker local, Prisma 6.19.3, Fastify 5.12.8.

## Alcance de objetivos cuantitativos (`A5`)

Por alcance (`requirements.md` `NFR6` y `A5`), no existe un SLA numérico de latencia p95/p99 ni objetivo de rendimiento en entorno remoto: la verificación de desempeño es funcional en ejecución local con dos dispositivos en la misma red local, combinada con cotas estrictas de tamaño de página y ausencia de consultas N+1.

## Requisitos de rendimiento

| ID | Categoría | Requisito verificable | Origen |
|---|---|---|---|
| **NFR6.1** | Tamaño de página acotado | `GET /opinions/:id/comments`, `GET /users/:handle/followers` y `GET /users/:handle/activity` aplican `limit` por defecto `20` y máximo `50` (`paginationQuerySchema`), rechazando `limit < 1` o `limit > 50` con `422 validation_failed` (`field: "limit"`). | `NFR6`, `FR4.3`, `BR4.2`, `BR5.2`, `BR6.2` |
| **NFR6.2** | Consultas indexadas con `limit + 1` | Los listados de comentarios (`comments[opinionId, createdAt, id]`), seguidores (`follows[followeeId]`), seguidos (`follows[followerId, createdAt desc]`) y las 5 fuentes de actividad (`opinions[authorId, createdAt desc, id desc]`, `opinions[authorId, updatedAt desc, id desc]`, `likes`, `comments`, `follows`) ejecutan consultas acotadas con `take: limit + 1` para determinar `nextCursor` sin `COUNT(*)` global por página. | `NFR6`, `C1`, `WF-U4-06`, `WF-U4-08` |
| **NFR6.3** | Ausencia de consultas N+1 | La hidratación de contadores reales en `OpinionView` (`likeCount`, `commentCount`, `likedByMe`, `author.followedByMe`) y el cálculo de `followedByMe` en listas de comentarios, seguidores y seguidos se realizan en consultas por lote (`groupBy` + `in`), nunca en bucles por fila (`1 + N`). | `NFR6`, `BR3.2`, `WF-U4-05`, `WF-U4-06`, `WF-U4-07` |
| **NFR6.4** | Ejecución en paralelo de lectura | La lectura de perfil (`GET /users/:handle`), el estado de alternancia (`followState`), la hidratación de `OpinionView` y las cinco consultas de `/activity` se lanzan en paralelo (`Promise.all`) cuando no comparten estado mutable, manteniendo acotado el tiempo de respuesta dentro del `requestTimeout` de `10 000 ms` (`C4`). | `NFR3`, `NFR6`, `C4`, `WF-U4-01`, `WF-U4-08` |
| **NFR5.1** | Integridad de datos textuales e índices | El `handle` en ruta se normaliza a minúsculas antes de consultar el índice único `users.handle`; las fechas se devuelven en ISO 8601 UTC con offset y los empates se resuelven con desempate estable (`id` o `tieKey`). | `NFR5`, `BR1.1`, `BR4.2`, `BR6.2` |
