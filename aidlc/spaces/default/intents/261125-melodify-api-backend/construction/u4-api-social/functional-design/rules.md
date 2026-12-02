# Reglas de negocio — `u4-api-social`

> Fuente autoritativa de reglas de negocio para `u4-api-social` derivadas de `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md`, `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/user-stories/stories.md`, `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/domain-design/components.md`, `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md` y las respuestas `Q1-A` a `Q5-A` de `functional-design-questions.md`.

```yaml
rules:
  - id: BR1.1
    statement: Toda cuenta autenticada y activa puede consultar el perfil público de otra cuenta activa mediante su `handle` case-insensitive, obteniendo vista de autor y contadores sin secretos.
    category: authorization
    applies_to: [User, Follow]
    trigger: Petición autenticada de lectura de perfil (`GET /api/v1/users/:handle`).
    logic: >
      IF quien consulta está autenticado con cuenta activa (`deletedAt == null`),
      normalizar `handle` a minúsculas y buscar usuario con `deletedAt == null`.
      IF existe THEN calcular `opinionCount`, `followingCount` (excluyendo cuentas eliminadas)
      y `followedByMe` contra `viewerId`, devolviendo `AuthorDetailView` sin contraseña, hash ni consentimiento.
    violation: Si el token falta/expiró o pertenece a cuenta eliminada, devolver `401 token_expired`; si el perfil no existe o está anonimizado, devolver `404 not_found`; si el `handle` no cumple el patrón válido, devolver `422 validation_failed` (`field: "handle"`).
    source: FR2.1, FR2.2, AC2.1.1, Q1-A

  - id: BR1.2
    statement: Solo la cuenta autenticada dueña puede editar su nombre visible, biografía y avatar como referencia de texto segura, preservando `handle` e identidad.
    category: validation
    applies_to: [User]
    trigger: Petición autenticada de actualización del propio perfil (`PATCH /api/v1/users/me`).
    logic: >
      IF el cuerpo es estricto y contiene al menos uno de `displayName`, `bio` o `avatarUrl`
      (con `displayName` de 1..40 caracteres no solo espacios, `bio` <= 300 caracteres visibles o `null`,
      y `avatarUrl` URL `http://` o `https://` <= 512 caracteres o `null`),
      THEN actualizar únicamente esos campos en el registro del dueño (`viewerId`)
      sin modificar `handle` ni escribir archivos binarios en servidor, devolviendo `UserView`.
    violation: Cuerpo vacío o con campos desconocidos o fuera de rango devuelve `422 validation_failed` en español indicando el `field` afectado (`displayName`, `bio` o `avatarUrl`), sin modificar los datos previos; cuenta inexistente/eliminada devuelve `401 token_expired`.
    source: FR2.3, FR8.3, AC2.1.2, AC2.1.3, AC6.2.3, Q1-A, Q4-A

  - id: BR1.3
    statement: La solicitud de borrado de cuenta anonimiza de inmediato todos los datos personales del usuario, revoca sesiones, elimina seguimientos y conserva opiniones, comentarios y me gusta atribuidos a `"Cuenta eliminada"`.
    category: policy
    applies_to: [User, RefreshToken, ConsentRecord, Follow, Opinion, Comment, Like]
    trigger: Petición autenticada de borrado de cuenta propia (`DELETE /api/v1/users/me`).
    logic: >
      En una transacción atómica sobre `viewerId` activo:
      eliminar todas sus filas en `RefreshToken`, `ConsentRecord` y `Follow`
      (tanto como seguidor como seguido); reemplazar `handle` por marcador no reversible
      `del_<prefijo-no-identificable>` (<= 30 caracteres `[a-z0-9_]`),
      fijar `displayName = "Cuenta eliminada"`, `bio = null`, `avatarUrl = null`,
      `passwordHash` a un marcador aleatorio no verificable y `deletedAt = now`;
      mantener `Opinion`, `Comment` y `Like` proyectando `"Cuenta eliminada"` / `"cuenta_eliminada"` al leerlos.
    violation: Si el llamador no está autenticado o su cuenta ya fue anonimizada, devolver `401 token_expired`; si falla un paso transaccional, revertir toda la operación sin dejar datos parcialmente borrados.
    source: FR3.6, FR8.2, FR8.3, AC6.2.2, AC6.2.3, Q5-A

  - id: BR2.1
    statement: Solo el autor autenticado y activo de una opinión puede editarla; cualquier otra cuenta recibe rechazo explícito dejando la opinión intacta.
    category: authorization
    applies_to: [Opinion, User]
    trigger: Petición autenticada de edición de opinión (`PATCH /api/v1/opinions/:id`).
    logic: >
      IF el usuario está activo (`deletedAt == null`), la opinión existe
      y `opinion.authorId == viewerId`, THEN permitir continuar a la validación y actualización;
      ELSE rechazar sin alterar la opinión.
    violation: Sin token válido o con cuenta eliminada -> `401 token_expired`; opinión inexistente -> `404 not_found`; si `opinion.authorId != viewerId` -> `403 not_opinion_owner` con mensaje en español.
    source: FR3.3, AC3.2.2

  - id: BR2.2
    statement: La edición de opinión exige `{ rating, text }` completos y válidos, prohíbe cambiar autor, obra o fecha de creación, y conserva el valor previo ante cualquier error.
    category: validation
    applies_to: [Opinion]
    trigger: Mutación autorizada de una opinión propia (`PATCH /api/v1/opinions/:id`).
    logic: >
      IF el cuerpo contiene exactamente `{ rating, text }` (sin `work` ni campos desconocidos),
      `rating` está en `0.5..5` en pasos de `0.5` (`5..50` décimas) y `text` tiene entre `1` y `2000`
      caracteres visibles (grafemas, no solo espacios), THEN actualizar `rating`, `text` y `updatedAt`,
      preservando `authorId`, `workId`, caché de `Work` y `createdAt`, y devolver `OpinionView`
      con contadores reales (`likeCount`, `commentCount`, `likedByMe`, `author.followedByMe`).
    violation: Cualquier campo faltante, inválido o adicional (`work`) devuelve `422 validation_failed` en español nombrando el `field` responsable y deja la opinión sin cambios.
    source: FR3.3, FR3.5, AC3.2.1, AC3.2.3, Q2-A

  - id: BR3.1
    statement: Dar me gusta sobre una opinión existente es idempotente: repetir o enviar peticiones simultáneas crea como máximo una relación y refleja el contador exacto persistido.
    category: constraint
    applies_to: [Like, Opinion]
    trigger: Petición autenticada `PUT /api/v1/opinions/:id/like`.
    logic: >
      IF quien solicita está activo y la opinión existe,
      ejecutar inserción idempotente sobre clave compuesta `(opinionId, viewerId)`
      (ignorar conflicto si ya existe), contar filas actuales de `Like` para `opinionId`
      y devolver `200 ToggleLikeResult` (`{ opinionId, likeCount, likedByMe: true }`).
    violation: Cuenta no activa o sin sesión -> `401 token_expired`; opinión inexistente -> `404 not_found`; identificador inválido -> `422 validation_failed`.
    source: FR5.1, FR5.4, NFR4, AC4.1.1, AC4.1.3, Q1-A

  - id: BR3.2
    statement: Quitar me gusta es idempotente y todas las vistas de opinión (`OpinionView`) de U3 y U4 derivan `likeCount`, `commentCount`, `likedByMe` y `author.followedByMe` de la base de datos.
    category: calculation
    applies_to: [Like, Comment, Follow, Opinion]
    trigger: Petición `DELETE /api/v1/opinions/:id/like` y cualquier lectura o publicación/edición que construya `OpinionView`.
    logic: >
      En `DELETE /opinions/:id/like`, verificar cuenta activa y opinión existente (`404` si no),
      eliminar la fila `(opinionId, viewerId)` si existe (sin error ni resta doble si estaba ausente)
      y devolver `200 ToggleLikeResult` (`{ opinionId, likeCount, likedByMe: false }`).
      En toda consulta de opiniones (individual, por obra, feed global y edición), cargar en lote
      conteo de `likes`, conteo de `comments`, existencia de `like` propio y `follow` del observador sin N+1.
    violation: Cuenta no activa o sin sesión -> `401 token_expired`; opinión inexistente -> `404 not_found`.
    source: FR5.1, FR5.4, AC4.1.2, AC4.1.3, Q1-A

  - id: BR4.1
    statement: Comentar una opinión valida de 1 a 1000 caracteres visibles no solo en blanco e impide comentarios duplicados mediante clave de idempotencia por autor y opinión.
    category: validation
    applies_to: [Comment, Opinion]
    trigger: Petición autenticada `POST /api/v1/opinions/:id/comments`.
    logic: >
      Verificar usuario activo, opinión existente (`404 not_found`), `text` entre `1` y `1000`
      caracteres visibles (grafemas, no solo espacios) y `idempotencyKey` opcional (`1..128` si presente).
      IF `idempotencyKey` viene informada, buscar o capturar unicidad `(authorId, opinionId, idempotencyKey)`:
      si ya existe, devolver `201` (o `200`/`201` idempotente según ruta `POST`) con el `CommentView` existente sin insertar un segundo registro.
    violation: Texto vacío, solo espacios o > 1000 grafemas -> `422 validation_failed` (`field: "text"`); campo desconocido -> `422 validation_failed`; opinión inexistente -> `404 not_found`; sin sesión -> `401 token_expired`.
    source: FR5.2, FR7.3, A2, AC4.2.1, AC4.2.2, AC4.2.3

  - id: BR4.2
    statement: El listado de comentarios usa paginación por cursor opaco en orden descendente por fecha e ID, tratando una lista vacía como éxito distinto del error.
    category: policy
    applies_to: [Comment, Opinion]
    trigger: Petición autenticada `GET /api/v1/opinions/:id/comments`.
    logic: >
      Verificar usuario activo y opinión existente (`404 not_found`).
      Validar `limit` (`1..50`, por defecto `20`) y `cursor` mediante `decodeCursor` (`C3`);
      consultar `limit + 1` filas ordenadas por `createdAt desc, id desc` proyectando autor
      (o `"Cuenta eliminada"` / `"cuenta_eliminada"` si `deletedAt != null`) y si `followedByMe`.
      IF no existen comentarios, devolver `200 { items: [], nextCursor: null }`.
    violation: Cursor malformado o manipulado -> `422 validation_failed` (`field: "cursor"`); `limit` fuera de `1..50` -> `422 validation_failed` (`field: "limit"`); opinión inexistente -> `404 not_found`; fallo interno/DB -> `ErrorEnvelope` con estado de error distinto a lista vacía.
    source: FR4.3, FR4.4, FR5.3, AC4.3.1, AC4.3.2, AC4.3.3

  - id: BR5.1
    statement: Seguir y dejar de seguir son operaciones idempotentes por par de cuentas que impiden el auto-seguimiento y nunca restringen la visibilidad del feed global.
    category: constraint
    applies_to: [Follow, User]
    trigger: Petición autenticada `PUT /api/v1/users/:handle/follow` o `DELETE /api/v1/users/:handle/follow`.
    logic: >
      Verificar cuenta del llamador activa (`deletedAt == null`), resolver cuenta destino por `handle`
      normalizado y activa (`404 not_found` si no existe o está eliminada).
      IF `target.id == viewerId` THEN lanzar `409 cannot_follow_self` en español.
      Para `PUT`, hacer upsert sobre `(viewerId, target.id)`; para `DELETE`, ejecutar `deleteMany`;
      devolver `200 ToggleFollowResult` con `followedByMe`, `followerCount` y `viewerFollowingCount` reales.
    violation: Auto-seguimiento -> `409 cannot_follow_self` sin crear fila; cuenta destino inexistente/eliminada -> `404 not_found`; llamador sin sesión o eliminado -> `401 token_expired`; `handle` inválido -> `422 validation_failed` (`field: "handle"`).
    source: FR6.1, FR6.3, AC6.1.1, AC6.1.2, Q1-A

  - id: BR5.2
    statement: La lista de seguidores usa el mismo cursor estable del feed y la lista de seguidos conserva compatibilidad con el contrato existente, devolviendo solo perfiles públicos activos.
    category: policy
    applies_to: [Follow, User]
    trigger: Petición autenticada `GET /api/v1/users/:handle/followers` o `GET /api/v1/users/:handle/following`.
    logic: >
      Verificar usuario llamador activo y cuenta consultada activa (`404 not_found` si no existe o está anonimizada).
      En `/followers`: validar `cursor` y `limit` (`1..50`, defecto `20`), ordenar seguimientos activos por
      `Follow.createdAt desc, followerId desc` y devolver `200 CursorPage<AuthorView>` con `followedByMe` cargado en lote.
      En `/following`: ordenar seguimientos activos por `Follow.createdAt desc, followeeId desc` y devolver `200 FollowingList`
      (`authorId`, `followingCount`, `following`) con `followedByMe` cargado en lote.
    violation: Cuenta destino inexistente/eliminada -> `404 not_found`; cursor inválido -> `422 validation_failed` (`field: "cursor"`); `limit` inválido -> `422 validation_failed` (`field: "limit"`).
    source: FR6.2, AC6.1.3, Q1-A

  - id: BR6.1
    statement: La actividad pública de una cuenta se deriva en lectura incluyendo publicaciones, ediciones (`updatedAt > createdAt`), me gusta vigentes, comentarios y seguimientos activos, excluyendo bajas y acciones privadas.
    category: policy
    applies_to: [ActivityItem, Opinion, Like, Comment, Follow]
    trigger: Petición autenticada `GET /api/v1/users/:handle/activity`.
    logic: >
      Verificar usuario llamador activo y cuenta consultada activa (`404 not_found` si no existe o está anonimizada).
      Consultar únicamente acciones públicas de `targetUserId`:
      1) `opinion_created` (`Opinion.createdAt`),
      2) `opinion_edited` (`Opinion.updatedAt` solo cuando `updatedAt > createdAt`),
      3) `liked` (`Like.createdAt` vigente),
      4) `commented` (`Comment.createdAt`),
      5) `followed` (`Follow.createdAt` vigente hacia usuarios con `deletedAt == null`).
      Proyectar en `subject` exclusivamente metadatos públicos seguros sin secretos ni `handle` privado; nunca incluir `unfollow`, `unlike` ni acciones de otras cuentas.
    violation: Cuenta inexistente o anonimizada -> `404 not_found`; llamador sin sesión o eliminado -> `401 token_expired`.
    source: FR4.2, AC5.2.1, AC5.2.2, Q3-A

  - id: BR6.2
    statement: La línea temporal de actividad se ordena de más reciente a más antigua con desempate determinista y paginación por cursor opaco C3 equivalente al feed.
    category: calculation
    applies_to: [ActivityItem]
    trigger: Paginación de `GET /api/v1/users/:handle/activity`.
    logic: >
      Validar `limit` (`1..50`, defecto `20`) y `cursor` con `decodeCursor` (`422 field: "cursor"` si es inválido).
      Aplicar el criterio keyset `(eventAt < cursor.createdAt) OR (eventAt == cursor.createdAt AND tieKey < cursor.id)`
      sobre cada una de las fuentes de actividad de `targetUserId`, fusionarlas en memoria ordenando
      por `createdAt desc, tieKey desc`, tomar los `limit` primeros elementos y emitir `nextCursor`
      cuando exista al menos un elemento posterior, o `{ items: [], nextCursor: null }` si está vacía.
    violation: Cursor malformado o `limit` fuera de `1..50` -> `422 validation_failed` en español con el campo responsable.
    source: FR4.3, FR4.4, AC5.2.3
