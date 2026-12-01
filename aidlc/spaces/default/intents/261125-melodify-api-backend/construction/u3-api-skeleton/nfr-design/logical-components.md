# Componentes lógicos — u3-api-skeleton

> Proveniencia: `components.md` (`AccountComponent`, `OpinionComponent`, `HttpApiComponent`), `functional-spec.md` (W1–W8 y §Fronteras), `contract-summary.md` (C1, C2, C3 y C4), `tech-stack-decisions.md` (NFR8.1–NFR8.4, NFR9.1–NFR9.4) y los documentos de diseño NFR (`performance-design.md`, `security-design.md`, `scalability-design.md`, `reliability-design.md`, `observability-design.md`). Este documento describe los módulos lógicos dentro de `apps/api/src/` y dónde se aplican los patrones NFR, sirviendo de puente directo hacia Infrastructure Design y Code Generation.

## Inventario de componentes lógicos de U3

U3 se materializa dentro del único proceso Fastify (`apps/api`) y reutiliza C1 (`apps/api/prisma/schema.prisma`, U1) y C2 (`@melodify/contracts`, U2) sin modificar ni migrar ninguno de los dos:

| Componente lógico | Ubicación en `apps/api/src/` | Responsabilidad | Patrones NFR aplicados |
|---|---|---|---|
| `ConfigModule` | `config/env.ts` | Carga y valida variables de entorno (`DATABASE_URL`, `JWT_ACCESS_SECRET`, `LOG_LEVEL`, TTLs, `CORS_ORIGINS`, `NODE_ENV`, `HOST`, `PORT`). | Fail-fast en arranque sin imprimir secretos (NFR1.3, NFR3.6, NFR7.1). |
| `LoggerAndErrors` | `lib/logger.ts`, `lib/errors.ts`, `plugins/errors.ts` | Configuración Pino con redacción; clase `ApiError` con `field` y traducción única a `ErrorEnvelope` en español. | Redacción de credenciales (NFR7.2), sobre único en español con `field` (NFR1.5, NFR7.3), `413` y `5xx` seguros (NFR1.7). |
| `CryptoAndTextUtils` | `lib/passwords.ts`, `lib/tokens.ts`, `lib/handle.ts`, `lib/cursor.ts`, `lib/text.ts` | Argon2id, SHA-256 + generación aleatoria, normalización de `handle`, codificación/decodificación de cursor (C3) y conteo de grafemas visibles. | 1 pasada Argon2id (NFR6.2), reloj exacto (NFR5.3), cursor opaco estricto (NFR5.4), grafemas `Intl.Segmenter` (NFR5.5). |
| `PrismaPlugin` | `plugins/prisma.ts` | Instancia única de `PrismaClient` decorada en `app.prisma` y desconexión en `onClose`. | Singleton por proceso (NFR6.7), `connect_timeout` y timeouts de tx (NFR3.1). |
| `AuthPluginAndModule` | `plugins/auth.ts`, `modules/auth/{service,routes}.ts` | Registro con consentimiento atómico (`W1`), acceso con igualación de tiempos (`W2`), rotación por familia (`W3`), cierre idempotente (`W4`), `app.authenticate` y `getUserView` (C3). | Rate limit 20/60 rpm (NFR1.7), JWT mínimo sin margen de gracia (NFR2.2, NFR2.4), rotación atómica (NFR3.4), `deletedAt` bloqueado (NFR10.3). |
| `OpinionsAndFeedModule` | `modules/opinions/{service,routes}.ts`, `modules/works/routes.ts`, `modules/feed/routes.ts` | Publicación atómica de obra+opinión (`W5`), lectura por ID y por obra (`W6`), feed global paginado (`W7`), `getOpinionView` (C3). | `tx.work.createMany(skipDuplicates)` + `P2002` (NFR3.2, NFR4.1, NFR4.2), consulta sin N+1 y ceros para U4 (NFR6.3, NFR6.4), keyset `take: limit+1` sobre índices U1 (NFR6.5, NFR6.6). |
| `HealthModule` | `modules/health/routes.ts` | Sonda `GET /api/v1/health` sobre PostgreSQL (`W8`). | Timeout de 2 s y `503 ErrorEnvelope` (`database_unavailable`) (NFR3.1, NFR3.5, NFR7.4). |
| `HttpComposition` | `app.ts`, `server.ts`, `plugins/openapi.ts` | Composición pura `buildApp` (helmet, CORS, `bodyLimit: 64 KiB`, `trustProxy: false`, `requestTimeout: 10_000`, Swagger fuera de producción) y ciclo de vida `server.ts`. | Defensa en el borde (NFR1.7), presupuesto 10 s (NFR6.1), Swagger bloqueado en `production` (NFR9.2). |

