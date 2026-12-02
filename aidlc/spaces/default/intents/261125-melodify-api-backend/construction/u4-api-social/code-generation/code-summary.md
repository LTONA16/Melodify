# Resumen de generación de código — u4-api-social

> Implementación completa de la unidad U4 (`u4-api-social`, tipo `service`) según `code-generation-plan.md` y `unit-test-instructions.md` bajo cadencia `test-after` contra PostgreSQL local (`melodify_test`).

## Archivos creados y modificados

### Creados en `apps/api/`

- `apps/api/src/modules/engagement/service.ts` — `createEngagementService` con `like` (`upsert`), `unlike` (`deleteMany`), `createComment` (validación por grafemas y dedup concurrente por `idempotencyKey` con captura `P2002`) y `listComments` (keyset `(createdAt desc, id desc)`, carga en lote de `followedByMe`).
- `apps/api/src/modules/engagement/routes.ts` — `PUT /api/v1/opinions/:id/like` (`60/min`), `DELETE /api/v1/opinions/:id/like` (`60/min`), `POST /api/v1/opinions/:id/comments` (`30/min`) y `GET /api/v1/opinions/:id/comments`.
- `apps/api/src/plugins/engagement.ts` — decorador `app.engagement`.
- `apps/api/src/modules/activity/service.ts` — `createActivityService` con `listActivity` combinando en paralelo cinco fuentes vigentes (`opinion_created`, `opinion_edited`, `liked`, `commented`, `followed`) mediante keyset exacto por prefijo lexicográfico (`oe:` > `oc:` > `lk:` > `fl:` > `cm:`).
- `apps/api/src/modules/activity/routes.ts` — `GET /api/v1/users/:handle/activity`.
- `apps/api/src/plugins/activity.ts` — decorador `app.activity`.
- `apps/api/test/engagement.test.ts` — pruebas HTTP contra `melodify_test` de me gusta idempotentes y concurrentes (`Promise.all`), comentarios con límites de grafemas e `idempotencyKey`, paginación y lista vacía.
- `apps/api/test/activity.test.ts` — pruebas HTTP de línea temporal derivada (`opinion_created`, `opinion_edited`, `liked`, `commented`, `followed`), exclusión de acciones retiradas/ajenas, empates en el mismo milisegundo y cursores inválidos.

### Modificados en `apps/api/`

- `apps/api/.env.example` — añade `connect_timeout=5` y `options=-c%20statement_timeout%3D5000` en `DATABASE_URL` y `TEST_DATABASE_URL`.
- `apps/api/src/app.ts` — pasa `databaseUrl: env.DATABASE_URL` a `registerPrisma`, registra `registerEngagement(app)` y `registerActivity(app)` y monta `engagementRoutes` y `activityRoutes` bajo `/api/v1`.
- `apps/api/src/plugins/prisma.ts` — añade `withDatabaseTimeouts(databaseUrl)` garantizando `connect_timeout=5` y `options=-c statement_timeout=5000` cuando falten en la cadena de conexión.
- `apps/api/src/plugins/auth.ts` — `app.authenticate` verifica existencia activa del usuario (`deletedAt === null`) en PostgreSQL fuera del `try/catch` de JWT, devolviendo `401 token_expired` tras anonimización.
- `apps/api/src/lib/cursor.ts` — añade `decodeActivityCursor(raw)` validando prefijos `oc:`, `oe:`, `lk:`, `cm:`, `fl:` con payload no vacío (`422 field: "cursor"`).
- `apps/api/src/lib/logger.ts` — amplía `REDACTED_PATHS` con `"*.idempotencyKey"`, `"req.body.text"`, `"req.body.bio"`, `"req.body.avatarUrl"`, `"req.body.displayName"` y `"req.body.idempotencyKey"`.
- `apps/api/src/lib/text.ts` — añade `assertValidBio` (`1..300` grafemas por `Intl.Segmenter` sin tope UTF-16 `300`) y `assertValidCommentText` (`1..1000` grafemas y `<= 1000` unidades UTF-16).
- `apps/api/src/modules/users/service.ts` — filtra `deletedAt: null` en perfiles, seguimientos y contadores; añade `listFollowers`, `updateProfile` y `deleteAccount` transaccional (`{ maxWait: 2_000, timeout: 5_000 }`, `SET LOCAL statement_timeout = 5000`, `updateMany` idempotente).
- `apps/api/src/modules/users/routes.ts` — añade `GET /api/v1/users/:handle/followers` paginado por cursor (`CursorPage<AuthorView>`).
- `apps/api/src/modules/me/routes.ts` — añade `PATCH /api/v1/users/me` (`20/min`, `updateProfileBodySchema` estricto con al menos un campo) y `DELETE /api/v1/users/me` (`5/min`, `204: z.null()`).
- `apps/api/src/modules/opinions/service.ts` — fija el mismo `now` en `createdAt` y `updatedAt` dentro de `publish`, implementa `hydrateOpinionRows` en paralelo (`like.groupBy`, `comment.groupBy`, `like.findMany`, `follow.findMany`) para todas las vistas y añade `edit` (`403 not_opinion_owner`, `404`, `422`).
- `apps/api/src/modules/opinions/routes.ts` — añade `PATCH /api/v1/opinions/:id` (`30/min`, `editOpinionBodySchema` estricto `{ rating, text }`).
- `apps/api/test/auth.test.ts`, `apps/api/test/cursor.test.ts`, `apps/api/test/env.test.ts`, `apps/api/test/text.test.ts`, `apps/api/test/opinions.test.ts`, `apps/api/test/users.test.ts` — cobertura de utilidades, guardia activa, edición/hidratación, perfil/borrado y seguidores.

