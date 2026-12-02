# Plan de generación de código — `u4-api-social`

## Summary

- Builds: Rutas y servicios sociales de `apps/api` (`/api/v1/users/me` `PATCH`/`DELETE`, `/api/v1/opinions/:id` `PATCH`, `/api/v1/opinions/:id/like` `PUT`/`DELETE`, `/api/v1/opinions/:id/comments` `GET`/`POST`, `/api/v1/users/:handle/followers`, `/api/v1/users/:handle/activity`), hidratación real de contadores en `OpinionView`, guardia activa `deletedAt === null` y redacción ampliada de logs.
- Touches: `apps/api/.env.example`, `apps/api/src/{app.ts,lib/{cursor.ts,logger.ts,text.ts},plugins/{auth.ts,prisma.ts,engagement.ts,activity.ts},modules/{auth,me,opinions,users,engagement,activity}/*}`, y pruebas Vitest en `apps/api/test/`.
- Tests: Pruebas nuevas y ampliadas en `apps/api/test/{text,cursor,env,auth,users,opinions,engagement,activity}.test.ts` contra `melodify_test` (Postgres local), ejecutadas capa por capa bajo cadencia `test-after`.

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

- **Solo servidor en U4**: la capa móvil (`Frontend behavior`) pertenece a `u5-app-adapter`, por lo que se omite en este plan; `apps/api/prisma/schema.prisma` (`U1`) y `packages/contracts/` (`U2`) permanecen sin cambios conforme a `Q1-A` y `NFR8.2`.
- **Compatibilidad brownfield verificada (`Q1-A`)**: `GET /users/:handle` (`AuthorDetailView`), `GET /users/:handle/following` (`FollowingList`) y `PUT/DELETE /users/:handle/follow` (`200 ToggleFollowResult`, `409 cannot_follow_self`) conservan su contrato ya probado en `apps/api/test/users.test.ts`; las nuevas rutas (`PATCH/DELETE /users/me`, `GET /users/:handle/followers`, `PATCH /opinions/:id`, `PUT/DELETE /opinions/:id/like`, `GET/POST /opinions/:id/comments`, `GET /users/:handle/activity`) se validan en `apps/api` reutilizando primitivas de `@melodify/contracts/schemas`.
- **Ajustes integrados de diseño**:
  - `app.authenticate` (`apps/api/src/plugins/auth.ts`) comprueba `deletedAt === null` en PostgreSQL para invalidar de inmediato cualquier JWT tras `DELETE /users/me`.
  - `opinions/service.ts` `publish` fija `createdAt = updatedAt = now` para no disparar falsos `opinion_edited` en `/activity`.
  - `DELETE /users/me` usa `tx.user.updateMany({ where: { id: viewerId, deletedAt: null }, ... })` dentro de transacción atómica evitando `P2025` concurrente.
  - `decodeActivityCursor` envuelve `decodeCursor` (C3) validando prefijos `oc:`, `oe:`, `lk:`, `cm:`, `fl:` sin romper la firma compartida.

## Pasos de implementación (orden `test-after` por capas)

- [x] **Step 1: Endurecimiento transversal, utilidades y configuración (`AuthGuard`, `Logger`, `Text`, `Cursor`, `Prisma`)**
  - **Historias / Requisitos**: US2.1, US4.2, US4.3, US5.2, US6.1, US6.2 — NFR1.3, NFR1.5, NFR2.1, NFR3.1, NFR5.2, NFR5.3, NFR7.2, BR1.2, BR1.3, BR4.1, BR6.2.
  - **Archivos**: `apps/api/src/plugins/auth.ts`, `apps/api/src/lib/logger.ts`, `apps/api/src/lib/text.ts`, `apps/api/src/lib/cursor.ts`, `apps/api/src/plugins/prisma.ts`, `apps/api/.env.example`.
  - **Qué hacer**:
    - En `plugins/auth.ts`: consultar `app.prisma.user.findUnique({ where: { id: request.user.sub }, select: { deletedAt: true } })` dentro de `app.authenticate`; si no existe o `deletedAt !== null`, lanzar `401 token_expired`.
    - En `lib/logger.ts`: ampliar `REDACTED_PATHS` con `"*.idempotencyKey"`, `"req.body.text"`, `"req.body.bio"`, `"req.body.avatarUrl"`, `"req.body.displayName"`, `"req.body.idempotencyKey"`.
    - En `lib/text.ts`: añadir `assertValidBio(bio)` (`1..300` grafemas y no solo espacios cuando sea cadena; `422 validation_failed`, `field: "bio"`) y `assertValidCommentText(text)` (`1..1000` grafemas y `text.length <= 1000`, no solo espacios; `422 validation_failed`, `field: "text"`).
    - En `lib/cursor.ts`: añadir `decodeActivityCursor(raw)` reutilizando `decodeCursor` y exigiendo prefijo válido (`oc:`, `oe:`, `lk:`, `cm:`, `fl:`) más payload no vacío (`422 field: "cursor"`).
    - En `plugins/prisma.ts` y `.env.example`: asegurar `connect_timeout=5` y parámetro/sesión `statement_timeout=5000` (`options=-c statement_timeout=5000` cuando no venga definido) verificando compatibilidad con PostgreSQL/Prisma, y documentar el ejemplo en `.env.example`.

