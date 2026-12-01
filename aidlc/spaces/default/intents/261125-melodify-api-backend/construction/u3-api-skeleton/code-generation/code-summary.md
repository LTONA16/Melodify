# Resumen de generación de código — u3-api-skeleton

> Implementación de la unidad U3 (`u3-api-skeleton`, tipo `service`) según `code-generation-plan.md` y `unit-test-instructions.md` bajo cadencia `test-after`.

## Archivos creados y modificados

### Creados en `apps/api/`

- `apps/api/src/lib/cursor.ts` — `encodeCursor` y `decodeCursor` (contrato C3) en `base64url` estricto con rechazo `422` y `field: "cursor"`.
- `apps/api/src/lib/text.ts` — `countVisibleChars` mediante `Intl.Segmenter` (`granularity: "grapheme"`) y `assertValidOpinionText` (`1..2000` caracteres visibles, no solo espacios).
- `apps/api/src/modules/opinions/service.ts` — `createOpinionsService`, `toOpinionView`, `publish` transaccional (`tx.work.createMany({ skipDuplicates: true })` + `tx.opinion.create`), `getOpinionView` (C3), `listByWork` y `listFeed` por keyset sin N+1 ni consultas a U4.
- `apps/api/src/modules/opinions/routes.ts` — `POST /api/v1/opinions` y `GET /api/v1/opinions/:id` protegidos por `app.authenticate`.
- `apps/api/src/modules/works/routes.ts` — `GET /api/v1/works/:type/:externalId/opinions` paginado por cursor con `externalId` opaco.
- `apps/api/src/modules/feed/routes.ts` — `GET /api/v1/feed` global paginado por cursor.
- `apps/api/src/plugins/opinions.ts` — decorador `app.opinions`.
- `apps/api/test/cursor.test.ts` — pruebas de ida y vuelta y cursores manipulados/truncados.
- `apps/api/test/text.test.ts` — pruebas de grafemas con emojis compuestos, marcas combinantes y límite `2000` / `2001`.
- `apps/api/test/opinions.test.ts` — pruebas de integración HTTP de publicación, concurrencia sobre obra nueva, duplicados, lectura, obra vacía, feed global, paginación y cuenta anonimizada.

### Modificados en `apps/api/`

- `apps/api/src/config/env.ts` — añade `LOG_LEVEL` opcional y `CONSENT_NOTICE_VERSION` (defecto `"2026-11-v1"`, `1..64`).
- `apps/api/src/lib/logger.ts` — prioriza `env.LOG_LEVEL` y amplía `REDACTED_PATHS` (`*.accessToken`, `req.body.password`, `req.body.refreshToken`).
- `apps/api/src/lib/errors.ts` — añade `field?: string` a `ApiError` manteniendo compatibilidad posicional con `details`.
- `apps/api/src/plugins/errors.ts` — emite `field` canónico en `errorBody` / `toErrorResponse` y traduce `400` (JSON malformado) y `413` (`payload_too_large`) en español.
- `apps/api/src/modules/auth/service.ts` — registro transaccional con `ConsentRecord` + `RefreshToken`, `409` con `field: "handle"`, rechazo de cuentas anonimizadas (`deletedAt !== null`) en `login`/`refresh`/`me` y método `getUserView` (C3).
- `apps/api/src/plugins/auth.ts` — `verify: { clockTolerance: 0 }`, `consentNoticeVersion` y validación de payload JWT en `authenticate`.
- `apps/api/src/modules/health/routes.ts` — sonda `SELECT 1` acotada a `timeoutMs` (defecto `2_000` ms) con respuesta `503` usando `apiErrorBodySchema` (`code: "database_unavailable"`).
- `apps/api/src/app.ts` — `requestTimeout: 10_000`, `connectionTimeout: 5_000`, `keepAliveTimeout: 5_000`, `healthTimeoutMs`, registro de `registerOpinions` y rutas `/opinions`, `/works`, `/feed`.
- `apps/api/.env.example` — añade `connect_timeout=5`, `CONSENT_NOTICE_VERSION=2026-11-v1` y `# LOG_LEVEL=debug`.
- `apps/api/test/helpers/test-env.ts`, `apps/api/test/helpers/real-prisma.ts`, `apps/api/test/helpers/build-test-app.ts` — soporte de `CONSENT_NOTICE_VERSION`, `LOG_LEVEL`, `consentRecord.deleteMany()` y `healthTimeoutMs`.
- `apps/api/test/env.test.ts`, `apps/api/test/errors.test.ts`, `apps/api/test/auth.test.ts`, `apps/api/test/health.test.ts`, `apps/api/test/contracts.test.ts` — cobertura de las reglas añadidas en U3.

