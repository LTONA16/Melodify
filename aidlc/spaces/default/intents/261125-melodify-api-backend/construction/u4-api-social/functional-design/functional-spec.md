# Especificación funcional — `u4-api-social`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/units-generation/unit-of-work.md`: definición y responsabilidades de `u4-api-social` (`U4`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/units-generation/unit-of-work-story-map.md`: asignación de historias `US2.1`, `US3.2`, `US4.1`, `US4.2`, `US4.3`, `US5.2`, `US6.1` y `US6.2` a `U4`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/user-stories/stories.md`: criterios de aceptación `AC2.1.1`–`AC6.2.3`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md`: requisitos `FR2`, `FR3.3`, `FR3.6`, `FR4.2`, `FR4.3`, `FR4.4`, `FR5`, `FR6`, `FR8.2`, `FR8.3`, `A2`, `A3`, `NFR4`, `NFR5`, `NFR10`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/domain-design/components.md`: diseño de `AccountComponent`, `OpinionComponent`, `EngagementComponent`, `FollowComponent`, `ActivityComponent` y `HttpApiComponent`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`: contratos C1, C2, C3 y C4 (`/api/v1`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/functional-design-questions.md`: decisiones `Q1-A` a `Q5-A` confirmadas por la persona usuaria.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/entities.md` y `rules.md`: fuentes autoritativas del modelo de entidades y de las reglas `BR1.1`–`BR6.2`.

## Historias implementadas por `u4-api-social` (`stories.md`)

- **US2.1 — Ver y editar perfil público**: lectura autenticada (`GET /users/:handle`), rectificación (`PATCH /users/me`) y avatar como referencia textual.
- **US3.2 — Editar propia opinión**: mutación autorizada de `rating` y `text` (`PATCH /opinions/:id`).
- **US4.1 — Dar y quitar me gusta**: alternancia idempotente (`PUT/DELETE /opinions/:id/like`) y contadores sincronizados en `OpinionView`.
- **US4.2 — Comentar una opinión**: creación validada con `idempotencyKey` (`POST /opinions/:id/comments`).
- **US4.3 — Listar comentarios**: paginación estable por cursor C3 (`GET /opinions/:id/comments`).
- **US5.2 — Ver actividad pública**: proyección derivada (`GET /users/:handle/activity`).
- **US6.1 — Seguir y dejar de seguir**: seguimiento idempotente (`PUT/DELETE /users/:handle/follow`), seguidores paginados (`GET /users/:handle/followers`) y seguidos compatibles (`GET /users/:handle/following`).
- **US6.2 — Consentimiento, rectificación y borrado**: rectificación de perfil y anonimización inmediata (`DELETE /users/me`); el consentimiento inicial (`AC6.2.1`) ya lo entrega `u3-api-skeleton`.

## Flujos funcionales (fuente autoritativa de comportamiento)

### WF-U4-01 — Consultar perfil público (`GET /api/v1/users/:handle`)

1. El cliente autenticado envía `Authorization: Bearer <accessToken>` y parámetro de ruta `handle`.
2. La capa HTTP valida el formato de `handle` (`3..30`, `[A-Za-z0-9_]`); si falla devuelve `422 validation_failed` con `field: "handle"`.
3. El servicio verifica que la cuenta llamadora (`viewerId`) exista y tenga `deletedAt == null` (`401 token_expired` si no).
4. Se normaliza el parámetro `handle` a minúsculas y se consulta el usuario objetivo exigiendo `deletedAt == null` (`404 not_found` si no existe o fue anonimizado).
5. En consultas agregadas paralelas se obtienen: total de opiniones del autor (`opinionCount`), total de seguidos activos (`followingCount`) y si `viewerId` sigue al objetivo (`followedByMe`).
6. Se devuelve `200 AuthorDetailView` (`{ authorId, displayName, handle, followedByMe, opinionCount, followingCount }`) sin campos sensibles ni secretos (`BR1.1`, `Q1-A`).

### WF-U4-02 — Editar perfil propio (`PATCH /api/v1/users/me`)

1. El cliente autenticado envía un objeto JSON estricto con al menos uno de `{ displayName, bio, avatarUrl }` (`Q4-A`).
2. La capa HTTP valida el esquema estricto de entrada:
   - `displayName`: si presente, `1..40` caracteres y no solo espacios en blanco.
   - `bio`: si presente, cadena de máximo `300` caracteres visibles (grafemas, permitida cadena no vacía; `null` limpia el campo).
   - `avatarUrl`: si presente, URL válida con esquema `http://` o `https://` y longitud máxima `512` (`null` limpia el campo).
   - Si el objeto está vacío, contiene claves adicionales o viola un límite -> `422 validation_failed` con el `field` responsable.
