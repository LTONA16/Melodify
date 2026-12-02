# Diseño de seguridad, sesión y cumplimiento — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-requirements/security-requirements.md`: NFR1.1–NFR1.4, NFR2.1, NFR7.1, NFR8.1, NFR10.1.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/nfr-requirements/tech-stack-decisions.md`: `AppSession`, validadores locales puros, aislamiento frente a Spotify.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/functional-spec.md`: máquina de sesión, borradores en `DraftStore` y borrado LFPDPPP.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`: rotación de refresh, sobre de error y revocación tras borrado.

## Arquitectura de seguridad del adaptador móvil

### Custodia y separación de credenciales (`NFR1.1`, `NFR1.2`, `NFR1.4`)

- **Almacenamiento cifrado único (`packages/app-session`)**:
  - `SessionRecord` (`{ userId, handle, displayName, accessToken, refreshToken }`) se serializa bajo la clave dedicada de Melodify en `expo-secure-store`.
  - Cualquier registro corrupto o con esquema incompleto al arrancar se descarta silenciosamente y deja la sesión en `signedOut`.
  - `accessToken` vive en RAM dentro del closure de `AppSession` mientras la app está abierta; nunca se expone en vistas públicas ni se copia a `@melodify/content-store` o a los snapshots de `ContentGateway`.
- **Aislamiento estricto respecto a Spotify**: `AppSession` y `HttpClient` usan claves y adaptadores totalmente separados de `@melodify/spotify/auth`; los endpoints de `/api/v1` jamás reciben tokens o identificadores de sesión de Spotify.
- **Sin acceso simulado con backend conectado**: `AppSession.signIn(handle, password)` llama siempre a `POST /api/v1/auth/login` enviando la contraseña intacta (sin `trim()`).

### Ciclo de vida resiliente de sesión (`NFR2.1`)

```mermaid
stateDiagram-v2
    [*] --> signedOut
    signedOut --> checking: Arranque con SessionRecord
    checking --> signedIn: GET /me 200 ok
    checking --> signedIn: GET /me unreachable (modo offline)
    checking --> renewing: GET /me 401
    checking --> signedOut: Sin par guardado
    signedOut --> signingIn: Login real
    signingIn --> signedIn: POST /auth/login 200
    signingIn --> signedOut: 401 / 422 / unreachable
    signedIn --> renewing: Operacion recibe 401
    renewing --> signedIn: Refresh 200 y reintento unico ok
    renewing --> signedIn: Refresh unreachable (modo offline)
    renewing --> expired: Refresh rechazado 401
    expired --> signingIn: Reautenticacion en Acceso
    signedIn --> signedOut: Logout o DELETE /users/me 204
```

Text fallback: Al arrancar con tokens guardados (`checking`), un `200` en `GET /me` confirma `signedIn`; un `401` entra en `renewing`; un fallo de red (`unreachable`) **conserva** los tokens en `expo-secure-store` y pasa a `signedIn` con `ServiceAvailability = offline` para habilitar únicamente el respaldo local de solo lectura (`ContentStore`). Si `AppSession.refreshOnce()` devuelve `401` (refresh rotado o revocado), se borran los tokens, los borradores activos se respaldan en `DraftStore` (sobre la cáscara `AuthGate`) y se publica `expired` mostrando Acceso; tras volver a iniciar sesión, se regresa a la pantalla con el borrador intacto para confirmación explícita de quien usa la app. Un fallo de red durante `renewing` nunca destruye los tokens recordados.

### Frontera de bundle móvil y validación previa (`NFR1.3`)

- **Regla estricta de dependencias**: `app/src/data/**` y `packages/app-session/**` importan **únicamente tipos** (`import type { ... } from "@melodify/contracts"`) y nunca importan `zod`, `@melodify/contracts/schemas` ni código de `apps/api/**`.
- **Validadores puros en cliente (`app/src/data/validators.ts`)**:
  - Segmentación por grafemas mediante `Intl.Segmenter` (`granularity: "grapheme"`) con respaldo seguro de código de puntos si el entorno carece de `Intl.Segmenter`.
  - **Opinión (`POST /opinions` y `PATCH /opinions/:id`)**: `rating` en `{ 0.5, 1, ..., 5 }`; `text` con `1..2000` grafemas no solo espacios; en edición (`PATCH /opinions/:id`) solo envía `{ rating, text }` estrictos sin `work`.
  - **Comentario (`POST /opinions/:id/comments`)**: `text` con `1..1000` grafemas y `text.length <= 1000` unidades UTF-16, no solo espacios.
  - **Perfil propio (`PATCH /users/me`)**: exige al menos un campo informado; `displayName` `1..40` caracteres no solo espacios; `bio` `null` o `1..300` grafemas no solo espacios; `avatarUrl` `null` o URL válida con protocolo exclusivo `http:`/`https:` y longitud `<= 512`.

### Registro seguro, español llano y derechos LFPDPPP (`NFR7.1`, `NFR8.1`, `NFR10.1`)

- **Observabilidad sin PII**: `logger` en `app/src/bootstrap/logger.ts` solo registra nombre de operación/ruta y categoría de resultado (`ok`, código HTTP o `unreachable`); prohíbe registrar cuerpos de petición, contraseñas, tokens o textos escritos por la persona.
- **Traducción de errores al español**: `ApiError` / sobre de error del servicio conserva `message` en español cuando viene del contrato (`400`, `401`, `403`, `404`, `409`, `422`, `429`, `503`), mapea `field` al control exacto en formularios de Acceso, Editor de Opinión y Editor de Perfil, y traduce fallos de red/timeout (`unreachable`) a mensajes comprensibles con botón «Reintentar».
- **Rectificación y borrado (`PATCH /users/me` y `DELETE /users/me`)**:
  - `ProfileEditor` edita `displayName`, `bio` (`null` al vaciar) y `avatarUrl` (`null` al vaciar) actualizando al instante `AppSession` y `ContentGateway`.
  - `ConfirmDeleteDialog` exige confirmación explícita antes de enviar `DELETE /users/me`; al recibir `204` (o `401` si la cuenta ya fue anonimizada), limpia `expo-secure-store`, vacía `ContentGateway` y `DraftStore` y publica `signedOut`, regresando a Acceso sin residuo local.

## Assumptions & Open Questions

None. El diseño de seguridad respeta íntegramente `security-requirements.md`, las rutas de U3/U4 y las restricciones de bundle de Expo Go.
