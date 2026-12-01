# Diseño de seguridad — u3-api-skeleton

> Proveniencia: `security-requirements.md` (NFR1.1–NFR1.8, NFR2.1–NFR2.5, NFR10.1–NFR10.3 y amenazas), `observability-requirements.md` (NFR7.2, NFR7.4), `tech-stack-decisions.md` (NFR8.1–NFR8.3, NFR9.2), `functional-spec.md` (W1–W8, SM1 y §Fronteras), `rules.md` (BR1, BR2, BR3, BR6, BR7) y `contract-summary.md` (C1, C2 y C4). U3 es el primer tramo `service` con superficie de ataque real en la red local: autentica cuentas, rota sesiones y persiste contenido. Este documento fija las decisiones y controles de seguridad que Code Generation implementa sobre `apps/api`.

## Arquitectura de defensa en profundidad

La seguridad de U3 se organiza en cinco capas concéntricas de fuera hacia dentro; ninguna capa confía en la validación de la app móvil porque la app es un cliente público (NFR1.4):

```mermaid
flowchart TD
    req["Petición HTTP /api/v1"] --> edge["1. Borde HTTP: helmet, CORS cerrado, bodyLimit 64 KiB, trustProxy=false, rate-limit por ruta"]
    edge --> schema["2. Validación estricta: fastify-type-provider-zod con @melodify/contracts/schemas"]
    schema --> authn["3. Autenticación Bearer: preHandler app.authenticate (JWT HS256 sin margen de gracia)"]
    authn --> domain["4. Dominio y criptografía: Argon2id, SHA-256 refresh, unicidad PG, tx atómica consentimiento"]
    domain --> out["5. Salida y registro: proyección estricta por vista, ErrorEnvelope en español, redacción Pino"]
```

Text fallback: toda petición entra por el borde HTTP (helmet, CORS cerrado salvo orígenes declarados, límite de cuerpo de 64 KiB, `trustProxy: false` y límite de peticiones por ruta), pasa a la validación estricta de entrada con los esquemas Zod compartidos, luego al `preHandler` de JWT en rutas protegidas, después a las reglas de dominio y criptografía con restricciones en PostgreSQL, y sale filtrada por proyección de vista, sobre de error en español y registro Pino redactado.

## Matriz de autenticación y límites por ruta (NFR1.7, C4)

| Método y ruta | Acceso | Límite por IP | Validación de entrada |
|---|---|---|---|
| `POST /api/v1/auth/register` | Pública | 20 req/min (`CREDENTIALS_RATE_LIMIT`) | `registerBodySchema` (estricto) |
| `POST /api/v1/auth/login` | Pública | 20 req/min (`CREDENTIALS_RATE_LIMIT`) | `loginBodySchema` (estricto) |
| `POST /api/v1/auth/refresh` | Pública | 60 req/min (`SESSION_RATE_LIMIT`) | `refreshBodySchema` (estricto) |
| `POST /api/v1/auth/logout` | Pública (con refresh) | 60 req/min (`SESSION_RATE_LIMIT`) | `refreshBodySchema` (estricto) |
| `GET /api/v1/health` | Pública | Sin límite por ruta (sonda acotada a 2 s) | Sin cuerpo |
| `POST /api/v1/opinions` | `Bearer` obligatorio | Marco base Fastify (`global: false`) | `opinionInputSchema` (estricto) + verificación de caracteres visibles |
| `GET /api/v1/opinions/{id}` | `Bearer` obligatorio | Marco base | Parámetro `id` no vacío |
| `GET /api/v1/works/{type}/{externalId}/opinions` | `Bearer` obligatorio | Marco base | `workTypeSchema`, `externalId` opaco no vacío, `paginationQuerySchema` |
| `GET /api/v1/feed` | `Bearer` obligatorio | Marco base | `paginationQuerySchema` + validación de cursor opaco |

