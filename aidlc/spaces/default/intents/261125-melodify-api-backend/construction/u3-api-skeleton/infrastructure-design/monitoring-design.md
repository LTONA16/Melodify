# Diseño de monitorización — u3-api-skeleton

> Proveniencia: `observability-design.md` (NFR7.1–NFR7.5), `reliability-design.md` (NFR3.1, NFR3.5, NFR7.4), `performance-design.md` (NFR6.1), `security-design.md` (NFR1.5, NFR1.7, NFR7.2), `functional-spec.md` (`W1`–`W8`), `components.md` (`HttpApiComponent`) y `contract-summary.md` (`C4`). En coherencia con la regla permanente de ausencia de entornos remotos (`team.md` §Deployment), U3 no despliega Prometheus, Grafana, OpenTelemetry, CloudWatch ni alertas externas; la monitorización se apoya en el registro JSON estructurado en stdout y la sonda de salud `/api/v1/health`.

## Métricas y KPIs (Metrics & KPIs)

U3 no expone un endpoint `/metrics` ni un colector de series temporales (`observability-requirements.md` §Fuera de alcance). Las señales medibles salen directamente de los eventos JSON emitidos por Fastify/Pino y de los healthchecks locales:

| Metric | Source | Threshold | Why it matters |
|---|---|---|---|
| `responseTime` por petición | Log JSON automático de respuesta Fastify/Pino (`reqId`, `req.method`, `req.url`, `res.statusCode`, `responseTime`) | `<= 10_000` ms (`requestTimeout` Fastify, `NFR6.1`) | Verifica que ninguna ruta supere el plazo de 10 s antes de que la app móvil aborte y muestre «Reintentar» (`C4` Q5-A). |
| Estado de sonda HTTP `GET /api/v1/health` | `HealthModule` (`SELECT 1` con límite `2_000` ms, `NFR7.4`) | `200 OK` (`database: "up"`) en <= 2 000 ms; cualquier fallo o exceso -> `503` | Impide respuestas `200` falsas cuando PostgreSQL está detenido (`NFR3.5`) y permite diagnosticar el entorno local antes de probar desde los teléfonos. |
| Tasa de `res.statusCode >= 500` | Log `request.log.error({ err }, ...)` en `registerErrorHandling` (`NFR7.3`) | `0` errores `5xx` no esperados durante el recorrido del esqueleto | Detecta fallos de transacción, conexión caída o errores de esquema (`P2000`/`P2003`) sin exponer trazas al cliente. |
| Estado del contenedor PostgreSQL | Docker `healthcheck` (`pg_isready -U melodify -d melodify`) en `apps/api/docker-compose.yml` | `healthy` (intervalo 5 s, timeout 5 s, 10 reintentos) | Confirma que la instancia local `melodify-postgres` acepta conexiones antes de ejecutar migraciones, servidor o Vitest. |
| Respuestas `429 rate_limited` | Log JSON de respuesta en `/auth/register` y `/auth/login` (`NFR1.7`) | Informativo (> 20 req/min por IP en credenciales o > 60 en sesión) | Permite confirmar en desarrollo si una ráfaga o un bucle de renovación en la app disparó la protección por IP. |

## Alertas (Alerts)

No existen canales remotos de paginación (PagerDuty, SNS, Slack) porque no hay servicio desplegado ni entorno remoto (`team.md` §Deployment). La detección de anomalías es inmediata y local mediante fallos explícitos y código de salida no nulo:

| Alert | Condition | Severity | Routes to |
|---|---|---|---|
| Fallo de configuración en arranque | `loadEnv()` lanza `EnvError` por variable obligatoria ausente o inválida (`NFR1.3`, `NFR3.6`) | P1 (bloqueante) | `stderr` / consola del desarrollador; el proceso termina con código de salida `1` sin abrir el puerto. |
| Base de datos inalcanzable o lenta | Sonda `/api/v1/health` falla o supera `2_000` ms (`NFR3.1`, `NFR7.4`) | P1 (bloqueante) | `request.log.error` en `stdout` JSON + HTTP `503` (`database_unavailable`) hacia la app móvil (muestra «Reintentar»). |
| Error interno no controlado (`5xx`) | Excepción no mapeada a `ApiError` / `ZodError` en `registerErrorHandling` (`NFR7.3`) | P1 | `request.log.error({ err: error }, "error no controlado")` en `stdout` JSON + `500 internal_error` en español al cliente. |
| Contenedor PostgreSQL no saludable | `pg_isready` falla 10 veces consecutivas en Docker Compose | P2 | Estado `unhealthy` en `docker compose ps` visible para el desarrollador. |
| Regresión de calidad o cobertura en PR | Fallo de `typecheck`, `lint`, Jest o Vitest (< 80 % L/S/F o < 70 % B) en GitHub Actions | P1 (bloquea merge) | Estado rojo en el PR de GitHub (`team.md` §Way of Working). |

## SLIs / SLOs

A5 y NFR6 excluyen objetivos numéricos de disponibilidad (por ejemplo, 99,9 %) y latencia (p50/p95) en un despliegue de portátil. En su lugar, U3 define SLIs estructurales ligados a los límites de trabajo verificables de `performance-design.md` y `reliability-design.md`:

| SLI | SLO target | Measurement window |
|---|---|---|
| Cumplimiento del límite de petición HTTP (`NFR6.1`) | 100 % de peticiones responden o fallan explícitamente en `<= 10 000` ms (`requestTimeout`) | Por ejecución de suite Vitest y recorrido local |
| Veracidad de la sonda de salud (`NFR7.4`, `NFR3.5`) | 100 % de consultas a `/api/v1/health` con BD caída responden `503 ErrorEnvelope` en `<= 2 000` ms (0 respuestas `200` falsas) | Por ejecución de `health.test.ts` y verificación manual |
| Higiene de secretos en registros (`NFR7.2`) | 0 apariciones de `password`, `passwordHash`, `refreshToken`, `accessToken`, `Authorization` o `cookie` en claro en logs | Por ejecución de pruebas de logger y revisión de PR |
| Ausencia de `console.*` en producción de código (`NFR7.5`) | 0 llamadas a `console.log`/`console.error` en `apps/api/src/**` | Verificado en cada PR antes de merge |

## Logs y trazas (Logs & Tracing)

- **Estrategia de agregación de logs**: salida JSON estructurada por `stdout` desde Fastify/Pino (`apps/api/src/lib/logger.ts`), sin ficheros rotados en disco ni colectores externos. Nivel controlado por `LOG_LEVEL` (NFR7.1) con fallback automático por `NODE_ENV` (`silent` en `test`, `info` en `production`, `debug` en `development`).
- **Redacción obligatoria**: Pino censura con `"[redactado]"` las rutas `req.headers.authorization`, `req.headers.cookie`, `res.headers['set-cookie']`, `*.password`, `*.passwordHash`, `*.refreshToken`, `*.accessToken`, `req.body.password` y `req.body.refreshToken` (`NFR7.2`).
- **Trazabilidad de peticiones sin trazas distribuidas**: se omite OpenTelemetry/X-Ray por ser un proceso único (`observability-design.md` §Lo que no se instrumenta). La correlación intra-proceso recae en el `reqId` automático de Fastify incluido en cada entrada de log de entrada, error y respuesta.
- **Dashboards**: no se aprovisionan dashboards externos (Grafana/CloudWatch); el diagnóstico en desarrollo lee directamente la salida JSON en terminal y las respuestas de `GET /api/v1/health`.
