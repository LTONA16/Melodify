# Decisiones de stack tecnológico — `u4-api-social`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/functional-spec.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/rules.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md` (`NFR8`, `NFR9`, `Constraints`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md` (`C1`, `C2`, `C3`, `C4`).
- `aidlc/spaces/default/codekb/Melodify/technology-stack.md`.

## Selección tecnológica y justificación

| ID | Área | Decisión | Justificación frente a NFRs y alcance |
|---|---|---|---|
| **NFR8.1** | Lenguaje, framework y validación HTTP | TypeScript 5.9 (`strict: true`), Node.js 20+, Fastify 5.12.8 y Zod 4.6.7 con `fastify-type-provider-zod` 7.0.0. | Mantiene un único monolito modular tipado (`Q4-A`), valida entradas estrictas antes de dominio (`NFR1.3`) y genera OpenAPI sin deriva (`NFR7.3`). |
| **NFR8.2** | Contratos y esquema sin modificaciones en U4 | No alterar `apps/api/prisma/schema.prisma` (`U1`) ni `packages/contracts/` (`U2`) en `u4-api-social`; los nuevos esquemas estrictos de entrada (`PATCH /users/me`, `PATCH /opinions/:id`) viven localmente en `apps/api` y reutilizan las primitivas de `@melodify/contracts/schemas`. | Respeta `Q1-A` y la regla de migración/reversión explícita sobre PostgreSQL, además de preservar intactas las suites existentes (`users.test.ts`, `contracts.test.ts`). |
| **NFR8.3** | Pruebas, cobertura y herramientas | Cadencia `test-after`, Vitest 5.1.2 contra PostgreSQL local (`TEST_DATABASE_URL`) con cobertura v8 manteniendo sin rebajas el umbral de equipo: **80 % líneas, sentencias y funciones y 70 % ramas sobre `apps/api/src/**` (sin `server.ts`)**, además de `tsc -b` y ESLint 9 / Prettier. | Garantiza calidad verificable sobre base real (`NFR4.1` concurrencia/unicidad) cumpliendo `team.md` §Testing Posture y los gates de CI. |
| **NFR9.1** | Entorno de ejecución y API local | Servicio local bajo `/api/v1` conectado a Docker `postgres:16-alpine` (`apps/api/docker-compose.yml`); sin entornos remotos, staging ni túneles; Swagger UI desactivado en `production`; `console.*` prohibido en `apps/api/src/**`. | Cumple la regla permanente de ausencia de entornos remotos, mantiene la verificación entre dos dispositivos en red local y preserva compatibilidad con Expo Go (`U5`). |
