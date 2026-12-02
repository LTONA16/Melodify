# Entidades del dominio — `u4-api-social`

> Fuente autoritativa del modelo lógico de datos para la unidad `u4-api-social` (`EngagementComponent`, `FollowComponent`, proyección `ActivityComponent` y las operaciones de perfil, edición y borrado sobre `User` y `Opinion` definidas en `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/domain-design/components.md` y el contrato compartido C1 de `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`).

```yaml
entities:
  - name: Like
    owner: EngagementComponent
    description: Reacción positiva única e idempotente de una cuenta autenticada sobre una opinión publicada.
    attributes:
      - name: opinionId
        type: uuid
        required: true
        unique: false
        references: Opinion.id (u3-api-skeleton / u1-schema-base)
        constraints: Parte de clave primaria compuesta; borrado en cascada si se elimina la opinión física.
      - name: userId
        type: uuid
        required: true
        unique: false
        references: User.id (AccountComponent / u1-schema-base)
        constraints: Parte de clave primaria compuesta; borrado en cascada si se elimina el usuario físico.
      - name: createdAt
        type: datetime-with-offset
        required: true
        unique: false
        default: current-timestamp-utc
        constraints: Inmutable tras la creación; alimenta el orden cronológico en la proyección `ActivityItem`.
    entity_constraints:
      - "Clave primaria compuesta `(opinionId, userId)` garantiza unicidad e idempotencia ante peticiones repetidas o concurrentes."
    relationships:
      - target: Opinion
        cardinality: many-to-one
        direction: Like -> Opinion
        description: Cada me gusta pertenece a una única opinión existente.
      - target: User
        cardinality: many-to-one
        direction: Like -> User
        description: Cada me gusta pertenece a una única cuenta autora; si la cuenta se anonimiza se conserva atribuido a cuenta eliminada (Q5-A).

  - name: Comment
    owner: EngagementComponent
    description: Comentario textual publicado por una cuenta autenticada sobre una opinión, con protección de doble envío.
    attributes:
      - name: id
        type: uuid
        required: true
        unique: true
        constraints: Identificador primario y desempate determinista en paginación por cursor.
      - name: opinionId
        type: uuid
        required: true
        unique: false
        references: Opinion.id (u3-api-skeleton / u1-schema-base)
        constraints: Debe apuntar a una opinión existente.
      - name: authorId
        type: uuid
        required: true
        unique: false
        references: User.id (AccountComponent / u1-schema-base)
        constraints: Cuenta activa al crear el comentario (`deletedAt` nulo); conservado ante anonimización con nombre visible `"Cuenta eliminada"`.
      - name: text
        type: string
        required: true
        unique: false
        min_length: 1
        max_length: 1000
        constraints: Conteo por caracteres visibles (grafemas, `1..1000`); prohibido texto vacío o compuesto únicamente por espacios en blanco; conserva el texto original sin recorte silencioso.
      - name: idempotencyKey
        type: string
        required: false
        unique: false
        min_length: 1
        max_length: 128
        default: null
        constraints: Clave opcional de idempotencia; única por `(authorId, opinionId, idempotencyKey)` cuando no es nula; múltiples valores nulos conviven.
      - name: createdAt
        type: datetime-with-offset
        required: true
        unique: false
        default: current-timestamp-utc
        constraints: Inmutable; orden descendente con `id` para listado de comentarios y proyección de actividad.
    entity_constraints:
      - "Unicidad condicional sobre `(authorId, opinionId, idempotencyKey)` cuando `idempotencyKey` no es nulo."
    relationships:
      - target: Opinion
        cardinality: many-to-one
        direction: Comment -> Opinion
        description: Cada comentario está asociado a una opinión existente.
      - target: User
        cardinality: many-to-one
        direction: Comment -> User
        description: Cada comentario pertenece a una cuenta autora; si el autor se anonimiza se proyecta `"Cuenta eliminada"` y `"cuenta_eliminada"`.

  - name: Follow
    owner: FollowComponent
    description: Relación direccional única de seguimiento entre dos cuentas activas distintas.
    attributes:
      - name: followerId
        type: uuid
        required: true
        unique: false
        references: User.id (AccountComponent / u1-schema-base)
        constraints: Parte de clave primaria compuesta; distinto de `followeeId`.
      - name: followeeId
        type: uuid
        required: true
        unique: false
        references: User.id (AccountComponent / u1-schema-base)
        constraints: Parte de clave primaria compuesta; distinto de `followerId`.
      - name: createdAt
        type: datetime-with-offset
        required: true
        unique: false
        default: current-timestamp-utc
        constraints: Usado para ordenar seguidores y seguidos más recientes primero y para proyectar `followed` en actividad.
    entity_constraints:
      - "Clave primaria compuesta `(followerId, followeeId)` garantiza como máximo una relación por par ordenado."
      - "Restricción `followerId != followeeId`: prohíbe el auto-seguimiento."
      - "Al anonimizarse cualquiera de las dos cuentas (`DELETE /users/me`), sus filas en `Follow` se eliminan inmediatamente en la misma transacción (Q5-A)."
    relationships:
      - target: User
        cardinality: many-to-one
        direction: Follow -> User (follower)
        description: Cuenta activa que sigue.
      - target: User
        cardinality: many-to-one
        direction: Follow -> User (followee)
        description: Cuenta activa seguida.

  - name: User
    owner: AccountComponent (consumida y mutada en perfil/borrado por u4-api-social)
    description: Cuenta pública y estado de anonimización relevante para las operaciones de perfil, edición y borrado en U4.
    attributes:
      - name: id
        type: uuid
        required: true
        unique: true
      - name: handle
        type: string
        required: true
        unique: true
        min_length: 3
        max_length: 30
        constraints: "`^[a-z0-9_]+$` normalizado a minúsculas; inmutable por edición de perfil; reemplazado por marcador no reversible `del_<id-corto>` al anonimizar."
      - name: displayName
        type: string
        required: true
        unique: false
        min_length: 1
        max_length: 40
        constraints: Editable mediante `PATCH /users/me` (no solo espacios); fijado a `"Cuenta eliminada"` al anonimizar.
      - name: bio
        type: string
        required: false
        unique: false
        max_length: 300
        default: null
        constraints: Editable y limpiable (`null`) en `PATCH /users/me`; conteo en caracteres visibles; fijado a `null` al anonimizar.
      - name: avatarUrl
        type: string
        required: false
        unique: false
        max_length: 512
        default: null
        constraints: Referencia textual HTTP/HTTPS sin almacenamiento binario en backend (`null` para limpiar); fijado a `null` al anonimizar (Q4-A).
      - name: passwordHash
        type: string
        required: true
        unique: false
        constraints: Nunca expuesto en vistas públicas; sustituido por marcador aleatorio no verificable al anonimizar.
      - name: updatedAt
        type: datetime-with-offset
        required: true
        unique: false
        constraints: Actualizado al modificar perfil o anonimizar.
      - name: deletedAt
        type: datetime-with-offset
        required: false
        unique: false
        default: null
        constraints: Nulo mientras la cuenta esté activa; sello temporal irreversible tras `DELETE /users/me`. Una cuenta con `deletedAt != null` rechaza consultas de perfil/seguimiento y revoca acceso.
    entity_constraints:
      - "Rectificación restringida exclusivamente a la cuenta autenticada dueña (`id == viewerId` con `deletedAt == null`)."
      - "Al anonimizarse se eliminan `RefreshToken`, `ConsentRecord` y `Follow` vinculados en una transacción única (Q5-A)."
    relationships:
      - target: Opinion
        cardinality: one-to-many
        direction: User -> Opinion
        description: Opiniones publicadas por la cuenta.
      - target: Comment
        cardinality: one-to-many
        direction: User -> Comment
        description: Comentarios escritos por la cuenta.
      - target: Like
        cardinality: one-to-many
        direction: User -> Like
        description: Me gusta otorgados por la cuenta.
      - target: Follow
        cardinality: one-to-many
        direction: User -> Follow
        description: Relaciones donde la cuenta participa como seguidora o seguida.

  - name: Opinion
    owner: OpinionComponent (extendida con edición y contadores reales en u4-api-social)
    description: Reseña y valoración musical cuya mutación de nota/texto y cuyos contadores sociales completa `u4-api-social`.
    attributes:
      - name: id
        type: uuid
        required: true
        unique: true
      - name: authorId
        type: uuid
        required: true
        references: User.id
        constraints: Inmutable en edición (`PATCH /opinions/:id` solo permitido al autor).
      - name: workId
        type: string
        required: true
        references: Work.workId
        constraints: Inmutable en edición; no se reescribe la obra ni su caché de título/artista.
      - name: rating
        type: integer
        required: true
        allowed_values: "5..50 en múltiplos de 5 (décimas equivalentes a 0.5..5.0 en pasos de 0.5)"
      - name: text
        type: string
        required: true
        min_length: 1
        max_length: 2000
        constraints: Conteo por caracteres visibles (grafemas, no solo espacios).
      - name: createdAt
        type: datetime-with-offset
        required: true
        constraints: Inmutable en edición.
      - name: updatedAt
        type: datetime-with-offset
        required: true
        constraints: Actualizado al editar; cuando `updatedAt > createdAt` proyecta `opinion_edited` en actividad (Q3-A).
    entity_constraints:
      - "Los campos derivados `likeCount`, `commentCount`, `likedByMe`, `isOwn` y `author.followedByMe` se calculan en lectura contra los registros persistidos."
    relationships:
      - target: Like
        cardinality: one-to-many
        direction: Opinion -> Like
      - target: Comment
        cardinality: one-to-many
        direction: Opinion -> Comment

  - name: ActivityItem
    owner: ActivityComponent
    description: Proyección efímera de solo lectura (no persistida) de las acciones públicas vigentes de una cuenta activa.
    attributes:
      - name: kind
        type: enum
        required: true
        allowed_values: "[opinion_created, opinion_edited, liked, commented, followed]"
        constraints: Excluye explícitamente acciones retiradas (unfollow, unlike) y datos privados.
      - name: createdAt
        type: datetime-with-offset
        required: true
        constraints: Fecha fuente del evento (`Opinion.createdAt`, `Opinion.updatedAt`, `Like.createdAt`, `Comment.createdAt` o `Follow.createdAt`).
      - name: tieKey
        type: string
        required: true
        constraints: Clave interna determinista por tipo y registro (`kind:primaryId`) usada como desempate en cursor opaco; no sustituye al esquema público `ActivityView`.
      - name: subject
        type: record
        required: false
        default: null
        constraints: Carga únicamente identificadores y campos públicos seguros según `kind` (obra/opinión/comentario/autor seguido); nunca secretos ni tokens.
    entity_constraints:
      - "Proyección de solo lectura: si se elimina un me gusta o un seguimiento, desaparece de lecturas posteriores."
    relationships: []
```

## Resumen del conjunto de entidades

El modelo lógico de `u4-api-social` añade sobre el esquema base U1 (`apps/api/prisma/schema.prisma`) las tres entidades sociales (`Like`, `Comment` y `Follow`), completa las operaciones de rectificación y anonimización de `User`, incorpora la edición y los contadores derivados reales de `Opinion`, y define la proyección sin almacenamiento propio `ActivityItem` de `ActivityComponent`. Todas las vistas derivadas (`likedByMe`, `followedByMe`, `likeCount`, `commentCount`) se calculan en el servidor a partir de las filas persistidas y ninguna almacena estado privado ni credenciales de Spotify.
