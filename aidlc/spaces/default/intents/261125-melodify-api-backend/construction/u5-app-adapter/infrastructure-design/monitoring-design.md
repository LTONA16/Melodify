# Diseño de monitorización y observabilidad — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-design/performance-design.md`: sonda `/health`, timeout de `10_000 ms` y estados de `ContentGateway`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-design/security-design.md`: registro en desarrollo sin PII ni secretos, errores en español.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-design/logical-components.md`: `ServiceAvailability`, `HttpClient` y `app/src/bootstrap/logger.ts`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`: contrato `/api/v1/health` y sobres de error.

## Registros y telemetría local (`NFR7.1`)

En un cliente Expo Go local no existen colectores externos de métricas ni APM remotos. La observabilidad de `u5-app-adapter` se apoya exclusivamente en `app/src/bootstrap/logger.ts` y señales explícitas en la interfaz de usuario:

| Canal | Qué emite | Qué filtra / prohíbe | Cuándo se activa |
|---|---|---|---|
| **Logger estructurado (`app/src/bootstrap/logger.ts`)** | Código de evento de operación (p. ej. `API_REQUEST_FAILED`, `SESSION_REFRESH_FAILED`, `HEALTH_PROBE_FAILED`, `SECURE_STORE_WRITE_FAILED`), nombre de operación/ruta lógica y código de categoría (`status` HTTP o `unreachable`). | **Prohibido registrar** `accessToken`, `refreshToken`, `password`, cabeceras `Authorization`, cuerpos `text`/`bio`/`avatarUrl`/`displayName`/`idempotencyKey` o URLs con credenciales (`NFR1.1`, `NFR7.1`). | Solo en entorno de desarrollo (`__DEV__`). |
| **Sonda de disponibilidad (`ServiceAvailability`)** | Verifica `GET /api/v1/health` (`200 { status: "ok", database: "up" }` vs `503 database_unavailable` vs `unreachable`) y actualiza el estado de escrituras. | No lanza sondeos en bucle ni polling en segundo plano; se ejecuta únicamente al pulsar «Reintentar» o al observar respuestas de lectura/mutación (`NFR3.3`). | Al agotarse los `10_000 ms` de `HttpClient` o fallar conectividad, y al recuperar lecturas `2xx`. |
| **Señal visible en UI (`OfflineBanner` y alertas de error)** | Mensajes en español llano sin stack traces ni códigos técnicos («El servicio no responde. Estás viendo contenido de ejemplo.», «Comprobando el servicio…»), con atributo accesible `alert`/`status` y acción «Reintentar». | Nunca falla en silencio ni muestra JSON crudo o errores en inglés del runtime Fetch (`NFR7.1`). | Ante `offline`, `503` o error recuperable por recurso. |

## Umbrales operativos en cliente

| Señal observable | Umbral | Acción inmediata en `u5-app-adapter` |
|---|---|---|
| **Timeout de petición HTTP** | `> 10_000 ms` (`AbortController`) | Aborta petición, devuelve `unreachable`, pasa `ServiceAvailability` a `offline` y muestra respaldo de solo lectura (`NFR3.1`, `NFR3.2`). |
| **Salud degradada (`503 database_unavailable`)** | Cualquier respuesta `503` en `GET /health` o lectura | Mantiene el bloqueo de escrituras en botones sociales/editor con explicación en español (`NFR3.3`). |
| **Reintentos de renovación de sesión** | Máximo `1` llamada `POST /auth/refresh` por ola de `401` + `1` reintento de petición | Si el refresh devuelve `401`, guarda borrador en `DraftStore`, borra tokens y lleva a Acceso (`NFR2.1`, `NFR4.1`). |

## Assumptions & Open Questions

None. Sin servicios externos de observabilidad ni telemetría remota por política permanente del proyecto.
