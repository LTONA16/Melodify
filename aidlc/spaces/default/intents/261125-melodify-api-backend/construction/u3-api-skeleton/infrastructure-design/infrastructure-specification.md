# Especificación de infraestructura — u3-api-skeleton

> Proveniencia: `performance-design.md`, `security-design.md`, `scalability-design.md`, `reliability-design.md`, `observability-design.md` y `logical-components.md` de `nfr-design/`; `functional-spec.md` (`W1`–`W8` y §Fronteras); `components.md` (`HttpApiComponent`, `AccountComponent`, `OpinionComponent`, `MobileClientComponent`); `contract-summary.md` (`C1`, `C2`, `C3`, `C4`); y las reglas del equipo (`team.md` §Deployment, §Way of Working; `project.md` §Mandated y §Forbidden). Por regla permanente del equipo, **no existen entornos remotos** (ni AWS, ni staging, ni túneles): toda la infraestructura de U3 corre en el portátil del desarrollador con Docker Compose y un proceso Node.js/Fastify en red local.

## Despliegue (Deployment)

| Facet | Choice | Rationale |
|---|---|---|
| Modelo de cómputo | Proceso único Node.js 22 (`apps/api/src/server.ts`) con Fastify 5 (`HttpComposition`, `AuthPluginAndModule`, `OpinionsAndFeedModule`, `HealthModule`) ejecutado localmente en el portátil. | Cumple `NFR9.1` y `NFR9.3`: un único monolito modular sin microservicios, colas ni instancias múltiples en la nube (`scalability-design.md`). |
| Topología de red | HTTP sobre LAN local: Fastify escucha en `HOST=0.0.0.0`, `PORT=3000` (`trustProxy: false`); los dispositivos móviles en Expo Go consumen `http://<IP-LAN-portátil>:3000/api/v1`. PostgreSQL enlaza solo al puerto local `55432:5432` del portátil. | Permite el recorrido del esqueleto entre dos dispositivos en la misma red local (`team.md` §Walking Skeleton) sin exponer PostgreSQL a la LAN ni falsificar IPs de `@fastify/rate-limit` (`NFR1.7`, `security-design.md`). |
| Estrategia de almacenamiento | Volumen Docker persistente `melodify-pgdata` montado en `/var/lib/postgresql/data` dentro del contenedor `postgres:16-alpine` (`apps/api/docker-compose.yml`); sin almacenamiento de ficheros ni caché Redis en U3. | Los avatares son referencias de texto (`A3`, `NFR10.2`) y la caché externa está descartada (`NFR6.7`); los datos de desarrollo sobreviven reinicios del contenedor y la base de pruebas `melodify_test` se aísla en la misma instancia (`docker/init-test-db.sql`). |
| Entornos | Tres modos locales únicamente: **Desarrollo local** (portátil + `postgres:16-alpine` + Expo Go), **Pruebas locales** (`NODE_ENV=test`, `TEST_DATABASE_URL` contra `melodify_test` en puerto `55432`) y **CI efímero** (GitHub Actions Ubuntu + servicio `postgres:16-alpine`). **Cero entornos remotos** (sin staging, sin producción en nube, sin túneles). | Regla permanente afirmada en `team.md` §Deployment y `project.md` §Forbidden (`NFR9.3`); el comportamiento «producción» (`NODE_ENV=production`, Swagger UI deshabilitado por `NFR9.2`) se valida localmente mediante configuración de proceso. |
| Enfoque de IaC | Declarativo local con Docker Compose (`apps/api/docker-compose.yml`) + scripts SQL/Prisma (`apps/api/prisma/migrations/` y `docker/init-test-db.sql`) + flujo GitHub Actions (`.github/workflows/ci.yml`). Sin CDK, Terraform ni CloudFormation. | `infrastructure-guide.md` reserva Docker Compose para desarrollo local y apps simples; no hay recursos AWS que aprovisionar ni cuentas en la nube que gestionar. |
| Dimensionamiento de recursos | Un único contenedor `postgres:16-alpine` en el portátil y un proceso Node.js 22 con Argon2id (`memoryCost: 19_456` KiB, `t=2`, `p=1`, `NFR6.2`) acotado por rate-limit de 20 req/min por IP (`NFR1.7`), `bodyLimit: 64 KiB` y `requestTimeout: 10_000` ms (`NFR6.1`). | A5 y NFR6 excluyen objetivos numéricos de capacidad y pruebas de carga; el dimensionamiento acota memoria y tiempo para dos dispositivos en red local (`performance-design.md`). |

```mermaid
flowchart LR
    devA["Teléfono A (Expo Go)"] -->|HTTP LAN :3000 /api/v1| api["Proceso Node 22 / Fastify 5 (0.0.0.0:3000)"]
    devB["Teléfono B (Expo Go)"] -->|HTTP LAN :3000 /api/v1| api
    api -->|PrismaClient único, connect_timeout=5s| pg[("Docker melodify-postgres (postgres:16-alpine) 127.0.0.1:55432")]
    pg --> vol[("Volumen melodify-pgdata")]
    vitest["Vitest (@melodify/api) en portátil o CI"] -->|TEST_DATABASE_URL| pgtest[("BD melodify_test en Postgres 16")]
```

Text fallback: los teléfonos A y B en Expo Go llaman por HTTP en la red local al proceso Node 22 / Fastify 5 escuchando en `0.0.0.0:3000`; Fastify conecta mediante un único `PrismaClient` con `connect_timeout=5` al contenedor Docker `melodify-postgres` (`postgres:16-alpine`) en `localhost:55432` respaldado por el volumen `melodify-pgdata`; las pruebas Vitest usan `TEST_DATABASE_URL` contra la base aislada `melodify_test` en la misma instancia local o en el servicio PostgreSQL del CI.

