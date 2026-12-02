# Instrucciones de pruebas unitarias e integración — `u4-api-social`

## Configuración del ejecutor (`apps/api`)

- **Framework**: Vitest `5.1.2` con proveedor de cobertura `@vitest/coverage-v8` definido en `apps/api/vitest.config.mts`.
- **Base de datos de pruebas**: PostgreSQL 16 local (`apps/api/docker-compose.yml`, puerto `55432`, base `melodify_test`). `apps/api/test/helpers/global-setup.ts` aplica `prisma migrate deploy` automáticamente antes de correr las suites y `clearDatabase(prisma)` vacía las tablas entre casos.
- **Regeneración de cliente Prisma (cuando sea necesario)**:
  ```bash
  npm run -w @melodify/api db:generate
  ```

## Comandos acotados de `u4-api-social`

Ejecutar desde la raíz del repositorio (en serie sobre la base `melodify_test`, tal como fija `fileParallelism: false` en `vitest.config.mts`):

1. **Pruebas unitarias puras e integración de utilidades/guardia (Steps 2–3):**
   ```bash
   npm --workspace @melodify/api exec vitest run test/env.test.ts test/text.test.ts test/cursor.test.ts test/auth.test.ts
   ```

2. **Pruebas completas de la unidad `u4-api-social` contra `melodify_test` (Steps 6–8 y verificación de unidad):**
   ```bash
   npm --workspace @melodify/api exec vitest run test/env.test.ts test/text.test.ts test/cursor.test.ts test/auth.test.ts test/users.test.ts test/opinions.test.ts test/engagement.test.ts test/activity.test.ts
   ```

## Objetivos de cobertura y comprobaciones estáticas

- **Suelo de cobertura de equipo (`team.md` §Testing Posture)**: **80 % de líneas, 80 % de sentencias, 80 % de funciones y 70 % de ramas** sobre `apps/api/src/**` (excluyendo `src/server.ts`).
- **Alcance de medición**: una ejecución acotada de unidad no evalúa el suelo global del paquete sobre archivos propios de otras unidades; `Build and Test` (y el Step 9 de verificación final del paquete) comprueba ese umbral sobre toda la suite montada con:
  ```bash
  npm --workspace @melodify/api exec vitest run --coverage
  ```
- **Chequeos estáticos obligatorios**:
  - `npm run typecheck`
  - `npm run lint`
  - Verificación de cero llamadas a `console.*` en `apps/api/src/**`.

## Dobles de prueba y gestión de datos

- **Sin mocks de PostgreSQL ni de `@node-rs/argon2`**: todas las rutas y servicios sociales de `u4-api-social` (`users`, `me`, `opinions`, `engagement`, `activity`) se prueban contra PostgreSQL real (`realPrisma()` en `apps/api/test/helpers/real-prisma.ts`) mediante `app.inject(...)`.
- **Sin salida de red externa**: el servicio nunca llama a Spotify ni requiere credenciales externas (`testEnv()`).
- **Datos de prueba**: cada caso parte con `beforeEach(() => clearDatabase(prisma))` y crea sus usuarios directamente en PostgreSQL firmando JWT reales con `app.jwt.sign` para probar permisos, concurrencia (`Promise.all`), idempotencia y anonimización.
