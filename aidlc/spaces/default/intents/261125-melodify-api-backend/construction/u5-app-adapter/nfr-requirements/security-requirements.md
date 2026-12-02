# Requisitos de seguridad, sesión y cumplimiento — `u5-app-adapter`

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/functional-spec.md`: flujos WF-U5-01..WF-U5-11 y máquinas de estado de sesión.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/construction/u5-app-adapter/functional-design/rules.md`: BR1.1–BR1.7, BR2.1–BR2.7, BR4.1–BR4.8, BR6.1–BR6.5.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md`: NFR1, NFR2, NFR7, NFR8, NFR9, NFR10.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/contract-design/contract-summary.md`: autenticación `/api/v1`, errores en español, límites Expo Go.
- `aidlc/spaces/default/codekb/Melodify/technology-stack.md`: `expo-secure-store`, ESLint de fronteras, reglas de `@melodify/contracts`.

## Requisitos de seguridad y sesión

| ID | Origen | Requisito verificable | Criterio de verificación |
|---|---|---|---|
| **NFR1.1** | NFR1 | `accessToken` y `refreshToken` reales se persisten **únicamente en `expo-secure-store`** bajo la clave de sesión de Melodify (`accessToken` además en RAM mientras corre la app). Ningún token, contraseña ni cabecera `Authorization` se escribe en `ContentStore`, estado de pantallas, mensajes de error ni registros de log. | Pruebas de `AppSession` verificando almacenamiento vía adaptador seguro y ausencia total de tokens/contraseñas en llamadas a `logger` y snapshots públicos. |
| **NFR1.2** | NFR1 | La sesión de Melodify (API `/api/v1`) y la sesión PKCE de Spotify (`@melodify/spotify`) operan en máquinas y claves de `expo-secure-store` **estrictamente separadas**. `u5-app-adapter` jamás lee ni envía credenciales o tokens de Spotify hacia `/api/v1`, y `clientSecret` de Spotify permanece ausente del repositorio. | Pruebas verificando que `AppSession` y `HttpClient` no tocan el par de claves de Spotify ni leen `EXPO_PUBLIC_SPOTIFY_*`. |
| **NFR1.3** | NFR1 | El cliente móvil **no importa código de servidor (`apps/api/**`) ni Zod en tiempo de ejecución desde `@melodify/contracts`**: `app/src/data/` consume únicamente tipos de `@melodify/contracts` y ejecuta validadores locales puros para evitar ampliar el bundle de Expo Go. En edición de perfil (`PATCH /users/me`), `avatarUrl` admite únicamente URLs `http://` o `https://` (`<= 512`) o `null`, `bio` admite `1..300` grafemas o `null`, y todo cuerpo vacío se rechaza antes de enviar. Las pantallas nunca muestran datos privados no publicados por el contrato. | Regla ESLint/TypeScript de fronteras + pruebas unitarias rechazando `javascript:`/`data:` en `avatarUrl` y cuerpos vacíos en `PATCH /users/me`. |
| **NFR1.4** | NFR1 | Ninguna clave simulada ni sesión `demo/demo` hardcodeada sustituye la autenticación real cuando la app corre contra `/api/v1`; la cuenta `demo` solo autentica mediante `POST /auth/login` real contra el servicio local (`SEED_DEMO`). | Prueba de `signIn` confirmando envío real a `POST /auth/login` y rechazo `401` ante credenciales inválidas sin bypass local. |

### Gestión de ciclo de vida de sesión y caducidad

