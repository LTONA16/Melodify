# Modelo de entidades — u2-contracts

> Proveniencia: `unit-of-work.md` (U2 y C2), `unit-of-work-story-map.md` (unidad habilitadora sin historias propias), `requirements.md` (FR1–FR9 y NFR1–NFR10), `components.md` (`ContractsComponent` y sus consumidores) y `contract-summary.md` (C2 y C4). Estas formas son contratos de memoria y de HTTP, no entidades persistentes: U2 no posee tablas.

```yaml
entities:
  - id: CTR-001
    name: ErrorEnvelope
    description: Forma única de respuesta fallida de `/api/v1`, con mensaje accionable en español.
    attributes:
      - name: error.code
        logicalType: stableCode
        required: true
        constraints: ["estable para programación", "no es texto para la persona"]
      - name: error.message
        logicalType: text
        required: true
        min: 1
        constraints: ["español llano", "nombra campo o acción", "sin stack traces"]
      - name: error.field
        logicalType: fieldPath
        required: false
        constraints: ["ruta del campo responsable", "forma canónica del contrato"]
      - name: error.details
        logicalType: list
        required: false
        constraints: ["alias aditivo de compatibilidad con el paquete actual", "cada detalle tiene path y message"]
    entityConstraints:
      - "Toda respuesta rechazada usa este sobre; no existen formas de error paralelas."
      - "Los alias de compatibilidad nunca sustituyen al mensaje principal."
    relationships:
      - { to: ApiRequest, cardinality: "0..* a 1", via: response, direction: "ErrorEnvelope <- ApiRequest" }

  - id: CTR-002
    name: PaginationQuery
    description: Parámetros compartidos por todas las colecciones paginadas.
    attributes:
      - name: cursor
        logicalType: opaqueCursor
        required: false
        max: 512
        constraints: ["opaco para quien llama", "se reenvía sin interpretarse"]
      - name: limit
        logicalType: integer
        required: false
        default: 20
        min: 1
        max: 50
    entityConstraints:
      - "Sin cursor se entrega la primera página; con cursor se continúa desde la posición codificada."
      - "El límite nunca supera 50 aunque el cliente pida más."
    relationships:
      - { to: CursorPage, cardinality: "1 a 1", via: page, direction: "PaginationQuery -> CursorPage" }

  - id: CTR-003
    name: CursorPage
    description: Página genérica reutilizada por opiniones, comentarios, perfiles y actividad.
    attributes:
      - name: items
        logicalType: array
        required: true
        constraints: ["elementos de una sola forma", "orden determinista"]
      - name: nextCursor
        logicalType: opaqueCursor
        required: true
        nullable: true
        constraints: ["null cuando no quedan más páginas"]
    entityConstraints:
      - "Una lista vacía con nextCursor null es una respuesta válida, no un error."
    relationships:
      - { to: PaginationQuery, cardinality: "1 a 1", via: page, direction: "CursorPage <- PaginationQuery" }

  - id: CTR-004
    name: WorkView
    description: Obra musical tal como viaja en una opinión; el servicio no resuelve metadatos externos.
    attributes:
      - name: type
        logicalType: enumeration
        required: true
        allowedValues: [cancion, album, artista]
      - name: externalId
        logicalType: opaqueText
        required: true
        constraints: ["conserva mayúsculas, ceros a la izquierda y longitud exacta"]
      - name: title
        logicalType: text
        required: true
        constraints: ["caché de presentación escrita con la primera opinión"]
      - name: artist
        logicalType: text
        required: true
        constraints: ["caché de presentación escrita con la primera opinión"]
    relationships:
      - { to: OpinionView, cardinality: "1 a 0..*", via: work, direction: "WorkView -> OpinionView" }

  - id: CTR-005
    name: RegisterInput
    description: Datos necesarios para crear una cuenta real con consentimiento explícito.
    attributes:
      - name: handle
        logicalType: text
        required: true
        min: 3
        max: 30
        allowedValues: "letras minúsculas, dígitos y guion bajo; la entrada con mayúsculas se normaliza en el servidor"
      - name: displayName
        logicalType: text
        required: true
        min: 1
        max: 40
        constraints: [nonblank]
      - name: password
        logicalType: secret
        required: true
        min: 8
        max: 128
        constraints: ["no solo espacios", "nunca se devuelve"]
      - name: consentAccepted
        logicalType: boolean
        required: true
        allowedValues: [true]
    entityConstraints:
      - "Sin consentimiento afirmativo la petición no es válida."
    relationships:
      - { to: SessionView, cardinality: "1 a 1", via: response, direction: "RegisterInput -> SessionView" }

  - id: CTR-006
    name: LoginInput
    description: Credenciales de acceso; el handle se normaliza antes de buscar la cuenta.
    attributes:
      - name: handle
        logicalType: text
        required: true
        min: 3
        max: 30
      - name: password
        logicalType: secret
        required: true
        min: 1
        max: 128
    relationships:
      - { to: SessionView, cardinality: "1 a 1", via: response, direction: "LoginInput -> SessionView" }

  - id: CTR-007
    name: RefreshInput
    description: Petición de renovación con el refresh token vigente.
    attributes:
      - name: refreshToken
        logicalType: secret
        required: true
        min: 20
        max: 512
        constraints: ["valor plano solo en tránsito", "nunca se persiste en claro"]
    relationships:
      - { to: SessionView, cardinality: "1 a 1", via: response, direction: "RefreshInput -> SessionView" }

  - id: CTR-008
    name: UserView
    description: Perfil público de una cuenta; la forma canónica usa `id` y conserva `userId` como alias aditivo.
    attributes:
      - name: id
        logicalType: identifier
        required: true
        unique: true
        constraints: ["identificador público estable", "forma canónica"]
      - name: userId
        logicalType: identifier
        required: false
        unique: true
        constraints: ["alias aditivo de compatibilidad con el paquete actual"]
      - name: handle
        logicalType: text
        required: true
        constraints: ["normalizado a minúsculas", "único sin distinción de mayúsculas"]
      - name: displayName
        logicalType: text
        required: true
        constraints: [nonblank]
      - name: bio
        logicalType: text
        required: false
      - name: avatarUrl
        logicalType: textReference
        required: false
        constraints: ["referencia de texto", "sin archivos"]
      - name: createdAt
        logicalType: instant
        required: true
        constraints: ["ISO 8601 con zona"]
    entityConstraints:
      - "Nunca incluye contraseña, hash, refresh ni evidencia de consentimiento."
    relationships:
      - { to: SessionView, cardinality: "1 a 1", via: user, direction: "UserView -> SessionView" }
      - { to: AuthorView, cardinality: "1 a 1", via: public author, direction: "UserView -> AuthorView" }

  - id: CTR-009
    name: SessionView
    description: Sesión abierta con credenciales de corta y larga vida.
    attributes:
      - name: user
        logicalType: UserView
        required: true
      - name: accessToken
        logicalType: secret
        required: true
        constraints: ["viaja en Authorization: Bearer", "vida corta"]
      - name: refreshToken
        logicalType: secret
        required: true
        constraints: ["solo se muestra al emitir o renovar", "la base guarda solo su huella"]
      - name: expiresIn
        logicalType: integer
        required: true
        constraints: [positive]
    entityConstraints:
      - "La vista no contiene hash de refresh, familyId ni fechas internas de revocación."
    relationships:
      - { to: UserView, cardinality: "1 a 1", via: user, direction: "SessionView -> UserView" }

  - id: CTR-010
    name: AuthorView
    description: Autor público de una tarjeta; el seguimiento depende de quién mira.
    attributes:
      - name: authorId
        logicalType: identifier
        required: true
      - name: displayName
        logicalType: text
        required: true
      - name: handle
        logicalType: text
        required: true
      - name: followedByMe
        logicalType: boolean
        required: true
        constraints: ["derivado por el servidor contra la cuenta que mira", "nunca entrado por el cliente"]
    relationships:
      - { to: OpinionView, cardinality: "1 a 0..*", via: author, direction: "AuthorView -> OpinionView" }
      - { to: CommentView, cardinality: "1 a 0..*", via: author, direction: "AuthorView -> CommentView" }

  - id: CTR-011
    name: AuthorDetailView
    description: Perfil público enriquecido con contadores calculados.
    attributes:
      - name: authorId
        logicalType: identifier
        required: true
      - name: displayName
        logicalType: text
        required: true
      - name: handle
        logicalType: text
        required: true
      - name: followedByMe
        logicalType: boolean
        required: true
      - name: opinionCount
        logicalType: integer
        required: true
        constraints: [nonnegative]
      - name: followingCount
        logicalType: integer
        required: true
        constraints: [nonnegative]
    relationships:
      - { to: AuthorView, cardinality: "1 a 1", via: extension, direction: "AuthorDetailView -> AuthorView" }

  - id: CTR-012
    name: OpinionView
    description: Opinión completa tal como la consume la app; usa `work` como forma canónica y conserva alias planos.
    attributes:
      - name: opinionId
        logicalType: identifier
        required: true
        unique: true
      - name: work
        logicalType: WorkView
        required: true
        constraints: ["forma canónica del contrato"]
      - name: workId
        logicalType: identifier
        required: false
        constraints: ["alias aditivo de compatibilidad"]
      - name: workTitle
        logicalType: text
        required: false
        constraints: ["alias aditivo de compatibilidad"]
      - name: workArtist
        logicalType: text
        required: false
        constraints: ["alias aditivo de compatibilidad"]
      - name: author
        logicalType: AuthorView
        required: true
      - name: text
        logicalType: text
        required: true
        min: 1
        max: 2000
        constraints: ["caracteres visibles", "no solo espacios"]
      - name: rating
        logicalType: decimal
        required: true
        min: 0.5
        max: 5
        constraints: ["pasos de 0.5"]
      - name: createdAt
        logicalType: instant
        required: true
        constraints: ["ISO 8601 con zona", "inmutable"]
      - name: updatedAt
        logicalType: instant
        required: true
        constraints: ["ISO 8601 con zona"]
      - name: likeCount
        logicalType: integer
        required: true
        constraints: ["derivado", "nonnegative"]
      - name: commentCount
        logicalType: integer
        required: true
        constraints: ["derivado", "nonnegative"]
      - name: likedByMe
        logicalType: boolean
        required: true
        constraints: ["derivado contra la cuenta que mira"]
      - name: isOwn
        logicalType: boolean
        required: true
        constraints: ["derivado contra la cuenta que mira"]
    entityConstraints:
      - "La portada no viaja en esta forma: la decide el catálogo de la app."
      - "Ningún campo derivado se persiste ni se acepta en una petición de creación o edición."
    relationships:
      - { to: WorkView, cardinality: "0..* a 1", via: work, direction: "OpinionView -> WorkView" }
      - { to: AuthorView, cardinality: "0..* a 1", via: author, direction: "OpinionView -> AuthorView" }
      - { to: CommentView, cardinality: "1 a 0..*", via: opinionId, direction: "OpinionView -> CommentView" }
      - { to: LikeView, cardinality: "1 a 0..*", via: opinionId, direction: "OpinionView -> LikeView" }

  - id: CTR-013
    name: OpinionInput
    description: Cuerpo para publicar o editar una opinión.
    attributes:
      - name: work
        logicalType: WorkView
        required: true
        constraints: ["obligatorio al publicar", "no se reescribe al editar"]
      - name: rating
        logicalType: decimal
        required: true
        min: 0.5
        max: 5
        constraints: ["pasos de 0.5"]
      - name: text
        logicalType: text
        required: true
        min: 1
        max: 2000
        constraints: ["caracteres visibles", "no solo espacios"]
    relationships:
      - { to: OpinionView, cardinality: "1 a 1", via: response, direction: "OpinionInput -> OpinionView" }

  - id: CTR-014
    name: CommentView
    description: Comentario leído sobre una opinión.
    attributes:
      - name: commentId
        logicalType: identifier
        required: true
      - name: opinionId
        logicalType: identifier
        required: true
      - name: author
        logicalType: AuthorView
        required: true
      - name: text
        logicalType: text
        required: true
        min: 1
        max: 1000
      - name: createdAt
        logicalType: instant
        required: true
        constraints: ["ISO 8601 con zona"]
    relationships:
      - { to: OpinionView, cardinality: "0..* a 1", via: opinionId, direction: "CommentView -> OpinionView" }
      - { to: AuthorView, cardinality: "0..* a 1", via: author, direction: "CommentView -> AuthorView" }

  - id: CTR-015
    name: CommentInput
    description: Cuerpo para comentar, con protección contra doble envío.
    attributes:
      - name: text
        logicalType: text
        required: true
        min: 1
        max: 1000
        constraints: ["caracteres visibles", "no solo espacios"]
      - name: idempotencyKey
        logicalType: text
        required: false
        constraints: ["estable por envío lógico", "no se devuelve en la vista"]
    relationships:
      - { to: CommentView, cardinality: "1 a 1", via: response, direction: "CommentInput -> CommentView" }

  - id: CTR-016
    name: LikeView
    description: Me gusta vigente sobre una opinión.
    attributes:
      - name: opinionId
        logicalType: identifier
        required: true
      - name: author
        logicalType: AuthorView
        required: true
      - name: createdAt
        logicalType: instant
        required: true
        constraints: ["ISO 8601 con zona"]
    relationships:
      - { to: OpinionView, cardinality: "0..* a 1", via: opinionId, direction: "LikeView -> OpinionView" }

  - id: CTR-017
    name: LikeList
    description: Resultado de consultar los me gusta de una opinión.
    attributes:
      - name: opinionId
        logicalType: identifier
        required: true
      - name: likeCount
        logicalType: integer
        required: true
        constraints: ["derivado", "nonnegative"]
      - name: likes
        logicalType: array
        required: true
        constraints: ["elementos LikeView"]
    relationships:
      - { to: LikeView, cardinality: "1 a 0..*", via: likes, direction: "LikeList -> LikeView" }

  - id: CTR-018
    name: ToggleResult
    description: Estado resultante de alternar me gusta o seguimiento.
    attributes:
      - name: opinionId
        logicalType: identifier
        required: false
        constraints: ["presente en me gusta"]
      - name: authorId
        logicalType: identifier
        required: false
        constraints: ["presente en seguimiento"]
      - name: likeCount
        logicalType: integer
        required: false
        constraints: ["derivado", "presente en me gusta"]
      - name: likedByMe
        logicalType: boolean
        required: false
        constraints: ["derivado", "presente en me gusta"]
      - name: followedByMe
        logicalType: boolean
        required: false
        constraints: ["derivado", "presente en seguimiento"]
      - name: followerCount
        logicalType: integer
        required: false
        constraints: ["derivado", "presente en seguimiento"]
      - name: viewerFollowingCount
        logicalType: integer
        required: false
        constraints: ["derivado", "presente en seguimiento"]
    entityConstraints:
      - "La respuesta confirma el estado final, no el número de veces que se pulsó."
    relationships:
      - { to: AuthorView, cardinality: "0..1 a 1", via: authorId, direction: "ToggleResult -> AuthorView" }

  - id: CTR-019
    name: FollowingList
    description: Lista de autores que sigue una cuenta.
    attributes:
      - name: authorId
        logicalType: identifier
        required: true
      - name: followingCount
        logicalType: integer
        required: true
        constraints: ["derivado", "nonnegative"]
      - name: following
        logicalType: array
        required: true
        constraints: ["elementos AuthorView"]
    relationships:
      - { to: AuthorView, cardinality: "1 a 0..*", via: following, direction: "FollowingList -> AuthorView" }

  - id: CTR-020
    name: ActivityView
    description: Acción pública derivada del estado actual de una cuenta.
    attributes:
      - name: kind
        logicalType: enumeration
        required: true
        allowedValues: [opinion_created, opinion_edited, liked, commented, followed]
      - name: createdAt
        logicalType: instant
        required: true
        constraints: ["ISO 8601 con zona", "fecha de la acción vigente"]
      - name: subject
        logicalType: polymorphicObject
        required: false
        nullable: true
        constraints: ["solo datos públicos", "sin secretos"]
    entityConstraints:
      - "No existen acciones de «dejar de seguir» ni de me gusta retirado."
    relationships:
      - { to: CursorPage, cardinality: "0..* a 1", via: items, direction: "ActivityView -> CursorPage" }

  - id: CTR-021
    name: HealthResponse
    description: Estado explícito del servicio y de PostgreSQL para el recorrido local.
    attributes:
      - name: status
        logicalType: enumeration
        required: true
        allowedValues: [ok, degraded]
      - name: version
        logicalType: text
        required: true
        min: 1
      - name: database
        logicalType: enumeration
        required: true
        allowedValues: [up, down]
    entityConstraints:
      - "La respuesta no incluye datos de cuentas ni secretos."
    relationships: []

  - id: CTR-022
    name: ApiRequest
    description: Forma abstracta de una petición validada antes de llegar a un componente de dominio.
    attributes:
      - name: method
        logicalType: enumeration
        required: true
        allowedValues: [GET, POST, PUT, PATCH, DELETE]
      - name: path
        logicalType: text
        required: true
        constraints: ["bajo /api/v1"]
      - name: body
        logicalType: object
        required: false
        constraints: ["validado por esquema compartido"]
      - name: query
        logicalType: object
        required: false
        constraints: ["validado por esquema compartido"]
    entityConstraints:
      - "Un esquema compartido solo describe la forma; la autorización y los efectos son del servicio."
    relationships:
      - { to: ErrorEnvelope, cardinality: "0..1 a 1", via: response, direction: "ApiRequest -> ErrorEnvelope" }
```

## Resumen del conjunto de entidades

El contrato compartido describe veintidós formas lógicas: entradas de cuenta y sesión, vistas públicas, vistas de contenido, resultados derivados, paginación, error y salud. No hay tablas ni eventos persistentes: la actividad es una proyección de solo lectura y los campos dependientes de la persona que mira se calculan en el servidor.

La forma canónica usa `id` para la cuenta, `work` para la obra dentro de una opinión y `field` para el campo responsable de un error. Los nombres presentes en el paquete —`userId`, `workId`/`workTitle`/`workArtist` y `details[]`— quedan como alias aditivos de compatibilidad para no romper consumidores ya escritos; la migración de consumidores a las formas canónicas corresponde a U3, U4 y U5.

## Formas excluidas

- `passwordHash`, `tokenHash`, `familyId` y cualquier fecha interna de revocación: son estado del servidor y no viajan.
- Tokens de Spotify o client secret: el backend no los recibe y nunca entran en el paquete compartido.
- `ActivityEvent`: la actividad se deriva en lectura; no hay historial persistido ni forma de evento escrito.
- `coverUrl`: la portada la decide el catálogo de la app; no viaja en `OpinionView`.
