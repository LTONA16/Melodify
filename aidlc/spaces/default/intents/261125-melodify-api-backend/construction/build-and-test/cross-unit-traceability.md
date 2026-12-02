# Trazabilidad cruzada de unidades — `261125-melodify-api-backend`

> Generado a partir de `aidlc engine sensor-traceability --stage build-and-test` sobre los archivos `traceability.json` de las cinco unidades (`u1-schema-base`, `u2-contracts`, `u3-api-skeleton`, `u4-api-social`, `u5-app-adapter`).

## Veredicto del sensor

- **Veredicto automático (`sensor-traceability --stage build-and-test`)**: **`FAIL` (`"pass": false`)**
- **Resumen**:
  - **Requisitos funcionales (`FR1.1`–`FR9.1`)**: **31 / 31 cubiertos (`covered: true`)** a través de `AC1.1.1`–`AC7.2.3`.
  - **Criterios de aceptación (`AC1.1.1`–`AC7.2.3`)**: **45 / 45 cubiertos (`covered: true`)** en código fuente y pruebas verificadas.
  - **`NFR8` (calidad, tipos, lint y cobertura)**: **Cubierto (`covered: true`)** en todas las unidades aplicables.
  - **`NFR1`–`NFR7`, `NFR9`, `NFR10` (hallazgo reportado por el sensor)**: marcados `covered: false` (`not_built` en `u1-schema-base`) únicamente porque `u1-schema-base/code-generation/traceability.json` registró 14 sub-requisitos NFR con estado `"Deferred"` hacia `u3-api-skeleton` y `u4-api-social` al tratarse U1 de una unidad `spec` (solo esquema Prisma y migraciones SQL). Todos esos sub-requisitos sí están marcados `"OK"` e implementados en `u3-api-skeleton`, `u4-api-social` y `u5-app-adapter`.

## Cobertura de requisitos funcionales y criterios de aceptación

| Requisitos cubiertos | Criterios de aceptación (`AC`) | Unidad / Archivo destino principal | Estado |
|---|---|---|---|
| `FR1.1`, `FR1.2`, `FR1.3`, `FR1.5`, `FR2.2` | `AC1.1.1`, `AC1.1.2`, `AC1.1.3`, `AC1.2.1`, `AC1.2.2`, `AC1.2.3` | `u3-api-skeleton`: `apps/api/src/modules/auth/service.ts`, `apps/api/test/auth.test.ts` | `covered: true` |
| `FR1.4` | `AC1.3.1`, `AC1.3.2` | `u3-api-skeleton`: `apps/api/src/modules/auth/service.ts`, `apps/api/test/auth.test.ts` | `covered: true` |
| `FR2.1`, `FR2.3` | `AC2.1.1`, `AC2.1.2`, `AC2.1.3` | `u4-api-social`: `apps/api/src/modules/users/{routes,service}.ts`, `apps/api/src/modules/me/routes.ts` | `covered: true` |
| `FR3.1`, `FR3.2`, `FR3.5` | `AC3.1.1`–`AC3.1.4` | `u3-api-skeleton`: `apps/api/src/modules/opinions/service.ts` | `covered: true` |
| `FR3.3` | `AC3.2.1`, `AC3.2.2`, `AC3.2.3` | `u4-api-social`: `apps/api/src/modules/opinions/{service,routes}.ts` | `covered: true` |
| `FR3.4`, `FR4.4` | `AC3.3.1`, `AC3.3.2`, `AC3.3.3` | `u3-api-skeleton`: `opinions/routes.ts`, `works/routes.ts`; `u5-app-adapter`: `DetalleObraScreen.tsx`, `InicioView.tsx` | `covered: true` |
| `FR3.6`, `FR8.1`, `FR8.2`, `FR8.3` | `AC6.2.1`, `AC6.2.2`, `AC6.2.3` | `u3-api-skeleton`: `auth/service.ts`; `u4-api-social`: `me/routes.ts`, `users/service.ts` | `covered: true` |
| `FR4.1`, `FR6.3` | `AC5.1.1`, `AC5.1.2`, `AC5.1.3` | `u3-api-skeleton`: `feed/routes.ts`, `opinions/service.ts`, `test/opinions.test.ts` | `covered: true` |
| `FR4.2` | `AC5.2.1`, `AC5.2.2`, `AC5.2.3` | `u4-api-social`: `activity/{service,routes}.ts`, `test/activity.test.ts` | `covered: true` |
| `FR4.3`, `FR5.3`, `FR5.4` | `AC4.3.1`, `AC4.3.2`, `AC4.3.3` | `u4-api-social`: `engagement/{service,routes}.ts`, `test/engagement.test.ts`; `u5-app-adapter`: `content-gateway.ts`, `createCommentsController.ts` | `covered: true` |
| `FR5.1` | `AC4.1.1`, `AC4.1.2`, `AC4.1.3` | `u4-api-social`: `engagement/service.ts`, `test/engagement.test.ts` | `covered: true` |
| `FR5.2`, `FR7.3` | `AC4.2.1`, `AC4.2.2`, `AC4.2.3` | `u4-api-social`: `engagement/service.ts`, `lib/text.ts` | `covered: true` |
| `FR6.1`, `FR6.2` | `AC6.1.1`, `AC6.1.2`, `AC6.1.3` | `u4-api-social`: `users/{service,routes}.ts`, `opinions/service.ts` | `covered: true` |
| `FR7.1` | `AC7.1.1`, `AC7.1.2`, `AC7.1.3` | `u3-api-skeleton`: `plugins/errors.ts`, `opinions/service.ts`; `u5-app-adapter`: `http-client.ts`, `draft-store.ts`, `logger.ts` | `covered: true` |
| `FR7.2`, `FR9.1` | `AC7.2.1`, `AC7.2.2`, `AC7.2.3` | `u3-api-skeleton`: `health/routes.ts`; `u5-app-adapter`: `OfflineBanner.tsx`, `service-availability.ts` | `covered: true` |

