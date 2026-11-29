# Contratos — Backend de Melodify

> Contratos formales de la superficie `/api/v1` y de las fronteras entre las cinco unidades de `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/units-generation/unit-of-work.md`. La topología sale de `unit-of-work-dependency.md`; las formas de dato, de `components.md`; las reglas de negocio y NFR, de `requirements.md`. Las decisiones de esta etapa: versionado solo aditivo bajo `/api/v1` (Q1-A), sobre de error `{ error: { code, message, field? } }` (Q2-A), cursor opaco (Q3-A), `Authorization: Bearer` con rutas públicas acotadas (Q4-A) y timeout de 10 s con «Reintentar» manual (Q5-A).

## Resumen

Hay cuatro fronteras con contrato formal: el esquema de base de datos que comparten U1 y las unidades de servicio, el paquete de contratos compartidos de U2, la interfaz interna entre U3 y U4, y la superficie HTTP `/api/v1` que consumen la app (U5). U3 y U4 forman el mismo servicio desplegable (Q4-A), así que la API pública es una sola aunque su propiedad se reparta por ruta.

## Tabla de contratos

| # | Provider Unit | Consumer | Mechanism | Owner |
|---|---|---|---|---|
| C1 | U1 `u1-schema-base` | U3, U4 | Esquema de base de datos compartido (Prisma/PostgreSQL) | U1 |
| C2 | U2 `u2-contracts` | U3, U4, U5 | Esquema compartido (paquete Zod/TypeScript) | U2 |
| C3 | U3 `u3-api-skeleton` | U4 | Interfaz interna en proceso | U3 |
| C4 | U3 + U4 (servicio) | External: app móvil (U5) | REST/HTTP `/api/v1` | U3 (auth, opiniones, feed, salud); U4 (perfil, social, actividad) |

## C1 — Esquema de base de datos compartido

**Provider**: U1 `u1-schema-base`. **Consumers**: U3, U4. **Mecanismo**: esquema Prisma aplicado sobre PostgreSQL local; la migración y su reversión viajan en el mismo PR que las usa (ADR-006). U3 y U4 leen y escriben a través de sus repositorios; ninguna otra unidad abre conexión directa.

```yaml
shared-schema:
  name: melodify-database
  engine: postgresql
  owner: u1-schema-base
  models:
    User:
      table: users
      columns:
        id: { type: uuid, primaryKey: true }
        handle: { type: string, unique: true, note: "case-insensitive; 3-30 [a-z0-9_]" }
        displayName: { type: string }
        passwordHash: { type: string, note: "Argon2id" }
        bio: { type: string, nullable: true }
        avatarUrl: { type: string, nullable: true }
        createdAt: { type: timestamptz }
        updatedAt: { type: timestamptz }
        deletedAt: { type: timestamptz, nullable: true }
    RefreshToken:
      table: refresh_tokens
      columns:
        id: { type: uuid, primaryKey: true }
        userId: { type: uuid, references: User.id }
        tokenHash: { type: string, unique: true, note: "SHA-256" }
        familyId: { type: uuid }
        expiresAt: { type: timestamptz }
        revokedAt: { type: timestamptz, nullable: true }
        createdAt: { type: timestamptz }
    ConsentRecord:
      table: consent_records
      columns:
        id: { type: uuid, primaryKey: true }
        userId: { type: uuid, references: User.id }
        noticeVersion: { type: string }
        acceptedAt: { type: timestamptz }
    Work:
      table: works
      columns:
        workId: { type: string, primaryKey: true, note: "tipo + externalId opaco" }
        type: { type: string, enum: [cancion, album, artista] }
        externalId: { type: string, note: "opaco, conserva caso, longitud y ceros" }
        title: { type: string }
        artist: { type: string }
        createdAt: { type: timestamptz }
    Opinion:
      table: opinions
      columns:
        id: { type: uuid, primaryKey: true }
        authorId: { type: uuid, references: User.id }
        workId: { type: string, references: Work.workId }
        rating: { type: integer, note: "décimas 5-50 (ADR-001)" }
        text: { type: string }
        createdAt: { type: timestamptz }
        updatedAt: { type: timestamptz }
      unique: [authorId, workId]
    Like:
      table: likes
      columns:
        opinionId: { type: uuid, references: Opinion.id }
        userId: { type: uuid, references: User.id }
        createdAt: { type: timestamptz }
      primaryKey: [opinionId, userId]
    Comment:
      table: comments
      columns:
        id: { type: uuid, primaryKey: true }
        opinionId: { type: uuid, references: Opinion.id }
        authorId: { type: uuid, references: User.id }
        text: { type: string }
        createdAt: { type: timestamptz }
    Follow:
      table: follows
      columns:
        followerId: { type: uuid, references: User.id }
        followeeId: { type: uuid, references: User.id }
        createdAt: { type: timestamptz }
      primaryKey: [followerId, followeeId]
      check: "followerId <> followeeId"
```

