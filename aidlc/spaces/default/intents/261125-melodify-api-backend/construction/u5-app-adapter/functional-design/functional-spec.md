# Especificación funcional — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/units-generation/unit-of-work.md`: definición de U5 (`ui`), responsabilidades y límites.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/units-generation/unit-of-work-story-map.md`: historias asignadas a U5 y su orden (US3.3 → US4.3 → US7.1 → US7.2).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/user-stories/stories.md`: criterios de aceptación de esas cuatro historias.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md`: FR1–FR9, NFR1, NFR3, NFR7.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/domain-design/components.md`: `MobileClientComponent` (comportamiento, responsabilidades y dependencias).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`: C4 `/api/v1`, sobre de error, paginación por cursor, timeout de 10 s.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/refined-mockups/interaction-spec.md` y `mockups.md`: estados y textos exactos de las pantallas.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/refined-mockups/design-system-mapping.md`: frontera en `app/src/data/` y respaldo de solo lectura.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u3-api-skeleton/functional-design/functional-spec.md`: sesión vista desde la app y contrato de `401`/renovación.
- `apps/api/src/modules/*/routes.ts` y `packages/contracts/src/{views,schemas}.ts`: rutas y formas realmente publicadas por U3 y U4.
- `app/src/bootstrap/*`, `app/src/state/*` y `packages/app-session/src/*`: puertos y piezas existentes que U5 debe sustituir o conectar.

## Historias y criterios que implementa `u5-app-adapter`

| Historia | Criterios | Qué aporta U5 |
|---|---|---|
| **US3.3 — Leer opiniones** | AC3.3.1, AC3.3.2, AC3.3.3 | Lectura de una opinión y de las opiniones de una obra; vacío distinguible del error; «Reintentar» con mensaje en español |
| **US4.3 — Listar comentarios** | AC4.3.1, AC4.3.2, AC4.3.3 | Comentarios paginados con el mismo cursor; vacío distinto del error |
| **US7.1 — Errores comprensibles y acciones seguras** | AC7.1.1, AC7.1.2, AC7.1.3 | Mensajes en español sin códigos; doble toque y sesión expirada sin duplicados ni pérdida del texto; registro sin datos personales |
| **US7.2 — Fallo del servicio y verificación de salud** | AC7.2.1, AC7.2.2, AC7.2.3 | Respaldo local de solo lectura con aviso; bloqueo de escrituras; sustitución por datos frescos sin reinicio |

Los criterios que pertenecen al servicio (AC3.3.1, AC4.3.1, AC4.3.2, AC7.1.3 en su parte de registro del servicio y AC7.2.1) los entrega `u3-api-skeleton` y `u4-api-social`; U5 los consume y no los reimplementa. El reparto exacto está en `traceability.json`.

## Alcance del adaptador

U5 es el único punto de la app que habla con `/api/v1`. Su superficie tiene dos mitades que no se mezclan:

- **Modelo de lectura suscrito.** Las colecciones (feed, opiniones por obra, comentarios, actividad, perfil) se publican como estado y las pantallas se suscriben. Un cambio confirmado notifica a todos los suscriptores. Es lo que permite que un me gusta dado en el detalle se vea en Inicio sin recargar (BR4.5).
- **Comandos asíncronos.** Entrar, salir, publicar, editar, comentar, dar me gusta, seguir y editar perfil devuelven un resultado con código; la pantalla decide qué pinta y el texto escrito nunca se destruye por un fallo (BR4.4).

Queda fuera de U5: las reglas de negocio del servicio, el esquema de datos, la conexión con Spotify (permanece intacta en la app, BR1.7) y la infraestructura de internacionalización (la interfaz va solo en español).

## Flujos funcionales (fuente autoritativa de comportamiento)

### WF-U5-01 — Arranque con sesión recordada

1. La app arranca y el adaptador consulta el almacenamiento seguro por su clave de sesión (BR1.1).
2. Sin par guardado, publica `signedOut` y la app muestra Acceso; el arranque no pide nada al servicio. Sin sesión de Melodify no hay navegación: todas las lecturas del contrato exigen autenticación, así que Inicio no se pinta con datos inventados.
3. Con par guardado, publica `checking` y solicita la cuenta propia (`GET /me`) con el token de acceso.
4. Un `200` publica `signedIn` con el identificador real de la cuenta (BR1.2) y el contenido empieza a pedirse.
5. Un `401` dispara la renovación de WF-U5-03. Si la renovación falla, se borra el par y se muestra Acceso (BR1.5).
6. Un fallo de red en la comprobación **no** cierra la sesión: se mantiene el par y se entra en `offline` con respaldo, porque la sesión ya estaba recordada (BR5.1).

