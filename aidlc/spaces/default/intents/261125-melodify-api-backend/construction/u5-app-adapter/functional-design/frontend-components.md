# Componentes de la app — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/functional-spec.md`: recorridos y máquinas de estado que estos componentes implementan.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/rules.md`: BR1.1–BR6.5.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/refined-mockups/interaction-spec.md`: props, estados, accesibilidad y ejemplos de uso de cada componente.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/refined-mockups/design-system-mapping.md`: reutilización, frontera `app/src/data/` y papel de `content-store` como respaldo.
- `app/src/bootstrap/{App.tsx,instances.ts,session.ts,shell-services.ts}`, `app/src/state/*`, `app/src/screens/*`, `app/src/comments/createCommentsController.ts`: piezas existentes y sus puertos.
- `packages/app-session/src/{app-session.ts,session-record.ts,secure-store-adapter.ts}` y `packages/content-store/src/store.ts`: contratos actuales que U5 evoluciona o envuelve.

## Jerarquía de componentes

```
App (punto de composición)
├── AuthGate (nuevo, sesión confirmada)
│   ├── Login / AccountForm (existente, entrada real)
│   └── Shell
│       ├── AppHeader
│       ├── OfflineBanner (existente, ampliado con salud y bloqueo)
│       └── pestañas
│           ├── Inicio → FeedList (existente, cursor + estados)
│           ├── Explorar → búsqueda de Spotify (intacta)
│           ├── Crear → OpinionEditor (existente, envío real)
│           ├── Actividad → ActivityList (existente, cursor + estados)
│           └── Perfil → ProfileView (existente, identidad real)
│               └── DetalleOpinion
│                   ├── OpinionCard (compartida, existente)
│                   └── CommentThread (existente, cursor + idempotencia)
└── (fuera de la cáscara) ConfirmDeleteDialog
```

U5 no crea pantallas nuevas: sustituye la fuente de datos que hay detrás de las seis pantallas existentes y añade el aviso de sesión `AuthGate`. La tarjeta de opinión sigue siendo el componente compartido de `app/src/components/` y ninguna pantalla la reimplementa.

## Capa de datos (`app/src/data/`)

La app es hoy síncrona sobre `ContentStore`; la API es asíncrona. U5 introduce la capa que traduce una cosa en la otra sin que las pantallas hablen HTTP. Vive en `app/src/data/` porque así lo fija `team.md` y lo confirma `design-system-mapping.md`; no se crea `packages/data-access`.

| Pieza | Responsabilidad | Depende de |
|---|---|---|
| `HttpClient` | Construir la petición a `/api/v1`, adjuntar el token de acceso, aplicar el límite de 10 s y clasificar la respuesta (`ok`, `validation`, `session`, `client`, `server`, `unreachable`) | Configuración del servicio, tokens en memoria, logger |
| `SessionTokens` | Leer, guardar y borrar el par real en `expo-secure-store` bajo su propia clave; mantener el acceso en memoria; renovar una sola vez | Almacenamiento seguro, `HttpClient` |
| `ContentGateway` | Publicar el modelo de lectura por recurso (`loading`/`ready`/`empty`/`error`/`offline`), paginar con cursor y ejecutar los comandos asíncronos | `HttpClient`, `SessionTokens`, `ContentStore` como respaldo, `ServiceAvailability` |
| `ServiceAvailability` | Sostener `online`/`offline`/`retrying` y consultar `GET /health` | `HttpClient` |
| `ViewMapper` | Traducir `UserView`, `OpinionView`, `CommentView`, `ActivityView` y páginas a las vistas de los puertos | `@melodify/contracts` (solo tipos) |

**Por qué un `ContentGateway` y no un `ContentStore` remoto:** `ContentStore` responde de forma síncrona y su modelo es el de un almacén en memoria. Un almacén HTTP no puede responder igual sin mentir en el primer render. El gateway conserva la forma que las pantallas ya entienden —suscripción más instantánea— pero la instantánea lleva estado, y los comandos devuelven un resultado con código en vez de un valor inmediato. `ContentStore` no se toca: queda detrás como respaldo de solo lectura (BR5.1).

## Componentes

### `AuthGate` (nuevo)

Envuelve las acciones que escriben y decide si hay sesión confirmada. No intercepta la navegación normal: la app sigue entrando a Inicio sin sesión de Spotify, pero publicar, comentar, dar me gusta, seguir y editar exigen sesión de Melodify.

| Prop | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| `session` | vista de sesión de la app | sí | Estado vigente publicado por `SessionTokens` |
| `availability` | `online` \| `offline` | sí | Distingue sesión vencida de servicio caído |
| `onReauth` | acción | sí | Lleva a Acceso conservando la acción pendiente |
| `children` | contenido | sí | Acción o pantalla protegida |