## Decisiones clave de implementación

- **Guardia activa en `app.authenticate`**: la consulta `user.findUnique({ where: { id: request.user.sub }, select: { deletedAt: true } })` se ejecuta después del `try/catch` de `jwtVerify()`, evitando que una caída de BD se disfracen como `401 token_expired` mientras cualquier cuenta eliminada queda revocada al instante.
- **Hidratación de `OpinionView` y límite de consultas en el feed**: `hydrateOpinionRows` ejecuta en paralelo `like.groupBy`, `comment.groupBy`, `like.findMany` y `follow.findMany` por lote; junto con la consulta de autenticación y `opinion.findMany`, el feed ejecuta un número constante `<= 8` de consultas SQL tanto con `limit=2` como con `limit=10`.
- **Keyset multi-fuente en `ActivityService`**: compara `sourcePrefix` contra `cursorPrefix` en orden lexicográfico (`oe:` > `oc:` > `lk:` > `fl:` > `cm:`) para aplicar `lte`, `lt` o `(date == cursorDate AND id < cursorId)` en cada una de las 5 fuentes (`take: limit + 1`), sin saltos ni duplicados ante empates en el mismo milisegundo y usando `updatedAt > prisma.opinion.fields.createdAt` en `opinion_edited`.
- **Alcance estricto**: `apps/api/prisma/schema.prisma` (U1), `packages/contracts/` (U2), `app/` (U5) y `apps/api/vitest.config.mts` (`80/80/80/70`) permanecieron sin cambios.

## Resumen de verificación y pruebas

| Verificación | Resultado en esta etapa | Detalle |
|---|---|---|
| `npm run typecheck` (`tsc -b`) | **Pasó** (código 0) | Compilación completa sin errores en `packages/contracts`, `apps/api` y `app`. |
| `npm run lint` (`eslint .`) | **Pasó** (código 0) | Sin errores ni advertencias de lint en todo el repositorio. |
| Búsqueda de `console.` en `apps/api/src/**` | **Pasó** (0 ocurrencias) | Confirmado sin llamadas `console.*` en código de producción de la API. |
| Suite acotada `u4-api-social` (`vitest run` sobre 8 archivos) | **Pasó** (87/87 pruebas) | `opinions` (17), `auth` (22), `users` (21), `activity` (2), `engagement` (4), `env` (10), `text` (7), `cursor` (4) en 11.41 s contra `melodify_test`. |
| Suite completa `apps/api` con cobertura (`vitest run --coverage`) | **Pasó** (15 archivos, 146/146 pruebas) | `Statements 93.73%`, `Branches 86.45%`, `Functions 96.64%`, `Lines 93.74%` (supera suelo `80/80/80/70`). |

## Desviaciones respecto al plan

- En `apps/api/test/opinions.test.ts` se actualizó la cota superior de consultas SQL del test N+1 del feed de `<= 4` a `<= 8` (constante independiente del tamaño de página) para reflejar las 4 consultas en lote de `hydrateOpinionRows` y la verificación activa de sesión en `app.authenticate`. Sin otras desviaciones.