### WF-U5-02 — Entrar con una cuenta real

1. La persona escribe handle y contraseña en Acceso y confirma.
2. El adaptador envía `POST /auth/login` con ambos valores sin recortar la contraseña.
3. Un `200` guarda el par en el almacenamiento seguro, publica `signedIn` y devuelve la vista de sesión de la app traducida de la respuesta (BR1.3).
4. Un `422` o `401` deja el formulario como estaba y pinta el mensaje del servicio bajo el campo correspondiente (BR2.3); un `401` de credenciales se pinta bajo Contraseña.
5. Un `503` o un fallo de red no crean sesión: se muestra el aviso de servicio con «Reintentar» y los campos se conservan.
6. La cuenta de demostración solo entra si existe como cuenta real en el servicio (BR6.1).

### WF-U5-03 — Renovación silenciosa durante una acción

1. Una operación autenticada recibe `401`.
2. Si la operación no es ya la renovación, el adaptador envía `POST /auth/refresh` con el refresh guardado (BR1.4).
3. Con un par nuevo, lo guarda, sustituye el token en memoria y repite la operación original **una sola vez**.
4. Si la operación repetida vuelve a dar `401`, no se reintenta otra vez: se aplica BR1.5.
5. Si la renovación devuelve `401` (refresh rotado, revocado o caducado), se borra el par, se publica `expired` y la app vuelve a Acceso. Antes de desmontar la pantalla, el borrador en curso (texto, valoración, obra y, si la acción la lleva, la clave de idempotencia) se entrega al dueño de borradores, que vive por encima de la cáscara y sobrevive a la vuelta a Acceso (BR4.8).
6. Tras reautenticar, la app vuelve a la pantalla de origen con el borrador restaurado; la persona confirma el envío. Un comentario reutiliza la misma clave y no se duplica; una opinión no lleva clave y, si ya se había creado, el `409` lo revela y se ofrece editarla (BR1.5, BR4.2, BR4.6).
7. Si la renovación falla por red, no se cierra la sesión: la operación termina como `unreachable` (BR2.2) y se ofrece «Reintentar».

### WF-U5-04 — Salir

1. La persona pulsa «Cerrar sesión» en Perfil.
2. El adaptador envía `POST /auth/logout` con el refresh.
3. Tanto un `204` como un fallo de red desembocan en borrar el par local y publicar `signedOut` (BR1.6).
4. El modelo de lectura se vacía (BR6.5) y la app vuelve a Acceso sin navegación manual.
5. Un fallo del almacenamiento al borrar se registra y no impide salir.

### WF-U5-05 — Leer el feed y las opiniones de una obra

1. Al publicarse `signedIn`, el adaptador pide `GET /feed?limit=20` y publica `loading`.
2. Un `200` con elementos publica `ready` con la lista mapeada (BR3.6) y el `nextCursor` recibido.
3. Un `200` vacío con `nextCursor` nulo publica `empty` con el texto de Inicio (BR3.3).
4. Un error de validación o de servidor publica `error` con el mensaje del sobre y «Reintentar» (BR2.6).
5. Un fallo de red publica `offline` y sirve el respaldo local (BR5.1).
6. «Cargar más» pide la página siguiente con el cursor recibido, añade sin duplicar y conserva el orden (BR3.4); si el cursor se rechaza, conserva la lista y avisa (BR3.5).
7. Para una obra, el mismo recorrido se hace contra `GET /works/:type/:externalId/opinions`, con el tipo y el identificador opaco enviados tal cual (BR6.3).

### WF-U5-06 — Leer los comentarios de una opinión

1. Al abrir el detalle de una opinión se pide `GET /opinions/:id/comments?limit=20`.
2. Un `200` con elementos publica `ready`; el orden que llega es el que se pinta (más reciente a más antiguo, empates por identificador).
3. Un `200` vacío publica `empty` con «Todavía no hay comentarios. Sé el primero en comentar.» (BR3.3).
4. Un fallo publica `error` con «Reintentar», distinto del vacío (BR2.6).
5. «Cargar más» sigue el mismo cursor y las mismas reglas que el feed (BR3.4, BR3.5).