- [x] **Step 2: Verificar línea base del ejecutor de pruebas de `u4-api-social`**
  - **Historias / Requisitos**: NFR8.3, Testing Contract (`runner_ready_before_first_test: true`).
  - **Archivos**: `apps/api/vitest.config.mts`, `apps/api/test/helpers/real-prisma.ts`.
  - **Qué hacer**:
    - Ejecutar el subconjunto base existente vinculado a `U4` (`npm --workspace @melodify/api exec vitest run test/env.test.ts test/text.test.ts test/cursor.test.ts test/auth.test.ts test/opinions.test.ts test/users.test.ts`) contra `melodify_test` antes de introducir nuevas pruebas.

- [x] **Step 3: Pruebas unitarias de utilidades, redacción y guardia activa (`test-after` de Step 1)**
  - **Historias / Requisitos**: US4.2, US5.2, US6.2 — NFR1.5, NFR2.1, NFR5.2, NFR5.3, NFR7.2.
  - **Archivos**: `apps/api/test/text.test.ts`, `apps/api/test/cursor.test.ts`, `apps/api/test/env.test.ts`, `apps/api/test/auth.test.ts`.
  - **Qué hacer**:
    - Ampliar `text.test.ts` (`assertValidBio`, `assertValidCommentText` con emojis/grafemas, límite UTF-16 `1000`, cadena vacía y solo espacios -> `422` con `field`).
    - Ampliar `cursor.test.ts` (`decodeActivityCursor` con los 5 prefijos válidos, prefijo desconocido, payload vacío y cursor corrupto).
    - Ampliar `env.test.ts` (redacción de `req.body.text`, `req.body.bio`, `req.body.avatarUrl`, `req.body.displayName`, `req.body.idempotencyKey` y `*.idempotencyKey`) y `auth.test.ts` (`GET /me` rechazado con `401` si `deletedAt !== null`).
    - Ejecutar Vitest acotado sobre esos cuatro archivos.

- [x] **Step 4: Capa de servicios de perfil, borrado, seguimientos y opiniones C3 (`Repository / data access` + `Business logic`)**
  - **Historias / Requisitos**: US2.1, US3.2, US4.1, US4.3, US6.1, US6.2 — NFR1.2, NFR1.3, NFR2.1, NFR3.2, NFR4.2, NFR6.1–NFR6.4, NFR10.1, BR1.1–BR1.3, BR2.1–BR2.2, BR3.2, BR5.1–BR5.2, C3.
  - **Archivos**: `apps/api/src/modules/users/service.ts`, `apps/api/src/modules/opinions/service.ts`.
  - **Qué hacer**:
    - En `modules/users/service.ts`:
      - Filtrar `deletedAt: null` en `requireAuthor` (`GET /users/:handle`, `PUT/DELETE /follow`, listas) devolviendo `404 not_found` si la cuenta fue eliminada.
      - En `getProfile` y `followState`: contar solo seguimientos de cuentas activas (`deletedAt: null`).
      - Añadir `listFollowers(handle, viewerId, query)` paginado con cursor (`createdAt desc, followerId desc`, `take: limit + 1`, `followedByMe` en lote sin N+1, filtrando seguidores con `deletedAt: null`) y mantener `listFollowing` filtrando `followee.deletedAt: null`.
      - Añadir `updateProfile(viewerId, input)` (rectificación de `displayName`, `bio` vía `assertValidBio`, `avatarUrl` URL `http/https <= 512`, conservando `handle` y devolviendo `UserView`).
      - Añadir `deleteAccount(viewerId)` (`prisma.$transaction` con `{ maxWait: 2_000, timeout: 5_000 }` y `SET LOCAL statement_timeout = 5000`: borra `refreshToken`, `consentRecord`, `follow` en ambos sentidos y ejecuta `updateMany({ where: { id: viewerId, deletedAt: null } })` anonimizando `handle`, `displayName: "Cuenta eliminada"`, `bio: null`, `avatarUrl: null`, `passwordHash`, `deletedAt`).
    - En `modules/opinions/service.ts`:
      - En `publish`: fijar `const now = new Date()` en `createdAt: now, updatedAt: now`.
      - Implementar hidratación en paralelo sin N+1 (`hydrateOpinionRows(rows, viewerId)`) consultando `like.groupBy`, `comment.groupBy`, `like.findMany` (del visor) y `follow.findMany` (autores activos) para devolver contadores reales en `publish`, `getOpinionView`, `listByWork`, `listFeed` y `edit`.
      - Añadir `edit(opinionId, viewerId, input)`: comprobar existencia (`404 not_found`), autoría (`403 not_opinion_owner`), `rating` + `text` (`422` con `field`), actualizar solo `rating`/`text`/`updatedAt` y devolver `OpinionView` hidratada.

