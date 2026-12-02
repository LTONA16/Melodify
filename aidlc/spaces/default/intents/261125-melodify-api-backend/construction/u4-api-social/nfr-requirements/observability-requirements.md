# Requisitos de observabilidad — `u4-api-social`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/functional-spec.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/rules.md`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md` (`NFR7`, `FR7.1`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md` (`C2`, `C4`).
- `aidlc/spaces/default/codekb/Melodify/technology-stack.md`.

## Logs estructurados y respuestas de error en español (`NFR7`)

| ID | Categoría | Requisito verificable | Origen |
|---|---|---|---|
| **NFR7.1** | Mensajes en español y sobre canónico con `field` | Todo error emitido por las rutas y servicios de `u4-api-social` (`401 token_expired`, `403 not_opinion_owner`, `404 not_found`, `409 cannot_follow_self`, `422 validation_failed`, `429 rate_limited`, `500 internal_error`) usa `ErrorEnvelope` (`{ error: { code, message, field?, details? } }`) con mensaje en español claro y el campo responsable cuando sea error de entrada (`handle`, `displayName`, `bio`, `avatarUrl`, `rating`, `text`, `cursor`, `limit`), sin stack traces ni códigos técnicos de Prisma (`P2002`, `P2025`, `P2000`). | `NFR7`, `FR7.1`, `C2`, `C4` |
| **NFR7.2** | Logs estructurados libres de datos personales y secretos | Los registros de Fastify/Pino en `apps/api/src/lib/logger.ts` cubren operación, ruta, estado y resultado usando el redactor existente (`REDACTED_PATHS`) sin escribir contraseñas, tokens JWT/refresh, claves `idempotencyKey`, texto de reseñas/comentarios ni direcciones `avatarUrl` en los eventos de log. | `NFR7`, `NFR1`, `NFR10` |
| **NFR7.3** | Documentación OpenAPI sincronizada en desarrollo | Todas las rutas nuevas de `u4-api-social` se registran con esquemas Zod tipados vía `fastify-type-provider-zod`, exponiendo su documentación en `/api/v1/docs` fuera de `production` y deshabilitando Swagger UI en `NODE_ENV=production`. | `NFR9`, `NFR7`, `C4` |
