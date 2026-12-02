# Componentes de la app — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/functional-spec.md`: recorridos y máquinas de estado que estos componentes implementan.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/rules.md`: BR1.1–BR6.6.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/refined-mockups/interaction-spec.md`: props, estados, accesibilidad y ejemplos de uso de cada componente.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/refined-mockups/design-system-mapping.md`: reutilización, frontera `app/src/data/` y papel de `content-store` como respaldo.
- `apps/api/src/modules/{auth,me,users,opinions,engagement,feed,works,activity,health}/routes.ts`: rutas y cuerpos realmente publicados.
- `packages/contracts/src/{schemas,views}.ts` y `apps/api/src/lib/text.ts`: topes y rangos que la app valida antes de enviar.
- `app/src/bootstrap/{App.tsx,instances.ts,session.ts,shell-services.ts}`, `app/src/state/*`, `app/src/screens/*` (incluidas `detalle-obra`, `detalle-opinion`, `actividad` y `crear`) y `app/src/comments/createCommentsController.ts`: piezas existentes y sus puertos.
- `packages/app-session/src/*`, `packages/activity/src/types.ts`, `packages/design-system/src/models.ts` y `packages/content-store/src/store.ts`: contratos actuales que U5 evoluciona o envuelve.

## Jerarquía de componentes

```
App (punto de composición)
├── AuthGate (sesión de Melodify obligatoria para toda la cáscara)
│   ├── AccountForm / Acceso — estado signedOut o expired
│   └── Shell — estado signedIn
│       ├── AppHeader
│       ├── OfflineBanner (existente, ampliado con salud y bloqueo)
│       ├── pestañas
│       │   ├── Inicio → FeedList (existente, cursor + estados)
│       │   ├── Explorar → búsqueda de Spotify (intacta) + tarjetas de obra
│       │   ├── Crear → OpinionEditor (existente, envío real)
│       │   ├── Actividad → ActivityList (existente, cursor + estados)
│       │   └── Perfil → ProfileView (existente, identidad real)
│       └── pantallas apiladas
│           ├── DetalleObra (existente, desde Explorar o una tarjeta)
│           │   └── OpinionCard (compartida, existente)
│           └── DetalleOpinion (existente, desde una tarjeta)
│               ├── OpinionCard (compartida, existente)
│               └── CommentThread (existente, cursor + idempotencia)
└── ConfirmDeleteDialog (sobre la cáscara, cierra sesión al borrar)
```

**La sesión de Melodify es obligatoria para toda la cáscara.** Todas las rutas de lectura y escritura del contrato llevan `authenticate`, así que sin sesión no hay Inicio, ni Actividad, ni detalle que mostrar: `AuthGate` no es un guardián de botones, es la puerta de entrada. `signedOut` y `expired` pintan Acceso; `checking` pinta Acceso con el aviso de comprobación; `signedIn` pinta la `Shell`. La sesión de **Spotify** sigue siendo independiente y opcional: la app se recorre con la cuenta real de demostración (`demo`/`demo`) sembrada por el servicio (`SEED_DEMO`), Explorar y Crear funcionan con el catálogo de ejemplo y publicar no exige Spotify (regla afirmada en `project.md`). El respaldo local de BR5.1 solo es alcanzable con una sesión recordada, y así queda escrito.

U5 no crea pantallas nuevas: sustituye la fuente de datos de las ocho pantallas existentes (Inicio, Explorar, Crear, Actividad, Perfil, Acceso, Detalle de obra y Detalle de opinión) y añade la puerta de sesión `AuthGate`. La tarjeta de opinión sigue siendo el componente compartido de `app/src/components/` y ninguna pantalla la reimplementa.

## Capa de datos (`app/src/data/`)

La app es hoy síncrona sobre `ContentStore`; la API es asíncrona. U5 introduce la capa que traduce una cosa en la otra sin que las pantallas hablen HTTP. Vive en `app/src/data/` porque así lo fija `team.md` y lo confirma `design-system-mapping.md`; no se crea `packages/data-access`.