- [x] **Step 5: Servicios sociales de me gusta, comentarios y actividad derivada (`EngagementService` y `ActivityService`)**
  - **Historias / Requisitos**: US4.1, US4.2, US4.3, US5.2 — NFR1.5, NFR3.3, NFR4.1, NFR5.2, NFR5.3, NFR6.1–NFR6.6, BR3.1–BR3.2, BR4.1–BR4.2, BR6.1–BR6.2.
  - **Archivos**: `apps/api/src/modules/engagement/service.ts` (nuevo), `apps/api/src/plugins/engagement.ts` (nuevo), `apps/api/src/modules/activity/service.ts` (nuevo), `apps/api/src/plugins/activity.ts` (nuevo).
  - **Qué hacer**:
    - Crear `modules/engagement/service.ts` + `plugins/engagement.ts`:
      - `like(opinionId, viewerId)` y `unlike(opinionId, viewerId)`: comprobar existencia (`404 not_found`), `upsert` / `deleteMany` sobre clave compuesta `(opinionId, userId)` y conteo real devolviendo `ToggleLikeResult`.
      - `createComment(opinionId, viewerId, input)`: comprobar opinión existente (`404`), validar `text` vía `assertValidCommentText` (`1..1000`), `idempotencyKey` (`1..128` si presente), resolver idempotencia con búsqueda previa + captura de `P2002` en concurrencia, devolver `CommentView` (atribuyendo `"Cuenta eliminada"` si `deletedAt != null`).
      - `listComments(opinionId, viewerId, query)`: keyset `(createdAt desc, id desc)` con `decodeCursor` (`C3`), `take: limit + 1`, carga por lote de `followedByMe`, lista vacía `{ items: [], nextCursor: null }`.
    - Crear `modules/activity/service.ts` + `plugins/activity.ts`:
      - `listActivity(handle, viewerId, query)`: verificar cuenta destino activa (`404 not_found`), decodificar cursor con `decodeActivityCursor`, ejecutar `5` consultas en paralelo (`take: limit + 1`) con keyset exacto según prefijo lexicográfico (`oe:` > `oc:` > `lk:` > `fl:` > `cm:`): `opinion_created`, `opinion_edited` (`updatedAt > prisma.opinion.fields.createdAt`), `liked`, `commented`, `followed` (solo `followee.deletedAt: null`), proyectando `subject` público mínimo y ordenando `(createdAt desc, tieKey desc)`.