### WF-U5-07 — Publicar o editar una opinión

1. La persona elige tipo e identificador de obra, valoración y reseña; la app valida antes de enviar (BR4.7).
2. Publicar envía `POST /opinions` con `{ work, rating, text }`; editar envía a `PATCH /opinions/:id` **solo** `{ rating, text }`, porque el cuerpo de esa ruta es un objeto estricto sin `work` y la obra no se reescribe (BR4.1).
3. El botón de guardar queda deshabilitado mientras el envío está en curso y el resto de la pantalla sigue navegable (BR4.3).
4. Un `201`/`200` incorpora la opinión al modelo de lectura y notifica (BR4.5); el editor se cierra y se confirma la acción.
5. Un `422` pinta el mensaje bajo el campo que nombra el servicio; un `409` explica que ya existe una opinión de esa obra para esa cuenta y ofrece editarla (BR4.6).
6. Un fallo de red conserva texto y valoración, muestra el aviso con «Reintentar» y repite el envío; si el primer intento llegó a crear la opinión, el `409` de unicidad lo revela y se ofrece editarla (BR4.4, BR4.6).

### WF-U5-08 — Comentar con idempotencia

1. La persona escribe un comentario y confirma.
2. La app valida que no esté vacío ni exceda el tope y genera una clave de idempotencia (BR4.2, BR4.7).
3. Envía `POST /opinions/:id/comments` con el texto y la clave.
4. Un `201` añade el comentario a la lista publicada y deja el compositor vacío (BR4.5).
5. Un doble toque reutiliza la misma clave: no se crea un segundo comentario (BR4.2).
6. Un fallo conserva el texto, muestra el mensaje junto al botón y «Reintentar» reenvía con la misma clave (BR4.4).

### WF-U5-09 — Dar me gusta y seguir

1. Me gusta envía `PUT /opinions/:id/like` para activar y `DELETE` para quitar; seguir hace lo mismo contra `/users/:handle/follow` (BR4.1).
2. La respuesta confirma el estado final (`likeCount`/`likedByMe`, `followedByMe`/contadores), que se incorpora al modelo de lectura (BR4.5).
3. Repetir la acción por un doble toque devuelve el mismo estado final y no produce error (BR4.6).
4. Sin servicio, el control está deshabilitado con explicación (BR5.3).
5. La opinión propia no ofrece me gusta y el perfil propio no ofrece seguirse: es una regla de la tarjeta y el adaptador no entrega la acción.

### WF-U5-10 — Degradar y recuperar

1. Una lectura no obtiene respuesta en 10 s: el adaptador publica `offline` y sirve el respaldo local de solo lectura (BR5.1, BR5.2).
2. `OfflineBanner` aparece bajo la cabecera con el aviso en español y «Reintentar»; no roba el foco (BR5.4).
3. Mientras dura `offline`, publicar, comentar, dar me gusta, seguir y editar quedan bloqueados con explicación (BR5.3); la lectura sigue disponible.
4. «Reintentar» pasa el aviso a «comprobando» y consulta `GET /health` (BR5.4).
5. Una lectura que responde también devuelve la disponibilidad a `online`: retira el aviso, habilita la escritura y sustituye el respaldo (BR5.5), sin esperar a que alguien pulse «Reintentar».
6. «Reintentar» solo hace falta cuando no hay ninguna lectura en curso: pasa el aviso a «comprobando» y consulta `GET /health`; un `200` con `status: "ok"` y `database: "up"` retira el aviso, relanza la lectura y habilita la escritura; un `503` (base caída) o un fallo mantienen el modo respaldo (BR5.7).
7. La primera lectura con éxito sustituye el respaldo en todas las pantallas suscritas, sin reiniciar la app (BR5.5).
8. Lo confirmado antes del corte sigue visible y no se reenvía solo (BR5.6).

### WF-U5-11 — Leer la actividad pública