## C2 — Contratos compartidos (paquete)

**Provider**: U2 `u2-contracts`. **Consumers**: U3, U4, U5. **Mecanismo**: paquete TypeScript con esquemas Zod (en `./schemas`) y tipos (desde la raíz); sin React ni red en el bundle móvil. Es la única fuente de las formas de petición, respuesta y error.

```yaml
shared-schema:
  name: packages-contracts
  owner: u2-contracts
  exports:
    root: [types]
    schemas: [request schemas, response schemas, error schema, pagination]
  types:
    ErrorEnvelope:
      error:
        code: string
        message: string
        field: { type: string, optional: true }
    CursorPage:
      items: array
      nextCursor: { type: string, nullable: true, note: "cursor opaco" }
    SessionView:
      accessToken: string
      refreshToken: string
      expiresIn: integer
      user: UserView
    UserView:
      id: string
      handle: string
      displayName: string
      bio: { type: string, nullable: true }
      avatarUrl: { type: string, nullable: true }
    OpinionView:
      id: string
      author: UserView
      work: WorkView
      rating: number
      text: string
      createdAt: string
      updatedAt: string
      likeCount: integer
      commentCount: integer
    WorkView:
      type: { enum: [cancion, album, artista] }
      externalId: string
      title: string
      artist: string
  rules:
    - "Los esquemas de petición validan longitudes y formatos que el servidor vuelve a comprobar."
    - "Los esquemas de respuesta no incluyen contraseña, hash, refresh plano ni datos internos."
    - "El sobre de error es único: { error: { code, message, field? } }."
    - "nextCursor es opaco: el cliente lo reenvía sin interpretarlo."
```

## C3 — Interfaz interna entre U3 y U4

**Provider**: U3 `u3-api-skeleton` (cuentas, opiniones, cursor). **Consumer**: U4 `u4-api-social`. **Mecanismo**: llamada en proceso dentro del mismo servicio Fastify; U4 reutiliza las vistas y el cursor de U3 sin duplicar reglas.

```yaml
shared-schema:
  name: internal-service-interface
  owner: u3-api-skeleton
  operations:
    - name: getUserView
      input: { userId: uuid }
      output: UserView
    - name: getOpinionView
      input: { opinionId: uuid }
      output: OpinionView
    - name: encodeCursor
      input: { createdAt: timestamptz, id: uuid }
      output: string
    - name: decodeCursor
      input: { cursor: string }
      output: { createdAt: timestamptz, id: uuid }
  rules:
    - "U4 no reimplementa las reglas de cuentas ni de opiniones; las consume."
    - "El cursor de U3 es el mismo que usan feed, comentarios, listas y actividad."
```

## C4 — API pública `/api/v1`

**Provider**: U3 + U4. **Consumer**: External: app móvil (U5). **Mecanismo**: REST/HTTP síncrono, JSON. Versionado solo aditivo bajo `/api/v1`; un cambio incompatible obliga a `/api/v2` (Q1-A). Autenticación `Authorization: Bearer <accessToken>`; públicas solo registro, acceso, renovación y salud (Q4-A). Timeout de 10 s por petición en la app y reintento manual con «Reintentar» (Q5-A).

