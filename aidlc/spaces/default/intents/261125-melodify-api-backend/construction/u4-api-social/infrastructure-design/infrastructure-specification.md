# Especificación de infraestructura — `u4-api-social`

> Diseño tabular de infraestructura para `u4-api-social` siguiendo `team.md` §Deployment (ejecución exclusivamente local en portátil + red local, sin nube, staging ni túneles) y consumiendo `performance-design.md`, `security-design.md`, `scalability-design.md`, `reliability-design.md`, `observability-design.md`, `logical-components.md`, `components.md`, `functional-spec.md` y `contract-summary.md`.

## Deployment

| Facet | Choice | Rationale |
|---|---|---|
| Modelo de cómputo | Monolito modular en un único proceso Node.js 20+ (Fastify 5.12.8) ejecutado localmente en el portátil. | Cumple `Q4-A` (`unit-of-work.md`) y `team.md`: U3 y U4 comparten el mismo proceso sin infraestructura cloud ni contenedores adicionales para la API. |
| Topología de red | Enlace LAN local (`HOST=0.0.0.0`, `PORT=3000`); tráfico HTTP síncrono `/api/v1` entre dos dispositivos Expo Go y el portátil; `CORS_ORIGINS` vacío por defecto (`false` para apps nativas) y `trustProxy: false`. | Satisface la regla permanente de ausencia de entornos remotos/túneles y permite la verificación real entre dos teléfonos en la misma red Wi-Fi. |
| Almacenamiento de datos | Contenedor Docker local `postgres:16-alpine` (`melodify-postgres` en `apps/api/docker-compose.yml`), puerto mapeado `55432:5432`, volumen persistente `melodify-pgdata` y base de pruebas `melodify_test` inicializada por `docker/init-test-db.sql`. No hay almacenamiento de archivos binarios para avatares (`avatarUrl` es texto URL). | Mantiene el estado social (`likes`, `comments`, `follows`, perfiles) compartido entre ambos dispositivos y evita almacenamiento S3/local de archivos (`A3`). |
| Entornos | Exclusivamente `development` (portátil + LAN) y `test` (`TEST_DATABASE_URL` sobre `melodify_test`); `production` solo se contempla a efectos de configuración segura (`NODE_ENV=production` desactiva Swagger UI). No existen staging, preview ni entornos remotos. | Cumple `team.md` §Deployment y §Mandated (`NEVER` entornos remotos; `NEVER` Swagger UI en `production`). |
| Enfoque IaC y configuración | Manifiesto declarativo `apps/api/docker-compose.yml` para PostgreSQL local + validación estricta de arranque `parseEnv()` (`apps/api/src/config/env.ts`) + variables documentadas en `apps/api/.env.example`. Sin Terraform/CDK/CloudFormation ni cambios de esquema en U4. | Evita sobre-ingeniería cloud y preserva la regla de que `.env` nunca se versiona. |
| Dimensionamiento y límites | Un proceso API (`bodyLimit: 64 KiB`, `requestTimeout: 10_000 ms`, `connectionTimeout: 5_000 ms`, `keepAliveTimeout: 5_000 ms`); PostgreSQL local con `connect_timeout=5` en `DATABASE_URL` y transacciones Prisma `{ maxWait: 2_000, timeout: 5_000 }`, más `SET LOCAL statement_timeout = 5000` en transacciones críticas (`DELETE /users/me`). | Evita peticiones colgadas respecto al timeout de `10 s` del cliente móvil (`C4`) y previene contención en escritura social concurrente (`NFR3.1`). |

## Infrastructure Services

| Service | Role | Configuration | Notes |
|---|---|---|---|
| PostgreSQL (`melodify-postgres`) | database | Imagen `postgres:16-alpine`, puerto `55432:5432`, healthcheck `pg_isready -U melodify -d melodify` cada `5 s`, volumen `melodify-pgdata`, base de pruebas `melodify_test`. | Único almacén compartido por U3 y U4 (`C1`); esquema inmutable en U4 (`NFR8.2`). |
| Fastify HTTP Server (`apps/api`) | load-balancer | Proceso único escuchando `0.0.0.0:3000`; `@fastify/helmet`, `@fastify/cors`, `@fastify/rate-limit` por ruta (`60/min` follow/like, `30/min` comments/edit, `20/min` profile, `5/min` delete), `@fastify/jwt` (`clockTolerance: 0`). | Actúa como puerta única `/api/v1` y aplica redacción Pino + `ErrorEnvelope` en español. |
| Swagger / OpenAPI (`/api/v1/docs`) | — | `@fastify/swagger` + `@fastify/swagger-ui` habilitados únicamente cuando `docs !== false` y `NODE_ENV !== "production"`. | Deshabilitado automáticamente en `production` según regla afirmada en `project.md`. |
| Almacenamiento de archivos / caché distribuida | — | No aplica (ningún Redis, ElastiCache ni S3 provisionado). | Los contadores y la actividad se derivan directamente de PostgreSQL para eliminar deriva (`NFR6.6`). |

## Shared Infrastructure

| Shared Resource | Owner Unit | Consumer Units | Access Boundary |
|---|---|---|---|
| Instancia PostgreSQL `melodify-postgres` (`melodify` / `melodify_test`) | `u1-schema-base` (`apps/api/docker-compose.yml` y `prisma/schema.prisma`) | `u3-api-skeleton`, `u4-api-social` | Lectura y escritura únicamente mediante `app.prisma` dentro de `apps/api`; prohibido alterar tablas o migraciones desde U4 (`C1`, `NFR8.2`). |
| Proceso Fastify `/api/v1` y `buildApp` (`apps/api/src/app.ts`) | `u3-api-skeleton` (estructura base) y `u4-api-social` (rutas sociales) | `u5-app-adapter` (Expo Go en LAN) | Todas las rutas de U4 heredan `preHandler: app.authenticate` (con verificación `deletedAt === null`), `registerErrorHandling` y `loggerOptions` (`REDACTED_PATHS`). |
| Paquete de contratos `@melodify/contracts` | `u2-contracts` (`packages/contracts`) | `u3-api-skeleton`, `u4-api-social`, `u5-app-adapter` | Solo lectura/importación en U4 (`NFR8.2`); los esquemas de entrada exclusivos de U4 (`PATCH /users/me`, `PATCH /opinions/:id`) viven en `apps/api`. |