1. Al abrir Actividad se pide `GET /users/:handle/activity?limit=20`, con el handle propio o el del perfil consultado.
2. Un `200` con elementos traduce cada acción plana a un evento de la app según BR6.4, con los cinco tipos de la app: `opinionCreated` («Publicaste una opinión»), `opinionEdited` («Editaste tu opinión»), `opinionLiked` («Te gustó una opinión»), `opinionCommented` («Comentaste una opinión») y `followed` («Empezaste a seguir a @handle»).
3. El evento toma `opinionId` y `workTitle` de `subject` en las cuatro acciones sobre opiniones, el extracto de `subject.text` en los comentarios y el handle de `subject.handle` en los seguimientos; todos esos campos son opcionales en el modelo de la app porque `followed` no tiene opinión. El `eventId` se deriva de tipo, fecha e identificador del sujeto, así que es estable entre páginas.
4. La app agrupa por día (hoy, ayer, fecha) conservando el orden recibido y ofrece «Cargar más» con el cursor.
5. Una página vacía con cursor nulo publica `empty` con «Todavía no hay actividad pública.»; un fallo publica `error` con «Reintentar» (BR2.6).
6. Un tipo de acción desconocido, o un `subject` ausente o sin el campo que el tipo necesita, se descarta en silencio: no se pinta una fila vacía y no se rompe la lista.

## Máquinas de estado

### Sesión de la app

```mermaid
stateDiagram-v2
    [*] --> signedOut
    signedOut --> checking: arranque con par guardado
    checking --> signedIn: GET /me 200
    checking --> renewing: GET /me 401
    checking --> signedOut: sin par o renovación imposible
    signedOut --> signingIn: credenciales enviadas
    signingIn --> signedIn: POST /auth/login 200
    signingIn --> signedOut: 401 o 422
    signedIn --> renewing: 401 de una operación
    renewing --> signedIn: par nuevo y operación repetida
    renewing --> expired: refresh rechazado
    expired --> signingIn: «Iniciar sesión»
    expired --> checking: arranque con par ya borrado
    signedIn --> signedOut: POST /auth/logout
```

Text fallback: se arranca en `signedOut`. Con par guardado se pasa a `checking`, que termina en `signedIn` si la cuenta propia responde y en `renewing` si el acceso caducó. Entrar desde Acceso pasa por `signingIn`, que solo llega a `signedIn` con un `200` real. Cualquier operación autenticada que reciba `401` lleva a `renewing`; un par nuevo devuelve a `signedIn`. Un refresh rechazado deja la app en `expired`: en el mismo paso se borra el par, el borrador se entrega a su dueño y se muestra Acceso, de modo que `expired` es el estado que acompaña a Acceso y no un compás de espera. Un fallo de red durante la renovación no cambia el estado de sesión. Salir va de `signedIn` a `signedOut` con independencia de la respuesta del servicio; desde `expired` se vuelve a entrar por `signingIn` o se arranca de cero en `checking`.

### Disponibilidad del servicio

```mermaid
stateDiagram-v2
    [*] --> online
    online --> offline: lectura sin respuesta (10 s)
    offline --> online: lectura con respuesta
    offline --> retrying: «Reintentar»
    retrying --> online: GET /health 200 ok
    retrying --> offline: 503 o fallo
    online --> online: lectura con respuesta
```

Text fallback: se arranca en `online` porque no hay motivo para desconfiar antes de la primera lectura. Un fallo de red lleva a `offline` y activa el respaldo. Hay dos decisiones separadas y conviene no confundirlas:

- **Frescura.** La gobiernan las lecturas: la primera lectura con éxito vuelve a `online`, retira el aviso y sustituye el respaldo en todas las pantallas (BR5.5); una lectura fallida vuelve a `offline`.
- **Permiso de escritura.** Se levanta con una prueba real de servicio: una lectura con éxito o una salud `200 ok` con base arriba. Un `503` mantiene el bloqueo aunque el aviso ya se haya retirado por una lectura previa, y un fallo de red lo mantiene también (BR5.7).

«Reintentar» pasa a `retrying` y consulta `GET /health`: un `200 ok` devuelve a `online` y relanza la lectura; un `503` o un fallo mantienen el modo respaldo.

### Escritura de una acción

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> submitting: confirmar con datos válidos
    submitting --> confirmed: 2xx
    submitting --> failed: 422, 409, 5xx o sin respuesta
    failed --> submitting: «Reintentar» (misma clave si la lleva)
    failed --> idle: la persona cambia el texto
    submitting --> blocked: 401 y renovación imposible
    blocked --> submitting: reautenticada, borrador restaurado y confirmada
    confirmed --> idle: editor cerrado o compositor limpio
