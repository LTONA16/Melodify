# Componentes lógicos y dominios de fallo — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-requirements/performance-requirements.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-requirements/security-requirements.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-requirements/tech-stack-decisions.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/functional-spec.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/domain-design/components.md`: `MobileClientComponent`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`: rutas y sobres `/api/v1`.

## Inventario de componentes lógicos (`app/src/data/` y punto de composición)

```mermaid
flowchart LR
  UI["Pantallas y AppShell"] --> AG["AuthGate"]
  UI --> CG["ContentGateway"]
  UI --> DS["DraftStore"]
  AG --> SC["SessionController"]
  CG --> AC["ApiClient"]
  CG --> SA["ServiceAvailability"]
  CG --> CS["ContentStore respaldo"]
  CG --> VM["ViewMapper"]
  SC --> AS["AppSession"]
  SC --> AC
  AC --> AS
  AC --> HC["HttpClient"]
  AS --> HC
  AS --> SS["expo-secure-store"]
  SA --> HC
```

Text fallback: Las pantallas de `app/src/screens/` y `AuthGate` consumen `ContentGateway`, `DraftStore` y `SessionController`; `SessionController` coordina a `AppSession` y `ApiClient`; `ApiClient` usa `HttpClient` y la renovación única de `AppSession`; `ServiceAvailability` evalúa lecturas y `GET /health` vía `HttpClient`; `ContentGateway` traduce respuestas reales con `ViewMapper` y cae al respaldo `@melodify/content-store` de solo lectura cuando `ServiceAvailability` está `offline`. No existen dependencias cíclicas.

| Componente lógico | Ubicación prevista | Responsabilidad y frontera | Dominio de fallo / Blast radius |
|---|---|---|---|
| `HttpClient` | `app/src/data/http-client.ts` | Resuelve `EXPO_PUBLIC_API_URL`, ejecuta `fetch` con `AbortController` (`10_000 ms`) y clasifica respuestas/sobres sin conocer sesión ni UI. | Un fallo HTTP/timeout afecta solo a la petición en curso y devuelve resultado tipado sin lanzar excepciones no controladas. |
| `AppSession` (evolución) | `packages/app-session/src/*` + `app/src/bootstrap/session.ts` | Dueño exclusivo del par `accessToken`/`refreshToken` en `expo-secure-store`, instantánea de identidad, `login`, `logout` y `refreshOnce()` coalescido en single-flight (`checking`/`signedIn`/`signedOut`/`expired`). | Aislado de `@melodify/spotify`; una renovación fallida por `401` expira la sesión limpiando tokens pero sin tocar borradores ya resguardados en `DraftStore`. |
| `ApiClient` | `app/src/data/api-client.ts` | Adjunta `Authorization: Bearer` y ante `401` invoca exactamente una vez `AppSession.refreshOnce()` repitiendo la petición una única vez. | Evita tormentas de refresco y encapsula el reintento transparente para todas las rutas autenticadas. |
| `SessionController` | `app/src/data/session-controller.ts` | Secuencia arranque (`GET /me` -> confirmación/renovación/modo `offline`), entrada (`signIn`) y salida/borrado limpiando almacenes. | Un corte de red en arranque no revoca tokens guardados ni bloquea la lectura del respaldo local. |
| `ServiceAvailability` | `app/src/data/service-availability.ts` | Mantiene estado `online \| offline \| retrying` y bandera `writesAllowed` separada mediante `GET /health`. | Si PostgreSQL cae (`503`), las escrituras quedan bloqueadas de forma independiente incluso tras lecturas previas en caché. |
| `DraftStore` | `app/src/data/draft-store.ts` | Conserva borradores activos de opinión (`work`, `rating`, `text`, `editingOpinionId`), comentario (`opinionId`, `text`, `idempotencyKey`) y edición de perfil por encima de `AuthGate`. | Sobrevive al desmontaje temporal por sesión `expired`; se vacía al confirmar `2xx` o borrar/cambiar cuenta. |
| `ViewMapper` | `app/src/data/view-mapper.ts` | Mapea vistas `@melodify/contracts` (`OpinionView`, `CommentView`, `AuthorDetailView`, `FollowingList`, `ActivityView`) a modelos UI preservando `opinionId`, `externalId` opaco, mapeo `WorkType` y precisión `0.5` en `rating`. | Aísla cambios menores de formato del contrato sin propagarlos a las pantallas existentes. |
| `Validators` | `app/src/data/validators.ts` | Validadores puros en TypeScript con `Intl.Segmenter` para opiniones, comentarios y perfil sin depender de Zod runtime ni de `apps/api/**`. | Evita errores de bundle en Expo Go y captura entradas inválidas antes de gastar cuota/red. |
| `ContentGateway` | `app/src/data/content-gateway.ts` | Reemplaza la fuente de datos síncrona por estado suscrito por colección, paginación deduplicada (`limit=20`, máx `50`), mutaciones asíncronas y lectura de respaldo en `offline`. | Un fallo en un recurso (p. ej. comentarios o actividad) no degrada las demás pestañas ni corrompe `@melodify/content-store`. |
| Cableado UI / Navegación | `app/src/bootstrap/{App.tsx,instances.ts,shell-services.ts}` y pantallas afectadas | Integra `AuthGate`, `OfflineBanner`, `ProfileEditor`, `ConfirmDeleteDialog`, enrutado de evento `followed` en `Actividad` hacia `@handle`, y vista de perfil ajeno (`GET /users/:handle`) dentro de la navegación de la cáscara. | Desacoplado de `@melodify/design-system`; si una pantalla aún no recibe red, presenta estados en español con «Reintentar». |

## Reglas de integración entre unidades

- **Compatibilidad exacta con U2/U3/U4**:
  - `PATCH /api/v1/opinions/:id` envía estrictamente `{ rating, text }` (sin `work`).
  - `GET /api/v1/users/:handle` proyecta `AuthorDetailView` (perfil propio combina identidad privada de `AppSession`/`GET /me` con contadores de `/users/:handle` cuando aplique).
  - `GET /api/v1/users/:handle/following` lee `FollowingList` sin cursor; `GET /api/v1/users/:handle/followers` usa `CursorPage<AuthorView>`.
  - `PUT`/`DELETE /opinions/:id/like` y `PUT`/`DELETE /users/:handle/follow` consumen respuestas `200` (`ToggleLikeResult` y `ToggleFollowResult`) actualizando contadores reales en `ContentGateway`.

## Assumptions & Open Questions

None. Los componentes lógicos completan el puente entre el diseño funcional de `u5-app-adapter` y la fase de infraestructura/planificación de generación de código.
