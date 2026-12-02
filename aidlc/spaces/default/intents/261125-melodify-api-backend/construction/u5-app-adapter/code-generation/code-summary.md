# Resumen de generación de código — `u5-app-adapter`

> Implementación completa de la unidad U5 (`u5-app-adapter`, tipo `ui`) siguiendo `code-generation-plan.md` y `unit-test-instructions.md` en cadencia `test-after`, continuando desde el avance base del commit `3c85238` (Steps 1–6) hasta completar los Steps 7–12.

## Archivos creados y modificados en U5

### Capa de datos y sesión (`app/src/data/` y `packages/app-session/`)

- `app/.env.example`, `app/tsconfig.json`, `app/src/data/env.ts`, `app/src/data/types.ts` — configuración `EXPO_PUBLIC_API_URL` segura en Expo Go (`resolveApiBaseUrl`), referencia de compilación a `@melodify/contracts` solo por tipos (sin Zod en runtime) y vocabulario propio de la capa de datos.
- `app/src/data/http-client.ts`, `app/src/data/validators.ts`, `app/src/data/view-mapper.ts`, `app/src/data/draft-store.ts`, `app/src/data/service-availability.ts` — transporte `fetch` con timeout duro de `10_000 ms`, validadores con `Intl.Segmenter` (`1..2000` reseña, `1..1000` grafemas y UTF-16 comentarios, `PATCH /users/me`), mapeo de vistas (`opinionId`, `externalId` opaco, pasos `0.5`, cinco tipos de actividad), `DraftStore` etiquetado por `userId` e `idempotencyKey`, y sonda `GET /api/v1/health` exclusiva de «Reintentar».
- `packages/app-session/src/{session-record.ts,app-session.ts,index.ts}`, `app/src/data/api-client.ts`, `app/src/data/session-controller.ts` — persistencia de tokens en `expo-secure-store`, máquina de cuatro estados (`checking | signedIn | signedOut | expired`), coalescencia single-flight `refreshOnce()`, reintento único ante `401` y secuencia de arranque `GET /me`, entrada (`POST /auth/login` sin `trim()` a la contraseña), salida y borrado.
- `app/src/data/content-gateway.ts` — modelo suscrito independiente (`feed`, `works`, `opinion:<id>`, `comments`, `profile-me`, `profiles`, `followers`, `following` sobre `FollowingList`), paginación por cursor (`limit=20`, máx `50`) con deduplicación y conservación de lista ante `422`, mutaciones (`POST /opinions`, `PATCH /opinions/:id` estricto `{ rating, text }`, `PUT/DELETE /opinions/:id/like`, `POST /opinions/:id/comments` con `idempotencyKey`, `PUT/DELETE /users/:handle/follow`, `PATCH /users/me`, `DELETE /users/me`), respaldo de solo lectura desde `@melodify/content-store` en `offline` y recarga sin mezcla al recuperar `online`.
- `app/src/data/activity-gateway.ts` — lectura paginada de `GET /users/:handle/activity`, traducción y agrupación por día de los cinco `kind` públicos, y respaldo de solo lectura desde `@melodify/activity`.
- `app/src/comments/createCommentsController.ts` — soporte de modo `ContentGateway` con `MAX_COMMENT_CHARS = 1000` e `idempotencyKey` estable en `DraftStore`, manteniendo compatibilidad síncrona sobre `ContentStore`.

### Integración en bootstrap, estado, componentes y pantallas (`app/src/`)

