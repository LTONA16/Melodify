# Plan de generación de código — u3-api-skeleton

## Summary

- Builds: El tramo servidor del esqueleto en `apps/api` (`/api/v1/auth/*` con consentimiento y `deletedAt`, `/api/v1/opinions`, `/api/v1/works/:type/:externalId/opinions`, `/api/v1/feed`, `/api/v1/health` `503` y sobre de error canónico con `field`).
- Touches: `apps/api/src/{app.ts,config/env.ts,lib/*,plugins/*,modules/{auth,health,opinions,works,feed}/*}`, `apps/api/.env.example`, y pruebas en `apps/api/test/`.
- Tests: ~28 pruebas Vitest nuevas y actualizadas (unitarias puras de env/errores/cursor/texto y de integración HTTP contra `melodify_test` con Argon2id real), ejecutadas capa por capa bajo cadencia `test-after`.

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

## Alcance y notas de contexto

- **Solo servidor en U3 (`Q1` en `functional-design-questions.md`)**: la capa de UI móvil (`Frontend behavior`) corresponde a `u5-app-adapter`, por lo que se omite en este plan; tampoco se modifican `apps/api/prisma/schema.prisma` (U1) ni `packages/contracts/` (U2).
- **Cierre de hallazgos previos a la implementación**:
  - `ConsentRecord.noticeVersion`: se fija en `apps/api/src/config/env.ts` como `CONSENT_NOTICE_VERSION` con valor por defecto `"2026-11-v1"` (`min(1).max(64)`).
  - Longitudes físicas de `Work`: U3 valida en dominio antes de escribir que `externalId` (`1..100`, no vacío), `title` (`1..300`, no solo espacios), `artist` (`1..200`, no solo espacios) y `workId` (`<= 128`) cumplan los límites de U1, respondiendo `422` con `field` (`"work.externalId"`, `"work.title"`, `"work.artist"`) en lugar de `P2000`/`500`.
  - Cuentas anonimizadas (`deletedAt !== null`): `login`, `refresh`, `me` y `opinions.create` verifican `deletedAt === null`, evitando sesiones nuevas o errores `P2003`.
  - Interfaz interna C3: `createAuthService` expone `getUserView(userId)` y `createOpinionsService` expone `getOpinionView(opinionId, viewerId)` junto con `encodeCursor`/`decodeCursor` en `apps/api/src/lib/cursor.ts`.

## Pasos de implementación (orden `test-after` por capas)

- [x] **Step 1: Esqueleto de configuración y entorno (`ConfigModule` y `LoggerAndErrors`)**
  - **Historias / Requisitos**: US7.1, US7.2 — NFR1.3, NFR1.5, NFR3.6, NFR7.1, NFR7.2, NFR7.3, BR6.1, BR7.2.
  - **Archivos**: `apps/api/src/config/env.ts`, `apps/api/src/lib/logger.ts`, `apps/api/src/lib/errors.ts`, `apps/api/src/plugins/errors.ts`.
  - **Qué hacer**:
    - Añadir `LOG_LEVEL` (`fatal|error|warn|info|debug|trace|silent` opcional) y `CONSENT_NOTICE_VERSION` (defecto `"2026-11-v1"`, `1..64`) a `envSchema`.
    - En `loggerOptions(env)`, priorizar `env.LOG_LEVEL` y ampliar `REDACTED_PATHS` con `"*.accessToken"`, `"req.body.password"` y `"req.body.refreshToken"`.
    - Extender `ApiError` con parámetro opcional `field?: string` (manteniendo compatibilidad posicional con `details?: ApiErrorDetail[]`) y actualizar `errorBody` / `toErrorResponse` para emitir siempre `field` canónico en errores de campo (`ZodError`, Fastify `validation`, `ApiError`), traducir `400` de JSON malformado a `400 validation_failed` y `413` (`FST_ERR_CTP_BODY_TOO_LARGE`) a `413 payload_too_large` en español.

