# Requisitos de rendimiento — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/functional-spec.md`: flujos de lectura, paginación, refresco único, respaldo local y recuperación.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/rules.md`: BR1.4, BR2.1, BR3.1–BR3.7, BR4.2–BR4.7, BR5.1–BR5.7.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md`: NFR3, NFR4, NFR5, NFR6, A5.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`: timeout de `10 s`, páginas acotadas (`<= 50`), cursor opaco.
- `aidlc/spaces/default/codekb/Melodify/technology-stack.md`: Expo SDK 58, React Native 0.88.1, reductores propios con `subscribe()`.

## Requisitos no funcionales aplicables (`u5-app-adapter`, tipo `ui`)

### Presupuesto temporal, red y degradación

| ID | Origen | Requisito cuantitativo / verificable | Criterio de verificación |
|---|---|---|---|
| **NFR3.1** | NFR3 | Todo transporte HTTP en `HttpClient` hacia `/api/v1` aplica un **timeout máximo de `10_000 ms`** mediante `AbortController`; un corte o agotamiento de tiempo clasifica el fallo como `unreachable` sin bloquear el hilo de interfaz. | Pruebas Jest con temporizadores/fetch abortable verificando cancelación exacta a los `10_000 ms` y estado `offline`/`error`. |
| **NFR3.2** | NFR3 | Cada colección de lectura en `ContentGateway` (feed, detalle de obra, comentarios, actividad, perfil) aísla sus fallos y transiciona de forma independiente; ante fallo de red en lecturas sirve `ContentStore` en modo **solo lectura** sin sobrescribir ni perder acciones ya confirmadas y sin mezclar datos de respaldo con datos vivos. | Pruebas de `ContentGateway` confirmando aislamiento por recurso y ausencia de escrituras mutando `ContentStore` mientras `ServiceAvailability` está en `offline`. |
| **NFR3.3** | NFR3 | La recuperación automática tras corte se dispara con cualquier lectura `2xx` o mediante «Reintentar» consultando `GET /health` (`200` con `status: "ok"` y `database: "up"`). Si `GET /health` responde `503` o falla, las escrituras permanecen bloqueadas en el cliente. | Pruebas de `ServiceAvailability` verificando transición `offline -> retrying -> online` solo ante `200 ok/up` y bloqueo sostenido ante `503`. |

### Concurrencia y coherencia en el cliente

| ID | Origen | Requisito cuantitativo / verificable | Criterio de verificación |
|---|---|---|---|
| **NFR4.1** | NFR4 | Las respuestas `401` concurrentes de múltiples peticiones en vuelo se **coalescen en una única llamada** `POST /auth/refresh` dentro de `AppSession.refreshOnce()`. Cada operación original se reintenta como máximo **1 vez** tras obtener el nuevo par de tokens; un segundo `401` no reintenta. | Prueba con 3+ peticiones simultáneas devolviendo `401`: `fetch` a `/auth/refresh` se invoca exactamente 1 vez y cada petición original se reintenta 1 vez. |
| **NFR4.2** | NFR4 | Los botones de envío entran en `submitting` (deshabilitados mientras dura la petición sin bloquear navegación general); `POST /opinions/:id/comments` reutiliza una misma `idempotencyKey` (`1..128`) entre reintentos de red o sesión expirada mientras el texto no cambie, y `POST /opinions` interpreta `409` sin reintento ciego ofreciendo editar la opinión existente. | Pruebas de `DraftStore` y comandos comprobando reutilización de `idempotencyKey`, invalidación al editar texto y manejo explícito de `409`. |

### Integridad de datos, unidades y tamaño de páginas

| ID | Origen | Requisito cuantitativo / verificable | Criterio de verificación |
|---|---|---|---|
| **NFR5.1** | NFR5 | `ViewMapper` conserva `externalId` de forma opaca (sin recortar, normalizar mayúsculas ni quitar ceros) y mapea explícitamente `WorkType` entre la API (`"cancion" | "album" | "artista"`) y el catálogo móvil (`"track" | "album"`) preservando `opinionId` intacto en `OpinionCardModel`. | Pruebas unitarias de `ViewMapper` con IDs con ceros a la izquierda, casos mixtos, tipos `"cancion"/"album"` y conservación de `opinionId`. |
| **NFR5.2** | NFR5 | La validación previa en cliente replica las cotas del servicio mediante segmentación por grafemas (`Intl.Segmenter`) sin importar módulos del servidor: reseña `1..2000`, comentario `1..1000` (y `<= 1000` unidades UTF-16), `bio` `1..300` o `null`, `displayName` `1..40`, `avatarUrl` URL `http/https` `<= 512` o `null`; las valoraciones conservan el paso `0.5` (`0.5..5.0`) en `ratings.ts` sin redondeo entero prematuro, y `/following` consume `FollowingList` sin asumir cursor. | Pruebas unitarias con emojis compuestos, `bio: null`, valoración `3.5`/`4.5` y listas `FollowingList`. |

### Paginación acotada y presupuesto de renderizado

| ID | Origen | Requisito cuantitativo / verificable | Criterio de verificación |
|---|---|---|---|
| **NFR6.1** | NFR6 | Sin objetivo numérico de latencia fijado en el alcance (`A5`); toda petición paginada por cursor (`GET /feed`, `/works/:type/:externalId/opinions`, `/opinions/:id/comments`, `/users/:handle/followers`, `/users/:handle/activity`) solicita **`limit = 20`** por defecto (cota máxima **`50`**) y «Cargar más» deduplica por identificador estable. Un único `ContentGateway` suscrito alimenta todas las pantallas para evitar lecturas duplicadas tras una mutación confirmada. | Pruebas de paginación verificando deduplicación de elementos solapados y propagación a Inicio/Detalle/Perfil tras una única mutación. |

## Assumptions & Open Questions

None. Todos los límites temporales (`10_000 ms`), tamaños de página (`20`, máx. `50`), cotas de entrada y ausencia de SLA numérico provienen directamente de `requirements.md`, `contract-summary.md` y las rutas reales de U3/U4.
