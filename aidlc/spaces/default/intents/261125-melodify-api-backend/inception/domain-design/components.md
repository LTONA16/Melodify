# Componentes del dominio — Backend de Melodify

> Bloques lógicos que se escriben para el servicio. Los requisitos que los originan están en `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md`; las decisiones que los fijan, en `decisions.md`; la cobertura de historias, en `traceability.json`.

```yaml
components:
  - name: AccountComponent
    summary: Identidad real, sesión y datos personales de la cuenta.
    behaviour: >
      Registro con handle único (3 a 30 caracteres, minúsculas, dígitos y guion
      bajo) y contraseña de 8 a 128 caracteres: el handle se normaliza a
      minúsculas antes de escribir y la contraseña se guarda solo como hash
      Argon2id. Un handle repetido con otra capitalización devuelve conflicto en
      español y no crea una segunda cuenta. El registro exige consentimiento
      explícito y guarda la versión del aviso con su fecha. El acceso emite un
      JWT de 15 minutos y un refresh de 30 días guardado como hash SHA-256; cada
      renovación rota el refresh y revoca el anterior de la misma familia, y
      reutilizar uno ya rotado revoca la familia completa. El cierre de sesión
      revoca el refresh actual y sus derivados. El perfil es público para
      cuentas autenticadas y solo la cuenta dueña actualiza nombre visible,
      biografía y avatar (referencia de texto, sin subida de archivos). El
      borrado de cuenta anonimiza de inmediato: se borran contraseña,
      consentimiento y refresh, el handle se sustituye por un marcador no
      reversible y las opiniones, comentarios, me gusta y seguimientos quedan
      atribuidos a «Cuenta eliminada».
    responsibilities:
      - Registro, acceso, renovación rotatoria y cierre de sesión.
      - Perfil público y edición por la cuenta dueña.
      - Evidencia de consentimiento y anonimización al borrar la cuenta.
    depends_on: []
    dependents:
      - component: OpinionComponent
        interaction: Resuelve la vista pública del autor de cada opinión.
      - component: EngagementComponent
        interaction: Resuelve el autor de cada comentario y valida la cuenta que da me gusta.
      - component: FollowComponent
        interaction: Valida las cuentas que se siguen y devuelve sus perfiles públicos.
      - component: HttpApiComponent
        interaction: Expone registro, sesión, perfil y borrado bajo /api/v1.
    external_dependencies:
      - name: PostgreSQL
        kind: database
        purpose: Persistencia de cuentas, refresh y consentimiento.
    entities:
      - name: User
        identifier: id
        attributes: [id, handle, displayName, passwordHash, bio, avatarUrl, createdAt, updatedAt, deletedAt]
      - name: RefreshToken
        identifier: id
        attributes: [id, tokenHash, familyId, expiresAt, revokedAt, createdAt]
      - name: ConsentRecord
        identifier: id
        attributes: [id, noticeVersion, acceptedAt]

  - name: OpinionComponent
    summary: Obras musicales y opiniones con valoración y reseña.
    behaviour: >
      Una obra se identifica por su tipo (cancion, album o artista) y un ID
      externo opaco de Spotify que se conserva tal cual, con mayúsculas, ceros a
      la izquierda y longitud exacta. El título y el artista que envía el cliente
      se guardan como caché de presentación al publicar la primera opinión y no
      se reescriben después; el servicio nunca consulta Spotify ni guarda tokens.
      Publicar exige valoración de 0,5 a 5 en pasos de 0,5, almacenada en
      décimas, y reseña de 1 a 2000 caracteres visibles, sin texto solo en
      blanco; solo existe una opinión por autor y obra y el duplicado devuelve
      conflicto en español. Editar solo lo puede hacer el autor, conserva autor y
      fecha de creación y aplica las mismas reglas. La lectura devuelve una
      opinión o las de una obra, y el feed global lista todas las opiniones por
      fecha de creación descendente con el ID como desempate, en páginas de 20
      por defecto y 50 como máximo mediante cursor.
    responsibilities:
      - Publicar, editar y leer opiniones.
      - Mantener la obra y su caché de presentación.
      - Servir el feed global paginado por cursor.
    depends_on:
      - component: AccountComponent
        interaction: Obtiene la vista pública del autor para las respuestas.
        style: sync
    dependents:
      - component: EngagementComponent
        interaction: Valida que la opinión exista y actualiza sus contadores.
      - component: ActivityComponent
        interaction: Lee publicaciones y ediciones para la actividad pública.
      - component: HttpApiComponent
        interaction: Expone obras, opiniones y feed bajo /api/v1.
    external_dependencies:
      - name: PostgreSQL
        kind: database
        purpose: Persistencia de obras y opiniones.
    entities:
      - name: Work
        identifier: workId
        attributes: [workId, type, title, artist, createdAt]
      - name: Opinion
        identifier: id
        attributes: [id, authorId, workId, rating, text, createdAt, updatedAt]
        references:
          - entity: User
            owned_by: AccountComponent
            relationship: cada opinión pertenece a una cuenta autora

  - name: EngagementComponent
    summary: Me gusta y comentarios sobre las opiniones.
    behaviour: >
      Dar y quitar me gusta es idempotente por construcción: la clave compuesta
      (opinión, cuenta) impide dos filas y los contadores se derivan de los
      registros persistidos. Un comentario exige de 1 a 1000 caracteres visibles,
      no solo en blanco, queda asociado a su autor y a la opinión y acepta una
      clave de idempotencia para que un doble envío no cree dos comentarios. La
      lista de comentarios usa el mismo cursor que el feed, con orden estable por
      fecha e ID, y distingue lista vacía de error.
    responsibilities:
      - Me gusta idempotentes y sus contadores.
      - Comentarios con validación y protección de doble envío.
      - Listado de comentarios paginado.
    depends_on:
      - component: AccountComponent
        interaction: Resuelve el autor del comentario y valida la cuenta que reacciona.
        style: sync
      - component: OpinionComponent
        interaction: Valida la opinión y recalcula sus contadores.
        style: sync
    dependents:
      - component: ActivityComponent
        interaction: Lee me gusta y comentarios para la actividad pública.
      - component: HttpApiComponent
        interaction: Expone me gusta y comentarios bajo /api/v1.
    external_dependencies:
      - name: PostgreSQL
        kind: database
        purpose: Persistencia de me gusta y comentarios.
    entities:
      - name: Like
        identifier: opinionId y userId
        attributes: [opinionId, userId, createdAt]
        references:
          - entity: Opinion
            owned_by: OpinionComponent
            relationship: cada me gusta apunta a una opinión
          - entity: User
            owned_by: AccountComponent
            relationship: cada me gusta pertenece a una cuenta
      - name: Comment
        identifier: id
        attributes: [id, opinionId, authorId, text, createdAt]
        references:
          - entity: Opinion
            owned_by: OpinionComponent
            relationship: cada comentario pertenece a una opinión
          - entity: User
            owned_by: AccountComponent
            relationship: cada comentario pertenece a una cuenta autora

  - name: FollowComponent
    summary: Relaciones de seguimiento entre cuentas.
    behaviour: >
      Seguir y dejar de seguir son idempotentes y existe como máximo una relación
      por par de cuentas; la base impide seguirse a sí mismo. Las listas de
      seguidores y seguidos usan el mismo cursor que el feed y devuelven perfiles
      públicos sin secretos. Seguir a alguien no filtra el feed: el feed sigue
      siendo global.
    responsibilities:
      - Seguir y dejar de seguir sin duplicados ni auto-seguimiento.
      - Listar seguidores y seguidos con cursor estable.
    depends_on:
      - component: AccountComponent
        interaction: Valida las cuentas y devuelve perfiles públicos.
        style: sync
    dependents:
      - component: ActivityComponent
        interaction: Lee los seguimientos vigentes para la actividad pública.
      - component: HttpApiComponent
        interaction: Expone seguimientos bajo /api/v1.
    external_dependencies:
      - name: PostgreSQL
        kind: database
        purpose: Persistencia de las relaciones de seguimiento.
    entities:
      - name: Follow
        identifier: followerId y followeeId
        attributes: [followerId, followeeId, createdAt]
        references:
          - entity: User
            owned_by: AccountComponent
            relationship: cada seguimiento une una cuenta seguidora con una seguida

  - name: ActivityComponent
    summary: Proyección de solo lectura de la actividad pública de una cuenta.
    behaviour: >
      Deriva la actividad de la cuenta consultada en el momento de la lectura:
      publicación y edición desde las opiniones (la edición se muestra cuando la
      fecha de actualización es posterior a la de creación), me gusta y
      comentarios desde las interacciones, y seguimiento desde las relaciones
      vigentes. No muestra los «dejar de seguir» ni los me gusta retirados: esas
      acciones no forman parte de la actividad pública de esta versión. Mezcla
      las acciones, las ordena de más reciente a más antigua con el ID como
      desempate y las pagina con el mismo cursor que el feed. No escribe nada ni
      posee entidades: si una acción deja de existir, deja de aparecer.
    responsibilities:
      - Componer la actividad pública de una cuenta desde otros componentes.
      - Aplicar el mismo cursor, orden y estados que el feed.
    depends_on:
      - component: OpinionComponent
        interaction: Lee publicaciones y ediciones.
        style: sync
      - component: EngagementComponent
        interaction: Lee me gusta y comentarios.
        style: sync
      - component: FollowComponent
        interaction: Lee los seguimientos vigentes.
        style: sync
    dependents:
      - component: HttpApiComponent
        interaction: Expone la actividad bajo /api/v1.
    external_dependencies: []
    entities: []

  - name: HttpApiComponent
    summary: Superficie HTTP /api/v1 del servicio.
    behaviour: >
      Registra las rutas bajo /api/v1 y valida cuerpo y consulta con los esquemas
      Zod compartidos antes de llamar a ningún componente. Aplica CORS, helmet,
      límite de peticiones y la comprobación de JWT según la ruta. Traduce cada
      error de dominio al sobre de error en español con el campo responsable y un
      código estable, sin stack traces ni mensajes en inglés. Compone las vistas
      de respuesta (por ejemplo, el autor público de una opinión) sin duplicar
      reglas de negocio. Sirve OpenAPI y Swagger UI solo fuera de producción y
      expone la ruta de salud que informa del estado de PostgreSQL.
    responsibilities:
      - Contratos de entrada y salida y validación en el servidor.
      - Autenticación por ruta y traducción de errores al español.
      - Documentación OpenAPI y ruta de salud.
    depends_on:
      - component: AccountComponent
        interaction: Cuentas, sesión, perfil y borrado.
        style: sync
      - component: OpinionComponent
        interaction: Obras, opiniones y feed.
        style: sync
      - component: EngagementComponent
        interaction: Me gusta y comentarios.
        style: sync
      - component: FollowComponent
        interaction: Seguimientos.
        style: sync
      - component: ActivityComponent
        interaction: Actividad pública.
        style: sync
      - component: ContractsComponent
        interaction: Esquemas Zod y tipos de petición y respuesta.
        style: sync
    dependents:
      - component: MobileClientComponent
        interaction: Consume /api/v1 por HTTP.
    external_dependencies:
      - name: PostgreSQL
        kind: database
        purpose: Sonda de salud y conexión del servicio.

  - name: ContractsComponent
    summary: Esquemas Zod y tipos TypeScript compartidos.
    behaviour: >
      Es la única fuente de los esquemas de petición, respuesta y error que
      comparten el servicio y la app. No depende de React ni de red, publica los
      tipos desde la raíz y los esquemas desde ./schemas para no arrastrar
      runtime al bundle móvil, y mantiene una sola definición de paginación,
      vistas de sesión, vistas sociales y sobre de error.
    responsibilities:
      - Definir y versionar los contratos compartidos.
    depends_on: []
    dependents:
      - component: HttpApiComponent
        interaction: Valida y documenta con los mismos esquemas.
      - component: MobileClientComponent
        interaction: Tipa las peticiones y respuestas del adaptador.
    external_dependencies: []
    entities: []

  - name: MobileClientComponent
    summary: Adaptador HTTP de la app y respaldo local de solo lectura.
    behaviour: >
      Implementa los puertos que consumen las pantallas llamando a /api/v1 y
      traduce SessionView y UserView a la sesión de la app. Renueva la sesión en
      silencio antes de una acción cuando hace falta. Traduce cada fallo a un
      mensaje en español, en lenguaje llano, con la acción «Reintentar», y
      conserva lo escrito cuando el envío falla. Si el servicio no responde,
      sirve el respaldo local en solo lectura, bloquea publicar, comentar, dar me
      gusta y seguir, y sustituye el respaldo por datos frescos al reintentar sin
      reinicio manual. Nunca envía a la API un token de Spotify: el PKCE y el
      token siguen en el dispositivo.
    responsibilities:
      - Traducir la API a los puertos de la app.
      - Errores en español y respaldo local de solo lectura.
      - Renovación silenciosa de la sesión.
    depends_on:
      - component: ContractsComponent
        interaction: Tipos y esquemas de petición y respuesta.
        style: sync
      - component: HttpApiComponent
        interaction: Llama a /api/v1 por HTTP.
        style: sync
    dependents: []
    external_dependencies:
      - name: expo-secure-store
        kind: other
        purpose: Guarda la sesión y el token de Spotify en el dispositivo.
```