- [x] **Step 2: Verificar el ejecutor de pruebas de la unidad**
  - **Historias / Requisitos**: NFR8.4, Testing Contract (`runner_ready_before_first_test: true`).
  - **Archivos**: `apps/api/vitest.config.mts`, `apps/api/test/helpers/test-env.ts`.
  - **Qué hacer**:
    - Actualizar `testEnv()` en `apps/api/test/helpers/test-env.ts` para incluir `CONSENT_NOTICE_VERSION: "2026-11-v1"` y `LOG_LEVEL: undefined` según `Env`.
    - Ejecutar el comando base acotado a U3 (`npm --workspace @melodify/api exec vitest run test/env.test.ts test/errors.test.ts test/health.test.ts test/auth.test.ts`) para confirmar línea base verde antes de nuevas pruebas.

- [x] **Step 3: Comportamiento de datos, utilidades de dominio y helpers de prueba (`Data model / database behavior` + utilidades puras)**
  - **Historias / Requisitos**: US1.1, US3.1, US3.3, US5.1, US6.2 — NFR5.1, NFR5.2, NFR5.3, NFR5.4, NFR5.5, NFR6.6, NFR10.1, BR1.1, BR1.6, BR3.1, BR3.2, BR5.2, BR5.3, BR5.4, C1, C3.
  - **Archivos**: `apps/api/src/lib/cursor.ts` (nuevo), `apps/api/src/lib/text.ts` (nuevo), `apps/api/test/helpers/real-prisma.ts`.
  - **Qué hacer**:
    - Crear `apps/api/src/lib/cursor.ts` con `encodeCursor({ createdAt, id })` y `decodeCursor(raw)` en `base64url` estricto (`{ c, i }`), lanzando `ApiError(422, "validation_failed", ..., undefined, "cursor")` ante cualquier cursor inválido.
    - Crear `apps/api/src/lib/text.ts` con `countVisibleChars(text)` usando `Intl.Segmenter(undefined, { granularity: "grapheme" })` y validación de reseña (`1..2000` grafemas, no solo espacios).
    - Verificar `clearDatabase(prisma)` en `apps/api/test/helpers/real-prisma.ts` (añadir `consentRecord.deleteMany()` explícito antes de `user.deleteMany()` para claridad).

- [x] **Step 4: Pruebas de configuración, errores, cursor y texto (`test-after` de Steps 1 y 3)**
  - **Historias / Requisitos**: US7.1, US5.1, US3.1 — NFR1.5, NFR3.6, NFR5.4, NFR5.5, NFR7.1, NFR7.2, NFR7.3.
  - **Archivos**: `apps/api/test/env.test.ts`, `apps/api/test/errors.test.ts`, `apps/api/test/cursor.test.ts` (nuevo), `apps/api/test/text.test.ts` (nuevo).
  - **Qué hacer**:
    - Ampliar `env.test.ts` (`LOG_LEVEL` explícito/inválido, `CONSENT_NOTICE_VERSION`, redacción de `accessToken`/`req.body.*`).
    - Ampliar `errors.test.ts` (`field` canónico en `ZodError`, Fastify `validation`, `ApiError`, `413 payload_too_large` y `400` JSON inválido en español).
    - Crear `cursor.test.ts` (ida y vuelta `encodeCursor`/`decodeCursor`, cursor malformado/truncado/sin fecha -> `422 field: "cursor"`).
    - Crear `text.test.ts` (conteo de emojis y marcas combinantes como 1 carácter visible, límite 2000 vs 2001 y solo espacios/saltos).
    - Ejecutar Vitest acotado sobre esos cuatro archivos.