- **Rutas protegidas por defecto**: toda ruta de contenido (`opinions`, `works/.../opinions`, `feed`) registra `preHandler: [app.authenticate]`. Sin cabecera `Authorization: Bearer <token>` válida, la petición termina con `401` (`code: "token_expired"`) antes de tocar dominio ni base de datos (BR5.1).
- **Límite por IP real sin falseo**: `trustProxy` permanece fijo en `false` en `buildApp` (no se expone `TRUST_PROXY` en el entorno de U3) porque no hay proxy inverso en la red local; aceptar `X-Forwarded-For` permitiría a un cliente local evadir los límites de 20/60 peticiones por minuto.
- **Límite de cuerpo (64 KiB) con sobre uniforme**: `bodyLimit: 64 * 1024` rechaza cuerpos desmedidos; `toErrorResponse` debe mapear explícitamente el `413` de Fastify (`FST_ERR_CTP_BODY_TOO_LARGE`) al sobre `{ error: { code: "payload_too_large", message } }` en español (brecha cerrada frente al código actual, donde `413` caía en `500`).

## Criptografía, credenciales y gestión de sesión (NFR1.1, NFR1.2, NFR2.1–NFR2.5)

### Contraseñas (NFR1.1)
- Derivación exclusiva con `@node-rs/argon2` en modo Argon2id (`memoryCost: 19_456`, `timeCost: 2`, `parallelism: 1`, sal aleatoria integrada).
- En `login`, un `handle` inexistente o una cuenta anonimizada (`deletedAt !== null`) ejecuta igualmente `verifyPassword` contra `dummyPasswordHash` y responde el mismo `401 invalid_credentials` con mensaje genérico en español (mitiga enumeración temporal y de estado de cuenta; NFR10.3, BR2.1).
- Ningún `select` de vistas de lectura selecciona `passwordHash`; solo el flujo de `login` lo lee internamente.

### Token de acceso JWT (NFR2.1, NFR2.2, NFR2.4)
- Firmado con `@fastify/jwt` (HS256) usando `env.JWT_ACCESS_SECRET` (obligatorio, mínimo 32 caracteres).
- **Payload mínimo**: exclusivamente `{ sub: user.id, handle: user.handle }`, más `iat` y `exp` generados por el servidor. Sin roles, permisos, nombre visible, biografía ni estado de sesión (NFR2.4).
- **TTL y caducidad exacta**: `ACCESS_TOKEN_TTL` (por defecto `15m`, 900 s). La verificación usa el reloj del servidor con `clockTolerance: 0` (sin margen de gracia; NFR2.2). Ninguna cabecera del cliente modifica la decisión.

### Refresh token rotatorio por familia (NFR1.2, NFR2.1, NFR2.3, NFR2.5)
- Generado con 32 bytes de entropía criptográfica (`crypto.randomBytes(32).toString("base64url")`) y persistido exclusivamente como SHA-256 hexadecimal de 64 caracteres (`tokenHash` único en `refresh_tokens`). El valor plano solo aparece en la respuesta `SessionView` de `register`, `login` y `refresh`.
- **Caducidad**: `REFRESH_TOKEN_TTL_DAYS` (por defecto 30 días), evaluada estrictamente como `stored.expiresAt.getTime() <= now.getTime()` con el reloj del servicio (NFR2.2).
- **Rotación atómica y detección de reutilización (SM1)**:
  1. Si el hash no existe o está caducado -> `401 token_expired`.
  2. Si `stored.revokedAt !== null` -> se revocan en una sentencia todos los registros vivos del mismo `familyId` (`revokeFamily`) y se responde `401 refresh_reused`.
  3. Si está vigente -> dentro de `prisma.$transaction`, se reclama atómicamente con `updateMany({ where: { id, revokedAt: null }, data: { revokedAt: now } })`, se comprueba que el usuario existe y tiene `deletedAt === null`, y se inserta el sucesor con el mismo `familyId`. Si `count !== 1`, una petición concurrente ya lo consumió: se quema la familia entera y se devuelve `401 refresh_reused`.
- **Cierre de sesión idempotente (`W4`, NFR2.5)**: revoca todos los eslabones vivos de `familyId` y responde `204` sin cuerpo, tanto si el token existía como si ya estaba revocado o nunca existió (no filtra existencia).