| Pieza | Responsabilidad | Depende de |
|---|---|---|
| `HttpClient` | Transporte puro: construir la petición a `/api/v1`, aplicar el límite de 10 s y clasificar la respuesta (`ok`, `validation`, `session`, `client`, `server`, `unreachable`). No conoce tokens ni sesión. | Configuración del servicio, logger |
| `AppSession` (evoluciona `packages/app-session`) | Único dueño de la sesión: guarda el par real y la instantánea de identidad (`userId`, `handle`, `displayName`, `startedAt`) en `expo-secure-store`, mantiene el acceso en memoria, **publica** `checking`/`signedIn`/`signedOut`/`expired` y ejecuta las llamadas de sesión (`POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`) con `HttpClient`, coalesciendo las renovaciones simultáneas en una sola. No conoce el contenido ni la API de opiniones. | Almacenamiento seguro, `HttpClient`, logger |
| `ApiClient` | Toda petición autenticada: pide el acceso a `AppSession` y, ante un `401`, invoca la renovación única de `AppSession` y repite la petición original una sola vez. Si la renovación se rechaza, `AppSession` ya ha borrado y publicado `expired`; si falla por red, el resultado es `unreachable` sin tocar la sesión. No se aplica a `login`, `refresh` ni `logout`, que van directos por `AppSession`. | `HttpClient`, `AppSession` |
| `SessionController` | Secuencia el arranque y la entrada: restaura el recuerdo, confirma con `GET /me` a través de `ApiClient` y decide qué se publica y en qué orden. No habla HTTP ni toca el almacenamiento por su cuenta. | `AppSession`, `ApiClient` |
| `ContentGateway` | Modelo de lectura suscrito por recurso (`loading`/`ready`/`empty`/`error`/`offline`), paginación por cursor y comandos asíncronos de contenido. | `ApiClient`, `ContentStore` (respaldo), `ServiceAvailability`, `ViewMapper`, `DraftStore` |
| `ServiceAvailability` | Sostiene `online`/`offline`/`retrying`, recibe el resultado de cada lectura y consulta `GET /health`. | `HttpClient` |
| `DraftStore` | Dueño de los borradores de acción por encima de la cáscara (BR4.8). | — |
| `ViewMapper` | Traducción pura de `UserView`, `OpinionView`, `CommentView`, `ActivityView` y páginas a las vistas de los puertos (BR3.6). | `@melodify/contracts` (solo tipos) |

**Por qué un `ContentGateway` y no un `ContentStore` remoto:** `ContentStore` responde de forma síncrona y su modelo es el de un almacén en memoria. Un almacén HTTP no puede responder igual sin mentir en el primer render. El gateway conserva la forma que las pantallas ya entienden —suscripción más instantánea— pero la instantánea lleva estado, y los comandos devuelven un resultado con código en vez de un valor inmediato. `ContentStore` no se toca: queda detrás como respaldo de solo lectura (BR5.1).

**Por qué la renovación vive en `AppSession` y el reintento en `ApiClient`:** `ApiClient` es el único punto por el que pasa toda petición autenticada, así que un solo reintento cubre feed, detalle, actividad, perfil y comandos. La renovación en sí pertenece a quien posee el par: `AppSession` la ejecuta con `HttpClient` y coalesce las peticiones concurrentes en una sola, de modo que cinco `401` simultáneos producen un único `POST /auth/refresh`. `HttpClient` no sabe de sesión y `AppSession` no conoce el contenido, así que no hay ciclo posible: `AppSession → HttpClient`; `ApiClient → AppSession, HttpClient`; `SessionController → AppSession, ApiClient`. La verificación del arranque usa el mismo camino, de modo que un `GET /me` con el acceso caducado se renueva igual que cualquier lectura.

**Qué pasa con la sesión que ya existe (`packages/app-session`):** no se crea una segunda máquina. `AppSession` se **evoluciona en el sitio** y sigue siendo la única instancia, construida en `app/src/bootstrap/session.ts` y suscrita por `App.tsx`:

