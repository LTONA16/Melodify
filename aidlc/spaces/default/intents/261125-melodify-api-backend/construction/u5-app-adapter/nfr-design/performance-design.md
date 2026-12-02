# Diseño de rendimiento, red y mapeo de vistas — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-requirements/performance-requirements.md`: NFR3.1–NFR3.3, NFR4.1–NFR4.2, NFR5.1–NFR5.2, NFR6.1.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-requirements/security-requirements.md`: NFR2.1, NFR7.1, NFR9.1.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-requirements/tech-stack-decisions.md`: Fetch nativo, `import type` de `@melodify/contracts`, reductores propios y respaldo local.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/functional-spec.md`: WF-U5-01..WF-U5-11 y máquinas de estado.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`: `/api/v1`, timeout `10_000 ms`, paginación por cursor y contrato de errores.

## Patrones arquitectónicos de rendimiento y datos

### Transporte acotado y resolución de URL (`NFR3.1`, `NFR9.1`)

- **`HttpClient` (`app/src/data/http-client.ts`)**: ejecuta todas las llamadas HTTP mediante `globalThis.fetch` envuelto en un `AbortController` calibrado a exactamente **`10_000 ms`**. El temporizador siempre se libera en un bloque `finally`.
- **Resolución de `EXPO_PUBLIC_API_URL`**:
  - La app lee el origen base desde `process.env.EXPO_PUBLIC_API_URL` (ejemplo: `http://192.168.1.50:3000`).
  - El constructor normaliza barras finales y añade el prefijo `/api/v1` solo si no viene incluido (nunca duplica `/api/v1/api/v1`).
  - Si `EXPO_PUBLIC_API_URL` falta, está vacía o no corresponde a una URL `http://` o `https://` válida, la configuración **no lanza error fatal al importar Expo Go**; cada llamada devuelve resultado tipado `unreachable` para activar el respaldo local en solo lectura con el banner en español.
- **Clasificación única de respuestas**: `ok` (`2xx`), `validation` (`422` con `field`), `session` (`401` / `403` según código), `conflict` (`409`), `notFound` (`404`), `rateLimit` (`429`), `server` (`5xx`) y `unreachable` (timeout o fallo de transporte).

### Modelo suscrito, aislamiento por recurso y respaldo local (`NFR3.2`, `NFR3.3`, `NFR6.1`)

- **`ContentGateway` (`app/src/data/content-gateway.ts`)**: sostiene un almacén en memoria con patrón `subscribe()` dividido por recurso independiente:
  - `feed` (`GET /feed`)
  - `worksByKey` (`GET /works/:type/:externalId/opinions`)
  - `commentsByOpinion` (`GET /opinions/:id/comments`)
  - `activityByHandle` (`GET /users/:handle/activity`)
  - `profilesByHandle` (`GET /users/:handle`, `GET /users/:handle/followers`, `GET /users/:handle/following`)
- **Aislamiento de fallos**: un error en `commentsByOpinion` o `activityByHandle` solo marca esa colección en estado `error` sin invalidar `feed` ni vaciar listas previamente cargadas.
- **Respaldo local de solo lectura (`ContentStore`)**:
  - Cuando `ServiceAvailability` entra en `offline`, `ContentGateway` proyecta instantáneas de lectura desde el respaldo local `@melodify/content-store` etiquetadas con bandera explícita `fromBackup: true`.
  - Los comandos de escritura verifican `availability === "online"` antes y durante la confirmación; en `offline` bloquean el envío con mensaje explicativo en español y jamás mutan `@melodify/content-store`.
  - Al llegar la primera lectura `2xx` (o `GET /health` -> `200 { status: "ok", database: "up" }`), el recurso reemplaza completamente las entradas `fromBackup: true` por datos reales sin mezclar orígenes y sin requerir reinicio. Si `GET /health` devuelve `503` (`database_unavailable`), `ServiceAvailability` mantiene el bloqueo de escritura aunque el banner indique servicio degradado.

### Concurrencia, paginación y coalescencia (`NFR4.1`, `NFR4.2`, `NFR6.1`)

- **Paginación acotada (`limit = 20`, tope `50`)**:
  - `feed`, `works/:type/:externalId/opinions`, `opinions/:id/comments`, `users/:handle/followers` y `users/:handle/activity` consumen páginas con `{ items, nextCursor }` concatenando «Cargar más» y deduplicando por ID estable sin alterar el orden devuelto por el servidor.
  - Si un cursor es rechazado (`422 field: "cursor"`), se conserva la lista acumulada en memoria y se muestra error local recuperable con «Reintentar».
  - **Excepción alineada de `Q1-A`**: `GET /users/:handle/following` consume el esquema real publicado `FollowingList` (`{ authorId, followingCount, following }`, sin cursor) en lugar de asumir `CursorPage`.
- **Single-flight de sesión y protección de doble envío**:
  - `AppSession.refreshOnce()` guarda una promesa única en vuelo (`inFlightRefresh`); múltiples `401` simultáneos esperan esa misma promesa y generan exactamente **1** petición `POST /auth/refresh` y **1** reintento en `ApiClient`.
  - Los comandos de escritura colocan únicamente su botón origen en estado `submitting`; `POST /opinions/:id/comments` reutiliza su `idempotencyKey` (`1..128`) entre reintentos de red o reautenticación, invalidándola solo al confirmar `201` o editar el texto.

### Estrategia de traducción en `ViewMapper` (`NFR5.1`, `NFR5.2`)

- **Conservación de `opinionId`**: `ViewMapper` proyecta `OpinionView.id` hacia **`OpinionCardModel.opinionId`** (no renombra a `id`) y preserva la forma esperada por `InicioView`, `DetalleObraView`, `DetalleOpinionView`, `useCardActions` y `useCrear` sin romper componentes ni pruebas existentes.
- **Identificador externo opaco y `WorkType`**:
  - `externalId` se reenvía byte a byte sin `trim()` ni cambio de mayúsculas.
  - `WorkType` mapea explícitamente entre el dominio API (`"cancion" | "album" | "artista"`) y `@melodify/catalog` (`"track" | "album"`): `"track" <-> "cancion"`, `"album" <-> "album"`, y conserva `"artista" -> "artista"` en lecturas de opiniones, obras y actividad desde el backend (con etiqueta visual de artista) mientras el editor desde Explorar crea obras `"cancion"` o `"album"`.
- **Granularidad `0.5` en valoraciones (`packages/design-system/src/ratings.ts` y `ViewMapper`)**:
  - Las valoraciones de opiniones (`0.5..5.0` en pasos de `0.5`) y promedios mostrados conservan el paso de `0.5` (`Math.round(value * 2) / 2` cuando aplique formato visual), evitando redondeo entero prematuro.

## Assumptions & Open Questions

None. Todos los patrones responden directamente a `performance-requirements.md`, `contract-summary.md` y las rutas reales publicadas por U3 y U4.
