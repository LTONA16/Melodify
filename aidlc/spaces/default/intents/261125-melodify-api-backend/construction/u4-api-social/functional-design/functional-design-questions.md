# Preguntas de Diseño Funcional — `u4-api-social`

> Preguntas puntuales para cerrar brechas reales detectadas entre el código existente (`apps/api/src/modules/users/` y `packages/contracts/src/schemas.ts`), `contract-summary.md` y los requisitos de `u4-api-social` antes de generar el diseño funcional.

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md`: FR2, FR3.3, FR3.6, FR4.2, FR5, FR6, FR8.2, FR8.3.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/user-stories/stories.md`: US2.1, US3.2, US4.1, US4.2, US4.3, US5.2, US6.1, US6.2.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/domain-design/components.md`: `AccountComponent`, `OpinionComponent`, `EngagementComponent`, `FollowComponent`, `ActivityComponent`, `HttpApiComponent`.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`: contratos C1–C4.
- `packages/contracts/src/schemas.ts`, `apps/api/src/modules/users/routes.ts`, `apps/api/src/modules/users/service.ts` y `apps/api/prisma/schema.prisma`: estado actual del repositorio.

## Q1. [Arquitectura] Alineación de rutas existentes en `users` y contratos compartidos (`packages/contracts`)

En el código actual (`apps/api/src/modules/users/` y `packages/contracts/src/schemas.ts`) ya existen rutas con pruebas activas (`PUT/DELETE /users/:handle/follow` devolviendo `200 ToggleFollowResult` y `409 cannot_follow_self`, `GET /users/:handle` devolviendo `AuthorDetailView` sin `bio`/`avatarUrl`, y `GET /users/:handle/following` devolviendo `FollowingList` sin cursor), mientras `contract-summary.md` describe `204`, `UserView` con `bio`/`avatarUrl` y paginación por cursor en `/followers` y `/following`; además `packages/contracts` aún no define esquema para `PATCH /users/me` ni `PATCH /opinions/:id`. ¿Cómo debe resolverlo `u4-api-social`?

- A. Mantener compatibilidad estricta con `packages/contracts` y `users.test.ts` (`200 ToggleFollowResult`, `200 ToggleLikeResult`, `409 cannot_follow_self`, `AuthorDetailView` en `/users/:handle` y `FollowingList` en `/following`), y añadir las rutas nuevas de U4 (`PATCH /users/me` devolviendo `UserView`, `DELETE /users/me` `204`, `GET /users/:handle/followers` con cursor, `PATCH /opinions/:id`, `PUT/DELETE /opinions/:id/like`, `GET/POST /opinions/:id/comments`, `GET /users/:handle/activity`) sin modificar `packages/contracts/` (validando nuevos cuerpos en `apps/api`). (Recommended)
- B. Alinear al pie de la letra con `contract-summary.md`: devolver `bio`/`avatarUrl` en `GET /users/:handle`, paginar con cursor tanto `/followers` como `/following`, y devolver `204` en `/follow` y `/like` (actualizando `users.test.ts` y añadiendo esquemas aditivos en `packages/contracts/`).
- C. Punto intermedio: mantener `200 ToggleFollowResult`/`ToggleLikeResult` y `409 cannot_follow_self`, añadir `bio`/`avatarUrl` opcionales en `GET /users/:handle` (si se permiten cambios aditivos en `packages/contracts/`) y soportar cursor tanto en `/followers` como en `/following`.
- X. Other (please specify)

[Answer]: A

## Q2. [API / Contrato] Cuerpo de entrada al editar una opinión (`PATCH /api/v1/opinions/:id`)

El contrato en `contract-summary.md` exige `rating` y `text` al editar una opinión (sin permitir cambiar la obra ni la autoría), mientras que en `packages/contracts` solo existe `opinionInputSchema` que incluye `work`. ¿Qué cuerpo debe aceptar `PATCH /api/v1/opinions/:id`?

- A. Exigir `{ rating, text }` (ambos obligatorios, rechazando cualquier campo extra como `work` con `422`), tal como define `contract-summary.md` para `PATCH /opinions/{id}`. (Recommended)
- B. Permitir actualización parcial (`rating` opcional y/o `text` opcional, exigiendo al menos uno presente y rechazando `work` con `422`).
- X. Other (please specify)

[Answer]: A

## Q3. [Producto] Eventos de edición en la actividad pública (`GET /api/v1/users/:handle/activity`)

En el esquema actual de base de datos (`opinions`) existen dos índices separados para actividad: uno por `createdAt` y otro por `updatedAt`. Cuando un autor edita su opinión (`updatedAt > createdAt`), ¿qué debe mostrar su actividad pública?

- A. Mostrar ambos eventos por separado: `opinion_created` con fecha `createdAt` y `opinion_edited` con fecha `updatedAt` cuando `updatedAt > createdAt`. (Recommended)
- B. Mostrar un solo evento por opinión: `opinion_edited` (en `updatedAt`) si fue editada, u `opinion_created` (en `createdAt`) si nunca se editó.
- X. Other (please specify)

[Answer]: A

## Q4. [Producto] Reglas de validación de `bio` y `avatarUrl` en `PATCH /api/v1/users/me`

En el esquema Prisma, `bio` y `avatarUrl` son textos opcionales sin longitud máxima declarada (`String?`), y el requisito establece que `avatarUrl` es una referencia de texto sin subida de archivos. ¿Qué validación debe aplicarse al editar el perfil?

- A. `displayName` opcional (`1..40` caracteres no solo espacios), `bio` opcional/nullable (máx. `300` caracteres visibles; `null` para limpiar), `avatarUrl` opcional/nullable (URL `http://` o `https://` de hasta `512` caracteres; `null` para limpiar), exigiendo al menos un campo en el JSON. (Recommended)
- B. Igual que A, pero permitiendo en `avatarUrl` cualquier cadena no vacía de hasta `512` caracteres (sin exigir prefijo `http://` o `https://`, útil para referencias locales o identificadores).
- X. Other (please specify)

[Answer]: A

## Q5. [Cumplimiento / Datos] Qué ocurre con `follows` y `likes` al anonimizar la cuenta (`DELETE /api/v1/users/me`)

En Diseño de Dominio (Q5-A) se acordó anonimizar la cuenta de inmediato al solicitar borrado, dejando opiniones y comentarios atribuidos a `"Cuenta eliminada"`. Dado que un usuario anonimizado ya no tiene perfil accesible (`deletedAt !== null`), ¿qué debe pasar con sus filas vigentes en `follows` y `likes`?

- A. Eliminar en la misma transacción `RefreshToken`, `ConsentRecord` y `Follow` (para que la cuenta borrada no aparezca en listas de seguidores/seguidos ni afecte esos contadores), manteniendo `Opinion`, `Comment` y `Like` atribuidos a `"Cuenta eliminada"` / `"cuenta_eliminada"` sin datos personales. (Recommended)
- B. Eliminar en la misma transacción `RefreshToken`, `ConsentRecord`, `Follow` y `Like` (recalculando contadores solo con cuentas activas), manteniendo únicamente `Opinion` y `Comment` atribuidos a `"Cuenta eliminada"`.
- C. Conservar `Opinion`, `Comment`, `Like` y `Follow` sin eliminar filas (atribuyendo todos a `"Cuenta eliminada"`), borrando solo `RefreshToken`, `ConsentRecord` y reemplazando/limpiando los datos personales de `User`.
- X. Other (please specify)

[Answer]: A