- `SessionRecord` pasa de `{ authorId: "demo", startedAt }` a `{ userId, handle, displayName, accessToken, refreshToken }`; la validación al leer sigue siendo estricta y un registro inválido se descarta.
- `SessionView` pasa de dos estados (`signedIn`/`signedOut` con `remembered`) a cuatro: `checking`, `signedIn`, `signedOut`, `expired`, con la instantánea de identidad. `AuthGate` consume esa vista.
- `signIn` deja de comparar `demo`/`demo` en la app: llama a `POST /auth/login` con `HttpClient` y guarda el par (BR6.1). `signOut` llama a `POST /auth/logout` y borra; `refreshOnce()` sustituye el par y publica el resultado.
- `app/src/bootstrap/session.ts` mantiene la firma de creación pero cambia sus dependencias (almacenamiento seguro, `HttpClient`, logger); `App.tsx` conserva su `subscribeSession`; `ScreenDependencies.session` pasa a tipar la vista de cuatro estados. Ninguna pantalla construye su propia sesión.

Así, entrar o salir mueve una sola máquina y tanto la cáscara como la capa de datos ven el mismo estado.


## Componentes

### `AuthGate` (nuevo)

Puerta de la cáscara. Con sesión confirmada pinta `children`; sin ella, Acceso. No hay navegación paralela sin sesión.

| Prop | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| `session` | `checking` \| `signedIn` \| `signedOut` \| `expired` | sí | Estado publicado por `AppSession` |
| `identity` | `{ userId, handle, displayName }` o nulo | no | Instantánea del registro seguro, para nombrar a la persona al arrancar sin red |
| `onSignIn` | `(handle, password) => Promise<resultado>` | sí | Entrada real contra `POST /auth/login` |
| `children` | contenido | sí | La `Shell` completa |

| Estado | Cuándo | Qué se pinta |
|---|---|---|
| `checking` | arranque con par guardado | Acceso con «Comprobando tu sesión…»; no se pinta la cáscara |
| `signedOut` | sin par, o salida | Acceso limpio |
| `expired` | renovación rechazada | Acceso con «Tu sesión ha caducado. Vuelve a entrar.» y el handle ya escrito |
| `signedIn` | cuenta propia confirmada, o arranque sin red con sesión recordada | La `Shell`; si no hay red, con el respaldo y el aviso |

Accesibilidad: el aviso de caducidad se anuncia como alerta y el de comprobación como estado; el foco va al campo de handle al montar Acceso, y al botón de entrar solo cuando la sesión caduca.

### `OfflineBanner` (existente, se amplía)

Hoy refleja solo la red del dispositivo. Pasa a reflejar la disponibilidad del servicio, que es la que importa para decidir si se puede escribir.

| Prop | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| `available` | booleano | sí | `ServiceAvailability` en `online` |
| `retrying` | booleano | no | Comprobación en curso |
| `readOnly` | booleano | no | Bloquea las escrituras mientras falla |
| `onRetry` | acción | sí | Comprueba la salud y relanza la lectura |

Textos: oculto mientras el servicio responde; «El servicio no responde. Estás viendo contenido de ejemplo.» con «Reintentar» en `offline`; «Comprobando el servicio…» en `retrying`. El aviso va bajo la cabecera, nunca como modal, y no roba el foco al aparecer. Desaparece en cuanto una lectura responde, sin esperar a «Reintentar» (BR5.5).

### `FeedList` / Inicio (existente, cambia su fuente)

Recibe la página del gateway en lugar de la instantánea síncrona del almacén.

| Prop | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| `opinions` | lista de opiniones | sí | Página acumulada |
| `status` | `loading` \| `ready` \| `empty` \| `error` \| `offline` | sí | Estado del recurso |
| `cursor` | texto o nulo | no | Cursor siguiente |
| `onLoadMore` | acción | no | Pide la página siguiente |
| `onRetry` | acción | no | Repite la lectura |

- **Vacío:** «Todavía no hay opiniones. Publica la primera.» con acción «Publicar la primera opinión».
- **Parcial:** «Cargar más» visible solo con cursor; añade sin duplicar y conserva el orden.
- **Error:** aviso con «Reintentar»; nunca se confunde con el vacío.
- **Accesibilidad:** «Cargar más» y «Reintentar» alcanzables con Tab; el lector anuncia el número de elementos añadidos.