## Component Diagram

```mermaid
flowchart LR
  mobile["MobileClientComponent"]
  http["HttpApiComponent"]
  account["AccountComponent"]
  opinion["OpinionComponent"]
  engagement["EngagementComponent"]
  follow["FollowComponent"]
  activity["ActivityComponent"]
  contracts["ContractsComponent"]

  mobile --> contracts
  mobile -->|HTTP| http
  http --> contracts
  http --> account
  http --> opinion
  http --> engagement
  http --> follow
  http --> activity
  opinion --> account
  engagement --> account
  engagement --> opinion
  follow --> account
  activity --> opinion
  activity --> engagement
  activity --> follow
```

Text fallback: la app usa el adaptador móvil, que depende de los contratos y llama por HTTP a la superficie del servicio; la superficie compone cuentas, opiniones, interacciones, seguimientos y actividad sobre los contratos compartidos; opiniones, interacciones y seguimientos resuelven la cuenta autora o consultada, y la actividad lee de los tres.

## Component Summary

| Componente | Propósito | Depende de | Dependientes | Entidades que posee |
|---|---|---|---|---|
| `AccountComponent` | Identidad, sesión y datos personales | — | Opinion, Engagement, Follow, HttpApi | User, RefreshToken, ConsentRecord |
| `OpinionComponent` | Obras, opiniones y feed global | Account | Engagement, Activity, HttpApi | Work, Opinion |
| `EngagementComponent` | Me gusta y comentarios | Account, Opinion | Activity, HttpApi | Like, Comment |
| `FollowComponent` | Seguimientos | Account | Activity, HttpApi | Follow |
| `ActivityComponent` | Actividad pública derivada | Opinion, Engagement, Follow | HttpApi | — |
| `HttpApiComponent` | Superficie `/api/v1` | Account, Opinion, Engagement, Follow, Activity, Contracts | MobileClient | — |
| `ContractsComponent` | Contratos compartidos | — | HttpApi, MobileClient | — |
| `MobileClientComponent` | Adaptador de la app y respaldo | Contracts, HttpApi | — | — |

