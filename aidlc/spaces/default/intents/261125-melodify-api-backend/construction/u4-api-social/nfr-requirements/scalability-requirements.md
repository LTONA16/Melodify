# Requisitos de escalabilidad — `u4-api-social`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/functional-spec.md` (`WF-U4-05`–`WF-U4-08`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/rules.md` (`BR3.2`, `BR4.2`, `BR5.2`, `BR6.2`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md` (`NFR4`, `NFR6`, `FR4.3`, `FR5.3`, `FR6.2`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md` (`C1`, `C3`, `C4`).
- `aidlc/spaces/default/codekb/Melodify/technology-stack.md`: Fastify 5.12.8 y PostgreSQL 16 en proceso único local.

## Modelo operativo y contención de crecimiento

El servicio opera como monolito modular sin estado en un único proceso Fastify conectado al PostgreSQL local en Docker (`apps/api/docker-compose.yml`). La escalabilidad exigida en este alcance se centra en evitar lecturas ilimitadas y degradación lineal conforme crecen comentarios, me gusta, seguidores y eventos de actividad.

| ID | Categoría | Requisito verificable | Origen |
|---|---|---|---|
| **NFR6.5** | Paginación por cursor keyset en actividad sin tabla extra | `GET /users/:handle/activity` evita materializar o escanear tablas completas aplicando el límite `limit + 1` y el filtro de cursor `(eventAt, tieKey)` en cada una de las 5 fuentes indexadas antes de fusionarlas, manteniendo constante el número de filas leídas por página (`<= 5 * (limit + 1)`). | `NFR6`, `BR6.1`, `BR6.2`, `WF-U4-08` |
| **NFR6.6** | Crecimiento acotado de contadores y listas | Los contadores `likeCount`, `commentCount`, `opinionCount`, `followingCount` y `followerCount` se derivan directamente de las tablas indexadas (`groupBy` / `count`) sin columnas desnormalizadas expuestas a deriva bajo concurrencia, y todas las nuevas colecciones paginables (`/comments`, `/followers`, `/activity`) imponen el tope máximo de `50` elementos por página. Nota explícita `Q1-A`: `GET /users/:handle/following` conserva `FollowingList` sin parámetro `cursor` para compatibilidad con el contrato ya publicado. | `NFR6`, `NFR4`, `FR5.4`, `BR3.2`, `BR5.2`, `Q1-A` |