### `DetalleObra` (existente, cambia su fuente)

Pantalla apilada desde Explorar o desde una tarjeta. Es la que sostiene AC3.3.2, así que tiene contrato propio.

| Prop | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| `work` | `{ type, externalId, title, artist }` | sí | Identidad recibida; `externalId` se envía opaco |
| `opinions` | lista de opiniones | sí | Página acumulada de `/works/:type/:externalId/opinions` |
| `status` | estados del recurso | sí | Igual que el feed |
| `cursor` | texto o nulo | no | Cursor siguiente |
| `average` | número o nulo | no | Media de las opiniones cargadas |
| `onLoadMore` / `onRetry` | acciones | no | Página siguiente / repetición |

- **Cabecera:** título y artista tal como llegan en las opiniones; si aún no hay ninguna, los de la obra elegida en Explorar.
- **Media y recuento:** mientras quede cursor, «Media de las opiniones cargadas» y el número de cargadas; al agotar el cursor, «Media de las N opiniones» (BR6.3, BR6.6). Nunca se inventa un total.
- **Vacío:** «Todavía no hay opiniones de esta obra.» con acción «Publicar la primera opinión» que abre Crear con la obra precargada.
- **Error:** aviso con «Reintentar», distinto del vacío.

### `DetalleOpinion` y `CommentThread` (existentes, cambian su fuente)

`DetalleOpinion` recibe la opinión del recurso `opinion:<id>` y entrega a `CommentThread` su página de comentarios.

| Prop (`CommentThread`) | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| `comments` | lista de comentarios | sí | Página acumulada |
| `status` | estados del recurso | sí | Igual que el feed |
| `cursor` | texto o nulo | no | Cursor siguiente |
| `onSubmit` | acción asíncrona | sí | Envía texto validado y `idempotencyKey` |
| `onLoadMore` / `onRetry` | acciones | no | Página siguiente / repetición |

- **Orden:** el que llega del servicio (más reciente a más antiguo, empates por identificador); la app no reordena.
- **Vacío:** «Todavía no hay comentarios. Sé el primero en comentar.»
- **Envío:** el botón se deshabilita solo durante el envío; el compositor conserva el texto si falla y ofrece «Reintentar» con la misma clave.
- **Accesibilidad:** el compositor es un formulario etiquetado «Escribe un comentario»; tras publicar, el foco va al comentario nuevo; tras un error, al campo.

### `OpinionEditor` / Crear (existente, envío real)

| Prop | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| `workType` | `cancion` \| `album` \| `artista` | sí | Tipo de obra |
| `workId` | texto | sí | Identificador externo opaco, sin normalizar |
| `workTitle` / `workArtist` | texto | sí | Metadatos de la obra elegida en el catálogo |
| `rating` | número | sí | 0,5 a 5 en pasos de 0,5; sin valor no se envía |
| `review` | texto | sí | 1 a 2000 caracteres visibles |
| `mode` | `create` \| `edit` | no | Publicar o editar |
| `onSubmit` | acción asíncrona | sí | Envía datos válidos y devuelve resultado |

- **Envío:** el botón se deshabilita mientras dura; la pantalla sigue navegable; el texto y la valoración sobreviven a cualquier fallo.
- **Modo `edit`:** la obra no se reescribe. El editor reutiliza la opinión cargada para mostrar el título y el artista y envía a `PATCH /opinions/:id` **solo** `{ rating, text }`, porque `editOpinionBodySchema` es un `strictObject` sin `work` y mandarlo produciría `422`. En modo `create` sí envía `{ work, rating, text }` a `POST /opinions`.
- **Duplicado:** un `409` explica que ya hay una opinión de esa obra para esa cuenta y ofrece editarla en lugar de reintentar la creación (BR4.6). La creación no lleva clave de idempotencia: la unicidad de autor y obra es la que protege.
- **Accesibilidad:** grupo de valoración etiquetado y anunciado como número; el foco va al campo inválido tras un error.