- [x] **Step 6: Pruebas de servicios (`test-after` de Steps 4 y 5)**
  - **Historias / Requisitos**: US2.1, US3.2, US4.1, US4.2, US4.3, US5.2, US6.1, US6.2 — NFR2.1, NFR3.2, NFR4.1, NFR4.2, NFR6.3, NFR10.1.
  - **Archivos**: `apps/api/test/opinions.test.ts`, `apps/api/test/users.test.ts`.
  - **Qué hacer**:
    - Verificar en `opinions.test.ts` que `publish` fija `createdAt === updatedAt`, que `edit` actualiza nota/texto manteniendo `createdAt`/`work`/`author` y rechazando a terceros (`403`), y que `OpinionView` devuelve `likeCount`, `commentCount`, `likedByMe` y `author.followedByMe` reales tras interacciones.
    - Verificar en `users.test.ts` que las cuentas eliminadas (`deletedAt != null`) responden `404` en lectura/seguimiento y desaparecen de contadores.
    - Ejecutar Vitest acotado sobre `test/opinions.test.ts` y `test/users.test.ts`.

- [x] **Step 7: Capa HTTP `/api/v1` (`API / endpoint`: rutas sociales, esquemas locales estrictos y rate limits)**
  - **Historias / Requisitos**: US2.1, US3.2, US4.1, US4.2, US4.3, US5.2, US6.1, US6.2 — NFR1.1–NFR1.5, NFR7.1, NFR7.3, BR1.1–BR6.2, C4.
  - **Archivos**: `apps/api/src/modules/users/routes.ts`, `apps/api/src/modules/me/routes.ts`, `apps/api/src/modules/opinions/routes.ts`, `apps/api/src/modules/engagement/routes.ts` (nuevo), `apps/api/src/modules/activity/routes.ts` (nuevo), `apps/api/src/app.ts`.
  - **Qué hacer**:
    - En `modules/me/routes.ts`: añadir `PATCH /users/me` (`updateProfileBodySchema` estricto con al menos un campo, `rateLimit: 20/min`, respuesta `200 userViewSchema`, `401`, `422`) y `DELETE /users/me` (`rateLimit: 5/min`, respuesta `204 z.null()`, `401`).
    - En `modules/users/routes.ts`: añadir `GET /users/:handle/followers` (`params: handleParamsSchema`, `querystring: paginationQuerySchema`, respuesta `200 cursorPageSchema(authorViewSchema)`, `401`, `404`, `422`).
    - En `modules/opinions/routes.ts`: añadir `PATCH /opinions/:id` (`editOpinionBodySchema` estricto `{ rating, text }`, `rateLimit: 30/min`, respuesta `200 opinionViewSchema`, `401`, `403`, `404`, `422`).
    - Crear `modules/engagement/routes.ts`: `PUT /opinions/:id/like` (`60/min`, `200 toggleLikeResultSchema`), `DELETE /opinions/:id/like` (`60/min`, `200 toggleLikeResultSchema`), `POST /opinions/:id/comments` (`30/min`, `201 commentViewSchema`), `GET /opinions/:id/comments` (`200 cursorPageSchema(commentViewSchema)`).
    - Crear `modules/activity/routes.ts`: `GET /users/:handle/activity` (`200 cursorPageSchema(activityViewSchema)`).
    - En `app.ts`: registrar `registerEngagement(app)`, `registerActivity(app)`, `engagementRoutes` y `activityRoutes` bajo `{ prefix: "/api/v1" }`.

