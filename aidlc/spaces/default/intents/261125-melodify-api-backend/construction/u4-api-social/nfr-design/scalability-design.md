# Diseño de escalabilidad — `u4-api-social`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/performance-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/security-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/scalability-requirements.md` (`NFR6.5`, `NFR6.6`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/reliability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/observability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/tech-stack-decisions.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/functional-spec.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md` (`C1`–`C4`).

## Paginación por cursor compuesto y mezcla multi-origen (`NFR6.5`)

### Diseño de `ActivityService` sin tabla adicional

En lugar de mantener una tabla de eventos materializada (descartada en Diseño de Dominio Q3), `ActivityComponent` realiza un **fan-in paralelo acotado**:

1. Si llega `cursor`, se decodifica mediante `decodeActivityCursor(cursor)` que envuelve `decodeCursor` (`C3`) y valida que `id` (`tieKey`) tenga uno de los 5 prefijos válidos (`oc:`, `oe:`, `lk:`, `cm:`, `fl:`).
2. Se lanzan `5` consultas en paralelo (`Promise.all`), cada una con `take: limit + 1` y filtro keyset equivalente `(fecha < cursor.createdAt) OR (fecha = cursor.createdAt AND tieKey < cursor.id)`:
   - `opinion_created`: `Opinion` (`authorId == target.id`) ordenado `createdAt desc, id desc`.
   - `opinion_edited`: `Opinion` (`authorId == target.id`) filtrado por `updatedAt > createdAt` (con filtro keyset sobre `updatedAt` e identificador `"oe:" + id`).
   - `liked`: `Like` (`userId == target.id`) ordenado `createdAt desc, opinionId desc` (`"lk:" + opinionId + ":" + userId`).
   - `commented`: `Comment` (`authorId == target.id`) ordenado `createdAt desc, id desc` (`"cm:" + id`).
   - `followed`: `Follow` (`followerId == target.id`, `followee.deletedAt == null`) ordenado `createdAt desc, followeeId desc` (`"fl:" + followerId + ":" + followeeId`).
3. Nota técnica de empates de cursor en fuentes con orden compuesto: dado que `Opinion` en `oe:` comparte clave `id` con `oc:` y `Like`/`Follow` usan claves compuestas, cada consulta aplica en DB `fecha <= cursor.createdAt` (con `take: limit + 1` más un margen seguro de posibles empates en el mismo milisegundo) y el comparador determinista `(a, b) => diffTime || b.tieKey.localeCompare(a.tieKey)` garantiza que ninguna fila se repita ni se salte incluso si dos acciones distintas ocurren en el mismo milisegundo exacto.
4. Se toman como máximo `limit` elementos tras la fusión; si sobran candidatos (`merged.length > limit`), se genera `nextCursor = encodeCursor({ createdAt: last.createdAt, id: last.tieKey })`.

## Contención de crecimiento y consistencia de contadores (`NFR6.6`)

- **Contadores siempre derivados**: `likeCount`, `commentCount`, `followerCount`, `followingCount` y `opinionCount` se calculan con consultas indexadas/agrupadas contra PostgreSQL (`groupBy`/`count`) evitando columnas de caché que se desincronicen ante fallos o concurrencia.
- **Límites de página**: `/opinions/:id/comments`, `/users/:handle/followers` y `/users/:handle/activity` imponen `limit` máximo `50` (`DEFAULT_PAGE_SIZE = 20`).
- **Compatibilidad `Q1-A`**: `GET /users/:handle/following` conserva la estructura `FollowingList` (`{ authorId, followingCount, following }`) filtrando cuentas activas (`followee.deletedAt == null`).