```mermaid
flowchart TB
    server["server.ts (arranque fail-fast + SIGINT/SIGTERM)"] --> app["app.ts (buildApp: helmet, cors, rate-limit, Zod, timeouts)"]
    app --> auth["AuthModule + AuthPlugin (W1-W4, getUserView C3)"]
    app --> opinions["OpinionsAndFeedModule (W5-W7, getOpinionView C3)"]
    app --> health["HealthModule (W8, sonda 2 s)"]
    app --> errors["LoggerAndErrors (Pino redact + ErrorEnvelope)"]
    auth --> utils["CryptoAndTextUtils (Argon2id, SHA-256, handle, cursor C3, grafemas)"]
    opinions --> utils
    auth --> prisma["PrismaPlugin (singleton app.prisma)"]
    opinions --> prisma
    health --> prisma
    prisma --> pg[("PostgreSQL 16 local (esquema U1)")]
```

Text fallback: `server.ts` valida el entorno y arranca `app.ts` (`buildApp`), que registra `LoggerAndErrors`, `PrismaPlugin`, `AuthPluginAndModule`, `OpinionsAndFeedModule` y `HealthModule`; tanto autenticación como opiniones reutilizan `CryptoAndTextUtils` (incluidos cursor C3 y conteo de grafemas) y comparten la instancia única de `PrismaPlugin` frente a PostgreSQL 16 local con el esquema de U1.

## Fronteras, dominios de fallo y radio de impacto

| Frontera | Dominio de fallo | Radio de impacto si falla | Contención diseñada |
|---|---|---|---|
| **Cliente móvil ↔ `HttpComposition`** (C4) | Red LAN caída o payload inválido | Petición individual o incapacidad temporal de sincronizar | Presupuesto de 10 s; validación Zod estricta; `413` y `422` en español; respaldo local en U5. |
| **`AuthModule` ↔ `OpinionsAndFeedModule`** (C3) | Cambio en `getUserView` o `encodeCursor`/`decodeCursor` | Afecta a `opinions`, `feed` y futuramente a `U4` | Contrato interno C3 estable y tipado con tipos de `@melodify/contracts` (C2); `author` siempre proyectado sin secretos. |
| **U3 ↔ `packages/contracts`** (C2) | Cambio de esquema o código de error | Recompila U3, U4 y U5 | Evolución solo aditiva en `/api/v1` (NFR9.4); `database_unavailable` usa el tipo abierto `string & {}` sin romper C2. |
| **Servicio ↔ PostgreSQL 16** (C1) | Contenedor detenido o consulta lenta | Todas las rutas de datos y `/health` | Fail-fast en conexión (5 s) y sonda (2 s); transacciones acotadas (5 s); `503` veraz en `/health` y `5xx` sin datos falsos en rutas. |
| **Módulos U3 ↔ futuros módulos U4** | Coexistencia de `users`/`me` ya presentes y nuevas rutas sociales | Cero impacto en U3 si U4 respeta C1 y C3 | U3 no toca tablas `likes`, `comments` ni `follows` y devuelve contadores en `0` (`NFR6.4`). |

## Recursos compartidos y estado en proceso

- **Único `PrismaClient` (`app.prisma`)**: compartido por `auth`, `opinions`, `users`, `me` y `health`, cerrado en `onClose` (NFR6.7).
- **Almacén en memoria de `@fastify/rate-limit`**: por ruta pública (`auth/*`), sin persistir IPs (NFR10.2).
- **`dummyPasswordHash`**: promesa cacheada una sola vez por proceso en `modules/auth/service.ts` para igualar tiempos de `login` sin recalcular Argon2id (NFR6.2).
- **Sin recursos compartidos externos adicionales**: sin Redis, sin colas, sin almacenamiento de archivos y sin llamadas a Spotify (NFR1.8, NFR6.7, NFR9.3).

## Puente hacia Infrastructure Design y Code Generation

- **Para Infrastructure Design**: la topología lógica de U3 confirma un solo proceso Node/Fastify (`HOST=0.0.0.0`, `PORT=3000`, `NODE_ENV`, `LOG_LEVEL`, `DATABASE_URL` con `connect_timeout`, `JWT_ACCESS_SECRET`) conectado a un único contenedor `postgres:16-alpine` local mediante Docker Compose, sin caché externa ni proxy inverso.
- **Para Code Generation**: identifica con precisión los módulos nuevos (`modules/opinions/`, `modules/works/`, `modules/feed/`, `lib/cursor.ts`, `lib/text.ts`) y los módulos existentes a actualizar por brechas NFR (`config/env.ts`, `lib/logger.ts`, `lib/errors.ts`, `plugins/errors.ts`, `plugins/auth.ts`, `modules/auth/service.ts`, `modules/health/routes.ts`, `app.ts`).