- [x] **Step 5: Capa de servicios y acceso a datos (`Repository / data access` + `Business logic`: `AuthService` y `OpinionsService`)**
  - **Historias / Requisitos**: US1.1, US1.2, US1.3, US3.1, US3.3, US5.1, US6.2 — NFR1.1, NFR1.2, NFR1.6, NFR2.1–NFR2.5, NFR3.1–NFR3.4, NFR4.1–NFR4.3, NFR6.2–NFR6.5, NFR10.1–NFR10.3, BR1–BR5, C3.
  - **Archivos**: `apps/api/src/modules/auth/service.ts`, `apps/api/src/plugins/auth.ts`, `apps/api/src/modules/opinions/service.ts` (nuevo), `apps/api/src/plugins/opinions.ts` (nuevo).
  - **Qué hacer**:
    - Actualizar `createAuthService`:
      - `register`: validar `consentAccepted === true` en dominio (`422 field: "consentAccepted"`), ejecutar `prisma.$transaction` (con `{ maxWait: 2_000, timeout: 5_000 }`) creando `User`, `ConsentRecord` (`noticeVersion`, `acceptedAt: now`) y `RefreshToken` inicial en una sola transacción; en `P2002`, lanzar `ApiError(409, "handle_taken", ..., undefined, "handle")`.
      - `login` y `refresh` y `me`: rechazar cuentas con `deletedAt !== null` devolviendo el mismo `401 invalid_credentials` (en `login`) o `401 token_expired` (en `refresh`/`me`).
      - Exponer `getUserView(userId)` para C3 (`UserView` sin secretos).
    - En `plugins/auth.ts`: configurar `verify: { clockTolerance: 0 }` en `@fastify/jwt`, pasar `consentNoticeVersion: env.CONSENT_NOTICE_VERSION` a `createAuthService`, y comprobar en `authenticate` que la firma y caducidad son exactas.
    - Crear `apps/api/src/modules/opinions/service.ts` (`createOpinionsService`):
      - `publish(authorId, input)`: verificar que el autor existe y `deletedAt === null` (`401 token_expired` si no); validar `work.externalId` opaco (`1..100`, no vacío), `work.title` (`1..300`, no solo espacios), `work.artist` (`1..200`, no solo espacios), `workId = "${work.type}:${work.externalId}"` (`<= 128`), `rating` (`0.5..5` paso `0.5` -> `Math.round(rating * 10)`) y `text` (`countVisibleChars` `1..2000` -> `422` con `field`). Dentro de `prisma.$transaction` (`maxWait: 2_000, timeout: 5_000`): `tx.work.createMany({ data: [{ workId, type, externalId, title, artist }], skipDuplicates: true })` y `tx.opinion.create(...)`, traduciendo `P2002` a `409 opinion_already_exists` en español.
      - `getOpinionView(opinionId, viewerId)` (C3): consulta única con `author` y `work` proyectados; `404 not_found` si no existe; `likeCount: 0`, `commentCount: 0`, `likedByMe: false`, `followedByMe: false`, `isOwn: opinion.authorId === viewerId` (si `author.deletedAt !== null`, `displayName: "Cuenta eliminada"`, `handle: "cuenta_eliminada"`).
      - `listByWork(type, externalId, viewerId, query)` y `listFeed(viewerId, query)`: validar `cursor` vía `decodeCursor`, consultar `take: limit + 1` con `orderBy: [{ createdAt: "desc" }, { id: "desc" }]` y filtro keyset `(createdAt < c) OR (createdAt = c AND id < id)`, cargar `author` y `work` sin patrón N+1 y devolver `{ items, nextCursor }` (lista vacía con `nextCursor: null` si no hay filas).
    - Crear `apps/api/src/plugins/opinions.ts` decorando `app.opinions`.

- [x] **Step 6: Pruebas de servicios (`auth.test.ts` ampliado + `opinions.service` si aplica / pruebas unitarias e integración con Postgres)**
  - **Historias / Requisitos**: US1.1, US1.2, US1.3, US6.2 — NFR1.1, NFR1.2, NFR2.2–NFR2.5, NFR3.2–NFR3.4, NFR4.1, NFR10.1, NFR10.3.
  - **Archivos**: `apps/api/test/auth.test.ts`.
  - **Qué hacer**:
    - Verificar en `auth.test.ts` que `register` persiste exactamente una fila `ConsentRecord` con `noticeVersion` y `acceptedAt`, que `409 handle_taken` incluye `field: "handle"`, que `consentAccepted: false` devuelve `422` con `field: "consentAccepted"` sin crear usuario, que un fallo dentro de la transacción no deja usuario huérfano y que una cuenta con `deletedAt !== null` no puede iniciar sesión ni renovar.
    - Ejecutar Vitest acotado a `test/auth.test.ts`.