## Gestión de secretos y configuración de seguridad (NFR1.3, NFR1.8, NFR9.2)

- **Variables obligatorias al arrancar**: `parseEnv` exige `DATABASE_URL` y `JWT_ACCESS_SECRET` (mínimo 32 caracteres) antes de abrir el puerto. Si faltan o son inválidos, lanza `EnvError` en español nombrando solo la clave y nunca su valor (NFR1.3, NFR3.6).
- **Sin secretos en repositorio**: `.env` sigue excluido en `.gitignore`; `apps/api/.env.example` documenta nombres y valores de ejemplo no productivos.
- **Swagger UI bloqueado en producción**: `docs` se resuelve como `env.NODE_ENV !== "production"` sin variable de entorno que permita activarlo en producción, haciendo cumplir por construcción la regla `NEVER servir Swagger UI en producción` (`project.md` §Forbidden, NFR9.2).
- **Aislamiento total respecto a Spotify (NFR1.8)**: el servicio no declara variables, columnas, encabezados ni dependencias relacionadas con Spotify. `Work.externalId` se almacena y devuelve como cadena opaca proporcionada por el cliente.

## Validación de entrada y sobre de error canónico (NFR1.4, NFR1.5, NFR1.6)

- **Fuente única de esquemas**: las rutas usan `fastify-type-provider-zod` con los esquemas estrictos (`z.strictObject`) de `@melodify/contracts/schemas`, rechazando campos inesperados (NFR8.1, C2).
- **Caracteres visibles en reseñas (NFR5.5, BR3.2)**: además de `opinionInputSchema`, el dominio comprueba la longitud en grafemas visibles mediante `Intl.Segmenter(undefined, { granularity: "grapheme" })` y rechaza reseñas de solo espacios o saltos de línea con `422` y `field: "text"`.
  - *Nota de frontera con C2*: `visibleText(1, 2000)` en `packages/contracts/src/schemas.ts` aplica `.max(2000)` sobre `.length` (unidades UTF-16). Una reseña de hasta 2000 grafemas que exceda 2000 unidades UTF-16 (por ejemplo, más de 1000 emojis de par subrogado) sería rechazada por el esquema Zod de U2 antes de llegar al servicio. U3 no modifica U2 (propiedad de C2); esta frontera se documenta aquí y en `reliability-design.md` para que el equipo decida si U2 refina `visibleText` en una iteración posterior o se acepta esa cota en el paquete actual.
- **Sobre de error único con `field` canónico (NFR1.5, BR6.1)**:
  - `ApiError` en `apps/api/src/lib/errors.ts` incorpora `field?: string` y amplía `code` a `ApiErrorBody["error"]["code"]` (`ApiErrorCode | (string & {})`).
  - `toErrorResponse` devuelve siempre `{ error: { code, message, field?, details? } }` en español:
    - En `ZodError` y errores de validación Fastify (`422`), `field` toma la ruta con puntos del primer error (`handle`, `password`, `consentAccepted`, `work.type`, `work.externalId`, `rating`, `text`, `limit`, `cursor`) y `details[]` se conserva como alias aditivo transitorio (C2).
    - En `409 handle_taken`, `field: "handle"`; en cursor malformado (`422`), `field: "cursor"`; en `400` de JSON malformado, `400 validation_failed` en español; en `413`, `413 payload_too_large` en español; en cualquier fallo no controlado, `500 internal_error` sin traza ni nombres de tabla ni texto en inglés.
- **Protección de salida (NFR1.6)**: las rutas declaran su esquema de respuesta (`sessionViewSchema`, `opinionViewSchema`, `cursorPageSchema(opinionViewSchema)`, `healthResponseSchema`, `apiErrorBodySchema`) para que `serializerCompiler` de Fastify filtre cualquier propiedad no declarada antes de serializar JSON, y los servicios construyen vistas con funciones puras (`toUserView`, `toOpinionView`) que jamás leen `passwordHash` ni `tokenHash`.

