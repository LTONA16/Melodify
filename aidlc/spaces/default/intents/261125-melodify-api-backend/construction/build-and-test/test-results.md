# Resultados de compilación y pruebas — `261125-melodify-api-backend`

> Ejecución completa sobre el proyecto ensamblado (`u1-schema-base`, `u2-contracts`, `u3-api-skeleton`, `u4-api-social`, `u5-app-adapter`) realizada el `2026-12-02` con `melodify-postgres` activo en `localhost:55432`.

## Resumen ejecutivo

| Verificación | Comando ejecutado | Exit code | Resultado | Cobertura / Detalle |
|---|---|---|---|---|
| **TypeScript monorepo** | `npm run typecheck` | `0` | **Pasó** | `tsc -b` completo limpio (`packages/contracts`, `apps/api`, `packages/*`, `app`). |
| **TypeScript contratos** | `npx tsc -b packages/contracts` | `0` | **Pasó** | Verificación aislada de `u2-contracts` sin errores. |
| **Linter y fronteras** | `npm run lint` | `0` | **Pasó** | `eslint .` sin errores ni violaciones de frontera móvil/servidor. |
| **Sin `console.*` en fuentes** | `Select-String ... -Pattern 'console\.'` en `app/src`, `packages/*/src`, `apps/api/src` (excl. `__tests__`, `.test.`, `app/src/bootstrap/logger.ts`) | `0` | **Pasó** | `0` ocurrencias fuera del logger autorizado y pruebas. |
| **Suite Jest completa (`app` + `packages`)** | `npm test` (`jest --coverage`) | `0` | **Pasó** | **109/109 suites**, **1116/1116 pruebas**, `0` fallidas, `0` omitidas (`62.06 s`). Ver tabla abajo. |
| **Suite Vitest completa (`@melodify/api`)** | `npm --workspace @melodify/api exec -- vitest run --coverage` | `0` | **Pasó** | **15/15 archivos**, **146/146 pruebas**, `0` fallidas, `0` omitidas (`39.44 s`). Ver tabla abajo. |
| **Verificación de checkpoint U5** | `npm run typecheck && npm run lint && npm test && npm --workspace @melodify/api exec vitest run --coverage` | `0` | **Pasó** | Ejecutado por `aidlc engine bolt checkpoint --action verify --unit u5-app-adapter --kind unit` (`exit_code: 0`). |

## Detalle de pruebas y cobertura — Jest (`npm test`)

- **Suites ejecutadas**: `109 passed, 109 total`
- **Pruebas ejecutadas**: `1116 passed, 1116 total` (`0` snapshots, `0` skipped)
- **Cobertura global (`All files`)**:
  - Statements: **92.13 %**
  - Branches: **84.08 %**
  - Functions: **92.89 %**
  - Lines: **92.44 %**
- **Umbrales por árbol (`jest.config.js`)**: superado el `80 %` de líneas en `./app/src/**` y en todos los paquetes bajo `./packages/*/src/**` (`design-system`, `activity`, `app-shell`, `app-session`, `content-store`, `catalog`, `connectivity`, `spotify`, `contracts`).
- **Entorno de ejecución**: Node + preset `jest-expo` (`process.env.TZ = "Europe/Madrid"`) con dobles locales para `fetch` y `@melodify/spotify` (no representa un motor de navegador real ni dispositivos Expo Go físicos).

## Detalle de pruebas y cobertura — Vitest (`@melodify/api`)

- **Archivos ejecutados (`15/15`)**:
  - `test/opinions.test.ts` (17 pruebas)
  - `test/auth.test.ts` (22 pruebas)
  - `test/users.test.ts` (21 pruebas)
  - `test/health.test.ts` (4 pruebas)
  - `test/activity.test.ts` (2 pruebas)
  - `test/schema-u1.test.ts` (12 pruebas)
  - `test/engagement.test.ts` (4 pruebas)
  - `test/errors.test.ts` (9 pruebas)
  - `test/passwords.test.ts` (3 pruebas)
  - `test/db.test.ts` (4 pruebas)
  - `test/contracts.test.ts` (24 pruebas)
  - `test/env.test.ts` (10 pruebas)
  - `test/text.test.ts` (7 pruebas)
  - `test/tokens.test.ts` (3 pruebas)
  - `test/cursor.test.ts` (4 pruebas)
- **Total de pruebas**: **146 passed (146)** en serie contra `melodify_test` (`PostgreSQL 16` en `localhost:55432`) y `@node-rs/argon2` real.
- **Cobertura v8 (`apps/api/src/**`, excluyendo `src/server.ts`)**:

| Métrica | Umbral (`vitest.config.mts`) | Medido (`All files`) | Estado |
|---|---|---|---|
| Statements | `80 %` | **93.73 %** | Cumplido |
| Branches | `70 %` | **86.45 %** | Cumplido |
| Functions | `80 %` | **96.64 %** | Cumplido |
| Lines | `80 %` | **93.74 %** | Cumplido |

## Deduplicación aplicada

Los comandos unit-scoped de `u1-schema-base`, `u2-contracts`, `u3-api-skeleton`, `u4-api-social` y `u5-app-adapter` ejecutan subconjuntos de los mismos archivos cubiertos por las dos corridas completas con cobertura (`npm test` y `npm --workspace @melodify/api exec -- vitest run --coverage`), evitando doble conteo conforme a `build-and-test.md` Step 9.2.

## Pruebas manuales fuera de automatización

- Recorrido completo en **dos dispositivos físicos con Expo Go en la misma red Wi-Fi local** contra `apps/api` y `melodify-postgres` en el portátil (`team.md` §Walking Skeleton / §Testing Posture): requiere dispositivos físicos fuera del entorno CI/automatizado.