- [x] **Step 7: Capa HTTP (`API / endpoint`: salud `503`, rutas de opiniones/obras/feed y timeouts en `app.ts`)**
  - **Historias / Requisitos**: US3.1, US3.3, US5.1, US7.1, US7.2 — NFR1.4–NFR1.8, NFR3.1, NFR3.5, NFR6.1, NFR6.3–NFR6.5, NFR7.4, NFR9.1, NFR9.2, C2, C4.
  - **Archivos**: `apps/api/src/app.ts`, `apps/api/src/modules/health/routes.ts`, `apps/api/src/modules/opinions/routes.ts` (nuevo), `apps/api/src/modules/works/routes.ts` (nuevo), `apps/api/src/modules/feed/routes.ts` (nuevo).
  - **Qué hacer**:
    - En `app.ts`: configurar `requestTimeout: 10_000`, `connectionTimeout: 5_000`, `keepAliveTimeout: 5_000` en `Fastify(...)`, pasar `healthTimeoutMs` opcional en `BuildAppOptions` (por defecto `2_000`), registrar `registerOpinions(app)` y registrar `opinionRoutes`, `workRoutes` y `feedRoutes` bajo `{ prefix: "/api/v1" }`.
    - En `modules/health/routes.ts`: ejecutar `SELECT 1` en carrera con un `setTimeout` de `healthTimeoutMs` (limpiando con `clearTimeout` en `finally`), declarar esquema `503: apiErrorBodySchema`, responder `200 healthResponseSchema` o `503` con `{ error: { code: "database_unavailable", message: "La base de datos no está disponible en este momento. Inténtalo de nuevo." } }`.
    - Crear `modules/opinions/routes.ts`: `POST /opinions` (`201 opinionViewSchema`, `401`, `409`, `422`) y `GET /opinions/:id` (`200 opinionViewSchema`, `401`, `404`), ambas con `preHandler: app.authenticate`.
    - Crear `modules/works/routes.ts`: `GET /works/:type/:externalId/opinions` (`preHandler: app.authenticate`, `params` con `workTypeSchema` y `externalId` opaco `1..100`, `querystring: paginationQuerySchema`, `200 cursorPageSchema(opinionViewSchema)`, `401`, `422`).
    - Crear `modules/feed/routes.ts`: `GET /feed` (`preHandler: app.authenticate`, `querystring: paginationQuerySchema`, `200 cursorPageSchema(opinionViewSchema)`, `401`, `422`).

- [x] **Step 8: Pruebas de integración HTTP (`health.test.ts` y `opinions.test.ts` contra PostgreSQL real)**
  - **Historias / Requisitos**: US3.1, US3.3, US5.1, US7.1, US7.2 — NFR1.4–NFR1.8, NFR3.1–NFR3.5, NFR4.1–NFR4.3, NFR5.1–NFR5.5, NFR6.1–NFR6.6, NFR7.4.
  - **Archivos**: `apps/api/test/health.test.ts`, `apps/api/test/opinions.test.ts` (nuevo), `apps/api/test/contracts.test.ts`.
  - **Qué hacer**:
    - Actualizar `health.test.ts` para verificar `503` con `apiErrorBodySchema` (`code: "database_unavailable"`) tanto cuando falla la consulta como cuando la sonda excede su timeout.
    - Crear `apps/api/test/opinions.test.ts` cubriendo contra `melodify_test`:
      - `POST /api/v1/opinions`: sin token -> `401`; creación `201` con `opinionViewSchema` (`likeCount: 0`, `commentCount: 0`, `likedByMe: false`, `isOwn: true`); conservación exacta de `externalId` (`0AbC01`); caché de presentación de `Work` no sobrescrita por segunda opinión de otro usuario; duplicado mismo autor+obra -> `409 opinion_already_exists`; concurrencia (`Promise.all`) sobre la misma obra nueva -> una sola fila `Work` y sin huérfanos; validaciones `422` con `field` (`rating` 0.49/0.75/5.1, `text` solo espacios/2001 grafemas, `work.type`, `work.externalId` > 100); cuenta anonimizada (`deletedAt`) -> `401`.
      - `GET /api/v1/opinions/:id`: lectura `200` desde segunda cuenta (`isOwn: false`), `404` inexistente.
      - `GET /api/v1/works/:type/:externalId/opinions`: obra con opiniones, obra sin opiniones (`200` lista vacía y `nextCursor: null`), `type` inválido -> `422`.
      - `GET /api/v1/feed`: global entre cuentas sin seguirse, paginación `default 20`, `limit` 1..50, `limit: 51` -> `422 field: "limit"`, cursor estable ante empates de timestamp, cursor corrupto -> `422 field: "cursor"`, y ausencia de patrón N+1 en consultas.
    - Ejecutar Vitest acotado sobre `test/health.test.ts`, `test/opinions.test.ts` y `test/contracts.test.ts`.

