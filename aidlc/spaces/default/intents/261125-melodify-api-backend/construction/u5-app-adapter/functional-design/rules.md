# Reglas de negocio — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/user-stories/stories.md`: ACs de US3.3, US4.3, US7.1 y US7.2.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md`: FR1, FR2, FR3, FR4, FR5, FR6, FR7, FR9; NFR1, NFR3, NFR7.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`: C4 (`/api/v1`, sobre de error, paginación por cursor, timeout de 10 s).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/domain-design/components.md`: `MobileClientComponent`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/refined-mockups/interaction-spec.md`: estados y acciones de pantalla.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u3-api-skeleton/functional-design/functional-spec.md`: sesión vista desde la app y contrato de `401`/renovación.
- `apps/api/src/modules/*/routes.ts` y `packages/contracts/src/{views,schemas}.ts`: rutas y formas realmente publicadas por U3 y U4.

## Reglas

```yaml
rules:
  # --- Sesión (grupo 1) ---
  - id: BR1.1
    statement: El par real de tokens vive en el almacenamiento seguro y solo ahí.
    category: constraint
    applies_to: adaptador de sesión de la app
    trigger: entrada, renovación o arranque con sesión recordada
    logic: >
      IF el servicio emite un par de tokens THEN se guarda en el almacenamiento
      seguro del dispositivo bajo su propia clave; el token de acceso se mantiene
      además en memoria solo mientras la app corre. Nunca se escribe en un log, ni
      en el almacenamiento de contenido, ni en un mensaje de error.
    violation_behaviour: no se guarda nada y la sesión se trata como no iniciada
    source: FR1.2, NFR3

  - id: BR1.2
    statement: Al arrancar, una sesión recordada se confirma contra el servicio antes de darla por buena.
    category: policy
    applies_to: arranque de la app
    trigger: hay par de tokens guardado
    logic: >
      IF hay par guardado THEN se solicita la cuenta propia (`GET /me`). Un 200
      publica la sesión con el identificador real de la cuenta; un 401 dispara la
      renovación de BR1.4 y, si esa también falla, BR1.5.
    violation_behaviour: se borra el par y se muestra Acceso, sin estado intermedio inventado
    source: FR1.2, FR1.3

  - id: BR1.3
    statement: Entrar usa la cuenta real y traduce la respuesta a la sesión de la app.
    category: policy
    applies_to: operación de entrada del puerto de sesión
    trigger: la persona envía handle y contraseña
    logic: >
      IF la respuesta es 200 THEN se guarda el par, se publica la sesión con
      `authorId` igual al identificador de la cuenta y `remembered` verdadero, y se
      descarta cualquier dato de la cuenta de demostración. La contraseña se envía
      tal cual se escribió, sin recortar espacios, y no se compara en la app. Un
      401 conserva los campos escritos y muestra el error bajo el campo de
      contraseña.
    violation_behaviour: un 503 o un fallo de red no crean sesión y muestran el aviso de servicio con «Reintentar»
    source: FR1.1, FR1.2

  - id: BR1.4
    statement: Un 401 de una operación autenticada se resuelve con una sola renovación y un solo reintento.
    category: policy
    applies_to: toda petición autenticada
    trigger: respuesta 401
    logic: >
      IF llega un 401 y la operación no es ya una renovación THEN se solicita
      `POST /auth/refresh` con el refresh guardado, se sustituye el par por el
      nuevo y se repite la operación original exactamente una vez. La renovación
      la ejecuta `AppSession` —la evolución del paquete `packages/app-session`—,
      que coalesce las solicitudes simultáneas en una sola llamada; `ApiClient` se
      limita a invocarla. Un 401 de la renovación, o un segundo 401 de la
      operación repetida, no se reintenta.
    violation_behaviour: se aplica BR1.5
    source: FR1.3, AC7.1.2

  - id: BR1.5
    statement: Una renovación imposible cierra la sesión, pero no pierde lo escrito.
    category: policy
    applies_to: adaptador de sesión y borradores
    trigger: refresh rotado, revocado, caducado o rechazado
    logic: >
      IF la renovación devuelve 401 THEN se borran los tokens, se publica
      `expired` y la app vuelve a Acceso. Antes de desmontar la pantalla, el
      borrador de la acción en curso (texto, valoración, obra y, si la acción la
      lleva, la clave de idempotencia) se entrega al dueño de borradores de la app, que vive por
      encima de la cáscara y sobrevive a la vuelta a Acceso. Tras reautenticar, la
      app vuelve a la pantalla de origen con el borrador restaurado y la persona
      confirma el envío; no se reenvía sola.
    violation_behaviour: sin borrador no se cierra el editor: se mantiene la pantalla y se pide reautenticar en el sitio
    source: FR1.3, FR1.4, AC7.1.2

  - id: BR1.6
    statement: Salir revoca en el servicio y borra en el dispositivo, en ese orden y sin bloquearse.
    category: policy
    applies_to: operación de salida del puerto de sesión
    trigger: la persona pulsa «Cerrar sesión»
    logic: >
      IF hay sesión THEN se envía el refresh a `POST /auth/logout`; tanto un 204
      como un fallo de red desembocan en borrar el par local y publicar
      `signedOut`. La app vuelve a Acceso y ningún dato de la cuenta anterior sigue
      visible.
    violation_behaviour: si el borrado local falla se registra el fallo y se publica igualmente `signedOut`
    source: FR1.4

  - id: BR1.7
    statement: La sesión de Melodify y la conexión con Spotify son cosas distintas y no se mezclan.
    category: constraint
    applies_to: adaptador y punto de composición
    trigger: cualquier petición a la API
    logic: >
      IF se construye una petición THEN solo viaja el token de acceso de Melodify;
      el token de Spotify se queda en el almacenamiento seguro del dispositivo y
      jamás se envía al servicio.
    violation_behaviour: la petición no se construye y se registra el intento
    source: NFR3, alcance del intento

  # --- Transporte y errores (grupo 2) ---
  - id: BR2.1
    statement: Toda petición va a `/api/v1` del servicio configurado, con un límite de 10 s.
    category: constraint
    applies_to: cliente HTTP del adaptador
    trigger: cualquier operación
    logic: >
      IF la ruta es privada THEN lleva `Authorization: Bearer <acceso>`; toda
      petición se aborta a los 10 s y se clasifica como «sin respuesta» (BR2.2).
    violation_behaviour: se trata como fallo de red, nunca como respuesta válida
    source: C4, NFR7

  - id: BR2.2
    statement: Un fallo de red se nombra como tal.
    category: policy
    applies_to: clasificación de respuestas
    trigger: tiempo agotado, conexión rechazada o respuesta ilegible
    logic: >
      IF no hay respuesta o no se puede interpretar THEN el resultado es
      `unreachable`, no un error de campo ni una lista vacía, y activa BR5.1.
    violation_behaviour: no se inventa un estado de contenido
    source: FR7.2, NFR7

  - id: BR2.3
    statement: Un error de validación del servicio se muestra en el campo que el servicio nombra.
    category: validation
    applies_to: errores 422
    trigger: respuesta 422 con sobre de error
    logic: >
      IF el sobre trae `field` (o `details[].path`) THEN el mensaje se pinta bajo
      ese campo con el texto del servicio, que ya viene en español. Sin campo
      identificable se pinta junto al botón de la acción.
    violation_behaviour: nunca se muestra el código del error ni la traza
    source: FR7.1, AC7.1.1

  - id: BR2.4
    statement: Cada código de error del servicio tiene un tratamiento único y explícito.
    category: policy
    applies_to: clasificación de respuestas
    trigger: respuesta con código >= 400
    logic: >
      401 → sesión (BR1.4). 403, 404 y 409 → mensaje del sobre junto a la acción,
      sin reintento automático. 429 → aviso de «demasiadas solicitudes» con
      «Reintentar». 5xx con sobre → mensaje del sobre; 5xx sin sobre → texto de
      reserva de la operación. 422 → BR2.3.
    violation_behaviour: un código no contemplado cae en el texto de reserva de la operación
    source: FR7.1, C4

  - id: BR2.5
    statement: Todo mensaje que llega a la pantalla está en español, en llano y con acción.
    category: constraint
    applies_to: adaptador y pantallas
    trigger: cualquier fallo mostrado
    logic: >
      IF se va a pintar un error THEN el texto nombra el campo o la acción, no
      incluye código, traza, nombre de tabla ni frase en inglés, y toda lectura o
      escritura ofrece «Reintentar» cuando repetir tiene sentido.
    violation_behaviour: el mensaje se sustituye por el texto de reserva de la operación
    source: FR7.1, NFR1, AC7.1.1

  - id: BR2.6
    statement: Error y vacío son estados distintos y se ven distintos.
    category: policy
    applies_to: listas y detalles
    trigger: lectura terminada
    logic: >
      IF la lectura falla THEN se pinta el aviso de error con «Reintentar». IF la
      lectura responde con cero elementos THEN se pinta el texto vacío de la
      pantalla, sin «Reintentar». Nunca se usa el vacío para tapar un fallo.
    violation_behaviour: no se pinta contenido de respaldo como si fuera la respuesta
    source: FR7.1, AC3.3.3, AC4.3.3

  - id: BR2.7
    statement: Lo que se registra sirve para diagnosticar y no expone a nadie.
    category: constraint
    applies_to: registro del adaptador
    trigger: cada operación
    logic: >
      IF una operación termina THEN se registra operación, ruta, código y duración;
      nunca el cuerpo, el token, la contraseña, el handle ni el texto escrito.
    violation_behaviour: se omite el registro antes de exponer un dato personal
    source: FR7.1, AC7.1.3, NFR3

  # --- Lectura y paginación (grupo 3) ---
  - id: BR3.1
    statement: El contenido se sirve de un modelo de lectura suscrito, no de una consulta por render.
    category: constraint
    applies_to: puertos que consumen las pantallas
    trigger: primera lectura de una colección o cambio de identidad
    logic: >
      IF una pantalla se suscribe THEN recibe el estado vigente de inmediato y otro
      tras cada cambio; el adaptador es el único que habla con la API y publica
      `loading`, `ready`, `empty`, `error` u `offline`.
    violation_behaviour: una pantalla sin datos se queda en `loading`, nunca inventa una segunda fuente
    source: NFR1, NFR8

  - id: BR3.2
    statement: Las colecciones se piden por páginas y el cursor cierra la colección.
    category: constraint
    applies_to: feed, opiniones por obra, comentarios, actividad, seguidores y seguidos
    trigger: lectura o «Cargar más»
    logic: >
      IF se pide una página THEN el tamaño por defecto es 20 y nunca supera 50;
      `nextCursor` nulo significa que no hay más y apaga «Cargar más».
      El cursor recibido se devuelve sin interpretarlo ni reconstruirlo.
    violation_behaviour: un cursor nulo no se reenvía como si hubiera página siguiente
    source: FR4.4, FR5.4, C4

  - id: BR3.3
    statement: Una colección sin elementos se anuncia como vacía, con su texto propio.
    category: policy
    applies_to: feed, comentarios, actividad y obras
    trigger: página vacía con cursor nulo
    logic: >
      IF no hay elementos THEN el estado es `empty` y el texto es el de la
      pantalla: «Todavía no hay opiniones. Publica la primera.» en Inicio,
      «Todavía no hay actividad pública.» en Actividad y una explicación
      equivalente, distinta del error, en comentarios y en obras.
    violation_behaviour: no se pinta el esqueleto de carga de forma indefinida
    source: FR4.4, AC3.3.2, AC4.3.3

  - id: BR3.4
    statement: «Cargar más» añade sin duplicar y conserva el orden.
    category: calculation
    applies_to: listas paginadas
    trigger: pulsación de «Cargar más»
    logic: >
      IF llega una página nueva THEN se añaden solo los elementos cuyo identificador
      no esté ya en la lista y se conserva el orden recibido; la lista no se
      reinicia ni se reordena en la app.
    violation_behaviour: si la página repite elementos ya vistos se descartan y la lista queda como estaba
    source: FR4.4, AC4.3.1

  - id: BR3.5
    statement: Un cursor rechazado no borra lo ya leído.
    category: policy
    applies_to: paginación
    trigger: 422 sobre el parámetro de cursor
    logic: >
      IF el servicio rechaza el cursor THEN se muestra un aviso en español junto a
      «Cargar más» y se conserva la lista cargada; no se reinicia la colección ni
      se vuelve a pedir la primera página sola.
    violation_behaviour: «Cargar más» queda disponible para reintentar
    source: FR4.4, AC4.3.2

  - id: BR3.6
    statement: Las vistas del servicio se traducen a las vistas que ya consumen las pantallas.
    category: calculation
    applies_to: mapeo de respuestas
    trigger: respuesta válida de lectura
    logic: >
      IF llega una opinión THEN `opinionId` pasa a `id`, `work.type` a
      `workType`, `work.externalId` a `workId`, `work.title` a `workTitle`,
      `work.artist` a `workArtist`, `author.authorId` a `authorId`,
      `author.displayName` a `authorName` y `author.handle` a `authorHandle`;
      `likedByMe`, `isOwn` y `followedByMe` se copian sin recalcular y
      `createdAt` y `updatedAt` se conservan con la valoración.
      IF llega la cuenta propia (`GET /me`, `UserView`) THEN `id` se conserva,
      `userId` se descarta por alias y `handle`, `displayName`, `bio`,
      `avatarUrl` y `createdAt` se conservan; esta vista **no trae contadores**.
      IF llega un perfil consultado (`GET /users/:handle`, `AuthorDetailView`)
      THEN `authorId` pasa a `id` y `handle`, `displayName`, `followedByMe`,
      `opinionCount` y `followingCount` se conservan; no existe contador de
      seguidores en el contrato.
      IF llega un comentario THEN `commentId` pasa a `id`, `opinionId` se
      conserva, `author.authorId` a `authorId`, `author.handle` a
      `authorHandle`, `author.displayName` a `authorName`, y `text` y
      `createdAt` se conservan; la vista no trae `updatedAt`.
      IF llega la actividad THEN cada `ActivityView` plana (`kind`,
      `createdAt`, `subject`) se traduce según BR6.4 antes de agruparla.
    violation_behaviour: una respuesta sin los campos requeridos se trata como respuesta ilegible (BR2.2)
    source: C4, C2

  - id: BR3.7
    statement: La valoración se conserva tal cual llega.
    category: calculation
    applies_to: opiniones y medias
    trigger: lectura de opiniones
    logic: >
      IF una opinión trae una valoración con paso de 0,5 THEN se guarda y se pinta
      sin redondear; la media se calcula sobre las opiniones recibidas y no se
      contrasta con el catálogo local. Para poder elegir y ver medios pasos, U5
      evoluciona el sistema de diseño: `RatingValue` pasa de la unión de enteros a
      los once valores 0, 0,5 … 5; `RatingInput` divide cada estrella en dos zonas
      táctiles y emite el paso de 0,5 (con `accessibilityValue` numérico y el
      texto «4,5 de 5»); `RatingStars` deja de redondear con `Math.round` y pinta
      media estrella superponiendo el glifo lleno recortado al 50 %. No se crea un
      control nuevo: se amplían los dos compartidos, y sus pruebas existentes se
      amplían con los medios pasos. El valor de 0,5 se conserva tal cual en el
      borrador, en el cuerpo del envío (`ratingSchema`) y al leerlo.
    violation_behaviour: no se rechaza una opinión por su valoración al leerla
    source: FR3.2, FR3.4

  # --- Escrituras e idempotencia (grupo 4) ---
  - id: BR4.1
    statement: Toda escritura exige sesión confirmada y la ruta que le corresponde.
    category: authorization
    applies_to: publicar, editar opinión, comentar, me gusta, seguir y editar perfil
    trigger: la persona confirma una acción
    logic: >
      IF la sesión no está confirmada THEN la acción no se envía: se pide
      reautenticar conservando el texto. IF está confirmada THEN se usa la ruta del
      contrato y el cuerpo exacto que esa ruta acepta: publicar envía
      `opinionInputSchema` (`work`, `rating`, `text`) a `POST /opinions`; editar
      envía **solo** `{ rating, text }` a `PATCH /opinions/:id`, porque
      `editOpinionBodySchema` es un `strictObject` sin `work` y la obra no se
      reescribe; comentar, me gusta, seguir y editar perfil usan
      `POST /opinions/:id/comments`, `PUT|DELETE /opinions/:id/like`,
      `PUT|DELETE /users/:handle/follow` y `PATCH /users/me`.
    violation_behaviour: el control queda deshabilitado con explicación en lugar de fallar al tocarlo
    source: FR1, FR3, FR5, FR6, AC7.1.2

  - id: BR4.2
    statement: Un comentario lleva una clave de idempotencia estable mientras el texto no cambie.
    category: constraint
    applies_to: comentarios; las opiniones se protegen por unicidad de autor y obra
    trigger: primer intento de envío de un comentario
    logic: >
      IF se envía un comentario THEN la clave viaja en el cuerpo como
      `idempotencyKey`; el contrato la declara como texto opcional no vacío
      (`z.string().min(1).optional()`) y el servicio la acota a 128 caracteres
      (`MAX_IDEMPOTENCY_KEY_LENGTH`), así que el adaptador genera claves de 1 a
      128 caracteres —el mismo tope como restricción propia, no atribuido al
      esquema— y la conserva para los reintentos mientras el texto no cambie;
      un doble toque reutiliza la misma clave y el servicio devuelve el mismo
      comentario en vez de crear otro. Cambiar el texto invalida la clave y
      produce una nueva. La clave y el texto viven en el borrador de la acción,
      que pertenece al dueño de borradores y no al editor, para que sobrevivan a
      la caducidad de sesión (BR1.5). Una opinión no lleva clave: su protección
      es la unicidad de autor y obra del contrato, que responde `409` (BR4.6).
    violation_behaviour: el botón se bloquea mientras el envío está en curso (BR4.3)
    source: FR5.2, AC7.1.2, C4

  - id: BR4.3
    statement: Un envío en curso bloquea esa acción, no la pantalla entera.
    category: policy
    applies_to: formularios y botones de acción
    trigger: envío iniciado
    logic: >
      IF hay un envío en curso THEN su botón queda deshabilitado y muestra el
      estado de envío; el resto de la pantalla sigue navegable y el texto escrito
      permanece visible y editable al terminar.
    violation_behaviour: un segundo toque no genera una segunda petición
    source: AC7.1.2

  - id: BR4.4
    statement: Un fallo de escritura no borra lo escrito.
    category: policy
    applies_to: editor de opinión, comentarios, perfil
    trigger: respuesta fallida o fallo de red
    logic: >
      IF la escritura falla THEN el editor sigue abierto, el texto y la valoración
      se conservan, el mensaje aparece bajo el campo o junto al botón y
      «Reintentar» repite el envío. Un comentario reutiliza la misma clave de
      BR4.2; una opinión no la lleva y, si el primer intento llegó a crearse, el
      `409` de unicidad lo revela (BR4.6).
    violation_behaviour: no se cierra la pantalla ni se limpia el formulario
    source: FR7.1, AC7.1.2

  - id: BR4.5
    statement: Una escritura confirmada se ve en todas las pantallas al volver la respuesta.
    category: calculation
    applies_to: modelo de lectura
    trigger: 2xx de escritura
    logic: >
      IF el servicio confirma THEN el adaptador incorpora el resultado a su estado
      y notifica a sus suscriptores; el feed, el detalle y el perfil se repintan
      sin recargar. Un fallo de red posterior no retira lo ya confirmado.
    violation_behaviour: no se espera a una nueva lectura para reflejar lo confirmado
    source: FR3.4, FR5, AC7.2.3

  - id: BR4.6
    statement: Un duplicado se explica y se resuelve editando, no reintentando la creación.
    category: policy
    applies_to: publicar opinión y me gusta/seguir repetidos
    trigger: 409 del servicio
    logic: >
      IF el servicio responde 409 porque ya existe la opinión de esa obra para esa
      cuenta THEN se muestra un mensaje comprensible y se ofrece editar la
      existente. En me gusta y seguir el resultado repetido es el mismo estado
      final, así que se acepta sin error.
    violation_behaviour: no se crea una segunda opinión ni se muestra un código
    source: FR3.1, FR5.1

  - id: BR4.7
    statement: La app valida antes de enviar lo que el contrato rechazaría.
    category: validation
    applies_to: editor de opinión, comentarios y perfil
    trigger: intento de envío
    logic: >
      IF la valoración queda fuera de 0,5 a 5 o no cae en un paso de 0,5, o la
      reseña o el comentario están vacíos o exceden su tope (2000 y 1000
      caracteres visibles), THEN no se envía y el mensaje se pinta bajo el campo.
      Los topes y el rango se leen de `packages/contracts` (`ratingSchema`,
      `opinionInputSchema`, `commentInputSchema`), no de las constantes del
      almacén local, que son las del catálogo de ejemplo y no rigen contra la API.
    violation_behaviour: el botón de guardar queda deshabilitado con explicación
    source: FR3.2, FR5.2, NFR1, C4

  - id: BR4.8
    statement: El dueño de borradores conserva lo escrito mientras la pantalla no exista.
    category: constraint
    applies_to: editor de opinión, comentarios y edición de perfil
    trigger: desmontaje del editor por caducidad de sesión o navegación
    logic: >
      IF un editor con contenido se desmonta sin envío confirmado THEN su borrador
      (texto, valoración, obra y, solo en comentarios, la clave de idempotencia)
      queda en el dueño de borradores, que vive en el punto de composición por
      encima de la cáscara.
      Se descarta al confirmar el envío, al cambiar de cuenta o cuando la persona
      lo borra; nunca se guarda en el almacenamiento seguro ni se envía a la API
      hasta que la persona confirma.
    violation_behaviour: sin borrador no se desmonta el editor (BR1.5)
    source: FR7.1, AC7.1.2

  # --- Degradación y recuperación (grupo 5) ---
  - id: BR5.1
    statement: Sin respuesta del servicio, se lee del respaldo local y se dice.
    category: policy
    applies_to: lecturas de la app
    trigger: BR2.2 durante una lectura
    logic: >
      IF una lectura no obtiene respuesta y hay sesión recordada THEN el adaptador
      publica `offline` y sirve el contenido de ejemplo del almacén local, marcado
      como respaldo, con el aviso persistente de `OfflineBanner` y «Reintentar».
      IF no hay sesión ninguna THEN no hay lectura posible: la app muestra Acceso
      y el propio Acceso explica que el servicio no responde.
    violation_behaviour: nunca se presenta el respaldo como dato fresco
    source: FR7.2, AC7.2.2

  - id: BR5.2
    statement: El respaldo es de solo lectura y no se mezcla con lo escrito.
    category: constraint
    applies_to: almacén local de respaldo
    trigger: estado `offline`
    logic: >
      IF se está en `offline` THEN ninguna acción escribe en el almacén local ni en
      el servicio; el respaldo se descarta entero cuando llegan datos frescos.
    violation_behaviour: no se simula una escritura correcta en modo respaldo
    source: FR7.2, AC7.2.2

  - id: BR5.3
    statement: Mientras no hay servicio, las escrituras quedan bloqueadas con explicación.
    category: policy
    applies_to: publicar, comentar, me gusta, seguir y editar
    trigger: estado `offline`
    logic: >
      IF el servicio no responde THEN los controles de escritura se muestran
      deshabilitados y explican por qué; los de lectura siguen disponibles sobre el
      respaldo.
    violation_behaviour: un toque en un control bloqueado no envía nada
    source: FR7.2, AC7.2.2

  - id: BR5.4
    statement: «Reintentar» comprueba la salud y, si vuelve, recarga.
    category: policy
    applies_to: aviso de degradación
    trigger: pulsación de «Reintentar»
    logic: >
      IF se pulsa THEN el aviso pasa a «comprobando» y se consulta `GET /health`;
      un `200 ok` retira el aviso y relanza la lectura; un `503` o un fallo
      mantienen el aviso y lo explican sin tecnicismos.
    violation_behaviour: el aviso no desaparece por optimismo
    source: FR7.2, FR9.1, AC7.2.3

  - id: BR5.5
    statement: Al volver el servicio, lo fresco sustituye al respaldo en todas las pantallas.
    category: calculation
    applies_to: modelo de lectura
    trigger: primera lectura con éxito tras el corte
    logic: >
      IF la lectura responde THEN su resultado sustituye al respaldo en el estado
      publicado y todas las pantallas suscritas lo reciben a la vez, sin reiniciar
      la app ni volver a navegar; la disponibilidad vuelve a `online` y las
      escrituras se habilitan, porque una lectura que responde prueba que el
      servicio y su base están arriba.
    violation_behaviour: el respaldo no queda como una segunda fuente permanente
    source: FR7.2, AC7.2.3

  - id: BR5.6
    statement: Lo ya confirmado no se presenta como perdido al recuperar.
    category: policy
    applies_to: escrituras y modelo de lectura
    trigger: recuperación tras un corte
    logic: >
      IF una escritura fue confirmada antes del corte THEN sigue en el contenido
      tras la recuperación y no se reenvía sola; si el corte ocurrió durante el
      envío de un comentario, la clave de idempotencia evita el duplicado al
      reintentar, y si ocurrió durante la creación de una opinión, el `409` de
      unicidad lo revela y se ofrece editarla.
    violation_behaviour: no se muestra un aviso de pérdida por datos que el servicio sí guardó
    source: AC7.2.3, FR5.2

  - id: BR5.7
    statement: Solo una prueba real de servicio levanta el bloqueo de escrituras.
    category: policy
    applies_to: disponibilidad
    trigger: respuesta de `GET /health` o lectura con éxito
    logic: >
      IF la salud responde 200 con `status: "ok"` y `database: "up"`, o una
      lectura responde, THEN el servicio se considera disponible y la escritura se
      habilita. IF la salud responde 503 (base caída o sonda agotada) o no
      responde, y no hay ninguna lectura que haya respondido después, THEN se
      mantiene el modo respaldo y la escritura sigue bloqueada, porque escribir
      contra una base caída solo produciría errores. El contrato no publica un
      estado `degraded`: el 503 es la única señal de base caída.
    violation_behaviour: no se habilita la escritura con la base caída
    source: FR9.1, AC7.2.1

  # --- Mapeo a pantallas (grupo 6) ---
  - id: BR6.1
    statement: Acceso deja de ser simulado en cuanto hay servicio.
    category: policy
    applies_to: pantalla de Acceso
    trigger: entrada
    logic: >
      IF el servicio responde THEN las credenciales se validan contra la cuenta
      real; la cuenta de demostración solo entra si existe como cuenta real. Sin
      servicio, Acceso explica que no puede entrar y ofrece «Reintentar».
    violation_behaviour: no se deja entrar con una sesión inventada
    source: FR1.1, FR1.5

  - id: BR6.2
    statement: El perfil propio y el ajeno leen de la API y respetan lo que cada uno puede ver.
    category: authorization
    applies_to: pantalla de Perfil
    trigger: apertura del perfil
    logic: >
      IF es el perfil propio THEN se leen dos vistas del servicio: `GET /me`
      (`UserView`) para lo editable —`handle`, `displayName`, `bio`, `avatarUrl`—
      y `GET /users/:handle` (`AuthorDetailView`) para los contadores
      `opinionCount` y `followingCount` y para `followedByMe`. IF es ajeno THEN
      solo se lee `GET /users/:handle` y se ofrece seguir. `GET /me` no publica
      contadores y el contrato no tiene contador de seguidores, así que el perfil
      no pinta «N seguidores». El recurso del gateway es `profile-me` para lo
      editable y `profile:<handle>` para lo público; ambos se refrescan tras
      `PATCH /users/me`, tras publicar o editar una opinión y tras seguir o dejar
      de seguir. La lista «Mis opiniones» del Perfil actual se retira: no hay ruta
      que devuelva opiniones por autor y el alcance no la añade, así que el perfil
      muestra identidad, contadores, tarjeta de Spotify y acciones.
    violation_behaviour: un perfil ajeno no muestra controles de edición
    source: FR2, FR8

  - id: BR6.3
    statement: El detalle de obra pide por tipo e identificador opaco y no resuelve metadatos.
    category: constraint
    applies_to: pantalla de detalle de obra
    trigger: apertura de una obra
    logic: >
      IF se abre una obra THEN se piden sus opiniones por `type` y `externalId`,
      enviados tal cual; la cabecera usa el título y el artista que trae la
      opinión. La media y el recuento se calculan sobre las páginas cargadas:
      mientras quede cursor, la cabecera dice «Media de las opiniones cargadas» y
      no presenta el número como total de la obra; al agotar el cursor pasa a
      «Media de las N opiniones».
    violation_behaviour: si no hay opiniones se pinta el vacío, no un error
    source: FR3.4, FR4.1, AC3.3.2

  - id: BR6.4
    statement: La actividad pública se proyecta desde el servicio y se agrupa por día en la app.
    category: calculation
    applies_to: pantalla de Actividad
    trigger: apertura de Actividad
    logic: >
      IF se abre THEN se lee `GET /users/:handle/activity` y se traduce cada
      `ActivityView` plana a un evento de la app con este mapeo, que fija los cinco
      `kind` de la app y sus textos: `opinion_created` → `opinionCreated`, copia
      `subject.opinionId` y `subject.work.title` y dice «Publicaste una opinión de
      {obra}»; `opinion_edited` → `opinionEdited`, mismos campos y «Editaste tu
      opinión de {obra}»; `liked` → `opinionLiked`, mismos campos y «Te gustó una
      opinión de {obra}»; `commented` → `opinionCommented`, copia además
      `subject.text` como extracto y dice «Comentaste una opinión de {obra}»;
      `followed` → `followed`, copia `subject.handle` y `subject.displayName` y
      dice «Empezaste a seguir a @{handle}».
      Los tres `kind` actuales de `packages/activity`
      (`ownOpinion`, `likeReceived`, `commentReceived`) se **renombran** a
      `opinionCreated`, `opinionLiked` y `opinionCommented`: sus textos actuales
      («A alguien le gustó tu opinión») invierten el sentido, porque la actividad
      pública es lo que hizo la cuenta y no lo que recibió. `opinionEdited` y
      `followed` son nuevos. `ActivityEventSummary` de `packages/design-system`
      recibe los mismos cinco valores y `ActivityRow` gana icono y descripción para
      los dos nuevos; las pruebas de tres tipos se reescriben para los cinco. El
      evento de la app queda con `opinionId?`, `workTitle?`, `excerpt?`,
      `subjectHandle?` y `subjectName?`, todos opcionales, porque `followed` no
      tiene opinión y `ActivityView.subject` es opcional y anulable en el
      contrato. El `eventId` se deriva de `kind`, `createdAt` y el identificador
      del sujeto (`subject.commentId`, `subject.opinionId` o `subject.authorId`,
      por ese orden), que es estable entre páginas. Si el `kind` es desconocido, o
      el `subject` falta o no trae el campo que ese `kind` necesita, el evento se
      descarta en silencio: no se pinta una fila vacía ni se rompe la lista. Los
      eventos se agrupan por día
      (hoy, ayer, fecha) en la app, con el mismo orden que llega y «Cargar más».
    violation_behaviour: un `kind` desconocido no se pinta y no rompe la lista
    source: FR4.2, FR4.4

  - id: BR6.5
    statement: Cambiar de cuenta reinicia el contenido.
    category: constraint
    applies_to: modelo de lectura y borradores
    trigger: entrada o salida de sesión
    logic: >
      IF la identidad cambia THEN el modelo de lectura se vacía, los borradores se
      descartan y se vuelve a pedir con la cuenta nueva; ninguna vista de la cuenta
      anterior sigue en pantalla.
    violation_behaviour: no se mezclan marcas propias (`isOwn`, `likedByMe`, `followedByMe`) ni borradores entre cuentas
    source: FR1, FR8.1

  - id: BR6.6
    statement: El recuento de opiniones de una obra solo se pinta cuando tiene fuente.
    category: constraint
    applies_to: tarjetas de obra y cabecera de detalle
    trigger: pintar una obra que no se ha abierto
    logic: >
      IF la obra ya se cargó por su recurso de detalle THEN el recuento sale de sus
      páginas cargadas (BR6.3); IF no se ha abierto THEN no se pinta recuento,
      porque ninguna ruta del contrato devuelve el total de opiniones de una obra y
      pedirlo por tarjeta multiplicaría las peticiones. El perfil sí muestra sus
      contadores porque `GET /users/:handle` los trae.
    violation_behaviour: no se inventa un número ni se hace una petición por tarjeta
    source: FR4.1, NFR7
```