```yaml
openapi: 3.0.3
info:
  title: Melodify API
  version: 1.0.0
  description: Servicio REST local de Melodify. Errores en español con el campo responsable.
servers:
  - url: http://<host-local>:<puerto>/api/v1
security:
  - bearerAuth: []
paths:
  /auth/register:
    post:
      security: []
      summary: Crear cuenta real con consentimiento
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [handle, password, displayName, consentAccepted]
              properties:
                handle: { type: string, minLength: 3, maxLength: 30, pattern: "^[a-z0-9_]+$" }
                password: { type: string, minLength: 8, maxLength: 128 }
                displayName: { type: string }
                consentAccepted: { type: boolean, enum: [true] }
      responses:
        "201": { description: Cuenta creada, content: { application/json: { schema: { $ref: "#/components/schemas/SessionView" } } } }
        "409": { description: Handle en uso, content: { application/json: { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } } }
        "422": { description: Campo inválido, content: { application/json: { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } } }
  /auth/login:
    post:
      security: []
      summary: Acceder con handle y contraseña
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [handle, password]
              properties:
                handle: { type: string }
                password: { type: string }
      responses:
        "200": { description: Sesión emitida, content: { application/json: { schema: { $ref: "#/components/schemas/SessionView" } } } }
        "401": { description: Credenciales inválidas, content: { application/json: { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } } }
  /auth/refresh:
    post:
      security: []
      summary: Rotar el refresh y emitir un par nuevo
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [refreshToken]
              properties:
                refreshToken: { type: string }
      responses:
        "200": { description: Par renovado, content: { application/json: { schema: { $ref: "#/components/schemas/SessionView" } } } }
        "401": { description: Refresh inválido o reutilizado, content: { application/json: { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } } }
  /auth/logout:
    post:
      summary: Cerrar sesión y revocar el refresh actual
      responses:
        "204": { description: Sesión cerrada }
  /users/{handle}:
    get:
      summary: Leer un perfil público
      parameters:
        - { name: handle, in: path, required: true, schema: { type: string } }
      responses:
        "200": { description: Perfil, content: { application/json: { schema: { $ref: "#/components/schemas/UserView" } } } }
        "404": { description: Cuenta no encontrada, content: { application/json: { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } } }
  /users/me:
    patch:
      summary: Editar el propio perfil
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                displayName: { type: string }
                bio: { type: string, nullable: true }
                avatarUrl: { type: string, nullable: true }
      responses:
        "200": { description: Perfil actualizado, content: { application/json: { schema: { $ref: "#/components/schemas/UserView" } } } }
    delete:
      summary: Borrar la cuenta y anonimizar su contenido
      responses:
        "204": { description: Cuenta anonimizada }
  /works/{type}/{externalId}/opinions:
    get:
      summary: Listar las opiniones de una obra
      parameters:
        - { name: type, in: path, required: true, schema: { enum: [cancion, album, artista] } }
        - { name: externalId, in: path, required: true, schema: { type: string } }
        - { $ref: "#/components/parameters/Cursor" }
        - { $ref: "#/components/parameters/Limit" }
      responses:
        "200": { description: Página de opiniones, content: { application/json: { schema: { $ref: "#/components/schemas/OpinionPage" } } } }
  /opinions:
    post:
      summary: Publicar una opinión
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [work, rating, text]
              properties:
                work:
                  type: object
                  required: [type, externalId, title, artist]
                  properties:
                    type: { enum: [cancion, album, artista] }
                    externalId: { type: string }
                    title: { type: string }
                    artist: { type: string }
                rating: { type: number, minimum: 0.5, maximum: 5, multipleOf: 0.5 }
                text: { type: string, minLength: 1, maxLength: 2000 }
      responses:
        "201": { description: Opinión creada, content: { application/json: { schema: { $ref: "#/components/schemas/OpinionView" } } } }
        "409": { description: Ya existe una opinión de esta cuenta para la obra, content: { application/json: { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } } }
        "422": { description: Valoración o reseña inválida, content: { application/json: { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } } }
  /opinions/{id}:
    get:
      summary: Leer una opinión
      parameters:
        - { name: id, in: path, required: true, schema: { type: string, format: uuid } }
      responses:
        "200": { description: Opinión, content: { application/json: { schema: { $ref: "#/components/schemas/OpinionView" } } } }
        "404": { description: Opinión no encontrada, content: { application/json: { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } } }
    patch:
      summary: Editar la propia opinión
      parameters:
        - { name: id, in: path, required: true, schema: { type: string, format: uuid } }
      requestBody:
        content:
          application/json:
            schema:
              type: object
              required: [rating, text]
              properties:
                rating: { type: number, minimum: 0.5, maximum: 5, multipleOf: 0.5 }
                text: { type: string, minLength: 1, maxLength: 2000 }
      responses:
        "200": { description: Opinión actualizada, content: { application/json: { schema: { $ref: "#/components/schemas/OpinionView" } } } }
        "403": { description: No es la cuenta autora, content: { application/json: { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } } }
  /feed:
    get:
      summary: Feed global paginado por cursor
      parameters:
        - { $ref: "#/components/parameters/Cursor" }
        - { $ref: "#/components/parameters/Limit" }
      responses:
        "200": { description: Página del feed, content: { application/json: { schema: { $ref: "#/components/schemas/OpinionPage" } } } }
  /opinions/{id}/like:
    put:
      summary: Dar me gusta (idempotente)
      parameters:
        - { name: id, in: path, required: true, schema: { type: string, format: uuid } }
      responses:
        "204": { description: Me gusta registrado }
    delete:
      summary: Quitar me gusta (idempotente)
      parameters:
        - { name: id, in: path, required: true, schema: { type: string, format: uuid } }
      responses:
        "204": { description: Me gusta retirado }
  /opinions/{id}/comments:
    get:
      summary: Listar comentarios de una opinión
      parameters:
        - { name: id, in: path, required: true, schema: { type: string, format: uuid } }
        - { $ref: "#/components/parameters/Cursor" }
        - { $ref: "#/components/parameters/Limit" }
      responses:
        "200": { description: Página de comentarios, content: { application/json: { schema: { $ref: "#/components/schemas/CommentPage" } } } }
    post:
      summary: Comentar una opinión
      parameters:
        - { name: id, in: path, required: true, schema: { type: string, format: uuid } }
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [text]
              properties:
                text: { type: string, minLength: 1, maxLength: 1000 }
                idempotencyKey: { type: string }
      responses:
        "201": { description: Comentario creado, content: { application/json: { schema: { $ref: "#/components/schemas/CommentView" } } } }
        "422": { description: Comentario inválido, content: { application/json: { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } } }
  /users/{handle}/follow:
    put:
      summary: Seguir a una cuenta (idempotente)
      parameters:
        - { name: handle, in: path, required: true, schema: { type: string } }
      responses:
        "204": { description: Seguimiento creado }
        "422": { description: Auto-seguimiento, content: { application/json: { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } } }
    delete:
      summary: Dejar de seguir (idempotente)
      parameters:
        - { name: handle, in: path, required: true, schema: { type: string } }
      responses:
        "204": { description: Seguimiento retirado }
  /users/{handle}/followers:
    get:
      summary: Listar seguidores
      parameters:
        - { name: handle, in: path, required: true, schema: { type: string } }
        - { $ref: "#/components/parameters/Cursor" }
        - { $ref: "#/components/parameters/Limit" }
      responses:
        "200": { description: Página de perfiles, content: { application/json: { schema: { $ref: "#/components/schemas/UserPage" } } } }
  /users/{handle}/following:
    get:
      summary: Listar seguidos
      parameters:
        - { name: handle, in: path, required: true, schema: { type: string } }
        - { $ref: "#/components/parameters/Cursor" }
        - { $ref: "#/components/parameters/Limit" }
      responses:
        "200": { description: Página de perfiles, content: { application/json: { schema: { $ref: "#/components/schemas/UserPage" } } } }
  /users/{handle}/activity:
    get:
      summary: Actividad pública derivada de una cuenta
      parameters:
        - { name: handle, in: path, required: true, schema: { type: string } }
        - { $ref: "#/components/parameters/Cursor" }
        - { $ref: "#/components/parameters/Limit" }
      responses:
        "200": { description: Página de actividad, content: { application/json: { schema: { $ref: "#/components/schemas/ActivityPage" } } } }
  /health:
    get:
      security: []
      summary: Salud del servicio y de PostgreSQL
      responses:
        "200": { description: Servicio y base disponibles }
        "503": { description: Base no disponible, content: { application/json: { schema: { $ref: "#/components/schemas/ErrorEnvelope" } } } }
components:
  securitySchemes:
    bearerAuth:
      type: http
      scheme: bearer
      bearerFormat: JWT
  parameters:
    Cursor:
      name: cursor
      in: query
      required: false
      schema: { type: string, description: "Cursor opaco devuelto en nextCursor" }
    Limit:
      name: limit
      in: query
      required: false
      schema: { type: integer, minimum: 1, maximum: 50, default: 20 }
  schemas:
    ErrorEnvelope:
      type: object
      required: [error]
      properties:
        error:
          type: object
          required: [code, message]
          properties:
            code: { type: string, example: "handle_en_uso" }
            message: { type: string, example: "Ese nombre de usuario ya está en uso." }
            field: { type: string, nullable: true, example: "handle" }
    UserView:
      type: object
      required: [id, handle, displayName]
      properties:
        id: { type: string, format: uuid }
        handle: { type: string }
        displayName: { type: string }
        bio: { type: string, nullable: true }
        avatarUrl: { type: string, nullable: true }
    SessionView:
      type: object
      required: [accessToken, refreshToken, expiresIn, user]
      properties:
        accessToken: { type: string }
        refreshToken: { type: string }
        expiresIn: { type: integer, example: 900 }
        user: { $ref: "#/components/schemas/UserView" }
    WorkView:
      type: object
      required: [type, externalId, title, artist]
      properties:
        type: { enum: [cancion, album, artista] }
        externalId: { type: string }
        title: { type: string }
        artist: { type: string }
    OpinionView:
      type: object
      required: [id, author, work, rating, text, createdAt, updatedAt, likeCount, commentCount]
      properties:
        id: { type: string, format: uuid }
        author: { $ref: "#/components/schemas/UserView" }
        work: { $ref: "#/components/schemas/WorkView" }
        rating: { type: number }
        text: { type: string }
        createdAt: { type: string, format: date-time }
        updatedAt: { type: string, format: date-time }
        likeCount: { type: integer }
        commentCount: { type: integer }
    CommentView:
      type: object
      required: [id, author, opinionId, text, createdAt]
      properties:
        id: { type: string, format: uuid }
        author: { $ref: "#/components/schemas/UserView" }
        opinionId: { type: string, format: uuid }
        text: { type: string }
        createdAt: { type: string, format: date-time }
    OpinionPage:
      type: object
      required: [items, nextCursor]
      properties:
        items: { type: array, items: { $ref: "#/components/schemas/OpinionView" } }
        nextCursor: { type: string, nullable: true }
    CommentPage:
      type: object
      required: [items, nextCursor]
      properties:
        items: { type: array, items: { $ref: "#/components/schemas/CommentView" } }
        nextCursor: { type: string, nullable: true }
    UserPage:
      type: object
      required: [items, nextCursor]
      properties:
        items: { type: array, items: { $ref: "#/components/schemas/UserView" } }
        nextCursor: { type: string, nullable: true }
    ActivityPage:
      type: object
      required: [items, nextCursor]
      properties:
        items:
          type: array
          items:
            type: object
            required: [kind, createdAt]
            properties:
              kind: { enum: [opinion_created, opinion_edited, liked, commented, followed] }
              createdAt: { type: string, format: date-time }
              subject: { type: object, nullable: true }
        nextCursor: { type: string, nullable: true }
```