| Estado | Cuándo | Qué se pinta |
|---|---|---|
| `default` | sesión confirmada | El contenido, sin aviso |
| `checking` | comprobando la sesión al arrancar | Aviso discreto de comprobación, sin bloquear la lectura |
| `expired` | renovación imposible | Aviso en español con «Iniciar sesión» |
| `offline` | servicio caído | Aviso de degradación, sin culpar a la sesión |

Accesibilidad: el aviso de caducidad se anuncia como alerta y el de comprobación como estado; el foco va al botón de acceso solo cuando la sesión expira.

### `OfflineBanner` (existente, se amplía)

Hoy refleja solo la red del dispositivo. Pasa a reflejar la disponibilidad del servicio, que es la que importa para decidir si se puede escribir.

| Prop | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| `available` | booleano | sí | Resultado de `ServiceAvailability` |
| `retrying` | booleano | no | Comprobación en curso |
| `readOnly` | booleano | no | Bloquea las escrituras mientras falla |
| `onRetry` | acción | sí | Comprueba la salud y relanza la lectura |

Textos: oculto mientras el servicio responde; «El servicio no responde. Estás viendo contenido de ejemplo.» con «Reintentar» en `offline`; «Comprobando el servicio…» en `retrying`. El aviso va bajo la cabecera, nunca como modal, y no roba el foco al aparecer.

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

### `CommentThread` (existente, cambia su fuente)

| Prop | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| `comments` | lista de comentarios | sí | Página acumulada |
| `status` | estados del recurso | sí | Igual que el feed |
| `cursor` | texto o nulo | no | Cursor siguiente |
| `onSubmit` | acción asíncrona | sí | Envía texto validado y clave de idempotencia |
| `onLoadMore` / `onRetry` | acciones | no | Página siguiente / repetición |

- **Vacío:** «Todavía no hay comentarios. Sé el primero en comentar.»
- **Envío:** el botón se deshabilita solo durante el envío; el compositor conserva el texto si falla y ofrece «Reintentar» con la misma clave.
- **Accesibilidad:** el compositor es un formulario etiquetado «Escribe un comentario»; tras publicar, el foco va al comentario nuevo; tras un error, al campo.

### `OpinionEditor` / Crear (existente, envío real)

| Prop | Tipo | Obligatoria | Descripción |
|---|---|---|---|
| `workType` | `cancion` \| `album` \| `artista` | sí | Tipo de obra |
| `workId` | texto | sí | Identificador externo opaco, sin normalizar |
| `workTitle` / `workArtist` | texto | sí | Metadatos de la obra elegida en el catálogo |
| `rating` | número | no | 0,5 a 5 en pasos de 0,5 |
| `review` | texto | no | 1 a 2000 caracteres |
| `mode` | `create` \| `edit` | no | Publicar o editar |
| `onSubmit` | acción asíncrona | sí | Envía datos válidos y devuelve resultado |

- **Envío:** el botón se deshabilita mientras dura; la pantalla sigue navegable; el texto y la valoración sobreviven a cualquier fallo.
- **Duplicado:** un conflicto explica que ya hay una opinión de esa obra para esa cuenta y ofrece editarla en lugar de reintentar la creación.
- **Accesibilidad:** grupo de valoración etiquetado y anunciado como número; el foco va al campo inválido tras un error.

### `ProfileView` (existente, identidad real)

- **Propio:** lee `GET /me` y ofrece editar perfil y borrar cuenta; los contadores salen de la respuesta.
- **Ajeno:** lee `GET /users/:handle` y solo ofrece seguir; ningún control de edición.
- **Vacío:** perfil sin biografía ni avatar es un estado normal, no un error.
- **Avatar:** referencia de texto; si no hay, se usa la inicial, igual que en la tarjeta.

### `AccountForm` / Acceso (existente, validación real)

- Envía las credenciales al adaptador y decide con el código de respuesta; no compara credenciales en la app.
- El error de credenciales se pinta bajo Contraseña; el de servicio, bajo el botón con «Reintentar», sin borrar ningún campo.
- El botón no se deshabilita al fallar: «Reintentar» repite la entrada con lo escrito.

### `ConfirmDeleteDialog` (existente, conecta borrado)

Confirma el borrado de cuenta contra `DELETE /users/me`. En éxito, cierra la sesión y vuelve a Acceso; en fallo, muestra el mensaje en español y deja cerrar sin borrar. El texto explica el plazo máximo de 30 días antes de confirmar.

