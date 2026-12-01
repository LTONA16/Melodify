# Instrucciones de pruebas de unidad — u3-api-skeleton

> Proveniencia: `team.md` (§Testing Posture), `tech-stack-decisions.md` (`NFR8.4`), `observability-design.md`, `reliability-design.md` y el Testing Contract de `code-generation-plan.md`. Metodología: **`test-after`** bajo estrategia **`Minimal`** con suelo de alcance `feature`.

## Configuración del ejecutor de pruebas

- **Ejecutor**: Vitest `5.1.2` configurado en `apps/api/vitest.config.mts` (`environment: "node"`, `fileParallelism: false`, `globalSetup: ["test/helpers/global-setup.ts"]`, `NODE_ENV: "test"`).
- **Prerrequisito de base de datos**: contenedor Docker `melodify-postgres` (`postgres:16-alpine`) levantado en el portátil (`apps/api/docker-compose.yml`, puerto `55432`) o servicio `postgres` en CI. `global-setup.ts` aplica `prisma migrate deploy` sobre `TEST_DATABASE_URL` (`postgresql://melodify:melodify@localhost:55432/melodify_test?schema=public`) antes de la ejecución.
- **Aislamiento**: los archivos de prueba corren en serie (`fileParallelism: false`) y cada prueba limpia la base de pruebas mediante `clearDatabase(prisma)` en `beforeEach`.

## Cómo ejecutar las pruebas de esta unidad (`u3-api-skeleton`)

Comandos acotados exclusivamente a los archivos de prueba de U3 (nunca `npm test` global ni comandos sin filtro de unidad):

1. **Verificación previa del runner (antes de la primera capa de código/pruebas)**:

```bash
npm --workspace @melodify/api exec vitest run test/env.test.ts test/errors.test.ts test/health.test.ts test/auth.test.ts
```

2. **Pruebas unitarias puras por capa (configuración, errores, cursor y texto — sin base de datos)**:

```bash
npm --workspace @melodify/api exec vitest run test/env.test.ts test/errors.test.ts test/cursor.test.ts test/text.test.ts
```

3. **Pruebas de unidad completas de `u3-api-skeleton` (capa por capa y suite completa de U3, sin evaluación de suelo global de cobertura)**:

```bash
npm --workspace @melodify/api exec vitest run test/env.test.ts test/errors.test.ts test/cursor.test.ts test/text.test.ts test/health.test.ts test/auth.test.ts test/opinions.test.ts test/contracts.test.ts
```

4. **Comprobación de tipos y linter**:

```bash
npm run typecheck
npm run lint
```

## Objetivos de cobertura esperados

- **Suelo de cobertura del proyecto en `apps/api`** (`team.md` §Testing Posture, configurado en `apps/api/vitest.config.mts` con proveedor `v8`):
  - **80 %** de líneas sobre `apps/api/src/**` (excluyendo `src/server.ts`)
  - **80 %** de sentencias
  - **80 %** de funciones
  - **70 %** de ramas
- **Dónde se mide el suelo global**: la etapa **Build and Test** ejecuta la suite completa ensamblada con cobertura (`npm --workspace @melodify/api exec vitest run --coverage`) y verifica que los umbrales pasen sin rebajarlos. Las ejecuciones acotadas a U3 listadas arriba omiten `--coverage` para que archivos de módulos que cubre U4 no provoquen un fallo artificial por cobertura global mientras todas las pruebas de U3 pasan.

## Guía de dobles y pruebas reales

- **Sin dobles en `auth` ni en `opinions`**: las pruebas de cuentas, consentimiento, rotación de refresh, publicación de opiniones, lectura y feed corren contra PostgreSQL real (`melodify_test` vía `realPrisma()`) y Argon2id real (`NFR6.2`, `NFR8.4`).
- **Doble permitido únicamente en `/api/v1/health`**: `health.test.ts` usa `prismaStub` (`apps/api/test/helpers/build-test-app.ts`) para simular determinísticamente fallo de conexión y timeout de la sonda de 2 s sin detener el contenedor Docker de otros archivos.
- **Sin llamadas a Spotify ni red externa**: el servicio no conoce tokens de Spotify (`NFR1.8`); `externalId` se prueba con cadenas opacas literales (por ejemplo `"0AbC01"`).
- **Prohibidas aserciones triviales**: toda prueba verifica estado real en respuesta HTTP y, en mutaciones, estado persistido en PostgreSQL o ausencia de filas tras rollback.

## Gestión de datos de prueba

- **Limpieza entre pruebas**: `clearDatabase(prisma)` en `apps/api/test/helpers/real-prisma.ts` vacía en orden `refreshToken`, `like`, `comment`, `opinion`, `follow`, `consentRecord`, `user` y `work` en cada `beforeEach`.
- **Reloj determinista**: las pruebas de caducidad de sesión (`BR2.2`, `NFR5.3`) y de desempate en cursor (`NFR5.4`) inyectan `now` o marcas temporales explícitas en lugar de usar esperas reales (`sleep`).
- **Entorno de pruebas**: `apps/api/test/helpers/test-env.ts` suministra un `Env` determinista con `NODE_ENV: "test"`, `JWT_ACCESS_SECRET` de prueba y `CONSENT_NOTICE_VERSION: "2026-11-v1"`.
