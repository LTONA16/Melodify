# Resumen de Build and Test — `261125-melodify-api-backend`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/code-generation/code-generation-plan.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/code-generation/unit-test-instructions.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u1-schema-base/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u2-contracts/code-generation/code-generation-plan.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u2-contracts/code-generation/unit-test-instructions.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u2-contracts/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u3-api-skeleton/code-generation/code-generation-plan.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u3-api-skeleton/code-generation/unit-test-instructions.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u3-api-skeleton/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/code-generation/code-generation-plan.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/code-generation/unit-test-instructions.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/code-generation/code-summary.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/code-generation/code-generation-plan.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/code-generation/unit-test-instructions.md`
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/code-generation/code-summary.md`
- `aidlc/spaces/default/memory/team.md`

## 1. Estado general de compilación y prerrequisitos

El proyecto completo ensamblado compila, pasa el linter y supera todas las suites de pruebas y umbrales de cobertura sin relajar ninguna meta configurada:

- **TypeScript (`npm run typecheck`)**: salida `0` sobre `@melodify/contracts`, `@melodify/api`, paquetes móviles y `app/`.
- **ESLint (`npm run lint`)**: salida `0`, `0` errores y `0` advertencias, validando fronteras de importación (sin Zod runtime ni `apps/api/**` en el bundle móvil).
- **Base de datos local (`melodify-postgres`)**: PostgreSQL 16 activo en `127.0.0.1:55432` mediante `apps/api/docker-compose.yml` con migraciones aplicadas en `melodify_test`.

## 2. Inventario de pruebas (estrategia `Minimal` + piso `feature`)

Conforme a `team.md` §Testing Posture y a los contratos `## Testing Contract` de `u1-schema-base` a `u5-app-adapter`:

- **Estrategia activa**: `Minimal` (`test-after`), aditiva con el piso de alcance `feature` (`>= 80 %` de líneas en `app/src/**` y paquetes; `80/80/80/70` en `apps/api/src/**` excluyendo `src/server.ts`; ejecución en CI antes del merge).
- **Suite Jest (`jest-expo`, `npm test`)**: `109` suites y `1116` pruebas en verde cubriendo `packages/contracts`, `packages/app-session`, `app/src/data/`, `app/src/comments/`, `app/src/components/`, `app/src/bootstrap/`, `app/src/state/`, pantallas y paquetes existentes del monorepo (ejecutado en Node/Jest con dobles `fetch` y sin red ni Spotify en vivo).
- **Suite Vitest (`apps/api`, `npm --workspace @melodify/api exec -- vitest run --coverage`)**: `15` archivos y `146` pruebas reales de esquema, autenticación, rutas sociales, límites de tasa, concurrencia e idempotencia contra PostgreSQL `melodify_test` y `@node-rs/argon2`.

## 3. Expectativas de cobertura por unidad y proyecto

| Ámbito | Umbral exigido | Resultado medido | Estado |
|---|---|---|---|
| Todo `jest --coverage` (`app/src/**` y `packages/*/src/**`) | `>= 80 %` líneas por cada entrada en `jest.config.js` | `92.44 %` líneas globales (`92.13 %` stmts, `84.08 %` branch, `92.89 %` funcs); todos los umbrales en verde | Cumplido |
| `@melodify/api` (`apps/api/src/**` excl. `src/server.ts`) | `80 %` líneas / `80 %` stmts / `80 %` funcs / `70 %` ramas | `93.74 %` líneas, `93.73 %` stmts, `96.64 %` funcs, `86.45 %` ramas | Cumplido |

## Target Verification Matrix

| Target ID | Source | Expected | Actual | Evidence | Owning Stage | Verdict |
|---|---|---|---|---|---|---|
| `T-COV-APP` | `team.md` §Testing Posture; `jest.config.js`; `u5-app-adapter/code-generation-plan.md` | `>= 80 %` líneas en `app/src/**` y cada paquete bajo `packages/*/src/**` | `92.44 %` líneas globales; `109/109` suites, `1116/1116` pruebas, todos los umbrales en verde (exit `0`) | `npm test` (`construction/build-and-test/test-results.md`) | `build-and-test` | `Met` |
| `T-COV-API` | `team.md` §Testing Posture; `apps/api/vitest.config.mts`; `u3`/`u4` `code-generation-plan.md` | `>= 80 %` líneas, sentencias y funciones; `>= 70 %` ramas en `apps/api/src/**` sin `server.ts` | `93.74 %` líneas, `93.73 %` stmts, `96.64 %` funcs, `86.45 %` ramas (`15/15` archivos, `146/146` pruebas, exit `0`) | `npm --workspace @melodify/api exec -- vitest run --coverage` (`test-results.md`) | `build-and-test` | `Met` |
| `T-TYPECHECK` | `u1`..`u5` `nfr-requirements` (`NFR8.1`) y `unit-test-instructions.md` | `tsc -b` y `tsc -b packages/contracts` sin errores (`strict: true`) | Ambos comandos finalizaron con salida `0` | `npm run typecheck`; `npx tsc -b packages/contracts` (`test-results.md`) | `build-and-test` | `Met` |
| `T-LINT` | `u2`/`u3`/`u4`/`u5` `nfr-design/security-design.md` (`NFR8.1`, `NFR1.3`) | `eslint .` sin errores ni violaciones de frontera (`apps/api`, Zod móvil) | Salida `0`, `0` errores | `npm run lint` (`test-results.md`) | `build-and-test` | `Met` |
| `T-NOLOG-CONSOLE` | `u3`/`u4` `observability-design.md` (`NFR7.5`), `u5` `security-design.md` (`NFR7.1`) | `0` llamadas `console.*` en `apps/api/src/**`, `packages/*/src/**` y `app/src/**` (salvo `app/src/bootstrap/logger.ts`) | `0` ocurrencias encontradas | Búsqueda `Select-String` (`test-results.md`) | `build-and-test` | `Met` |
| `T-TIMEOUT-CLIENT` | `u5-app-adapter/nfr-design/performance-design.md` (`NFR3.1`) | Timeout de cliente HTTP `10_000 ms` con limpieza en `finally` y degradación tipada | Implementado y probado (`10_000 ms`, `AbortController`, `unreachable`) | `app/src/data/http-client.ts`; `app/src/data/__tests__/http-client.test.ts` | `build-and-test` | `Met` |
| `T-TIMEOUT-API` | `u3`/`u4` `nfr-design/performance-design.md` y `reliability-design.md` (`NFR3.1`, `NFR6.1`) | Fastify `10_000 / 5_000 / 5_000 ms`; Prisma tx `2_000 / 5_000 ms`; PG `connect_timeout=5`, `statement_timeout=5000`; sonda `/health` `2_000 ms` | Configurado y verificado en pruebas de `/health` `200`/`503` y concurrencia | `apps/api/src/app.ts`, `plugins/prisma.ts`, `modules/health/routes.ts`, `test/health.test.ts` | `build-and-test` | `Met` |
| `T-CRYPTO-ARGON2` | `u3-api-skeleton/nfr-design/performance-design.md` (`NFR1.1`, `NFR6.2`) | Argon2id (`19_456` KiB, `t=2`, `p=1`), `1` derivación por alta/acceso + hash dummy | Verificado en pruebas unitarias y HTTP de autenticación | `apps/api/src/lib/passwords.ts`, `test/passwords.test.ts`, `test/auth.test.ts` | `build-and-test` | `Met` |
| `T-SESSION-TTL` | `u3`/`u4` `security-design.md` (`NFR2.1`, `NFR2.2`); `u5` `security-design.md` (`NFR2.1`) | Access JWT `15m` (`clockTolerance: 0`), refresh `30 d` con rotación en familia, revocación por reuso, guardia `deletedAt === null`, single-flight `refreshOnce()` | Todas las reglas de caducidad, rotación, borrado y coalescencia en verde | `apps/api/test/auth.test.ts`, `test/tokens.test.ts`, `app/src/data/__tests__/api-client.test.ts`, `packages/app-session/src/__tests__/app-session.test.ts` | `build-and-test` | `Met` |
| `T-RATE-LIMIT` | `u3`/`u4` `nfr-design/security-design.md` (`NFR1.7`, `NFR1.4`) | Límites por IP (`20/min` auth/perfil, `60/min` refresh/like/follow, `30/min` comments/edit, `5/min` delete), `bodyLimit: 64 KiB`, `trustProxy: false` | Configurado y cubierto por `429 rate_limited` y `413 payload_too_large` | `apps/api/test/auth.test.ts`, `test/errors.test.ts`, `apps/api/src/modules/*/routes.ts` | `build-and-test` | `Met` |
| `T-PAGINATION-NON1` | `u3`/`u4`/`u5` `nfr-design/performance-design.md` (`NFR6.1`, `NFR6.3`, `NFR6.4`) | Cursor `default=20`, `max=50`, consultas SQL acotadas sin N+1, deduplicación y conservación ante `422` | Probado con aserción explícita de consultas constantes en `feed` y deduplicación en `ContentGateway` | `apps/api/test/opinions.test.ts`, `test/activity.test.ts`, `app/src/data/__tests__/content-gateway.test.ts` | `build-and-test` | `Met` |
| `T-TEXT-GRAPHEMES` | `u1` `security-design.md`; `u4` `reliability-design.md`; `u5` `security-design.md` (`NFR5.2`) | Opinión `1..2000`, comentario `1..1000`, bio `null \| 1..300`, valoración `0.5..5.0` (`5..50` décimas) | Validado en Postgres (`CHECK`), servicio (`Intl.Segmenter`) y cliente | `apps/api/test/schema-u1.test.ts`, `test/text.test.ts`, `app/src/data/__tests__/validators.test.ts` | `build-and-test` | `Met` |
| `T-CI-BEFORE-MERGE` | `u1`..`u5` `code-generation-plan.md` §Testing Contract | Ejecutar las pruebas seleccionadas en CI antes del merge | Aún pendiente de `ci-pipeline` en el plan actual (`[ ]`) | CI Pipeline, later in this plan, sets up CI to run these tests before merge | `ci-pipeline` | `N/A` |

## 4. Evaluación de preparación y limitaciones conocidas

- **Build-ready / Test-ready / Local-deployment-ready**: **Sí**, todas las puertas automáticas (`typecheck`, `lint`, `tsc -b packages/contracts`, Jest `109/109`, Vitest `15/15` contra `melodify_test`, y cero `console.*`) pasaron sin errores.
- **Trazabilidad cruzada (`sensor-traceability`)**: el 100 % de `FR1.1..FR9.1`, `AC1.1.1..AC7.2.3` y `NFR8` reporta cobertura completa (`covered: true`); `NFR1..NFR7`, `NFR9` y `NFR10` reportan `not_built` únicamente dentro de `u1-schema-base/code-generation/traceability.json` porque U1 es unidad `spec` y difirió los requisitos de ejecución/HTTP a U3, U4 y U5, donde sí quedaron implementados y probados (ver `cross-unit-traceability.md`).
- **Hallazgos informativos abiertos de `u5-app-adapter` (`reviews/review-01.md`)**: la revisión de arquitectura concluyó `READY` con 2 hallazgos mayores pendientes de decisión humana si se desean resolver fuera del alcance estricto de U5 (`RatingInput`/`RatingStars` en `packages/design-system/` aún usan estrellas enteras; restauración automática de `DraftStore.returnRoute` tras `expired`, precarga de `draftStore.readComment` y persistencia de borrador en `mode === "edit"`).
- **Verificación manual fuera de CI**: el recorrido en dos dispositivos físicos con Expo Go en la misma red Wi-Fi local contra `apps/api` y PostgreSQL en el portátil queda como verificación manual de entrega (`team.md` §Walking Skeleton / §Testing Posture).