## Entity Ownership

| Entidad | Componente dueño | Identificador | Atributos | Referencias |
|---|---|---|---|---|
| `User` | `AccountComponent` | `id` | handle, displayName, passwordHash, bio, avatarUrl, createdAt, updatedAt, deletedAt | — |
| `RefreshToken` | `AccountComponent` | `id` | tokenHash, familyId, expiresAt, revokedAt, createdAt | — |
| `ConsentRecord` | `AccountComponent` | `id` | noticeVersion, acceptedAt | — |
| `Work` | `OpinionComponent` | `workId` | type, title, artist, createdAt | — |
| `Opinion` | `OpinionComponent` | `id` | authorId, workId, rating, text, createdAt, updatedAt | User (`AccountComponent`) |
| `Like` | `EngagementComponent` | `opinionId` + `userId` | createdAt | Opinion (`OpinionComponent`), User (`AccountComponent`) |
| `Comment` | `EngagementComponent` | `id` | opinionId, authorId, text, createdAt | Opinion (`OpinionComponent`), User (`AccountComponent`) |
| `Follow` | `FollowComponent` | `followerId` + `followeeId` | createdAt | User (`AccountComponent`) |

## External Dependencies

| Componente | Dependencia | Tipo | Propósito |
|---|---|---|---|
| `AccountComponent` | PostgreSQL | base de datos | Cuentas, refresh y consentimiento |
| `OpinionComponent` | PostgreSQL | base de datos | Obras y opiniones |
| `EngagementComponent` | PostgreSQL | base de datos | Me gusta y comentarios |
| `FollowComponent` | PostgreSQL | base de datos | Seguimientos |
| `HttpApiComponent` | PostgreSQL | base de datos | Sonda de salud y conexión del servicio |
| `MobileClientComponent` | expo-secure-store | otro | Sesión y token de Spotify en el dispositivo |