### `ActivityList` / Actividad (existente, cambia su fuente)

| Prop | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| `sections` | lista de grupos por día | sí | Derivada de la página acumulada |
| `status` | estados del recurso | sí | Igual que el feed |
| `cursor` | texto o nulo | no | Cursor siguiente |
| `onLoadMore` / `onRetry` | acciones | no | Página siguiente / repetición |

- **Mapeo:** la tabla fija los cinco `kind` de la app y sus textos. Los tres actuales de `packages/activity` se renombran porque sus textos invertían el sentido (la actividad pública es lo que hizo la cuenta, no lo que recibió).

| `kind` del servicio | `kind` de la app | Campos que copia | Texto |
|---|---|---|---|
| `opinion_created` | `opinionCreated` | `subject.opinionId`, `subject.work.title` | «Publicaste una opinión de {obra}» |
| `opinion_edited` | `opinionEdited` | `subject.opinionId`, `subject.work.title` | «Editaste tu opinión de {obra}» |
| `liked` | `opinionLiked` | `subject.opinionId`, `subject.work.title` | «Te gustó una opinión de {obra}» |
| `commented` | `opinionCommented` | `subject.opinionId`, `subject.work.title`, `subject.text` | «Comentaste una opinión de {obra}» |
| `followed` | `followed` | `subject.handle`, `subject.displayName` | «Empezaste a seguir a @{handle}» |

- **Agrupación:** la app agrupa por día (hoy, ayer, fecha) conservando el orden recibido; el servicio no agrupa.
- **Modelo:** `ActivityEventKind` de `packages/activity` pasa a `opinionCreated \| opinionEdited \| opinionLiked \| opinionCommented \| followed` (se retiran `ownOpinion`, `likeReceived` y `commentReceived`) y `ActivityEventSummary` de `packages/design-system` toma los mismos cinco; `ActivityRow` gana icono y descripción para `opinionEdited` y `followed`. El evento de la app queda con `opinionId?`, `workTitle?`, `excerpt?`, `subjectHandle?` y `subjectName?`, todos opcionales, y un `subjectId` interno solo para derivar `eventId` (`kind:createdAt:commentId|opinionId|authorId`). Las pruebas de tres tipos se reescriben para los cinco.
- **Sujeto ausente o `kind` desconocido:** el evento se descarta en silencio; no se pinta una fila vacía ni se rompe la lista.
- **Vacío:** «Todavía no hay actividad pública.»; **error:** aviso con «Reintentar».

### `ProfileView` (existente, identidad real)

- **Propio:** dos lecturas del servicio. `GET /me` (`UserView`) trae `handle`, `displayName`, `bio` y `avatarUrl` y sostiene la edición y el borrado; `GET /users/:handle` (`AuthorDetailView`, con el handle propio) trae `opinionCount`, `followingCount` y `followedByMe` y sostiene los contadores. `GET /me` no publica contadores y el contrato no tiene `followerCount`, así que el perfil no pinta «N seguidores». Recursos del gateway: `profile-me` y `profile:<handle>`, ambos refrescados tras `PATCH /users/me`, tras publicar o editar una opinión y tras seguir o dejar de seguir.
- **Lista de opiniones:** se retira «Mis opiniones» del Perfil. No hay ruta que devuelva las opiniones de un autor y el alcance no la añade; el perfil queda en identidad, contadores, tarjeta de Spotify y acciones.
- **Ajeno:** lee `GET /users/:handle` y solo ofrece seguir; ningún control de edición.
- **Vacío:** perfil sin biografía ni avatar es un estado normal, no un error.
- **Avatar:** referencia de texto; si no hay, se usa la inicial, igual que en la tarjeta.

### `AccountForm` / Acceso (existente, validación real)

- Envía las credenciales al adaptador y decide con el código de respuesta; no compara credenciales en la app.
- El error de credenciales se pinta bajo Contraseña; el de servicio, bajo el botón con «Reintentar», sin borrar ningún campo.
- El botón no se deshabilita al fallar: «Reintentar» repite la entrada con lo escrito. La contraseña se envía sin recortar espacios.