## Elementos reportados como no cubiertos por el sensor (`uncovered`)

Todos los elementos listados en `uncovered` corresponden exclusivamente a entradas marcadas `Deferred` en `u1-schema-base/code-generation/traceability.json` (unidad `spec` sin código HTTP), cuya implementación real reside y pasa pruebas en U3, U4 y U5:

| NFR padre | Sub-IDs marcados `not_built` en `u1-schema-base` | Dónde quedaron construidos y cubiertos |
|---|---|---|
| `NFR1` | `u1-schema-base: NFR1.3, NFR1.4` | `u2-contracts` (`schemas.ts`), `u3-api-skeleton` (`plugins/errors.ts`, `auth/service.ts`), `u4-api-social` (`users/service.ts`), `u5-app-adapter` (`validators.ts`) |
| `NFR2` | `u1-schema-base: NFR2.1, NFR2.4` | `u3-api-skeleton` (`plugins/auth.ts`, `modules/auth/service.ts`, `test/auth.test.ts`) |
| `NFR3` | `u1-schema-base: NFR3.1, NFR3.2` | `u3-api-skeleton` (`app.ts`, `opinions/service.ts`, `health/routes.ts`), `u4-api-social` (`me/routes.ts`, `users/service.ts`), `u5-app-adapter` (`http-client.ts`) |
| `NFR4` | `u1-schema-base: NFR4.3` | `u3-api-skeleton` (`opinions/service.ts`, `auth/service.ts`), `u4-api-social` (`engagement/service.ts`) |
| `NFR5` | `u1-schema-base: NFR5.5` | `u3-api-skeleton` (`lib/text.ts`), `u4-api-social` (`lib/text.ts`, `me/routes.ts`), `u5-app-adapter` (`validators.ts`) |
| `NFR6` | `u1-schema-base: NFR6.1` | `u2-contracts` (`pagination.ts`), `u3-api-skeleton` (`lib/cursor.ts`, `opinions/service.ts`), `u4-api-social` (`engagement/`, `users/`, `activity/`), `u5-app-adapter` (`content-gateway.ts`) |
| `NFR7` | `u1-schema-base: NFR7.1, NFR7.2, NFR7.3` | `u3-api-skeleton` (`health/routes.ts`, `lib/logger.ts`, `plugins/errors.ts`), `u4-api-social` (`lib/logger.ts`), `u5-app-adapter` (`logger.ts`, `service-availability.ts`) |
| `NFR9` | `u1-schema-base: NFR9.2` | `u2-contracts` (`views.ts`), `u3-api-skeleton` (`app.ts`, `plugins/openapi.ts`) |
| `NFR10` | `u1-schema-base: NFR10.3` | `u3-api-skeleton` (`auth/service.ts`), `u4-api-social` (`users/service.ts`, `me/routes.ts`) |