- [x] **Step 8: Pruebas de integración HTTP contra `melodify_test` (`test-after` de Step 7)**
  - **Historias / Requisitos**: US2.1, US3.2, US4.1, US4.2, US4.3, US5.2, US6.1, US6.2 — NFR1.1–NFR10.1.
  - **Archivos**: `apps/api/test/users.test.ts`, `apps/api/test/opinions.test.ts`, `apps/api/test/engagement.test.ts` (nuevo), `apps/api/test/activity.test.ts` (nuevo).
  - **Qué hacer**:
    - Ampliar `users.test.ts`: `PATCH /users/me` (actualización parcial de `displayName`, `bio` hasta 300 grafemas con emoji, `avatarUrl` `http/https` y limpieza con `null`, cuerpo vacío `{}` / esquema inválido `javascript:` -> `422` con `field`); `DELETE /users/me` (`204`, eliminación de `RefreshToken`/`ConsentRecord`/`Follow`, anonimización a `"Cuenta eliminada"` en opiniones/comentarios, rechazo inmediato `401` del JWT activo y `404` en `/users/:handle`, y concurrencia doble `DELETE /users/me`); `GET /users/:handle/followers` con paginación por cursor, empates, cursor inválido `422` y lista vacía.
    - Ampliar `opinions.test.ts`: `PATCH /opinions/:id` (`200`, rechazo `work` `422`, rechazo de otro usuario `403 not_opinion_owner` dejando texto previo intacto, hidratación real de `likeCount`/`commentCount`/`likedByMe`/`author.followedByMe` en feed y lectura individual).
    - Crear `apps/api/test/engagement.test.ts`: `PUT/DELETE /opinions/:id/like` (idempotentes, `Promise.all` concurrente con conteo `1`, `404` opinión inexistente), `POST /opinions/:id/comments` (creación `201`, límites `1..1000` grafemas y solo espacios -> `422 field: "text"`, doble envío con `idempotencyKey` secuencial y concurrente `Promise.all`, sin devolver `idempotencyKey`), `GET /opinions/:id/comments` (orden descendente, empates por `id`, cursor inválido `422 field: "cursor"`, lista vacía vs error).
    - Crear `apps/api/test/activity.test.ts`: `GET /users/:handle/activity` (presencia de `opinion_created`, `opinion_edited` tras editar y nunca al publicar sin editar, `liked`, `commented`, `followed`; ausencia tras `DELETE /follow` y `DELETE /like` y de acciones de terceros; paginación con empates en el mismo milisegundo y rechazo `422 field: "cursor"` ante prefijo inválido; lista vacía).
    - Ejecutar Vitest acotado sobre `test/users.test.ts`, `test/opinions.test.ts`, `test/engagement.test.ts`, `test/activity.test.ts`.

- [x] **Step 9: Verificación estática, búsqueda de `console.*` y cobertura completa de `@melodify/api`**
  - **Historias / Requisitos**: NFR7.2, NFR8.1, NFR8.3, NFR9.1.
  - **Archivos**: `apps/api/**`.
  - **Qué hacer**:
    - Verificar ausencia de `console.` en `apps/api/src/**`.
    - Ejecutar `npm run typecheck`, `npm run lint` y `npm --workspace @melodify/api exec vitest run --coverage` confirmando umbrales `80/80/80/70` en verde sin modificar `apps/api/vitest.config.mts`.

- [x] **Step 10: Resumen de código, manifiesto de fuentes y trazabilidad**
  - **Historias / Requisitos**: Todas las historias de U4 (`US2.1`, `US3.2`, `US4.1`, `US4.2`, `US4.3`, `US5.2`, `US6.1`, `US6.2`).
  - **Archivos**: `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/code-generation/{code-summary.md,source-manifest.json,traceability.json}`.
  - **Qué hacer**:
    - Ejecutar los comandos de `unit-test-instructions.md` y registrar los resultados observados.
    - Escribir `code-summary.md`, `source-manifest.json` (con cada ruta creada o modificada en `apps/api/`) y `traceability.json` mapeando `AC2.1.1`–`AC6.2.3`, `BR1.1`–`BR6.2` y `NFR1.1`–`NFR10.1` a código y pruebas reales.

## Trazabilidad de historias a pasos

| Historia | Criterios de aceptación | Pasos del plan |
|---|---|---|
| US2.1 — Ver y editar perfil público | AC2.1.1, AC2.1.2, AC2.1.3 | Step 1, Step 3, Step 4, Step 7, Step 8 |
| US3.2 — Editar propia opinión | AC3.2.1, AC3.2.2, AC3.2.3 | Step 4, Step 6, Step 7, Step 8 |
| US4.1 — Dar y quitar me gusta | AC4.1.1, AC4.1.2, AC4.1.3 | Step 4, Step 5, Step 7, Step 8 |
| US4.2 — Comentar una opinión | AC4.2.1, AC4.2.2, AC4.2.3 | Step 1, Step 3, Step 5, Step 7, Step 8 |
| US4.3 — Listar comentarios | AC4.3.1, AC4.3.2, AC4.3.3 | Step 5, Step 7, Step 8 |
| US5.2 — Ver actividad pública | AC5.2.1, AC5.2.2, AC5.2.3 | Step 1, Step 3, Step 4, Step 5, Step 7, Step 8 |
| US6.1 — Seguir y dejar de seguir | AC6.1.1, AC6.1.2, AC6.1.3 | Step 4, Step 6, Step 7, Step 8 |
| US6.2 — Consentimiento, rectificación y borrado | AC6.2.1 (U3); AC6.2.2, AC6.2.3 | Step 1, Step 3, Step 4, Step 7, Step 8 |
