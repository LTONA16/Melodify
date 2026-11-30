# Especificación funcional — u2-contracts

> Proveniencia: `unit-of-work.md` (U2, C2 y alcance de la biblioteca compartida), `unit-of-work-story-map.md` (U2 sin historias asignadas), `stories.md` (no aplica a U2; no se inventan criterios de aceptación), `requirements.md` (FR1–FR9 y NFR1–NFR10), `components.md` (`ContractsComponent`, `HttpApiComponent`, `MobileClientComponent`) y `contract-summary.md` (C2 y C4).

## Propósito y alcance

U2 entrega un contrato compartido y habilitador: describe la forma de entradas, salidas, errores, paginación y vistas que usarán el servicio HTTP y la app. No implementa pantallas, rutas, bases de datos ni efectos de negocio. Por eso no hay `frontend-components.md`: la unidad es de tipo `library`, no de interfaz.

La fuente de verdad de las formas está en `entities.md`; la fuente de verdad de las decisiones está en `rules.md`. Este documento es la fuente de verdad de los flujos ordenados y de las transiciones de estado de las formas contractuales. Los diagramas y la tabla de reglas de aquí son vistas derivadas para lectura.

## Fronteras y consumidores

- `ContractsComponent` publica tipos por la raíz del paquete y esquemas de validación por el subpath declarado en C2. No importa interfaz, red ni almacenamiento.
- `HttpApiComponent` valida cuerpo y consulta con las formas compartidas antes de invocar reglas de dominio y compone respuestas con las mismas formas.
- `MobileClientComponent` usa los tipos para construir y leer respuestas; la lógica de portada, catálogo y Spotify permanece en la app y no entra en el contrato.
- U3, U4 y U5 consumen este paquete con las mismas formas; las reglas aditivas permiten que convivan alias antiguos con los nombres canónicos sin romper dispositivos ya instalados.

## Flujos funcionales

### WF-1: Registro con consentimiento y apertura de sesión

1. El cliente envía `RegisterInput` con handle, displayName, password y consentAccepted.
2. El servidor normaliza el handle a minúsculas y valida formato, longitud, contraseña y consentimiento con BR1.1, BR1.2 y BR1.3.
3. Si alguna validación falla, devuelve `ErrorEnvelope` con mensaje en español y campo responsable según BR2.1.
4. Si pasa, el servicio crea la cuenta con evidencia de consentimiento y emite `SessionView` con `UserView`, access token, refresh token y `expiresIn`, sin secretos de almacenamiento según BR1.4.
5. El cliente conserva la sesión solo en el ámbito que corresponde al dispositivo; el contrato no transporta correo ni datos de Spotify.

### WF-2: Acceso y renovación de sesión

1. El cliente envía `LoginInput` o `RefreshInput`.
2. El servidor valida la forma y aplica la política de credenciales; el handle se normaliza antes de buscar la cuenta.
3. Una credencial inválida produce un error único en español, sin distinguir secretos internos ni filtrar estado de la cuenta.
4. Una renovación válida emite un nuevo `SessionView`; la forma nunca incluye hash de refresh, familia ni fechas internas de revocación.

### WF-3: Componer y consumir un error

1. Ocurre una invalidación, ausencia de recurso, conflicto o fallo interno.
2. El servidor elige un código estable, redacta un mensaje en español y marca el campo responsable cuando existe.
3. Devuelve `ErrorEnvelope` con `error.field` como forma canónica; si un consumidor antiguo espera `error.details[]`, el contrato puede acompañar el mismo mensaje como alias opcional según BR6.3.
4. La app muestra el mensaje y ofrece «Reintentar» cuando la acción es recuperable, sin exponer códigos técnicos ni trazas.

### WF-4: Publicar una opinión

1. El cliente envía `OpinionInput` con obra, valoración y texto.
2. El servidor valida tipo y opacidad de la obra con BR4.1, rango y paso de valoración y límites de texto con BR4.2.
3. La obra se conserva tal cual llegó: sin normalizar el ID externo, sin consultar un catálogo externo y sin rellenar metadatos desde el backend.
4. El servicio persiste la opinión y devuelve `OpinionView` con author, contadores y campos derivados calculados para la cuenta que mira según BR4.3.
5. La app decide la portada con su catálogo; `OpinionView` no incluye `coverUrl`.

### WF-5: Editar una opinión propia

1. El cliente envía de nuevo `OpinionInput` sobre una opinión existente.
2. El servidor comprueba propiedad y estado vigente; el contrato no acepta `author`, contadores ni marcas derivadas como entrada.
3. Valora rating y texto con las mismas reglas de publicación; no reescribe la obra.
4. Devuelve la misma forma `OpinionView` con `updatedAt` recalculado y `createdAt` inmutable.