- [x] **Step 9: Configuración de entorno y verificación estática**
  - **Historias / Requisitos**: NFR1.3, NFR7.1, NFR7.5, NFR8.1, NFR8.4, NFR9.2.
  - **Archivos**: `apps/api/.env.example`.
  - **Qué hacer**:
    - Actualizar `apps/api/.env.example` añadiendo `LOG_LEVEL=` (comentado o valor por defecto documentado), `CONSENT_NOTICE_VERSION=2026-11-v1` y `connect_timeout=5` en el ejemplo de `DATABASE_URL` (sin modificar `.env` real si tiene valores locales del usuario, salvo verificar compatibilidad).
    - Verificar búsqueda de `console.` en `apps/api/src/**` (cero ocurrencias) y ejecutar `npm run typecheck` y `npm run lint`.

- [x] **Step 10: Resumen de código, manifiesto de fuentes y trazabilidad**
  - **Historias / Requisitos**: Todas las historias asignadas a U3 (`US1.1`, `US1.2`, `US1.3`, `US3.1`, `US3.3`, `US5.1`, `US6.2`, `US7.1`, `US7.2`).
  - **Archivos**: `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u3-api-skeleton/code-generation/{code-summary.md,source-manifest.json,traceability.json}`.
  - **Qué hacer**:
    - Ejecutar el conjunto completo de pruebas de U3 y registrar resultados reales.
    - Generar `code-summary.md`, `source-manifest.json` (con todas las rutas creadas/modificadas en `apps/api/`) y `traceability.json` (mapeando todos los `AC`, `BR` y `NFRx.y` de U3 a archivos existentes de implementación o prueba).

## Trazabilidad de historias a pasos

| Historia | Criterios de aceptación | Pasos del plan |
|---|---|---|
| US1.1 — Crear cuenta real | AC1.1.1, AC1.1.2, AC1.1.3 | Step 1, Step 5, Step 6 |
| US1.2 — Acceder y renovar sesión | AC1.2.1, AC1.2.2, AC1.2.3 | Step 5, Step 6 |
| US1.3 — Cerrar sesión | AC1.3.1, AC1.3.2 | Step 5, Step 6 |
| US3.1 — Publicar opinión sobre una obra | AC3.1.1, AC3.1.2, AC3.1.3, AC3.1.4 | Step 3, Step 4, Step 5, Step 7, Step 8 |
| US3.3 — Leer opiniones | AC3.3.1, AC3.3.2 | Step 5, Step 7, Step 8 |
| US5.1 — Ver feed global | AC5.1.1, AC5.1.2, AC5.1.3 | Step 3, Step 4, Step 5, Step 7, Step 8 |
| US6.2 — Consentimiento, rectificación y borrado | AC6.2.1 (consentimiento; rectificación/borrado en U4) | Step 1, Step 3, Step 5, Step 6 |
| US7.1 — Errores comprensibles y acciones seguras | AC7.1.1, AC7.1.2, AC7.1.3 | Step 1, Step 4, Step 7, Step 8 |
| US7.2 — Fallo del servicio y verificación de salud | AC7.2.1 | Step 7, Step 8, Step 9 |
