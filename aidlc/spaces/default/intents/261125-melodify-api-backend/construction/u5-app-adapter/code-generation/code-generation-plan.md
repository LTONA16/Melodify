# Plan de generación de código — `u5-app-adapter`

## Testing Contract

```json
{
  "version": 1,
  "methodology": "test-after",
  "source": "team",
  "ordering": "implementamos cada capa (configuración, utilidad, módulo, ruta o pantalla) y después escribimos y ejecutamos las pruebas de esa capa antes de pasar a la siguiente.",
  "scope": "feature",
  "test_strategy": "minimal",
  "project_type": "brownfield",
  "applicable_notes": [
    {
      "layer": "org",
      "text": "We treat tests as a first-class deliverable in every Bolt. The specific\nmethodology (TDD, BDD, ATDD, or classic test-after) is affirmed at\npractices-discovery and recorded in `team.md` under this heading with explicit\n`Methodology` and `Ordering` fields; Code Generation resolves those fields\nindependently from coverage, tooling, and scope notes.\n\nWhen no posture has been affirmed, our default per scope is:\n- **Methodology**: test-after\n- **Ordering**: implement each applicable testable layer, then write and run\n  that layer's tests.\n- `mvp`, `enterprise`, `feature`, `infra`, `classic` add an 80% line-coverage\n  floor and CI execution before merge.\n- `bugfix`, `security-patch` add a targeted regression for the specific\n  bug/vulnerability and require the existing suite to remain green.\n- `express` uses the Minimal strategy: requirement-driven unit tests (one per\n  requirement, with a happy-path floor per component); existing tests remain\n  green.\n- `poc`, `refactor`, `workshop` add no extra new-test floor and require the\n  existing suite to remain green.\n\nThe active `Test Strategy` still applies in every scope and determines test\nvolume/types. Scope floors are additive; they never reduce or replace the\nselected strategy.\n\nBuild and Test verifies defined coverage floors and affirmed quality targets;\nthey may not be weakened to make a step pass.\n\nAffirm a stricter posture in `team.md` if the team commits to one."
    },
    {
      "layer": "team",
      "text": "- **Methodology**: test-after\n- **Methodology evidence**: el equipo afirmó en la entrevista de este intento (Q3, opción A) mantener `test-after` para todo el repositorio, incluido `apps/api`. La línea base de `team.md` ya fijaba esa cadencia y el barrido de código no mostró una cadencia contradictoria: Jest con `jest-expo` en la app y Vitest en el servicio son herramientas, no un cambio de metodología.\n- **Ordering**: implementamos cada capa (configuración, utilidad, módulo, ruta o pantalla) y después escribimos y ejecutamos las pruebas de esa capa antes de pasar a la siguiente.\n- **Herramientas**: Jest con `jest-expo` y `@testing-library/react-native` para la app y los paquetes móviles; Vitest con cobertura v8 para `apps/api`. Son puertas de CI `npm run typecheck`, `npm run lint`, `npm test` y el job de Vitest con PostgreSQL de servicio y `TEST_DATABASE_URL`.\n- **Cobertura**: umbral afirmado del **80 % de líneas sobre `app/src/**`**, medido con `--coverage` y excluyendo configuración generada, assets y ficheros de arranque. Para `apps/api` se afirma como puerta de equipo el **80 % de líneas, sentencias y funciones y 70 % de ramas sobre `apps/api/src/**`, sin `server.ts`**. No se baja ningún umbral para hacer pasar una etapa.\n- **Qué se prueba**: la lógica de estado y las pantallas en sus estados (vacío, carga, error, sin Spotify y sin conexión); en el servicio, salud, registro y acceso, renovación de sesión y las reglas de contenido sobre la base de prueba local. Ninguna prueba de la app sale a la red ni necesita credenciales de Spotify reales.\n- **Dobles de prueba**: las llamadas a la API de Spotify se sustituyen por dobles; las pruebas del servicio usan `TEST_DATABASE_URL`, una base PostgreSQL local de prueba, sin servicios externos.\n- **Qué no se prueba automáticamente**: el recorrido real en los dos dispositivos de la misma red local. Eso es verificación manual y sigue siendo el criterio de terminado de esta entrega.\n- **Pruebas que no valen**: nada de aserciones que siempre pasan, ni pruebas de pantalla que solo comprueben que el componente monta sin mirar el estado que se afirma."
    }
  ],
  "obligations": {
    "strategy": "minimal",
    "strategy_volume": [
      "One verifiable test per requirement at the narrowest effective level.",
      "At least one happy-path unit test per component.",
      "Unit tests are the default; a bugfix/security scope floor may require an integration or E2E regression when that is the narrowest level that reproduces the defect."
    ],
    "scope_floor": [
      "Meet an 80% line-coverage floor.",
      "Run the selected tests in CI before merge."
    ],
    "combination_rule": "Apply every selected-strategy obligation and every scope-floor obligation; neither replaces the other, and a targeted scope regression may add the narrowest necessary test type beyond the strategy default."
  },
  "plan_profile": {
    "methodology": "test-after",
    "runner_step": "Verify the existing test runner/configuration and record the exact unit-scoped command.",
    "runner_ready_before_first_test": true,
    "testable_layers": [
      "Data model / database behavior",
      "Repository / data access",
      "Business logic",
      "API / endpoint",
      "Frontend behavior"
    ],
    "steps": [
      "Project structure and production configuration skeleton.",
      "Verify the existing test runner/configuration and record the exact unit-scoped command.",
      "Data model / database behavior - implement.",
      "Data model / database behavior - write and run its tests after implementation.",
      "Repository / data access - implement.",
      "Repository / data access - write and run its tests after implementation.",
      "Business logic - implement.",
      "Business logic - write and run its tests after implementation.",
      "API / endpoint - implement.",
      "API / endpoint - write and run its tests after implementation.",
      "Frontend behavior - implement.",
      "Frontend behavior - write and run its tests after implementation.",
      "Environment/build configuration.",
      "Documentation and traceability."
    ]
  },
  "input_sha256": "sha256:7ad031b6711da0fab6d195e1569b41dd9ebf06075903df97d1d17824a1c08e41",
  "contract_sha256": "sha256:8c8ed33fa1f15ef137bf534b648dbb959430fb383bba04891897206b332acb9d"
}
```

> Alcance estricto: `u5-app-adapter` (unidad `ui`) modifica **únicamente** la app cliente (`app/` y `packages/app-session/`, además de conservar precisión `0.5` en `app/src/state/ratings.ts` / modelos necesarios). **No modifica** `apps/api/**`, `packages/contracts/**`, `packages/content-store/**` (permanece como respaldo local de solo lectura), `packages/spotify/**`, `jest.config.js` (umbral `80%` de líneas en `app/src/**` intacto), `.github/workflows/ci.yml`, `.aidlc/onboarding.md` ni `.opencode/**`.

## Pasos de implementación (cadencia `test-after`)

- [ ] **Step 1: Esqueleto de estructura en `app/src/data/`, tipos por contrato y variables de entorno**
  - **Historias / Requisitos**: NFR1.3, NFR8.1, NFR9.1 — BR2.1.
  - **Archivos**: `app/.env.example`, `app/tsconfig.json`, `packages/app-session/tsconfig.json`, `app/src/data/env.ts` (nuevo), `app/src/data/types.ts` (nuevo).
  - **Qué hacer**:
    - Documentar `EXPO_PUBLIC_API_URL=` (URL base del servicio local sin credenciales ni secretos) en `app/.env.example`.
    - Añadir referencia de compilación `{ "path": "../packages/contracts" }` en `app/tsconfig.json` (y en `packages/app-session/tsconfig.json` solo si importa tipos de contrato), verificando que `app/src/data/types.ts` use **exclusivamente** `import type ... from "@melodify/contracts"` (nunca `zod` ni `@melodify/contracts/schemas` en runtime ni `apps/api/**`).
    - Crear `app/src/data/env.ts` resolviendo `resolveApiBaseUrl(raw)` (acepta `http://`/`https://`, recorta `/` final, añade `/api/v1` sin duplicarlo y devuelve `null` seguro si falta o es inválida sin lanzar error al arrancar Expo Go).

- [ ] **Step 2: Verificación previa del ejecutor Jest y comprobación base del monorepo**
  - **Historias / Requisitos**: NFR8.1 (`runner_ready_before_first_test: true`).
  - **Archivos**: `jest.config.js`, `jest.setup.js`, `app/src/bootstrap/__tests__/logger.test.ts`.
  - **Qué hacer**:
    - Verificar `npm run typecheck`, `npm run lint` y el comando acotado de Jest de `unit-test-instructions.md` (`npx jest app/src/bootstrap/__tests__/logger.test.ts packages/app-session`) sobre la base limpia antes de escribir código nuevo.

- [ ] **Step 3: Transporte HTTP, validadores puros, `ViewMapper`, `DraftStore` y `ServiceAvailability` (`Repository / data access`)**
  - **Historias / Requisitos**: US3.3, US7.1, US7.2 — NFR1.1, NFR1.3, NFR3.1, NFR3.3, NFR4.2, NFR5.1, NFR5.2, NFR7.1 — BR2.1–BR2.7, BR3.5–BR3.7, BR4.2–BR4.8, BR5.3–BR5.7, BR6.3, BR6.6.
  - **Archivos**: `app/src/data/http-client.ts` (nuevo), `app/src/data/validators.ts` (nuevo), `app/src/data/view-mapper.ts` (nuevo), `app/src/data/draft-store.ts` (nuevo), `app/src/data/service-availability.ts` (nuevo), `app/src/state/ratings.ts`.
  - **Qué hacer**:
    - Crear `http-client.ts` sobre `globalThis.fetch` con `AbortController` fijo a `10_000 ms`, clasificación única (`ok`, `validation` con `field`, `session`, `conflict`, `notFound`, `rateLimit`, `server`, `unreachable`), lectura de sobres `@melodify/contracts` y mensajes en español llano sin tokens ni PII.
    - Crear `validators.ts` con `Intl.Segmenter` (`granularity: "grapheme"`): reseñas (`1..2000` grafemas, valoración `0.5..5.0` paso `0.5`), comentarios (`1..1000` grafemas y `<= 1000` unidades UTF-16) y edición de perfil `PATCH /users/me` (`displayName` `1..40`, `bio` `1..300` o `null`, `avatarUrl` `http/https <= 512` o `null`, al menos un campo). Cero imports a Zod o `apps/api/**`.
    - Crear `view-mapper.ts` proyectando `OpinionView.id` hacia `OpinionCardModel.opinionId` (conservando el contrato de tarjetas y pantallas), preservando `externalId` opaco y mapeando `WorkType` (`"track" <-> "cancion"`, `"album" <-> "album"`, y `"artista"` en lecturas), manteniendo pasos `0.5` en `ratings.ts` y `ActivityEventView` en los cinco tipos (`opinionCreated`, `opinionEdited`, `opinionLiked`, `opinionCommented`, `followed`) descartando eventos sin sujeto válido.
    - Crear `draft-store.ts` etiquetado con `userId`, `returnRoute` e `idempotencyKey` (`1..128`) para comentarios (reinicializando clave si cambia el texto y descartando borradores si cambia `userId`, BR6.5).
    - Crear `service-availability.ts` distinguiendo frescura (`online`/`offline`/`retrying` ante lecturas `2xx` o `unreachable`) de permiso de escritura (`GET /api/v1/health` consultado **solo** al pulsar «Reintentar» manual, WF-U5-10: `200 ok + database: "up"` habilita escrituras; `503 database_unavailable` mantiene el bloqueo).

- [ ] **Step 4: Pruebas unitarias de transporte, validadores, mapeo, borradores y disponibilidad (`test-after` de Step 3)**
  - **Historias / Requisitos**: US3.3, US7.1, US7.2 — NFR3.1, NFR3.3, NFR4.2, NFR5.1, NFR5.2, NFR7.1.
  - **Archivos**: `app/src/data/__tests__/http-client.test.ts` (nuevo), `app/src/data/__tests__/validators.test.ts` (nuevo), `app/src/data/__tests__/view-mapper.test.ts` (nuevo), `app/src/data/__tests__/draft-store.test.ts` (nuevo), `app/src/data/__tests__/service-availability.test.ts` (nuevo).
  - **Qué hacer**:
    - Cubrir timeout a `10_000 ms`, `EXPO_PUBLIC_API_URL` faltante/inválida, mapeo de errores `422` (`field`)/`409`/`429`/`503`/`unreachable`, grafemas + UTF-16 + `avatarUrl` + `{}` vacío, `opinionId`/`externalId` opaco/`WorkType`/`0.5`, retención de `DraftStore` por `userId` y `idempotencyKey`, y sonda `GET /health` únicamente bajo «Reintentar».
    - Ejecutar Jest acotado sobre `app/src/data/__tests__/`.

- [ ] **Step 5: Evolución de sesión (`AppSession`), `ApiClient` y `SessionController` (`Business logic` de sesión)**
  - **Historias / Requisitos**: NFR1.1, NFR1.2, NFR1.4, NFR2.1, NFR4.1, NFR10.1 — BR1.1–BR1.7, BR6.1, BR6.5.
  - **Archivos**: `packages/app-session/src/session-record.ts`, `packages/app-session/src/app-session.ts`, `packages/app-session/src/index.ts`, `app/src/data/api-client.ts` (nuevo), `app/src/data/session-controller.ts` (nuevo).
  - **Qué hacer**:
    - Evolucionar `SessionRecord` y `SessionView` en `packages/app-session` (manteniendo compatibilidad por defecto cuando no se inyecte transporte HTTP) para persistir `{ userId, handle, displayName, accessToken, refreshToken }` en `expo-secure-store`, exponer estados `checking | signedIn | signedOut | expired`, implementar `refreshOnce()` con coalescencia single-flight ante `401` simultáneos, `updateIdentity(...)` tras `PATCH /users/me`, y `signOut()` que revoca `POST /auth/logout` y limpia aunque falle la red o el borrado local.
    - Crear `api-client.ts` inyectando Bearer token en toda ruta autenticada (incluido `DELETE /users/me`), ejecutando 1x `refreshOnce()` + 1x reintento ante primer `401`, pasando a `expired` ante segundo `401` o refresh `401`, conservando sesión intacta si el refresh recibe `5xx`/`503`/`unreachable` y pasando borradores activos a `DraftStore`.
    - Crear `session-controller.ts` coordinando arranque (`GET /me`: `200 -> signedIn`, `401 -> refresh`, `unreachable -> signedIn` con `offline` sin borrar tokens), entrada real (`POST /auth/login` sin `trim()` a la contraseña), limpieza al cambiar/borrar cuenta y notificación a `ContentGateway`.

- [ ] **Step 6: Pruebas unitarias de `AppSession`, `ApiClient` y `SessionController` (`test-after` de Step 5)**
  - **Historias / Requisitos**: NFR1.1, NFR1.2, NFR1.4, NFR2.1, NFR4.1, NFR10.1.
  - **Archivos**: `packages/app-session/src/__tests__/app-session.test.ts`, `packages/app-session/src/__tests__/parse-session-record.test.ts`, `app/src/data/__tests__/api-client.test.ts` (nuevo), `app/src/data/__tests__/session-controller.test.ts` (nuevo).
  - **Qué hacer**:
    - Probar coalescencia de 3+ peticiones `401` simultáneas hacia 1 solo `POST /auth/refresh`, arranque `checking` (`200`, `401 -> refresh`, `unreachable -> offline` preservando tokens), `DELETE /users/me` refrescando JWT caducado, `5xx` en refresh sin perder tokens, segundo `401 -> expired` con preservación de borrador y limpieza ante cambio de `userId`.
    - Ejecutar Jest acotado sobre `packages/app-session` y `app/src/data/__tests__/`.

- [ ] **Step 7: `ContentGateway` suscrito, respaldo de solo lectura en `offline` y adaptador de actividad (`Business logic` de contenido)**
  - **Historias / Requisitos**: US3.3, US4.3, US7.1, US7.2 — NFR3.2, NFR4.2, NFR6.1, NFR10.1 — BR3.1–BR3.7, BR4.1–BR4.6, BR5.1–BR5.7, BR6.2–BR6.6.
  - **Archivos**: `app/src/data/content-gateway.ts` (nuevo), `app/src/data/activity-gateway.ts` (nuevo), `app/src/comments/createCommentsController.ts`.
  - **Qué hacer**:
    - Implementar `ContentGateway` con colección independiente (`feed`, `works`, `opinion:<id>`, `comments`, `profile-me`, `profiles`, `followers`, `following`), paginación cursor (`limit=20`, máx `50`) deduplicando sin borrar la lista ante cursor rechazado (`422`), consumo explícito de `FollowingList` sin cursor en `GET /users/:handle/following`, comandos (`POST /opinions`, `PATCH /opinions/:id` estricto `{ rating, text }`, `PUT/DELETE /opinions/:id/like`, `POST /opinions/:id/comments` con `idempotencyKey`, `PUT/DELETE /users/:handle/follow`, `PATCH /users/me`, `DELETE /users/me`), respaldo de solo lectura desde `@melodify/content-store` cuando `ServiceAvailability === "offline"` sin mutar el respaldo ni mezclar fuentes, y propagación inmediata a todos los suscriptores tras `2xx`.
    - Implementar `activity-gateway.ts` consumiendo `GET /users/:handle/activity` (agrupación por día y respaldo `@melodify/activity` en `offline`), y adaptar `createCommentsController.ts` para consumir comentarios y envío idempotente del gateway.

- [ ] **Step 8: Pruebas unitarias de `ContentGateway`, actividad y controlador de comentarios (`test-after` de Step 7)**
  - **Historias / Requisitos**: US3.3, US4.3, US7.1, US7.2 — NFR3.2, NFR4.2, NFR6.1.
  - **Archivos**: `app/src/data/__tests__/content-gateway.test.ts` (nuevo), `app/src/data/__tests__/activity-gateway.test.ts` (nuevo), `app/src/comments/__tests__/comments-controller.test.ts`.
  - **Qué hacer**:
    - Probar feed/obras/detalle/comentarios/actividad/perfil/followers/following (`FollowingList`), deduplicación en «Cargar más» + conservación de lista ante `422`, respaldo en `offline` bloqueando mutaciones y sustitución sin mezcla al volver `online`, idempotencia en comentarios (`idempotencyKey`) y propagación entre suscriptores tras me gusta/edición/publicación.
    - Ejecutar Jest acotado sobre `app/src/data/__tests__/` y `app/src/comments/__tests__/`.

- [ ] **Step 9: Integración en `app/src/bootstrap/`, `AuthGate`, pantallas existentes, `ProfileEditor` y `ConfirmDeleteDialog` (`Frontend behavior`)**
  - **Historias / Requisitos**: US3.3, US4.3, US7.1, US7.2 — NFR1.3, NFR2.1, NFR7.1, NFR10.1 — BR1.5, BR2.3–BR2.6, BR3.3, BR4.3–BR4.8, BR5.3–BR5.5, BR6.1–BR6.6.
  - **Archivos**: `app/src/bootstrap/{App.tsx,instances.ts,session.ts,comments.ts,shell-services.ts}`, `app/src/screens/dependencies.ts`, `app/src/screens/login/LoginScreen.tsx`, `app/src/components/OfflineBanner.tsx`, `app/src/screens/inicio/{InicioScreen.tsx,InicioView.tsx}`, `app/src/screens/detalle-obra/{DetalleObraScreen.tsx,useDetalleObra.ts}`, `app/src/screens/detalle-opinion/{DetalleOpinionScreen.tsx,useDetalleOpinion.ts}`, `app/src/screens/crear/{CrearScreen.tsx,useCrear.ts}`, `app/src/screens/actividad/{ActividadScreen.tsx,ActividadView.tsx,activityModel.ts}`, `app/src/screens/perfil/{PerfilScreen.tsx,PerfilView.tsx,usePerfil.ts,ProfileEditorModal.tsx,ConfirmDeleteDialog.tsx}`, `app/src/state/{useContent.ts,useCardActions.ts,useActividad.ts}`.
  - **Qué hacer**:
    - Conectar `AuthGate` en `App.tsx` (estados `checking`, `signedOut`, `expired` con banner y preservación de handle/retorno a `returnRoute`, `signedIn` con `Shell`), conectando `instances.ts`, `session.ts`, `comments.ts` y `shell-services.ts` con la disponibilidad real del servicio y Spotify PKCE intacto.
    - Cablear pantallas hacia `ContentGateway`/`DraftStore`: `LoginScreen` contra `POST /auth/login` con errores `field`; `OfflineBanner` mostrando estado `retrying`/`offline` con «Reintentar»; `Inicio`, `DetalleObra`, `DetalleOpinion` y `Crear` (incluyendo modo edición vía `PATCH /opinions/:id`, manejo de `409` ofreciendo editar, «Cargar más» y preservación de borradores); `Actividad` resolviendo clic en `followed` hacia perfil ajeno (`@handle`) y eventos de opinión hacia `DetalleOpinion`; `Perfil` integrando `ProfileEditorModal` (`PATCH /users/me`), `ConfirmDeleteDialog` (`DELETE /users/me`), contadores reales y navegación de perfil ajeno (`GET /users/:handle`), con `testID` en los controles interactivos nuevos.

- [ ] **Step 10: Pruebas de pantallas y bootstrap (`test-after` de Step 9)**
  - **Historias / Requisitos**: US3.3, US4.3, US7.1, US7.2 — NFR1.3, NFR2.1, NFR7.1, NFR8.1, NFR10.1.
  - **Archivos**: `app/src/screens/login/__tests__/login-screen.test.tsx`, `app/src/components/__tests__/offline-banner.test.tsx`, `app/src/screens/inicio/__tests__/inicio-screen.test.tsx`, `app/src/screens/crear/__tests__/crear-screen.test.tsx`, `app/src/screens/detalle-obra/__tests__/detalle-obra-screen.test.tsx`, `app/src/screens/detalle-opinion/__tests__/detalle-opinion.test.tsx`, `app/src/screens/actividad/__tests__/actividad-screen.test.tsx`, `app/src/screens/perfil/__tests__/perfil-screen.test.tsx`, `app/src/bootstrap/__tests__/app-bootstrap.test.tsx`.
  - **Qué hacer**:
    - Cubrir flujo completo en `@testing-library/react-native`: arranque `checking`, reautenticación con restauración de borrador (`DraftStore`), banner `offline` + bloqueo de escrituras + «Reintentar» sobre `/health` (`200 ok` vs `503`), mensajes de error en español bajo `field`, edición/borrado en `Perfil`, navegación `followed` en `Actividad` y estados vacío/carga/error/éxito sin red real.
    - Ejecutar la batería acotada de `u5-app-adapter` y confirmar `npm test` (`jest --coverage`) superando el umbral `>= 80%` de líneas en `app/src/**` y `packages/app-session/src/**`.

- [ ] **Step 11: Verificación estática, ausencia de `console.*` y batería completa de calidad**
  - **Historias / Requisitos**: NFR1.3, NFR7.1, NFR8.1.
  - **Archivos**: `app/**`, `packages/app-session/**`.
  - **Qué hacer**:
    - Confirmar cero `console.*` fuera de `app/src/bootstrap/logger.ts`.
    - Ejecutar `npm run typecheck`, `npm run lint` y `npm test` (`jest --coverage`) confirmando verde completo sin modificar umbrales ni `.github/workflows/ci.yml`.

- [ ] **Step 12: Resumen de código, manifiesto de fuentes y trazabilidad**
  - **Historias / Requisitos**: US3.3, US4.3, US7.1, US7.2 y NFR1.1–NFR10.1.
  - **Archivos**: `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/code-generation/{code-summary.md,source-manifest.json,traceability.json}`.
  - **Qué hacer**:
    - Ejecutar los comandos de `unit-test-instructions.md` y registrar resultados exactos.
    - Escribir `code-summary.md`, `source-manifest.json` y `traceability.json` cubriendo `AC3.3.1`–`AC7.2.3`, `BR1.1`–`BR6.6` y `NFR1.1`–`NFR10.1` sobre archivos reales del repositorio.

## Trazabilidad de historias y requisitos a pasos

| Historia / Área | Requisitos y reglas | Pasos del plan |
|---|---|---|
| US3.3 — Leer opiniones y detalle de obra | AC3.3.1 (U3); AC3.3.2, AC3.3.3 — BR3.1–BR3.7, BR6.3, BR6.6 | Step 3, Step 4, Step 7, Step 8, Step 9, Step 10 |
| US4.3 — Listar comentarios y comentar | AC4.3.1 (U4); AC4.3.2, AC4.3.3 — BR3.4, BR3.5, BR4.2 | Step 3, Step 4, Step 7, Step 8, Step 9, Step 10 |
| US7.1 — Errores comprensibles y acciones seguras | AC7.1.1, AC7.1.2, AC7.1.3 — BR1.4, BR1.5, BR2.3–BR2.7, BR4.1–BR4.8 | Step 3, Step 4, Step 5, Step 6, Step 7, Step 8, Step 9, Step 10 |
| US7.2 — Respaldo en fallo y verificación de salud | AC7.2.1 (U3); AC7.2.2, AC7.2.3 — BR2.2, BR5.1–BR5.7 | Step 1, Step 3, Step 4, Step 5, Step 7, Step 8, Step 9, Step 10 |
| Sesión real, perfil, LFPDPPP y calidad | NFR1.1–NFR10.1, BR1.1–BR1.7, BR6.1–BR6.5 | Step 1, Step 2, Step 5, Step 6, Step 9, Step 10, Step 11, Step 12 |