```

## Resumen de reglas de negocio

| ID | Dominio | Categoría | Resumen |
|---|---|---|---|
| BR1.1 | Perfil | `authorization` | Lectura pública de perfil activo por `handle` normalizado con `followedByMe` relativo al visor. |
| BR1.2 | Perfil | `validation` | Edición de `displayName`, `bio` (`<=300` o `null`) y `avatarUrl` (`http/https <=512` o `null`) solo por el dueño. |
| BR1.3 | Cumplimiento | `policy` | Borrado transaccional inmediato: revoca sesiones/consentimiento/follows y anonimiza autoría a `"Cuenta eliminada"`. |
| BR2.1 | Opiniones | `authorization` | Edición de opinión exclusiva del autor activo (`403 not_opinion_owner` si difiere). |
| BR2.2 | Opiniones | `validation` | `PATCH /opinions/:id` exige `{ rating, text }` estrictos, mantiene obra/autor/`createdAt` y preserva valor previo ante error. |
| BR3.1 | Me gusta | `constraint` | `PUT /opinions/:id/like` idempotente sobre clave compuesta y concurrencia. |
| BR3.2 | Me gusta / C3 | `calculation` | `DELETE /opinions/:id/like` idempotente y cálculo real de `likeCount`, `commentCount`, `likedByMe` y `followedByMe` en opiniones. |
| BR4.1 | Comentarios | `validation` | `POST /opinions/:id/comments` valida `1..1000` grafemas no solo espacios e idempotencia ante doble envío. |
| BR4.2 | Comentarios | `policy` | `GET /opinions/:id/comments` pagina por cursor C3 (`createdAt desc, id desc`) diferenciando lista vacía de error. |
| BR5.1 | Seguimientos | `constraint` | `PUT/DELETE /users/:handle/follow` idempotentes, bloqueo de auto-seguimiento (`409 cannot_follow_self`) y feed global intacto. |
| BR5.2 | Seguimientos | `policy` | `/followers` paginado con cursor C3 (`CursorPage<AuthorView>`) y `/following` compatible con `FollowingList` en cuentas activas. |
| BR6.1 | Actividad | `policy` | Proyección derivada de `opinion_created`, `opinion_edited`, `liked`, `commented`, `followed` sin bajas ni datos privados. |
| BR6.2 | Actividad | `calculation` | Orden descendente estable (`createdAt desc, tieKey desc`) y paginación keyset opaca C3 para `ActivityPage`. |
