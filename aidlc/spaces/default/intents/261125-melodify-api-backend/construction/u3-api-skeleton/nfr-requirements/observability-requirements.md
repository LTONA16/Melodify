# Requisitos de observabilidad detallados — u3-api-skeleton

> Proveniencia: `functional-spec.md` (W8 y §Vista derivada) y `rules.md` de `functional-design/` (BR6.1, BR7.1, BR7.2); `requirements.md` (FR9.1 y NFR7); `contract-summary.md` (C4, ruta `/health` y `ErrorEnvelope`); `technology-stack.md`; y las reglas activas del espacio. U3 es el primer tramo con proceso propio: expone la sonda de salud y atiende las peticiones que la app registra en su recorrido.

La observabilidad de este intento es deliberadamente pequeña: un health check y un registro estructurado. No hay métricas, trazas distribuidas ni dashboards porque no hay servicio distribuido que trazar ni entorno remoto donde mirar. Lo que se exige es que **un fallo se pueda diagnosticar sin haber estado delante**: que el registro diga qué operación falló, con qué resultado y con qué identificador de correlación, y que no diga nada que no deba.

## NFR7 — Observabilidad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR7.1 | Cada petición atendida deja un registro estructurado (JSON) con el identificador de petición de Fastify, el método, la ruta, el estado de la respuesta y la duración; el nivel sale de `LOG_LEVEL` cuando está declarado y, si no, del entorno (`silent` en pruebas, `debug` en desarrollo, `info` en producción). | NFR7, BR7.2, `apps/api/src/lib/logger.ts` | Con el registro activo, una petición produce una entrada con `reqId`, `req.method`, `req.url`, `res.statusCode` y `responseTime`; cambiar `LOG_LEVEL` cambia el nivel sin tocar código. |
| NFR7.2 | El registro nunca contiene secretos: `Authorization`, cookies y `set-cookie` se tachan, igual que cualquier `password`, `passwordHash` o `refreshToken`; tampoco se registran cuerpos completos ni datos personales. | NFR7, NFR1, BR7.2, `apps/api/src/lib/logger.ts` | Una petición de registro con contraseña y una de renovación con refresh no dejan ninguno de esos valores en la salida del registro; las rutas tachadas están declaradas y se prueban. |
| NFR7.3 | Todo error se registra en el servidor y se devuelve al cliente con el sobre único en español; el detalle y la traza se quedan en el registro y nunca viajan en la respuesta. | NFR7, BR6.1, BR7.2, `apps/api/src/plugins/errors.ts` | Un fallo inesperado produce un `5xx` con `{ error: { code, message } }` en español y una entrada de registro con el `err`; la respuesta no contiene traza, nombre de tabla ni mensaje en inglés. |
| NFR7.4 | `/health` responde `200` solo si la sonda a PostgreSQL contesta dentro de su límite; si no contesta o tarda más, responde `503` con el sobre de error en español que dice que la base no está disponible, nunca `200` con la base caída ni el detalle técnico del fallo. | NFR7, FR9.1, BR7.1, C4 (`/health` → `ErrorEnvelope`) | Con la base arriba, `200`; con un doble que falla o no resuelve, `503` dentro del límite de la sonda (2 s) y cuerpo validado contra `apiErrorBodySchema`. |
| NFR7.5 | No hay `console.log` ni `console.error` en `apps/api/src/**`: el diagnóstico va por el registro del servidor (`request.log` / `app.log`) y se retira antes del PR. | NFR7, BR7.2, reglas del equipo (§Code Style) | La búsqueda de `console.` en `apps/api/src/**` no encuentra ninguna llamada fuera de las pruebas; el lint no lo requiere desactivado. |

## Brechas entre lo exigido y el código actual

Estas tres diferencias existen hoy y son trabajo de Code Generation, no de rediseño. Se anotan aquí para que no se descubran a mitad de la implementación.

1. **`field` en el sobre de error.** BR6.1 pide el campo responsable y el contrato lo declara canónico (`field`, con `details[]` como alias en retirada), pero `toErrorResponse` solo emite `details[]` y `ApiError` no transporta `field`. U3 debe emitir `field` en los errores de campo, en la forma que fija el paquete.
2. **Cuerpo del `503` de salud.** C4, BR7.1 y `functional-spec.md` W8 piden el sobre de error; la ruta actual responde el `HealthResponse` degradado. Vigente el contrato: `200` con `healthResponseSchema` y `503` con `apiErrorBodySchema`. El `code` debe ser estable y propio de la condición —no `internal_error`—; `ApiErrorCode` todavía no lo declara, así que NFR Design cierra si la unión crece o se usa un literal admitido por el tipo abierto.
3. **`LOG_LEVEL` no existe en la configuración.** `team.md` §Deployment lo nombra entre las variables del servicio, pero `config/env.ts` y `apps/api/.env.example` no lo declaran; hoy el nivel se deduce de `NODE_ENV`. U3 lo añade a ambos, validado al arrancar como el resto.

## Fuera de alcance

Métricas (Prometheus u OpenTelemetry), trazas distribuidas, dashboards y alertas: NFR7 pide health check y logs, y el despliegue es un portátil. Añadirlos sería instrumentar un sistema que no existe y abrir una dependencia que el alcance no necesita.