| ID | Origen | Requisito verificable | Criterio de verificación |
|---|---|---|---|
| **NFR2.1** | NFR2 | Al arrancar con tokens guardados (`checking`), `SessionController` confirma contra `GET /me` vía `ApiClient`: `200` pasa a `signedIn`; `401` intenta exactamente una renovación (`AppSession.refreshOnce()`) y repite `GET /me`; si la renovación recibe `401`, borra tokens, entrega borradores activos a `DraftStore`, publica `expired` y vuelve a Acceso. Ante fallo de red (`unreachable`) durante `checking` o `renewing`, **conserva** los tokens guardados y transiciona a `signedIn` degradado en `offline` con respaldo de solo lectura. En cierre de sesión (`POST /auth/logout`), revoca y limpia el dispositivo incluso si falla la red o el borrado local falla al persistirse (registrando el fallo sin bloquear salida). | Matriz de pruebas en `SessionController` + `AppSession` cubriendo arranque `200`, `401 -> refresh 200`, `401 -> refresh 401 -> expired` con preservación de borrador, fallo de red en arranque/renovación -> `offline`, y `signOut` ante fallo de red. |

### Observabilidad local y mensajes en español

| ID | Origen | Requisito verificable | Criterio de verificación |
|---|---|---|---|
| **NFR7.1** | NFR7 | `app/src/bootstrap/logger.ts` registra en consola solo en desarrollo operación y resultado (`status` o `unreachable`) sin tokens, contraseñas ni texto de reseñas/comentarios/bio; todo error visible en pantalla se traduce al español en lenguaje llano sin códigos HTTP técnicos ni stack traces, asignando `field` al control correspondiente cuando el servicio devuelve `422` y ofreciendo «Reintentar» junto a `OfflineBanner` accesible (`alert`/`status`) bajo la cabecera. | Pruebas de `HttpClient`/mapper y pantallas comprobando cero cadenas en inglés/códigos crudos y asignación correcta a `field`. |

### Calidad, verificación y compatibilidad operativa local

| ID | Origen | Requisito verificable | Criterio de verificación |
|---|---|---|---|
| **NFR8.1** | NFR8 | Todo el código nuevo bajo `app/src/` y `packages/app-session/` mantiene `TypeScript strict`, ESLint de monorepo y Prettier sin excepciones, siguiendo cadencia **`test-after`** por capa con Jest (`jest-expo` + `@testing-library/react-native`), sin salida a red ni credenciales Spotify reales en pruebas (`fetch` simulado), manteniendo cobertura **>= 80 % de líneas sobre `app/src/**`**. | Ejecución verde de `npm run typecheck`, `npm run lint` y `npm test` (`jest --coverage`) superando el umbral del 80 % de líneas. |
| **NFR9.1** | NFR9 | `u5-app-adapter` utiliza únicamente APIs estándar JS/Fetch y dependencias ya presentes en Expo Go SDK 58 (`expo-secure-store`, `expo-network`) sin añadir librerías nativas que exijan prebuild ni endpoints externos/staging/nube. La URL base del servicio se lee de `EXPO_PUBLIC_API_URL` apuntando al portátil en la misma red local (`/api/v1`), normalizando barras finales. | Inspección de `app/package.json` sin dependencias nativas nuevas y pruebas unitarias de resolución de `EXPO_PUBLIC_API_URL`. |

### Privacidad y cumplimiento LFPDPPP en el cliente

| ID | Origen | Requisito verificable | Criterio de verificación |
|---|---|---|---|
| **NFR10.1** | NFR10 | La rectificación (`PATCH /users/me`) actualiza inmediatamente la instantánea de sesión y las vistas suscritas de perfil sin requerir reinicio. Ante borrado de cuenta (`DELETE /users/me`, confirmado en `ConfirmDeleteDialog`), el adaptador exige confirmación explícita, borra inmediatamente `SessionRecord` de `expo-secure-store`, vacía `ContentGateway` y `DraftStore` en RAM y transiciona a `signedOut` en Acceso para que ningún dato personal permanezca visible o en caché del dispositivo. | Pruebas de flujo de rectificación y borrado confirmando limpieza de `expo-secure-store`, `ContentGateway`, `DraftStore` y retorno a Acceso. |

## Assumptions & Open Questions

None. Todas las restricciones de seguridad móvil, separación Spotify/Melodify, ausencia de entornos remotos y umbrales de pruebas provienen de `requirements.md`, `team.md` y `project.md`.