## Validación de formularios

| Campo | Regla | Mensaje |
|---|---|---|
| Handle (alta y acceso) | 3–30 caracteres, letras, números y guion bajo | «El handle debe tener entre 3 y 30 caracteres y solo admite letras, números y guion bajo.» |
| Nombre visible | 1–40 caracteres | «Escribe un nombre visible de hasta 40 caracteres.» |
| Contraseña (alta) | 8–128 caracteres | «La contraseña debe tener al menos 8 caracteres.» |
| Contraseña (acceso) | no vacía | «Escribe tu contraseña.» |
| Valoración | 1–5 en pasos de 0,5 | «Elige una valoración entre 1 y 5 estrellas.» |
| Reseña | 1–2000 caracteres | «La reseña debe tener entre 1 y 2000 caracteres.» |
| Comentario | 1–500 caracteres | «El comentario debe tener entre 1 y 500 caracteres.» |
| Biografía | hasta 200 caracteres | «La biografía no puede superar los 200 caracteres.» |

La validación se dispara al abandonar el campo y al confirmar, nunca en cada pulsación. Los topes se leen de los valores compartidos (`MAX_OPINION_LENGTH`, `MAX_COMMENT_LENGTH` y los del contrato), no se escriben a mano. La app valida lo mismo que rechazaría el contrato, pero el mensaje que se pinta es el del servicio cuando el servicio responde `422`.

## Puntos de integración con la API

| Operación de la app | Ruta | Disparador | Efecto en el modelo de lectura |
|---|---|---|---|
| Confirmar sesión | `GET /me` | arranque con par guardado | Publica la identidad; reinicia el contenido |
| Entrar | `POST /auth/login` | Acceso | Guarda el par y publica `signedIn` |
| Renovar | `POST /auth/refresh` | `401` de una operación | Sustituye el par y repite una vez |
| Salir | `POST /auth/logout` | «Cerrar sesión» | Borra el par y vacía el contenido |
| Feed | `GET /feed` | Inicio | Recurso `feed` |
| Opiniones de una obra | `GET /works/:type/:externalId/opinions` | detalle de obra | Recurso `work:<type>:<id>` |
| Una opinión | `GET /opinions/:id` | detalle de opinión | Recurso `opinion:<id>` |
| Comentarios | `GET /opinions/:id/comments` | detalle de opinión | Recurso `comments:<id>` |
| Actividad | `GET /users/:handle/activity` | Actividad | Recurso `activity:<handle>` |
| Perfil propio / ajeno | `GET /me`, `GET /users/:handle` | Perfil | Recurso `profile:<id>` |
| Publicar | `POST /opinions` | Crear | Inserta en `feed` y en `work:<type>:<id>` |
| Editar opinión | `PATCH /opinions/:id` | Editar | Sustituye la opinión en todos los recursos que la contienen |
| Comentar | `POST /opinions/:id/comments` | CommentThread | Añade a `comments:<id>` y sube el contador |
| Me gusta | `PUT`/`DELETE /opinions/:id/like` | tarjeta | Actualiza contador y marca en todas las copias |
| Seguir | `PUT`/`DELETE /users/:handle/follow` | tarjeta o perfil | Actualiza marca y contadores |
| Editar perfil | `PATCH /users/me` | Perfil propio | Sustituye la vista de perfil |
| Borrar cuenta | `DELETE /users/me` | ConfirmDeleteDialog | Cierra la sesión y vacía el contenido |
| Salud | `GET /health` | «Reintentar» | Cambia `online`/`offline` |

Reglas de la costura:

- Una sola instancia de cada pieza, construida en `app/src/bootstrap/` y entregada a las pantallas como ya hace `ScreenDependencies`; ninguna pantalla construye su propio cliente.
- El gateway nunca recibe el token de Spotify ni lo reenvía (BR1.7).
- Los hooks existentes (`useContent`, `usePerfil`, `useDetalleOpinion`, `useActividad`, `useCardActions`, `createCommentsController`) pasan a leer del gateway; las vistas no cambian su forma salvo por el estado `offline` y el bloqueo de escritura.
- `useCatalog` sigue pidiendo el recuento de opiniones a `countOpinions`; el gateway lo sirve del recurso de obra ya leído y no hace una petición por tarjeta.

## Assumptions & Open Questions

None. Las dudas de integración quedan cerradas por el código existente: el punto de composición entrega instancias únicas, las pantallas ya consumen puertos y el almacén local ya está aislado en un paquete. El aviso sobre `requirements.md` cambiado tras Requirements Analysis sigue pendiente y no afecta a esta jerarquía.