3. El servicio verifica cuenta activa (`deletedAt == null`; si no, `401 token_expired`).
4. Se actualizan únicamente los campos enviados manteniendo intacto `handle` y las fechas de creación (`BR1.2`).
5. Se devuelve `200 UserView` con `{ id, userId, handle, displayName, bio, avatarUrl, createdAt }`.

### WF-U4-03 — Borrado y anonimización inmediata de cuenta (`DELETE /api/v1/users/me`)

1. El usuario autenticado solicita el borrado definitivo de su cuenta (`DELETE /api/v1/users/me`).
2. El servicio verifica que `viewerId` exista y no haya sido eliminado previamente (`deletedAt == null`; de lo contrario `401 token_expired`).
3. Dentro de una única transacción atómica:
   - Elimina todas las filas en `RefreshToken` del usuario.
   - Elimina su fila en `ConsentRecord`.
   - Elimina todas las filas en `Follow` donde `followerId == viewerId` o `followeeId == viewerId` (`Q5-A`).
   - Actualiza `User`: `handle` a un marcador único e irreversible `del_<sufijo_aleatorio_base32_o_hex>` (`<= 30` caracteres `[a-z0-9_]`), `displayName = "Cuenta eliminada"`, `bio = null`, `avatarUrl = null`, `passwordHash` a un valor aleatorio no verificable, y `deletedAt = now`.
4. Las filas previas de `Opinion`, `Comment` y `Like` permanecen referenciando `id`; cualquier proyección de autor posterior lee `deletedAt != null` y devuelve `{ displayName: "Cuenta eliminada", handle: "cuenta_eliminada", followedByMe: false }` (`BR1.3`).
5. Los tokens JWT de acceso restantes dejan de aceptarse en cada operación protegida al comprobar `deletedAt == null`, y los refresh tokens ya fueron eliminados. Se responde `204 No Content`.

### WF-U4-04 — Editar propia opinión (`PATCH /api/v1/opinions/:id`)

1. El cliente autenticado envía `PATCH /api/v1/opinions/:id` con el parámetro `id` (UUID) y cuerpo estricto `{ rating, text }` (`Q2-A`).
2. Si el cuerpo incluye `work` o cualquier clave desconocida, o falta `rating` o `text` -> `422 validation_failed` con `field` responsable sin tocar la fila.
3. Se valida que el llamador siga activo (`deletedAt == null` -> `401 token_expired`).
4. Se busca la opinión por `id`; si no existe -> `404 not_found`.
5. Si `opinion.authorId != viewerId` -> `403 not_opinion_owner` con mensaje en español (`BR2.1`).
6. Se validan `rating` (`0.5..5.0` paso `0.5` -> `5..50` décimas) y `text` (`1..2000` caracteres visibles por grafemas y no solo espacios) (`BR2.2`).
7. Se actualiza `rating`, `text` y `updatedAt` conservando intactos `authorId`, `workId` y `createdAt`, y se devuelve `200 OpinionView` con sus contadores reales hidratados (`likeCount`, `commentCount`, `likedByMe`, `author.followedByMe`).

### WF-U4-05 — Dar y quitar me gusta + hidratación de contadores (`PUT` / `DELETE /api/v1/opinions/:id/like`)

1. En `PUT /api/v1/opinions/:id/like`:
   - Se valida usuario activo (`401` si no) y existencia de la opinión (`404 not_found`).
   - Se ejecuta inserción idempotente (`upsert` sobre clave compuesta `(opinionId, viewerId)` sin modificar si ya existe), garantizando consistencia ante doble toque o concurrencia (`BR3.1`).
   - Se cuenta el total persistido de filas `Like` para `opinionId` y se devuelve `200 ToggleLikeResult` (`{ opinionId, likeCount, likedByMe: true }`).
2. En `DELETE /api/v1/opinions/:id/like`:
   - Se valida usuario activo (`401`) y existencia de la opinión (`404 not_found`).
   - Se elimina la relación `(opinionId, viewerId)` si existe (operación segura aunque no exista) (`BR3.2`).
   - Se devuelve `200 ToggleLikeResult` (`{ opinionId, likeCount, likedByMe: false }`).