## Controles de cumplimiento y privacidad (NFR10.1–NFR10.3)

| Control | Mecanismo en U3 | Verificación |
|---|---|---|
| Consentimiento atómico (NFR10.1) | `register` exige `consentAccepted: true` (esquema + dominio) y crea `User` y `ConsentRecord` (`noticeVersion`, `acceptedAt: now`) dentro de la misma `prisma.$transaction`. | Sin `consentAccepted: true` -> `422` con `field: "consentAccepted"`; si falla el alta de consentimiento, no queda fila en `users`. |
| Minimización (NFR10.2) | Sin correo, sin teléfono, sin IP persistida (el rate limiter vive en memoria del proceso) y sin datos de Spotify; el perfil solo expone `id`, `handle`, `displayName`, `bio`, `avatarUrl`, `createdAt`. | Inspección del esquema C1 y vistas C2; pruebas de serialización. |
| Preparado para rectificación y borrado de U4 (NFR10.3) | U3 no crea relaciones ni columnas nuevas; `ConsentRecord` y `RefreshToken` cuelgan de `User` con `onDelete: Cascade` en C1, y `login`/`refresh`/`me` rechazan cuentas con `deletedAt !== null`. | Pruebas de `login` y `refresh` con un usuario que tiene `deletedAt` relleno: devuelven `401` sin emitir sesión. |

## Matriz de amenazas y mitigaciones

| Amenaza (`security-requirements.md`) | Control concreto diseñado | NFR |
|---|---|---|
| Relleno de credenciales contra registro y acceso | Rate limit por IP de 20 req/min en `/auth/register` y `/auth/login` con `trustProxy: false` + 1 derivación Argon2id por intento. | NFR1.7, NFR6.2 |
| Robo de tokens en registros | Redacción Pino de `Authorization`, `cookie`, `set-cookie`, `*.password`, `*.passwordHash`, `*.refreshToken`; sin log de cuerpos completos. | NFR7.2 |
| Enumeración de cuentas en acceso | `dummyPasswordHash` y respuesta uniforme `401 invalid_credentials` para handle inexistente, contraseña incorrecta y cuenta anonimizada (se acepta el `409 field: "handle"` solo en registro). | NFR1.1, NFR1.5, NFR10.3 |
| Reutilización de refresh robado | Rotación atómica con `updateMany` condicional y revocación de toda la `familyId` al primer reuso (`401 refresh_reused`). | NFR2.3 |
| Fuga de secretos por configuración | `parseEnv` fail-fast sin imprimir valores; `.env` fuera de git; Swagger deshabilitado en producción sin override de entorno. | NFR1.3, NFR9.2 |
| Respuesta falsa con base caída | Sonda `/health` acotada a 2 s con `503` y `ErrorEnvelope` (`database_unavailable`); rutas de datos devuelven `5xx` y nunca `200` vacío. | NFR7.4, NFR3.5 |
| Inyección SQL o cuerpo desmedido | Consultas parametrizadas exclusivamente con Prisma (salvo `SELECT 1` constante en salud) + `bodyLimit` de 64 KiB traducido a `413` con sobre en español. | NFR1.4, NFR1.7 |

## Riesgos residuales

- **Transporte HTTP sin TLS en red local**: el despliegue local en portátil + Expo Go usa HTTP en LAN (regla permanente del equipo: sin entornos remotos ni túneles). Mitigado por el alcance local de confianza y aceptado en C4; si en un futuro existiera exposición fuera de la LAN, obligaría a terminar TLS antes de Fastify.
- **Límite de peticiones en memoria**: `@fastify/rate-limit` usa almacén en memoria del proceso; se reinicia al reiniciar el servidor. Es coherente con el modelo de un único proceso local y evita persistir direcciones IP (NFR10.2).
- **Límite UTF-16 de `visibleText` en U2**: documentado arriba como frontera de C2; U3 valida grafemas en dominio pero el esquema Zod heredado de U2 limita primero por `.length` UTF-16.
