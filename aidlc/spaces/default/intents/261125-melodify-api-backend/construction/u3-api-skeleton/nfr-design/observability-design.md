# Diseño de observabilidad — u3-api-skeleton

> Proveniencia: `observability-requirements.md` (NFR7.1–NFR7.5 y §Brechas), `security-requirements.md` (NFR1.3, NFR1.5), `reliability-requirements.md` (NFR3.1, NFR3.5, NFR3.6), `tech-stack-decisions.md` (NFR8.1, NFR9.1, NFR9.3), `functional-spec.md` (W1–W8) y `contract-summary.md` (C2 y C4). U3 corre como un solo proceso Fastify en el portátil y sin entornos remotos: la observabilidad se reduce a un registro estructurado JSON seguro y a una sonda de salud veraz, sin métricas, trazas distribuidas ni dashboards.

## Arquitectura de registro estructurado (NFR7.1, NFR7.2, NFR7.5)

El servicio usa exclusivamente el registrador integrado de Fastify (Pino), configurado en `apps/api/src/lib/logger.ts`:

- **Correlación por petición**: Fastify genera `reqId` por cada petición entrante (`req-1`, `req-2`, … o cabecera `request-id` si se configura) y lo incluye automáticamente junto con `req.method`, `req.url`, `res.statusCode` y `responseTime` en el registro de respuesta.
- **Nivel configurable por entorno (`NFR7.1`, cierre de brecha #3)**:
  - `LOG_LEVEL` se incorpora a `envSchema` en `apps/api/src/config/env.ts` como `z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).optional()` y se documenta en `apps/api/.env.example`.
  - `loggerOptions(env)` resuelve `env.LOG_LEVEL ?? (env.NODE_ENV === "test" ? "silent" : env.NODE_ENV === "production" ? "info" : "debug")`. De este modo `LOG_LEVEL` tiene prioridad explícita sin romper los valores por defecto cuando se omite.
- **Redacción obligatoria de secretos (NFR7.2)**:
  - `redact.paths` mantiene `req.headers.authorization`, `req.headers.cookie`, `res.headers['set-cookie']`, `*.password`, `*.passwordHash`, `*.refreshToken`, y añade `"*.accessToken"` y `"req.body.password"` / `"req.body.refreshToken"` para cubrir objetos anidados de error o depuración.
  - `censor: "[redactado]"` sustituye el valor antes de serializar. No se registran cuerpos completos de petición ni datos personales en los logs de negocio (`request.log.info` / `error`).
- **Prohibición de `console.*` (NFR7.5)**: todo código bajo `apps/api/src/**` usa `request.log` o `app.log`; nunca `console.log`, `console.warn` ni `console.error`.

```mermaid
flowchart LR
    req["Petición HTTP"] --> fastify["Fastify + Pino (reqId automático)"]
    fastify --> redact["Filtro redact ([redactado])"]
    redact --> stdout["Salida JSON estructurada (stdout)"]
    err["Excepción o 5xx"] --> handler["registerErrorHandling"]
    handler -->|request.log.error con err| redact
    handler -->|ErrorEnvelope en español sin traza| client["Cliente móvil"]
```

Text fallback: toda petición entra a Fastify con `reqId` automático; las entradas de registro pasan por el filtro de redacción de Pino antes de salir como JSON a stdout; ante un error 5xx, `registerErrorHandling` registra el detalle técnico en Pino y devuelve al cliente únicamente el `ErrorEnvelope` en español sin traza ni nombres internos.

## Manejo centralizado de errores y frontera de diagnóstico (NFR7.3, NFR1.5)

`apps/api/src/plugins/errors.ts` actúa como única frontera de traducción de errores hacia HTTP:

| Situación | Qué se registra en servidor (`Pino`) | Qué recibe el cliente (`ErrorEnvelope`) |
|---|---|---|
| `ApiError` (4xx controlado: `401`, `404`, `409`, `422`) | Log estándar de petición Fastify (`res.statusCode`) | `{ error: { code, message, field? } }` en español |
| `ZodError` / validación Fastify (`422`) | Log estándar de petición | `{ error: { code: "validation_failed", message, field, details } }` en español |
| JSON malformado (`400`) o cuerpo > 64 KiB (`413`) | Log estándar de petición | `400 validation_failed` o `413 payload_too_large` en español |
| `429` límite de peticiones | Log estándar de petición | `{ error: { code: "rate_limited", message } }` en español |
| Error no controlado / fallo de PostgreSQL (`5xx`) | `request.log.error({ err: error }, "error no controlado")` con traza completa en servidor | `{ error: { code: "internal_error", message } }` en español, sin traza, sin nombres de tabla ni inglés |
| Fallo o timeout en `/api/v1/health` (`503`) | `request.log.error({ err: error }, "la base de datos no responde")` | `{ error: { code: "database_unavailable", message } }` en español (`apiErrorBodySchema`) |

**Cierre de brecha #1 (`field` canónico)**: `ApiError` acepta `field?: string` (además de `details?: ApiErrorDetail[]`) y `toErrorResponse` puebla `error.field` en errores de campo (`handle_taken`, cursor inválido, validación Zod/Fastify), conservando `details[]` como alias aditivo transitorio conforme a C2 (`packages/contracts/src/errors.ts`).

## Sonda de salud `/api/v1/health` (NFR7.4, cierre de brecha #2)

- **Comprobación profunda real**: ejecuta `SELECT 1` sobre `app.prisma` con timeout de **2 000 ms** (`reliability-design.md`).
- **Respuesta `200`**: `healthResponseSchema` (`{ status: "ok", version: API_VERSION, database: "up" }`).
- **Respuesta `503`**: `apiErrorBodySchema` con `code: "database_unavailable"` (literal estable admitido por `ApiErrorCode | (string & {})` en C2) y mensaje en español sin detalles de conexión ni host/puerto de PostgreSQL.
- **Brecha documentada frente a `apps/api/src/modules/health/routes.ts`**: la implementación actual responde `HealthResponse` degradado en `503`; Code Generation la actualiza para responder `apiErrorBodySchema` conforme a C4 y BR7.1.

## Lo que no se instrumenta (fuera de alcance)

- Sin colectores Prometheus, OpenTelemetry, trazas distribuidas (W3C traceparent entre servicios), dashboards ni alertas externas: U3 es un proceso único en portátil (`observability-requirements.md` §Fuera de alcance).
- Sin `console.log` ni ficheros de log rotados en disco: stdout JSON basta para desarrollo local y ejecución de pruebas.