3. **Hidratación en `OpinionComponent` (C3)**: toda consulta o mutación que devuelva `OpinionView` (`GET /opinions/:id`, `GET /works/:type/:externalId/opinions`, `GET /feed`, `POST /opinions`, `PATCH /opinions/:id`) carga en lote mediante agregación y consulta de pertenencia (`in`) los valores reales de `likeCount`, `commentCount`, `likedByMe` y `author.followedByMe` sin patrón N+1.

### WF-U4-06 — Comentar opinión y listar comentarios (`POST` / `GET /api/v1/opinions/:id/comments`)

1. En `POST /api/v1/opinions/:id/comments`:
   - Se valida cuerpo estricto `{ text, idempotencyKey? }` (`text` de `1..1000` grafemas visibles no solo espacios; `idempotencyKey` opcional `1..128` caracteres no vacíos).
   - Se verifica cuenta llamadora activa (`401`) y opinión existente (`404 not_found`).
   - Si viene `idempotencyKey`, se consulta si ya existe `(authorId: viewerId, opinionId, idempotencyKey)`. Si existe, se devuelve `201 CommentView` con el comentario existente; si no existe, se intenta insertar capturando conflicto de unicidad concurrente `P2002` para re-leer y devolver el comentario único ya creado (`BR4.1`).
   - Si no viene `idempotencyKey`, se crea un nuevo `Comment` con UUID generado.
   - Se responde `201 CommentView` (`{ commentId, opinionId, author, text, createdAt }`) calculando `author.followedByMe` respecto a `viewerId`.
2. En `GET /api/v1/opinions/:id/comments`:
   - Se valida `paginationQuerySchema` (`cursor`, `limit` `1..50`, defecto `20`), cuenta llamadora activa (`401`) y opinión existente (`404 not_found`).
   - Si viene `cursor`, se decodifica con `decodeCursor` (C3); si falla -> `422 validation_failed` (`field: "cursor"`).
   - Se consultan `limit + 1` comentarios con keyset `(createdAt < c.createdAt) OR (createdAt == c.createdAt AND id < c.id)` ordenados `createdAt desc, id desc`, y se carga `followedByMe` en lote para los autores de la página (`BR4.2`).
   - Se devuelve `200 CommentPage` (`{ items, nextCursor }`); sin resultados, `items: []` y `nextCursor: null`.

### WF-U4-07 — Seguimientos y listas (`PUT`/`DELETE /users/:handle/follow`, `GET /users/:handle/followers`, `GET /users/:handle/following`)

1. En `PUT /api/v1/users/:handle/follow` y `DELETE /api/v1/users/:handle/follow`:
   - Se verifica cuenta llamadora activa (`401`) y cuenta destino activa por `handle` normalizado (`404 not_found` si no existe o tiene `deletedAt != null`).
   - Si `target.id == viewerId` -> `409 cannot_follow_self` (`BR5.1`, preservando `users.test.ts`).
   - `PUT` realiza `upsert` sobre `(viewerId, target.id)`; `DELETE` realiza `deleteMany`; ambos devuelven `200 ToggleFollowResult` (`{ authorId, followedByMe, followerCount, viewerFollowingCount }`).
2. En `GET /api/v1/users/:handle/followers`:
   - Se validan `handle`, `paginationQuerySchema` (`limit` `1..50`, defecto `20`, `cursor` C3 -> `422 field: "cursor"`), llamador activo (`401`) y usuario objetivo activo (`404`).
   - Se consultan filas `Follow` donde `followeeId == target.id` y el seguidor tenga `deletedAt == null`, con keyset `createdAt desc, followerId desc` y `take: limit + 1`.
   - Se calcula `followedByMe` en una consulta por lote y se devuelve `200 CursorPage<AuthorView>` (`BR5.2`).
3. En `GET /api/v1/users/:handle/following`:
   - Se mantiene el contrato existente `200 FollowingList` (`{ authorId, followingCount, following }`), filtrando `followee.deletedAt == null`, orden `createdAt desc, followeeId desc`, y verificando también que el llamador siga activo (`401` si no).

### WF-U4-08 — Consultar actividad pública derivada (`GET /api/v1/users/:handle/activity`)