## Servicios de infraestructura (Infrastructure Services)

| Service | Role | Configuration | Notes |
|---|---|---|---|
| `melodify-postgres` (`postgres:16-alpine`) | database | Puerto `55432:5432` en `localhost`; bases `melodify` (dev) y `melodify_test` (test, vía `init-test-db.sql`); volumen `melodify-pgdata`; healthcheck `pg_isready -U melodify -d melodify` cada 5 s (`timeout: 5s`, `retries: 10`); `connect_timeout=5` en `DATABASE_URL`. | Propietario de esquema: U1 (`C1`). U3 no añade migraciones ni índices (`NFR6.6`, `NFR8.2`). Se usa puerto `55432` para evitar colisión con Postgres locales en `5432`/`5433`. |
| Proceso HTTP `@melodify/api` (Node 22 + Fastify 5) | compute / api-runtime | `HOST=0.0.0.0`, `PORT=3000`, `NODE_ENV`, `LOG_LEVEL`, `JWT_ACCESS_SECRET` (>=32 chars), `ACCESS_TOKEN_TTL=15m`, `REFRESH_TOKEN_TTL_DAYS=30`, `CORS_ORIGINS=""`, `SEED_DEMO=false`; `trustProxy: false`; `bodyLimit: 65536`; `requestTimeout: 10000`; `connectionTimeout: 5000`; `keepAliveTimeout: 5000`. | Arranca fail-fast en `loadEnv()` (`NFR1.3`, `NFR3.6`); apaga limpio en `SIGINT`/`SIGTERM` vía `app.close()` y `prisma.$disconnect()`. Swagger UI solo cuando `NODE_ENV !== "production"` (`NFR9.2`). |
| Almacén en memoria de `@fastify/rate-limit` | rate-limiter | `global: false`; 20 req/min por IP en `POST /auth/register` y `POST /auth/login`; 60 req/min por IP en `POST /auth/refresh` y `POST /auth/logout`. | Vive en la memoria del proceso Fastify: cero dependencias externas y cero persistencia de direcciones IP (`NFR1.7`, `NFR10.2`). |
| Caché externa / Redis | cache | **No aplica (descartada)** | Explícitamente excluida por `NFR6.7` y `scalability-design.md`; la única caché es `Work` en PostgreSQL y `dummyPasswordHash` en memoria de proceso. |
| Colas / mensajería / CDN / DNS / Load Balancer | queue / cdn / dns / load-balancer | **No aplica (descartados)** | Comunicación síncrona REST/JSON en LAN (`C4`); sin CDN, balanceador ni publicación externa (`NFR9.3`). |

## Infraestructura compartida (Shared Infrastructure)

U3 convive con U1 (dueño del esquema), U2 (paquete compartido), U4 (rutas sociales futuras en el mismo servicio) y U5 (consumidor móvil en LAN):

| Shared Resource | Owner Unit | Consumer Units | Access Boundary |
|---|---|---|---|
| Contenedor PostgreSQL 16 y esquema Prisma (`apps/api/prisma/schema.prisma`, `docker-compose.yml`) | U1 `u1-schema-base` | U3 `u3-api-skeleton`, U4 `u4-api-social` | Acceso exclusivo a través de `app.prisma` (`PrismaPlugin`). U3 lee/escribe solo `users`, `refresh_tokens`, `consent_records`, `works` y `opinions` (`NFR6.4`), sin migraciones propias (`C1`, `NFR8.2`). |
| Proceso Fastify `/api/v1` y puerto `0.0.0.0:3000` (`apps/api/src/app.ts`) | U3 `u3-api-skeleton` | U4 `u4-api-social` (módulos en proceso), U5 `u5-app-adapter` (HTTP LAN) | U3 posee composición raíz (`buildApp`, errores, auth, salud) y rutas de cuentas, opiniones y feed; U4 registra sus rutas en el mismo servidor consumiendo `C3` (`getUserView`, `getOpinionView`, cursor); U5 solo accede vía `C4` REST/JSON. |
| Paquete `@melodify/contracts` (`packages/contracts/`) | U2 `u2-contracts` | U3, U4, U5 | Dependencia workspace en tiempo de compilación y validación Zod (`./schemas` solo en servidor; tipos en raíz para móvil, `C2`). |
| Variables de entorno de runtime (`apps/api/.env` y `.env.example`) | U3 `u3-api-skeleton` | Proceso `@melodify/api` (U3 + U4) | `.env` nunca se commitea (`project.md` §Forbidden); `.env.example` documenta claves sin secretos reales, añadiendo `LOG_LEVEL` y `connect_timeout=5` en `DATABASE_URL` (`observability-design.md`, `reliability-design.md`). |

## Análisis de coste y Well-Architected (local)

- **Coste de ejecución**: **$0 USD/mes** en infraestructura remota (Docker Desktop local + Node.js en portátil + GitHub Actions en repositorio del equipo).
- **Seguridad y privacidad**: cero secretos de Spotify en `.env`, código o logs (`NFR1.8`), `JWT_ACCESS_SECRET` obligatorio fuera de git (`NFR1.3`), Swagger bloqueado en `production` (`NFR9.2`), puerto de base ligado a `localhost:55432` y CORS cerrado por defecto (`NFR1.7`).
- **Fiabilidad local**: sonda Docker `pg_isready` + sonda HTTP `/api/v1/health` acotada a 2 s (`NFR7.4`) + timeouts en Fastify y Prisma (`NFR3.1`, `NFR6.1`).
