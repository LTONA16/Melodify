# Requisitos de seguridad — `u4-api-social`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/functional-spec.md` (`WF-U4-01`–`WF-U4-08`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u4-api-social/functional-design/rules.md` (`BR1.1`–`BR6.2`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md` (`NFR1`, `NFR2`, `NFR10`, `FR2`, `FR3.3`, `FR3.6`, `FR8.2`, `FR8.3`).
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md` (`C1`–`C4`).
- `aidlc/spaces/default/codekb/Melodify/technology-stack.md`: Fastify 5.12.8, `@fastify/jwt` 10.2.9, `@fastify/rate-limit` 11.3.0, Zod 4.6.7.

## Autenticación, autorización y protección de datos (`NFR1`, `NFR2`, `NFR10`)

| ID | Categoría | Requisito verificable | Origen |
|---|---|---|---|
| **NFR1.1** | Autenticación obligatoria en rutas sociales | Todas las rutas de `u4-api-social` (`/users/:handle`, `/users/me`, `/opinions/:id`, `/opinions/:id/like`, `/opinions/:id/comments`, `/users/:handle/follow`, `/users/:handle/followers`, `/users/:handle/following`, `/users/:handle/activity`) exigen `Authorization: Bearer <accessToken>` válido (`C4`); la identidad actora sale siempre de `request.user.sub`, nunca del cuerpo ni de la URL. | `NFR1`, `C4`, `BR1.1`–`BR6.2` |
| **NFR1.2** | Autorización por propiedad (IDOR) | `PATCH /users/me` y `DELETE /users/me` operan exclusivamente sobre `request.user.sub`. `PATCH /opinions/:id` verifica `opinion.authorId === viewerId` y devuelve `403 not_opinion_owner` si difiere, sin filtrar datos de terceros ni modificar la opinión. | `NFR1`, `BR1.2`, `BR1.3`, `BR2.1` |
| **NFR1.3** | Validación estricta en servidor | Todos los cuerpos, parámetros (`id` UUID, `handle` `^[A-Za-z0-9_]{3,30}$`) y consultas (`cursor`, `limit`) se validan en el servidor con Zod estricto y reglas de dominio: `bio` (`<= 300` caracteres visibles o `null`), `avatarUrl` (solo `http://` o `https://` `<= 512` o `null`, rechazando `javascript:`/`data:` y sin subida de archivos), `comment.text` (`1..1000` no solo espacios), `PATCH /opinions/:id` (`{ rating, text }` estrictos rechazando `work`). | `NFR1`, `BR1.2`, `BR2.2`, `BR4.1`, `Q2-A`, `Q4-A` |
| **NFR1.4** | Límites de peticiones en mutaciones sociales | Las rutas de mutación social (`PUT/DELETE /users/:handle/follow`, `PUT/DELETE /opinions/:id/like`, `POST /opinions/:id/comments`, `PATCH /users/me`, `PATCH /opinions/:id`, `DELETE /users/me`) aplican `@fastify/rate-limit` por ruta (`429 rate_limited`), preservando el límite vigente de `users/routes.ts` (`60/min` en seguimiento). | `NFR1`, `C4` |
| **NFR1.5** | Minimización y cero secretos en respuestas y logs | Ninguna respuesta (`AuthorDetailView`, `UserView`, `AuthorView`, `OpinionView`, `CommentView`, `ActivityView`, `ErrorEnvelope`) ni entrada de log expone `passwordHash`, tokens, `ConsentRecord` ni `idempotencyKey`. `ActivityView.subject` expone solo metadatos públicos mínimos. | `NFR1`, `C2`, `BR1.1`, `BR6.1` |
| **NFR2.1** | Invalidación inmediata de sesión al borrar cuenta | Tras `DELETE /users/me`, cualquier `accessToken` JWT aún no caducado emitido para esa cuenta es rechazado con `401 token_expired` porque el guard de autenticación/servicio comprueba `deletedAt === null`, y los `RefreshToken` de esa cuenta quedan eliminados en la misma transacción. | `NFR2`, `BR1.3`, `WF-U4-03` |
| **NFR10.1** | Rectificación y anonimización LFPDPPP inmediata | `PATCH /users/me` atiende el derecho de rectificación mientras `deletedAt === null`. `DELETE /users/me` elimina de inmediato `RefreshToken`, `ConsentRecord` y `Follow` en una transacción atómica, borra `bio` y `avatarUrl`, sustituye `handle` por marcador no reversible (`del_<corto>`) y `passwordHash` por marcador no verificable, y proyecta `"Cuenta eliminada"` / `"cuenta_eliminada"` en opiniones, comentarios y me gusta conservados, haciendo imposible consultar ese `handle` previo (`404 not_found`). | `NFR10`, `FR3.6`, `FR8.2`, `FR8.3`, `BR1.2`, `BR1.3`, `Q5-A` |