### WF-6: Comentar una opinión

1. El cliente envía `CommentInput` con texto y, si quiere proteger el doble envío, una clave de idempotencia estable.
2. El servidor valida longitud y no blanco según BR5.1 y comprueba que la opinión existe y está vigente.
3. Con la misma clave y el mismo envío lógico, el efecto converge en un solo comentario; sin clave, el contrato no promete idempotencia.
4. Devuelve `CommentView` con author, opinionId y createdAt; la clave no aparece en la vista.

### WF-7: Alternar un me gusta

1. El cliente pide alternar el me gusta de una opinión.
2. El servidor aplica el cambio de forma idempotente y calcula `likeCount` y `likedByMe` contra la cuenta que mira según BR5.2 y BR4.3.
3. Devuelve `ToggleResult` con el estado final.
4. Si se consulta la lista, devuelve `LikeList` con elementos `LikeView`; un me gusta retirado no genera actividad nueva.

### WF-8: Seguir o dejar de seguir

1. El cliente pide alternar el seguimiento de un autor.
2. El servidor impide el autoseguimiento y aplica el cambio de forma idempotente.
3. Devuelve `ToggleResult` con `followedByMe`, `followerCount` y `viewerFollowingCount` derivados.
4. Las vistas `AuthorView` y `AuthorDetailView` recalculan `followedByMe` para cada persona que mira; nunca persisten ese valor como dato del autor.

### WF-9: Leer una colección paginada

1. El cliente solicita la primera página sin cursor o continúa reenviando un `nextCursor` opaco.
2. El servidor interpreta el cursor, aplica orden determinista y acota el límite a 1–50 con valor por defecto 20 según BR3.1.
3. Devuelve `CursorPage` con `items` y `nextCursor`; la lista vacía con `nextCursor: null` es válida según BR3.2.
4. El cliente nunca construye ni interpreta el cursor y se detiene cuando `nextCursor` es `null`.

### WF-10: Leer la actividad pública

1. El cliente pide la actividad de una cuenta con paginación.
2. El servidor proyecta el estado actual: creación o edición de opinión, me gusta vigente, comentario vigente y seguimiento vigente.
3. Cada elemento se entrega como `ActivityView` con `kind`, `createdAt` y un `subject` de solo datos públicos según BR5.3.
4. Las acciones retiradas no aparecen; la actividad es una proyección de lectura, no un evento persistido.

### WF-11: Comprobar salud

1. El cliente o la verificación local consulta la ruta pública.
2. El servicio comprueba PostgreSQL y devuelve `HealthResponse` con `status`, `version` y `database`, sin datos de cuentas ni secretos según BR7.1.
3. Una base caída se expresa como `degraded` con `database: down`, no como una respuesta ambigua.

### WF-12: Consumir el paquete desde servicios y dispositivos

1. Un consumidor que solo necesita tipos importa la raíz del paquete; uno que valida datos importa el subpath de esquemas.
2. El paquete no arrastra interfaz, cliente HTTP ni acceso a red, según BR2.3.
3. Los alias mencionados en BR6.3 se tratan como opcionales y transitorios; el código nuevo escribe `id`, `work` y `field`.
4. Un cambio incompatible no se publica bajo `/api/v1`: se reserva para `/api/v2` según BR6.2.

## Máquinas de estado contractuales

### Ciclo de una forma compartida

```mermaid
stateDiagram-v2
    [*] --> Propuesta
    Propuesta --> Publicada : validar y publicar
    Publicada --> Extendida : anadir campo opcional o alias
    Extendida --> Publicada : publicar cambio aditivo
    Publicada --> Sustituida : cambio incompatible
    Sustituida --> [*]
```

`Propuesta` es una forma diseñada pero no publicada. `Publicada` puede crecer sin romper consumidores. `Extendida` es el estado temporal mientras se publica un cambio aditivo. `Sustituida` solo se alcanza ante un cambio incompatible y obliga a nueva versión de API.

Texto alternativo: `inicio → propuesta → publicada → extendida → publicada`, y desde `publicada` a `sustituida → fin` cuando el cambio no es compatible.

### Ciclo de una página

```mermaid
stateDiagram-v2
    [*] --> Primera
    Primera --> ConSiguiente : hay mas elementos
    Primera --> Fin : coleccion vacia o una pagina
    ConSiguiente --> ConSiguiente : reenviar cursor opaco
    ConSiguiente --> Fin : nextCursor es null
    Fin --> [*]
```