## Rationale

| Componente | Por qué es un bloque separado |
|---|---|
| `AccountComponent` | Ciclo de vida propio (identidad y sesión) y custodia de los datos personales; cambia por reglas de seguridad y cumplimiento, no por el contenido social. |
| `OpinionComponent` | Es el contenido central y posee la caché de presentación de la obra; cambia cuando cambian las reglas de publicación o el feed. |
| `EngagementComponent` | Reacciones con reglas de idempotencia y contadores propias, distintas de la publicación y del grafo social. |
| `FollowComponent` | Grafo social con su propia restricción de unicidad y su propia consulta de listas. |
| `ActivityComponent` | Proyección sin datos propios: cambia cuando cambia la definición de actividad, no cuando cambia el contenido; mantenerla aparte evita escribir eventos en cada mutación. |
| `HttpApiComponent` | Capa adaptadora: cambia con el contrato público y el formato de error, no con las reglas de negocio. |
| `ContractsComponent` | Biblioteca compartida con dos consumidores (servicio y app) y versionado propio; su cambio obliga a recompilar ambos lados. |
| `MobileClientComponent` | Adaptador del cliente: cambia con la app y con el estado de conexión, no con el servidor. |

**Descomposición alternativa rechazada.** Se consideraron seis componentes (unir me gusta, comentarios y seguimientos en un solo bloque social) y diez (separar cuentas de sesión y separar me gusta de comentarios). Se eligió la de ocho porque el bloque social único mezclaría tres ciclos de cambio y dos restricciones de unicidad distintas, y la de diez fragmentaría cuentas y sesión, que comparten el mismo ciclo de seguridad. El detalle está en `decisions.md` (ADR-004).