### `ConfirmDeleteDialog` (existente, conecta borrado)

Confirma el borrado de cuenta contra `DELETE /users/me`. En éxito, cierra la sesión y vuelve a Acceso; en fallo, muestra el mensaje en español y deja cerrar sin borrar. El texto explica el plazo máximo de 30 días antes de confirmar.

## Cambios en el sistema de diseño

U5 no crea componentes visuales nuevos; amplía los compartidos que ya usan las pantallas:

| Pieza | Hoy | En U5 | Por qué |
|---|---|---|---|
| `RatingValue` (`packages/design-system/src/models.ts`) | `0 \| 1 \| 2 \| 3 \| 4 \| 5` | los once valores `0, 0.5, 1 … 5` | el contrato admite 0,5–5 en pasos de 0,5 (BR3.7) |
| `RatingInput` | cinco estrellas, `onChange(star)`, `Math.round` | cada estrella con dos zonas táctiles que emiten 0,5 y 1; `accessibilityValue={{ min: 0, max: 5, now }}` y etiqueta «4,5 de 5» | se puede elegir medio paso y el lector lo anuncia |
| `RatingStars` | `Math.round(rating)` y glifos llenos/vacíos | sin redondeo: media estrella se pinta recortando el glifo lleno al 50 % sobre el vacío; `showValue` escribe el número con coma decimal | la lectura no miente sobre lo que se guardó |
| `ActivityEventSummary.kind` | tres valores | cinco (tabla de `ActivityList`) | la actividad del servicio tiene cinco `kind` |

Los cambios son aditivos en el paquete compartido: las pruebas de `RatingInput`, `RatingStars` y `ActivityRow` se amplían en el mismo Bolt, no se sustituyen por pruebas nuevas que ignoren las anteriores.

## Borradores (`DraftStore`)

`DraftStore` vive en el punto de composición, por encima de `AuthGate`, y por eso sobrevive a la vuelta a Acceso. Guarda, por acción, `{ texto, rating, obra, idempotencyKey }`, con la clave solo cuando la acción la lleva (comentarios), y se descarta al confirmar el envío, al cambiar de cuenta (BR6.5) o cuando la persona lo borra. Nunca se escribe en el almacenamiento seguro ni se envía a la API hasta que la persona confirma (BR4.8). `OpinionEditor` y `CommentThread` leen su borrador al montarse, así que tras reautenticar la persona encuentra lo que escribió y confirma con lo que conservó el borrador.

## Validación de formularios

| Campo | Regla | Mensaje |
|---|---|---|
| Handle (acceso) | no vacío; el servicio exige 3–30 letras, números o guion bajo | «Escribe tu handle.» |
| Contraseña (acceso) | no vacía, sin recortar | «Escribe tu contraseña.» |
| Nombre visible (editar perfil) | 1–40 caracteres | «Escribe un nombre visible de hasta 40 caracteres.» |
| Valoración | 0,5–5 en pasos de 0,5 | «Elige una valoración entre 0,5 y 5 estrellas.» |
| Reseña | 1–2000 caracteres visibles | «La reseña debe tener entre 1 y 2000 caracteres.» |
| Comentario | 1–1000 caracteres visibles | «El comentario debe tener entre 1 y 1000 caracteres.» |
| Biografía | 1–300 caracteres visibles | «La biografía debe tener entre 1 y 300 caracteres.» |

U5 no tiene flujo de alta: las pantallas de registro son de U3 y aquí no se duplican, así que la tabla no valida handle nuevo ni contraseña nueva. La validación se dispara al abandonar el campo y al confirmar, nunca en cada pulsación. Los topes y el rango se toman del contrato (`ratingSchema`, `opinionInputSchema`, `commentInputSchema`, `displayNameSchema`, `MAX_BIO_CHARS`), no de `MAX_OPINION_LENGTH` ni `MAX_COMMENT_LENGTH` de `content-store`: esas constantes son del catálogo de ejemplo (500 y 300) y no rigen contra la API. La app valida lo que rechazaría el contrato, pero el mensaje que se pinta es el del servicio cuando responde `422`.