## Resumen de reglas

| Grupo | Reglas | Qué cubren |
|---|---|---|
| Sesión | BR1.1–BR1.7 | Tokens en almacenamiento seguro, confirmación al arrancar, entrada y salida reales, renovación única, separación de Spotify |
| Transporte y errores | BR2.1–BR2.7 | Base `/api/v1`, límite de 10 s, clasificación de fallos, mensajes en español, error frente a vacío, registro sin datos personales |
| Lectura y cursor | BR3.1–BR3.7 | Modelo suscrito, páginas de 20 hasta 50, estado vacío con texto propio, «Cargar más» sin duplicados, mapeo de vistas, valoración con paso de 0,5 |
| Escrituras | BR4.1-BR4.8 | Sesión obligatoria, clave de idempotencia en comentarios, bloqueo de la acción, texto conservado, reflejo inmediato, duplicado explicado, validación previa, borrador que sobrevive |
| Degradación | BR5.1–BR5.7 | Respaldo de solo lectura con sesión recordada, bloqueo de escrituras, «Reintentar» con salud (503 = base caída), sustitución por datos frescos, nada confirmado se presenta como perdido |
| Pantallas | BR6.1–BR6.6 | Acceso real, perfil propio y ajeno, detalle por tipo e identificador opaco, actividad pública agrupada, reinicio al cambiar de cuenta, recuento solo con fuente |

## Assumptions & Open Questions

None. Las dudas que quedaban (frontera del adaptador, papel del almacén local y forma de la sesión) las cerró el diseño de unidades y el mapeo al sistema de diseño; lo que depende del servicio se contrastó con las rutas realmente publicadas por U3 y U4.
