# Diseño de observabilidad — `u4-api-social`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/performance-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/security-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/scalability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/reliability-requirements.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/observability-requirements.md` (`NFR7.1`–`NFR7.3`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/nfr-requirements/tech-stack-decisions.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/functional-spec.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md` (`C2`, `C4`).

## Logging estructurado con redacción extendida (`NFR7.2`)

En `apps/api/src/lib/logger.ts`, `REDACTED_PATHS` conserva las rutas actuales de autenticación y se amplía explícitamente para cubrir contenido potencialmente personal o de idempotencia de las rutas de `u4-api-social`:

```text
*.idempotencyKey, req.body.text, req.body.bio, req.body.avatarUrl, req.body.displayName, req.body.idempotencyKey
```

De esta forma, incluso en niveles `debug`/`trace` en entorno local, ningún log de Fastify/Pino escribe contenido de reseñas/comentarios, biografías, URLs de avatar ni claves de idempotencia; `console.*` permanece prohibido en todo `apps/api/src/**`.

## Mapeo determinista de errores en español (`NFR7.1`)

| Situación | Código HTTP | `error.code` | `error.field` | Mensaje orientativo en español |
|---|---|---|---|---|
| Token ausente, caducado o cuenta anonimizada | `401` | `token_expired` | — | `"Tu sesión caducó o no es válida. Vuelve a iniciar sesión."` |
| Edición de opinión ajena | `403` | `not_opinion_owner` | — | `"Solo puedes editar tus propias opiniones."` |
| Perfil, opinión o destino inexistente/eliminado | `404` | `not_found` | — | `"Ese perfil no existe."` / `"No encontramos esa opinión."` |
| Intento de auto-seguimiento | `409` | `cannot_follow_self` | — | `"No puedes seguirte a ti mismo."` |
| Error de validación de cuerpo/params/query/cursor | `422` | `validation_failed` | campo responsable (`displayName`, `bio`, `avatarUrl`, `rating`, `text`, `cursor`, `limit`, `handle`) | Mensaje específico en español sin trazas ni códigos Prisma |
| Exceso de tasa en mutación social | `429` | `rate_limited` | — | Mensaje estándar en español de `@fastify/rate-limit` |
| Fallo inesperado o timeout de sentencia | `500` | `internal_error` | — | Mensaje genérico seguro sin detalles internos |

## OpenAPI y documentación local (`NFR7.3`)

Todas las rutas nuevas (`PATCH /users/me`, `DELETE /users/me`, `PATCH /opinions/:id`, `PUT/DELETE /opinions/:id/like`, `GET/POST /opinions/:id/comments`, `GET /users/:handle/followers`, `GET /users/:handle/activity`) declaran `tags`, `summary`, esquemas Zod de `params`/`querystring`/`body` y respuestas tipadas en `routes.ts`, manteniéndose accesibles en `/api/v1/docs` únicamente cuando `NODE_ENV !== "production"`.