```

Text fallback: una acción empieza en `idle`. Al confirmar con datos válidos pasa a `submitting`, donde su botón queda deshabilitado. Un `2xx` la deja en `confirmed` y el resultado entra en el modelo de lectura. Cualquier fallo la deja en `failed` conservando el texto; «Reintentar» vuelve a `submitting` reutilizando la clave cuando la acción la lleva (comentarios) y editando el texto se vuelve a `idle`, que invalida la clave. Si la sesión caduca a mitad, el estado es `blocked`: el borrador queda en el dueño de borradores, la app muestra Acceso y, tras reautenticar, vuelve a la pantalla con el borrador restaurado; solo entonces la persona confirma.

## Estados de pantalla

| Pantalla | Vacío | Carga | Éxito | Error |
|---|---|---|---|---|
| **Inicio** | «Todavía no hay opiniones. Publica la primera.» | Esqueleto de tarjetas | Feed con tarjetas compartidas | Aviso con «Reintentar» |
| **Actividad** | «Todavía no hay actividad pública.» | Esqueleto de grupos | Grupos de acciones públicas | Aviso con «Reintentar» |
| **Detalle de obra** | «Todavía no hay opiniones de esta obra.» | Esqueleto de tarjetas | Opiniones y media | Aviso con «Reintentar» |
| **Comentarios** | «Todavía no hay comentarios. Sé el primero en comentar.» | Esqueleto de comentarios | Lista ordenada y compositor | Aviso con «Reintentar» |
| **Perfil** | Perfil sin biografía ni avatar (no es error) | «Cargando perfil» | Handle, nombre, contadores y acciones | Aviso con «Reintentar» |
| **Acceso** | — | Entrada en curso | Pasa a Inicio | Error de credenciales bajo Contraseña; servicio caído con «Reintentar» |
| **Aviso de degradación** | Oculto mientras el servicio responde | «Comprobando el servicio…» | Desaparece y muestra datos frescos | «El servicio no responde. Estás viendo contenido de ejemplo.» con «Reintentar» |

El aviso de degradación se pinta bajo la cabecera, nunca como modal, y no roba el foco (interaction-spec, `OfflineBanner`).

## Diagrama entidad-relación

No aplica: U5 no posee entidades ni esquema. Las vistas que consume (`UserView`, `OpinionView`, `CommentView`, `ActivityView`, páginas con cursor) son las que publica C4 y su forma canónica vive en `packages/contracts/src/views.ts`; el adaptador las traduce a las vistas de los puertos de la app (BR3.6) sin añadir campos persistidos.

## Tabla resumen de reglas (vista derivada de `rules.md`)

| Regla | Enunciado breve |
|---|---|
| BR1.1 | El par real de tokens vive solo en el almacenamiento seguro |
| BR1.2 | La sesión recordada se confirma con `GET /me` antes de darla por buena |
| BR1.3 | Entrar usa la cuenta real y publica la identidad de la respuesta |
| BR1.4 | Un `401` se resuelve con una renovación y un reintento |
| BR1.5 | Una renovación imposible cierra la sesión, pero no pierde lo escrito |
| BR1.6 | Salir revoca en el servicio y borra en el dispositivo |
| BR1.7 | La sesión de Melodify y la de Spotify no se mezclan |
| BR2.1 | Base `/api/v1`, token en rutas privadas, límite de 10 s |
| BR2.2 | Un fallo de red se nombra como `unreachable` |
| BR2.3 | Un `422` se pinta en el campo que nombra el servicio |
| BR2.4 | Cada código de error tiene un tratamiento único |
| BR2.5 | Todo mensaje visible está en español, en llano y con acción |
| BR2.6 | Error y vacío son estados distintos |
| BR2.7 | El registro identifica operación y resultado sin datos personales |
| BR3.1 | El contenido se sirve de un modelo suscrito |
| BR3.2 | Páginas de 20 por defecto, máximo 50, cursor opaco |
| BR3.3 | Una colección vacía se anuncia con su texto propio |
| BR3.4 | «Cargar más» añade sin duplicar y conserva el orden |
| BR3.5 | Un cursor rechazado no borra lo ya leído |
| BR3.6 | Las vistas del servicio se traducen a las vistas de la app |
| BR3.7 | La valoración se conserva con su paso de 0,5 |
| BR4.1 | Toda escritura exige sesión confirmada y su ruta |
| BR4.2 | Un comentario lleva una clave de idempotencia estable en el cuerpo |
| BR4.3 | Un envío bloquea su acción, no la pantalla |
| BR4.4 | Un fallo de escritura no borra lo escrito |
| BR4.5 | Lo confirmado se ve en todas las pantallas |
| BR4.6 | Un duplicado se explica y se resuelve editando |
| BR4.7 | La app valida antes de enviar lo que el contrato rechazaría |
| BR4.8 | El dueño de borradores conserva lo escrito mientras la pantalla no exista |
| BR5.1 | Sin servicio se lee del respaldo y se dice |
| BR5.2 | El respaldo es de solo lectura y no se mezcla |
| BR5.3 | Sin servicio, las escrituras quedan bloqueadas con explicación |
| BR5.4 | «Reintentar» comprueba la salud y recarga |
| BR5.5 | Lo fresco sustituye al respaldo en todas las pantallas |
| BR5.6 | Lo confirmado no se presenta como perdido |
| BR5.7 | Solo una prueba real de servicio levanta el bloqueo |
| BR6.1 | Acceso deja de ser simulado con servicio disponible |
| BR6.2 | Perfil propio y ajeno leen de la API con permisos distintos |
| BR6.3 | El detalle de obra pide por tipo e identificador opaco |
| BR6.4 | La actividad pública se proyecta desde el servicio y se agrupa por día |
| BR6.5 | Cambiar de cuenta reinicia el contenido |
| BR6.6 | El recuento de opiniones de una obra solo se pinta cuando tiene fuente |

## Barrido de condiciones de borde

| Condición | Qué hace el adaptador | Regla |
|---|---|---|
| Doble toque en guardar o comentar | Bloquea el botón; el comentario reutiliza la clave y la opinión cae en el `409` de unicidad | BR4.2, BR4.3, BR4.6 |
| Sesión expirada a mitad de un envío | El borrador queda en su dueño, la app muestra Acceso y, tras reautenticar, se restaura para confirmar | BR1.5, BR4.4, BR4.8 |
| Servicio caído al abrir una pantalla | Respaldo de solo lectura con aviso y «Reintentar» | BR5.1, BR5.4 |
| Base caída (salud `503`) | Se mantiene el bloqueo de escritura; el 503 es la única señal, no hay `degraded` | BR5.7 |
| Servicio que vuelve tras un corte | La primera lectura con éxito vuelve a `online`, sustituye el respaldo y habilita escritura | BR5.5, BR5.7 |
| Escritura confirmada justo antes del corte | Sigue visible y no se reenvía | BR5.6 |
| Cursor rechazado en «Cargar más» | Aviso y lista conservada | BR3.5 |
| Página vacía | Estado vacío con su texto, sin «Reintentar» | BR3.3 |
| Error frente a vacío | «Reintentar» solo en el error | BR2.6 |
| Opinión duplicada para la misma obra | `409` explicado y oferta de editar | BR4.6 |
| Valoración con paso de 0,5 | Se conserva sin redondear | BR3.7 |
| Reseña cerca de 2000 caracteres o comentario cerca de 1000 | Validación previa con el tope del contrato | BR4.7 |
| Tipo de obra no reconocido | Se envía tal cual y el servicio decide; un rechazo se pinta en el campo | BR6.3, BR2.3 |
| Cambio de cuenta | El modelo de lectura se vacía y se repite con la identidad nueva | BR6.5 |
| Fallo de escritura en el almacenamiento seguro | Se registra y la sesión se publica igualmente al salir | BR1.6 |
| Respuesta sin los campos requeridos | Se trata como respuesta ilegible | BR3.6, BR2.2 |
| Red intermitente | Cada lectura fallida entra en `offline`; cada éxito vuelve a `online` | BR5.1, BR5.5 |

## Assumptions & Open Questions

None. Las decisiones que podían quedar abiertas ya están cerradas por etapas anteriores: la frontera vive en `app/src/data/` y no en un paquete nuevo (`design-system-mapping.md` y `developer-scan.md`), el almacén local es respaldo de solo lectura (`components.md` y el alcance del intento) y las rutas del adaptador son las que U3 y U4 publicaron realmente. El aviso de `requirements.md` cambiado después de Requirements Analysis sigue pendiente de respuesta y no altera esta especificación.