1. Se validan `handle`, `paginationQuerySchema` (`cursor`, `limit` `1..50`, defecto `20`), cuenta llamadora activa (`401`) y cuenta consultada activa (`404`).
2. Si `cursor` viene informado, se decodifica con `decodeCursor` (`{ createdAt, id: tieKey }`); si es inválido -> `422 validation_failed` (`field: "cursor"`).
3. En paralelo, sobre cada fuente de `target.id` y filtrando registros estrictamente anteriores al cursor cuando exista, se consultan hasta `limit + 1` candidatos ordenados por fecha descendente y desempate estable:
   - `opinion_created`: opiniones con `authorId == target.id`, usando `(createdAt, "oc:" + opinion.id)`, `subject: { opinionId, work, rating }`.
   - `opinion_edited`: opiniones con `authorId == target.id` y `updatedAt > createdAt`, usando `(updatedAt, "oe:" + opinion.id)`, `subject: { opinionId, work, rating }` (`Q3-A`).
   - `liked`: filas `Like` con `userId == target.id`, usando `(createdAt, "lk:" + opinionId + ":" + userId)`, `subject: { opinionId, work }`.
   - `commented`: filas `Comment` con `authorId == target.id`, usando `(createdAt, "cm:" + comment.id)`, `subject: { commentId, opinionId, text }`.
   - `followed`: filas `Follow` con `followerId == target.id` y `followee.deletedAt == null`, usando `(createdAt, "fl:" + followerId + ":" + followeeId)`, `subject: { authorId, handle, displayName }`.
4. Se fusionan las cinco listas en memoria ordenando descendentemente por `(createdAt desc, tieKey desc)`, se toman `limit` elementos, se genera `nextCursor` con el último elemento cuando hay más de `limit` candidatos (`BR6.1`, `BR6.2`) y se devuelve `200 ActivityPage` (`{ items, nextCursor }`).

## Máquinas de estado

### Ciclo de vida de cuenta (`User`)

- `Active` (`deletedAt == null`): permite login, renovación, lectura/edición de perfil, publicación/edición de opiniones, comentarios, me gusta, seguimientos y actividad.
- Transición `Active -> Anonymized` (`DELETE /users/me`): atómica e irreversible (`deletedAt = now`, limpieza de credenciales/consentimiento/follows y sustitución de identidad pública).
- `Anonymized` (`deletedAt != null`): rechaza cualquier acción autenticada (`401 token_expired`) y devuelve `404 not_found` en consultas públicas por `handle`; opiniones, comentarios y likes pasados se proyectan como `"Cuenta eliminada"`.

### Estado de relación binaria idempotente (`Like` y `Follow`)

- `Absent` -> (`PUT`) -> `Present` (idempotente: `Present` + `PUT` permanece `Present` sin duplicar filas).
- `Present` -> (`DELETE`) -> `Absent` (idempotente: `Absent` + `DELETE` permanece `Absent` sin error).

### Ciclo de vida de opinión en U4 (`Opinion`)

- `Published` (`updatedAt == createdAt`): proyecta únicamente `opinion_created` en actividad.
- Transición `Published -> Edited` (`PATCH /opinions/:id` por el autor): conserva `authorId`, `workId` y `createdAt`; actualiza `rating`, `text` y `updatedAt` (`updatedAt > createdAt`), proyectando además `opinion_edited` en actividad. Ediciones sucesivas actualizan el instante de `opinion_edited`.

## Diagrama entidad-relación (vista derivada de `entities.md`)

```mermaid
erDiagram
  User ||--o{ Opinion : publica
  User ||--o{ Comment : escribe
  User ||--o{ Like : otorga
  User ||--o{ Follow : sigue_o_es_seguido
  Opinion ||--o{ Comment : recibe
  Opinion ||--o{ Like : recibe

  User {
    uuid id
    string handle
    string displayName
    string bio
    string avatarUrl
    datetime deletedAt
  }
  Opinion {
    uuid id
    uuid authorId
    string workId
    int rating
    string text
    datetime createdAt
    datetime updatedAt
  }
  Like {
    uuid opinionId
    uuid userId
    datetime createdAt
  }
  Comment {
    uuid id
    uuid opinionId
    uuid authorId
    string text
    string idempotencyKey
    datetime createdAt
  }
  Follow {
    uuid followerId
    uuid followeeId
    datetime createdAt
  }
```

Alternativa textual: una cuenta (`User`) publica opiniones (`Opinion`), escribe comentarios (`Comment`), otorga me gusta (`Like`) y establece relaciones direccionales de seguimiento (`Follow`) hacia otras cuentas; cada opinión recibe múltiples comentarios y me gusta; cuando una cuenta pasa a estado anonimizado, sus relaciones `Follow` se eliminan mientras sus opiniones, comentarios y me gusta conservan referencia atribuida a cuenta eliminada; la actividad (`ActivityItem`) se proyecta en lectura sin tabla propia.

## Tabla resumen de reglas (vista derivada de `rules.md`)