- `app/src/bootstrap/{session.ts,instances.ts,comments.ts,shell-services.ts,App.tsx}` y `app/src/screens/dependencies.ts` — instancias únicas de `httpClient`, `apiClient`, `serviceAvailability`, `draftStore`, `contentGateway`, `activityGateway` y `sessionController`; integración de `AuthGate` (`checking`, `signedOut`, `expired` con preservación de `handle`) conservando Spotify PKCE y respaldo local intactos.
- `app/src/state/{ratings.ts,opinionCardModel.ts,useServiceAvailability.ts,useContent.ts,useCardActions.ts,useActividad.ts}` — precisión `0.5` en `averageRating`, mapeo `AppOpinion`, suscripción a disponibilidad de servicio y hooks conectados al gateway con bloqueo de escrituras en `offline`.
- `app/src/components/OfflineBanner.tsx` — aviso `available` / `retrying` («Comprobando el servicio…») / `offline` («El servicio no responde. Estás viendo contenido de ejemplo.») con «Reintentar».
- `app/src/screens/login/LoginScreen.tsx` — estados `checking`, `expired` con banner y `handle` preservado, y errores `422` bajo campo (`handle` / `password`).
- `app/src/screens/inicio/{InicioScreen.tsx,InicioView.tsx}` — feed remoto suscrito, «Cargar más» y recuperación tras respaldo `offline`.
- `app/src/screens/detalle-obra/{useDetalleObra.ts,DetalleObraView.tsx,DetalleObraScreen.tsx}` y `app/src/screens/detalle-opinion/{useDetalleOpinion.ts,DetalleOpinionView.tsx,DetalleOpinionScreen.tsx}` — consultas por `type` y `externalId` opaco, «Media de las opiniones cargadas» con cursor, paginación y lectura `GET /opinions/:id`.
- `app/src/screens/crear/{useCrear.ts,CrearView.tsx,CrearScreen.tsx}` — edición estricta `PATCH /opinions/:id` sin `work`, manejo de `409` ofreciendo editar, errores `422` por campo, bloqueo por envío en curso y restauración de borradores desde `DraftStore`.
- `app/src/screens/actividad/{activityModel.ts,ActividadView.tsx,ActividadScreen.tsx}` — cinco tipos de actividad pública, paginación y navegación tanto a `DetalleOpinion` como a perfil ajeno (`@handle`) al pulsar `followed`.
- `app/src/screens/perfil/{usePerfil.ts,PerfilView.tsx,PerfilScreen.tsx,ProfileEditorModal.tsx,ConfirmDeleteDialog.tsx}` — perfil propio (`GET /me` + `GET /users/:handle` sin «Mis opiniones»), perfil ajeno (`Seguir` sin controles de edición), modal de edición (`PATCH /users/me`) y confirmación de eliminación de cuenta con aviso de plazo máximo de 30 días (`DELETE /users/me`).

## Resumen de verificación y pruebas

| Verificación | Resultado | Detalle |
|---|---|---|
| `npm run typecheck` (`tsc -b`) | **Pasó** (código 0) | Compilación limpia sin errores en todo el monorepo. |
| `npm run lint` (`eslint .`) | **Pasó** (código 0) | 0 errores y 0 advertencias. |
| Búsqueda de `console.` fuera de `app/src/bootstrap/logger.ts` | **Pasó** (0 ocurrencias) | Verificado sobre `app/src/**` y `packages/app-session/src/**` (excluyendo `__tests__`). |
| Suite Step 4 (`http-client`, `validators`, `view-mapper`, `draft-store`, `service-availability`) | **Pasó** (5 archivos, 125/125 pruebas) | Cobertura de transporte, grafemas, mapeo `0.5`, borradores y `/health`. |
| Suite Step 6 (`packages/app-session`, `api-client`, `session-controller`) | **Pasó** (6 archivos, 116/116 pruebas) | Cobertura de coalescencia `401`, arranque `GET /me` y sesión caducada. |
| Suite Step 8 (`content-gateway`, `activity-gateway`, `comments-controller`) | **Pasó** (3 archivos, 26/26 pruebas) | Cobertura de colecciones, cursor `422`, respaldo `offline`, `idempotencyKey` y propagación. |
| Suite acotada Step 10 (`packages/app-session` y `app/src/{data,comments,state,components,screens,bootstrap}`) | **Pasó** (53 archivos, 633/633 pruebas) | Integración completa de pantallas, modales, `OfflineBanner` y `AuthGate`. |
| Suite completa `npm test` (`jest --coverage`) | **Pasó** (109 archivos, 1116/1116 pruebas) | Supera el umbral `>= 80%` de líneas en todos los archivos bajo `app/src/**` y `packages/app-session/src/**`. |

## Alcance y desviaciones

- Alcance estricto respetado: únicamente se modificaron archivos en `app/` y `packages/app-session/` (más los artefactos de construcción de `u5-app-adapter`); `apps/api/**`, `packages/contracts/**`, `packages/content-store/**`, `packages/spotify/**`, `jest.config.js` y `.github/workflows/ci.yml` permanecieron intactos.
- En `app/src/screens/detalle-obra/__tests__/detalle-obra-screen.test.tsx` y `app/src/screens/detalle-opinion/__tests__/detalle-opinion.test.tsx` se actualizó la aserción de media de la siembra de `Bohemian Rhapsody` (`5` -> `4.5`) para reflejar la precisión `0.5` fijada por BR3.7 en `app/src/state/ratings.ts`.
