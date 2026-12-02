# Diseño de monitoreo — `u4-api-social`

> Implementación concreta del seguimiento, registro estructurado y señales de salud para `u4-api-social` en ejecución local y CI (`observability-design.md`, `observability-requirements.md`, `performance-design.md`, `security-design.md`, `scalability-design.md`, `reliability-design.md`, `logical-components.md`, `components.md`, `functional-spec.md`, `contract-summary.md`).

## Metrics & KPIs

| Metric | Source | Threshold | Why it matters |
|---|---|---|---|
| Disponibilidad de base de datos (`/api/v1/health`) | `GET /api/v1/health` (`SELECT 1` con timeout `healthTimeoutMs = 2_000 ms`) | HTTP `200` (`status: "ok", database: "up"`); `503` si falla o excede `2_000 ms` | Verifica antes de operar que `melodify-postgres` responde en los dos dispositivos en red local. |
| Tasa de respuestas `5xx` inesperadas en rutas sociales | Logs JSON de Fastify/Pino en `stdout` (`res.statusCode >= 500`) | `0` errores `500` en pruebas e interacciones válidas | Detecta excepciones Prisma no mapeadas (`P2002`, `P2025`, `P2000`) o fallos de transacción. |
| Duración por petición en rutas U4 (`/comments`, `/followers`, `/activity`) | Pino request logger (`responseTime`) frente a `requestTimeout: 10_000 ms` | `< 10_000 ms` (`requestTimeout`) | Asegura respuesta antes de que el cliente móvil dispare su timeout de `10 s` (`C4`). |
| Activaciones de límite de peticiones (`429 rate_limited`) | `@fastify/rate-limit` por ruta en mutaciones sociales | Registrado en eventos `warn`/`info` con código `429` | Identifica ráfagas o bucles de reintento desde un dispositivo sin bloquear lecturas. |
| Cobertura de pruebas en `apps/api/src/**` (sin `server.ts`) | `vitest run --coverage` (v8) | `>= 80 %` líneas, sentencias y funciones; `>= 70 %` ramas | Puerta obligatoria de calidad definida en `team.md` §Testing Posture. |

## Alerts

| Alert | Condition | Severity | Routes to |
|---|---|---|---|
| Base de datos caída o bloqueada | `GET /api/v1/health` devuelve `503 database_unavailable` o `docker compose ps` no saludable | High (local) | Consola de desarrollador / aviso en pantalla de la app móvil («Reintentar») |
| Fuga de código técnico o error interno no controlado | Cualquier respuesta HTTP `500 internal_error` en rutas `/users/*`, `/opinions/*` o `/me` | Critical | Logs de Fastify/Pino en `stdout` durante pruebas/ejecución local |
| Suite CI o cobertura por debajo de umbral | Fallo en `typecheck`, `lint`, `npm test` o `vitest run --coverage` (< 80/80/80/70) | High | Bloqueo automático de PR en GitHub Actions (`.github/workflows/ci.yml`) |

## SLIs / SLOs

| SLI | SLO target | Measurement window |
|---|---|---|
| Corrección de sobre de error en español en fallos esperados (`401`, `403`, `404`, `409`, `422`, `429`) | `100 %` de fallos controlados emitidos como `ErrorEnvelope` en español con `field` cuando aplica (sin SLA numérico de latencia/disponibilidad remota por `A5`) | Cada ejecución de la suite de integración Vitest contra `melodify_test` |
| Salud de PostgreSQL en recorrido local | `health` refleja `"up"`/`"down"` en `<= 2_000 ms` | Arranque local y verificación manual en red LAN |

## Logs & Tracing

- **Logs estructurados (Pino `stdout`)**: configurados en `apps/api/src/lib/logger.ts` con nivel `silent` en `test`, `info` en `production`, `debug` en `development` (o `env.LOG_LEVEL`), redactando con `[redactado]` cabeceras sensibles (`authorization`, `cookie`, `set-cookie`), credenciales (`password`, `passwordHash`, `refreshToken`, `accessToken`) y campos sociales añadidos en U4 (`*.idempotencyKey`, `req.body.text`, `req.body.bio`, `req.body.avatarUrl`, `req.body.displayName`, `req.body.idempotencyKey`). Prohibido `console.*` en `apps/api/src/**`.
- **Trazabilidad de petición**: Fastify asigna `reqId` automático a cada petición en el proceso local; no se introduce agente externo de tracing distribuido (X-Ray/Datadog/Grafana) por tratarse de un monolito local sin infraestructura cloud (`team.md` §Deployment).
- **Tableros**: no se mantienen dashboards remotos; la observación operativa usa la salida JSON de Pino (`npm --workspace @melodify/api run dev`), OpenAPI (`/api/v1/docs` fuera de `production`) y el reporte de cobertura de Vitest.