| Regla | Resumen | Historias / Criterios |
|---|---|---|
| `BR1.1` | Lectura de perfil público activo con `followedByMe` y contadores sin secretos | `AC2.1.1` |
| `BR1.2` | Edición del propio perfil (`displayName`, `bio`, `avatarUrl` URL de texto) por el dueño | `AC2.1.2`, `AC2.1.3`, `AC6.2.3` |
| `BR1.3` | Anonimización inmediata transaccional (`DELETE /users/me`) eliminando sesiones, consentimiento y follows | `AC6.2.2`, `AC6.2.3` |
| `BR2.1` | Autorización exclusiva de autor en `PATCH /opinions/:id` (`403 not_opinion_owner`) | `AC3.2.2` |
| `BR2.2` | Validación estricta `{ rating, text }`, obra/autor/`createdAt` inmutables e integridad ante error | `AC3.2.1`, `AC3.2.3` |
| `BR3.1` | `PUT /opinions/:id/like` idempotente ante repetición y concurrencia | `AC4.1.1`, `AC4.1.3` |
| `BR3.2` | `DELETE /opinions/:id/like` idempotente e hidratación real de contadores en `OpinionView` | `AC4.1.2`, `AC4.1.3` |
| `BR4.1` | Validación de comentario (`1..1000` grafemas no blanco) e idempotencia ante doble envío | `AC4.2.1`, `AC4.2.2`, `AC4.2.3` |
| `BR4.2` | Listado paginado de comentarios con cursor C3 y estado vacío explícito | `AC4.3.1`, `AC4.3.2`, `AC4.3.3` |
| `BR5.1` | Seguir/dejar de seguir idempotentes, bloqueo de auto-seguimiento (`409`) y feed global sin filtro | `AC6.1.1`, `AC6.1.2` |
| `BR5.2` | Seguidores paginados con cursor C3 (`CursorPage<AuthorView>`) y seguidos compatibilidad `FollowingList` | `AC6.1.3` |
| `BR6.1` | Proyección de actividad pública (`opinion_created`, `opinion_edited`, `liked`, `commented`, `followed`) | `AC5.2.1`, `AC5.2.2` |
| `BR6.2` | Orden descendente determinista y paginación opaca C3 para `ActivityPage` | `AC5.2.3` |

## Barrido de condiciones de borde (`corner-checklist.md`)

| Superficie | Condición aplicada | Resolución en `u4-api-social` |
|---|---|---|
| Texto | Vacío o solo espacios, emoji/combinantes y límites exactos | `bio` (`<= 300`), `comment.text` (`1..1000`) y `opinion.text` (`1..2000`) validados por grafemas (`Intl.Segmenter`) y prohibición de solo espacios (`BR1.2`, `BR2.2`, `BR4.1`). |
| Texto | URL de avatar potencialmente hostil | `avatarUrl` admite solo esquemas `http://` o `https://` (`<= 512`) o `null`; rechaza otros esquemas (`BR1.2`, `Q4-A`). |
| Tiempo y empates | Múltiples eventos o comentarios en el mismo milisegundo | Desempate determinista por `(createdAt desc, id desc)` o `(createdAt desc, tieKey desc)` en comentarios, seguidores, seguidos y actividad (`BR4.2`, `BR5.2`, `BR6.2`). |
| Colecciones y listas | Lista vacía vs error, tamaños límite | Listas vacías devuelven `200` con arreglo vacío y `nextCursor: null`; cursor inválido devuelve `422` (`field: "cursor"`) y `limit` está acotado a `1..50` (`BR4.2`, `BR5.2`, `BR6.2`). |
| Concurrencia y doble envío | Dos dispositivos o doble toque simultáneo | `Like` (`(opinionId, userId)`), `Follow` (`(followerId, followeeId)`) y `Comment` (`(authorId, opinionId, idempotencyKey)`) resueltos por restricciones únicas de PostgreSQL sin duplicados (`BR3.1`, `BR4.1`, `BR5.1`). |
| Seguridad y datos personales | Cuenta eliminada o token tras borrado | Comprobación de `deletedAt == null` en rutas protegidas y consultas por `:handle`; borrado transaccional elimina `RefreshToken`, `ConsentRecord` y `Follow` (`BR1.1`, `BR1.3`). |
| Autorización por objeto | Edición de opinión ajena o perfil de tercero | `PATCH /opinions/:id` valida `authorId == viewerId` (`403`); `PATCH/DELETE /users/me` operan exclusivamente sobre `viewerId` (`BR1.2`, `BR1.3`, `BR2.1`). |

## Assumptions & Open Questions

None.