## Reglas de propiedad de los contratos

- **C1 — esquema de base de datos**: lo posee U1. U3 y U4 no alteran tablas por su cuenta; todo cambio de esquema pasa por una migración nueva con su reversión revisada y la autorización de quien aprueba el PR (ADR-006).
- **C2 — contratos compartidos**: los posee U2. Servicio y app consumen el paquete; un cambio de tipo obliga a recompilar ambos lados.
- **C3 — interfaz interna**: la posee U3. U4 consume cuentas, opiniones y cursor; no reimplementa sus reglas.
- **C4 — API pública**: la poseen U3 (auth, opiniones, feed, salud) y U4 (perfil, social, actividad) por ruta. Los cambios son solo aditivos dentro de `/api/v1`; los consumidores ignoran campos desconocidos; un cambio incompatible obliga a `/api/v2`.
- **Errores**: el sobre `{ error: { code, message, field? } }` es único y lo produce la superficie HTTP; los mensajes van en español y nombran el campo o la acción.
- **Cursor**: es opaco; el cliente lo reenvía sin interpretarlo. Los empates se ordenan por fecha e ID de forma estable.

## Preguntas abiertas

| Contract | Question | Blocks |
|---|---|---|
| — | Ninguna: las cinco preguntas de la etapa quedaron resueltas (Q1-A a Q5-A) y el resto estaba decidido en etapas previas. | — |