`Primera` es la consulta sin cursor. `ConSiguiente` significa que el servidor entregó un cursor válido que el cliente solo reenvía. `Fin` se alcanza cuando `nextCursor` es `null`, incluso si la lista está vacía.

Texto alternativo: `inicio → primera`; desde `primera` se va a `conSiguiente` si quedan elementos o a `fin` si no; `conSiguiente` puede repetirse y termina en `fin` cuando `nextCursor` es `null`.

### Ciclo de una respuesta fallida

```mermaid
stateDiagram-v2
    [*] --> EntradaValidada
    EntradaValidada --> Fallo : validacion o regla rechazada
    EntradaValidada --> Exito : todas las reglas pasan
    Fallo --> ErrorEntregado : sobre unico con mensaje en español
    ErrorEntregado --> Reintento : accion recuperable
    Reintento --> EntradaValidada
    Exito --> [*]
```

`Fallo` no es una excepción expuesta: convierte en `ErrorEntregado`. `Reintento` vuelve a la entrada validada y solo existe para fallos recuperables.

Texto alternativo: `inicio → entradaValidada`; de allí a `éxito → fin` o a `fallo → errorEntregado → reintento → entradaValidada`.

## Diagrama entidad-relación derivado

Fuente: bloque `entities` de `entities.md`; este diagrama es solo una vista de lectura.

```mermaid
erDiagram
    RegisterInput ||--o| SessionView : emite
    LoginInput ||--o| SessionView : emite
    RefreshInput ||--o| SessionView : emite
    SessionView ||--|| UserView : contiene
    UserView ||--o| AuthorView : publica_como
    AuthorView ||--o{ OpinionView : escribe
    AuthorView ||--o{ CommentView : escribe
    WorkView ||--o{ OpinionView : aparece_en
    OpinionInput ||--|| OpinionView : produce
    OpinionView ||--o{ CommentView : recibe
    OpinionView ||--o{ LikeView : recibe
    CommentInput ||--|| CommentView : produce
    ToggleResult ||--o| AuthorView : confirma
    FollowingList ||--o{ AuthorView : contiene
    ActivityView }o--|| CursorPage : pagina
    ApiRequest ||--o| ErrorEnvelope : devuelve
    PaginationQuery ||--|| CursorPage : produce
```

Texto alternativo: las entradas de cuenta emiten una sesión que contiene un perfil; el perfil se publica como autor y el autor escribe opiniones y comentarios; una obra aparece en varias opiniones; una opinión recibe comentarios y me gusta; las listas contienen autores; la actividad se pagina; una petición puede devolver un sobre de error; una consulta de paginación produce una página.

## Resumen derivado de reglas

| Grupo | Reglas | Efecto observable |
|---|---|---|
| Cuentas y sesión | BR1.1–BR1.4 | Handle normalizado de 3 a 30, consentimiento afirmativo, contraseña segura y sesión sin estado interno. |
| Errores y validación | BR2.1–BR2.3 | Un sobre de error en español, una sola fuente de formas y paquete sin React ni red. |
| Paginación | BR3.1–BR3.2 | Cursor opaco, límite 1–50 con valor por defecto 20 y fin explícito. |
| Contenido y vistas | BR4.1–BR4.3 | Obra opaca, rating y texto acotados, campos derivados calculados por el servidor. |
| Interacciones | BR5.1–BR5.3 | Comentario acotado con idempotencia, estado final en alternancias y actividad vigente. |
| Tiempo y versionado | BR6.1–BR6.3 | Fechas ISO 8601 con zona, compatibilidad aditiva y aliases temporales. |
| Salud y privacidad | BR7.1–BR7.2 | Salud explícita y ausencia de secretos o datos personales innecesarios. |

## Integraciones y puntos de atención

- El servicio debe validar antes de dominio y responder con las mismas formas; la app debe tratar los aliases como opcionales y no depender de ellos para lógica nueva.
- El handle actual de 24 caracteres, el registro sin consentimiento y el sobre con `details[]` son deuda de compatibilidad: las reglas BR1.1, BR1.2 y BR6.3 fijan la convergencia hacia 30, consentimiento afirmativo y `field` canónico sin romper consumidores.
- `UserView.id`, `OpinionView.work` y `ErrorEnvelope.field` son nombres canónicos; `userId`, `workId`/`workTitle`/`workArtist` y `details[]` solo son puentes aditivos.
- Ninguna forma de este contrato autoriza a U2 a consultar Spotify, guardar tokens de Spotify ni incluir client secret; esas responsabilidades quedan fuera del paquete compartido.
- La verificación de este tramo no corresponde a U2: se ejecutará al cierre del Bolt con el comando aprobado en Construction.