## Puntos de integración con la API

| Operación de la app | Ruta | Disparador | Efecto en el modelo de lectura |
|---|---|---|---|
| Confirmar sesión | `GET /me` | arranque con par guardado | Publica la identidad; reinicia el contenido |
| Entrar | `POST /auth/login` | Acceso | Guarda el par y publica `signedIn` |
| Renovar | `POST /auth/refresh` | `401` de una operación (bucle de `ApiClient`) | Sustituye el par y repite una vez |
| Salir | `POST /auth/logout` | «Cerrar sesión» | Borra el par y vacía el contenido |
| Feed | `GET /feed` | Inicio | Recurso `feed` |
| Opiniones de una obra | `GET /works/:type/:externalId/opinions` | Detalle de obra | Recurso `work:<type>:<id>` |
| Una opinión | `GET /opinions/:id` | Detalle de opinión | Recurso `opinion:<id>` |
| Comentarios | `GET /opinions/:id/comments` | Detalle de opinión | Recurso `comments:<id>` |
| Actividad | `GET /users/:handle/activity` | Actividad | Recurso `activity:<handle>` |
| Perfil propio (editable) | `GET /me` → `UserView` | Perfil | Recurso `profile-me`: `handle`, `displayName`, `bio`, `avatarUrl`; sin contadores |
| Perfil y contadores | `GET /users/:handle` → `AuthorDetailView` | Perfil propio y ajeno | Recurso `profile:<handle>`: `opinionCount`, `followingCount`, `followedByMe` |
| Publicar | `POST /opinions` con `{ work, rating, text }` | Crear | Inserta en `feed` y en `work:<type>:<id>`; sin clave, el `409` protege el duplicado |
| Editar opinión | `PATCH /opinions/:id` con `{ rating, text }` | Editar | Sustituye la opinión en todos los recursos que la contienen; la obra no se reenvía |
| Comentar | `POST /opinions/:id/comments` con `idempotencyKey` en el cuerpo (1–128 caracteres) | CommentThread | Añade a `comments:<id>` y sube el contador |
| Me gusta | `PUT`/`DELETE /opinions/:id/like` | tarjeta | Actualiza contador y marca en todas las copias |
| Seguir | `PUT`/`DELETE /users/:handle/follow` | tarjeta o perfil | Actualiza marca y contadores |
| Editar perfil | `PATCH /users/me` | Perfil propio | Sustituye la vista de perfil |
| Borrar cuenta | `DELETE /users/me` | ConfirmDeleteDialog | Cierra la sesión y vacía el contenido |
| Salud | `GET /health` | «Reintentar» | Cambia `online`/`offline` |

Reglas de la costura:

- Una sola instancia de cada pieza, construida en `app/src/bootstrap/` y entregada a las pantallas como ya hace `ScreenDependencies`; ninguna pantalla construye su propio cliente.
- El gateway nunca recibe el token de Spotify ni lo reenvía (BR1.7).
- Los hooks existentes (`useContent`, `usePerfil`, `useDetalleObra`, `useDetalleOpinion`, `useActividad`, `useCardActions`, `useCatalog`, `createCommentsController`) pasan a leer del gateway; las vistas no cambian su forma salvo por el estado `offline`, el bloqueo de escritura y la retirada de «Mis opiniones» en Perfil.
- `useCatalog` deja de pintar recuentos en las tarjetas del catálogo: no hay ruta que devuelva el total de opiniones de una obra y pedirlo por tarjeta multiplicaría las peticiones. `countOpinions` se retira del camino remoto; el único recuento es el del `DetalleObra`, calculado sobre sus páginas cargadas y etiquetado como tal mientras quede cursor (BR6.6). `content-store` conserva `countOpinions` para el respaldo local.

## Assumptions & Open Questions

None. Las dudas de integración quedan cerradas por el código existente: el punto de composición entrega instancias únicas, las pantallas ya consumen puertos y el almacén local ya está aislado en un paquete. El aviso sobre `requirements.md` cambiado tras Requirements Analysis sigue pendiente y no afecta a esta jerarquía.