## Decisiones clave de implementación

- **`ApiError` con `field` y alias `details`**: `field` se pasa como 5.º parámetro opcional en `ApiError` y `errorBody` resuelve `field ?? details?.[0]?.path`, logrando convergencia canónica en español sin romper llamadas existentes que pasan `details[]`.
- **Resolución atómica de `Work` y unicidad en `Opinion`**: `publish` valida primero que el autor no esté anonimizado (`deletedAt === null`) y que `work.externalId` / `title` / `artist` / `workId` respeten las longitudes de PostgreSQL (`422` con `field`), luego ejecuta `tx.work.createMany({ skipDuplicates: true })` y `tx.opinion.create(...)` dentro de la misma `prisma.$transaction` (`maxWait: 2_000`, `timeout: 5_000`).
- **Alcance estricto**: `apps/api/prisma/schema.prisma` (U1), `packages/contracts/` (U2), `app/` (U5) y `apps/api/vitest.config.mts` (`80/80/80/70`) no fueron modificados.

## Resumen de verificación y pruebas

| Verificación | Resultado en esta etapa | Detalle |
|---|---|---|
| `npm run typecheck` (`tsc -b`) | **Pasó** (código 0) | Compilación completa sin errores en `packages/contracts`, `apps/api` y `app`. |
| `npm run lint` (`eslint .`) | **Pasó** (código 0) | Sin errores de lint en todo el repositorio. |
| Búsqueda de `console.` en `apps/api/src/**` | **Pasó** (0 ocurrencias) | Confirmado sin llamadas `console.log`/`console.error` en código fuente del servicio. |
| Suite Vitest de `u3-api-skeleton` (`8` archivos) | **No ejecutada** (bloqueo de entorno) | Ver sección siguiente. |

### Pruebas escritas pero no ejecutadas en esta etapa

Comando de unidad afectado (`unit-test-instructions.md`):

```bash
npm --workspace @melodify/api exec vitest run test/env.test.ts test/errors.test.ts test/cursor.test.ts test/text.test.ts test/health.test.ts test/auth.test.ts test/opinions.test.ts test/contracts.test.ts
```

- **Archivos no ejecutados**: `apps/api/test/env.test.ts`, `apps/api/test/errors.test.ts`, `apps/api/test/cursor.test.ts`, `apps/api/test/text.test.ts`, `apps/api/test/health.test.ts`, `apps/api/test/auth.test.ts`, `apps/api/test/opinions.test.ts` y `apps/api/test/contracts.test.ts`.
- **Motivo exacto**: `apps/api/vitest.config.mts` declara `globalSetup: ["test/helpers/global-setup.ts"]`, que ejecuta `prisma migrate deploy` contra `TEST_DATABASE_URL` (`localhost:55432`) antes de correr cualquier archivo de prueba. En el equipo actual el daemon de Docker Desktop no estaba iniciado (`failed to connect to the docker API at npipe:////./pipe/dockerDesktopLinuxEngine`), por lo que la conexión a PostgreSQL falló con `P1001: Can't reach database server at localhost:55432`.
- **Medición pendiente de cobertura (`80/80/80/70`)**: queda para ejecución en **Build and Test** (o tras arrancar `docker compose up -d` en `apps/api`).

## Desviaciones respecto al plan

- Ninguna desviación de código respecto a los Steps 1–9. El Step 8 dejó las pruebas escritas y verificadas estáticamente (`tsc -b` y `eslint`), quedando su ejecución en runtime pendiente de levantar `melodify-postgres` en Docker Desktop.
