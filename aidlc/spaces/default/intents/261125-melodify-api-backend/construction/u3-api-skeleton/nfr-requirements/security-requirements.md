# Requisitos de seguridad detallados — u3-api-skeleton

> Proveniencia: `functional-spec.md` (W1–W5, SM1 y §Fronteras) y `rules.md` de `functional-design/` (BR1, BR2, BR6, BR7); `requirements.md` (FR1, FR2.2, FR8.1, FR8.3 y NFR1, NFR2, NFR10); `contract-summary.md` (C2 y C4); `technology-stack.md`; y las reglas activas del espacio. U3 es el tramo que autentica de verdad: guarda cuentas, emite y rota sesiones y publica contenido.

Este es el primer tramo con superficie de ataque real. La app es un cliente público, el servicio escucha en la red local y las credenciales viajan en cada petición: cualquier descuido aquí se paga con una cuenta ajena. Los requisitos heredan los IDs de `requirements.md` y los bajan a reglas comprobables; no se inventan controles que el alcance no pida ni se relajan los que ya están.

## NFR1 — Seguridad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR1.1 | La contraseña solo se persiste como derivación Argon2id (19 MiB, dos pasadas, paralelismo 1) y nunca aparece en claro, en el registro ni en una respuesta. | NFR1, FR1.1, BR1.2 | Ninguna fila de `users` guarda texto plano; ninguna respuesta ni entrada de registro contiene la contraseña ni su derivación. |
| NFR1.2 | El refresh se persiste solo como SHA-256 hexadecimal y su valor plano solo existe en la respuesta que lo emite. | NFR1, FR1.2, BR2.1, `apps/api/src/lib/tokens.ts` | La columna `tokenHash` tiene 64 caracteres hexadecimales; ninguna vista devuelve el hash; el valor plano no se registra. |
| NFR1.3 | Los secretos llegan solo por variables de entorno y el proceso no arranca sin ellos, nombrando la variable y nunca su valor. | NFR1, FR1.2, `apps/api/src/config/env.ts` | `DATABASE_URL` y `JWT_ACCESS_SECRET` son obligatorios; `JWT_ACCESS_SECRET` exige 32 caracteres como mínimo; el mensaje de fallo no imprime el valor. |
| NFR1.4 | El servicio vuelve a validar todo lo que valida la app: `handle` (3 a 30, `[a-z0-9_]`), contraseña (8 a 128, no solo espacios), consentimiento afirmado, tipo y `externalId` de la obra, valoración (0,5 a 5 en pasos de 0,5) y reseña (1 a 2000 visibles). | NFR1, FR1.5, FR3.5, BR1.3, BR1.5, BR1.6, BR3.1, BR3.2 | Cada caso inválido devuelve `422` con `field` y no escribe nada; la validación de la app no sustituye a la del servicio. |
| NFR1.5 | Todo error de campo lleva el `field` canónico que declara el contrato; el sobre no transporta nombres de tabla, trazas ni mensajes en inglés. | NFR1, NFR7, BR6.1, `packages/contracts/src/errors.ts` | Un `handle` duplicado responde `409` con `field: "handle"`; un `limit` fuera de rango, `422` con `field: "limit"`; ningún `message` sale en inglés. |
| NFR1.6 | Ninguna respuesta incluye contraseña, derivación, refresh ajeno ni campo interno: solo viajan los campos de la vista que fija el contrato compartido. | NFR1, BR6.3, C2 | Las respuestas de sesión, opinión y feed se validan contra los esquemas del paquete; un campo interno añadido por error rompe la prueba de serialización. |
| NFR1.7 | El endurecimiento HTTP ya configurado se mantiene: cabeceras de seguridad, CORS cerrado salvo orígenes declarados, cuerpo limitado a 64 KiB y límite por IP de 20 peticiones por minuto en registro y acceso y 60 en renovación y cierre, con `429` en el mismo sobre. | NFR1, BR6.1, C4 (Q4-A), `apps/api/src/app.ts` | Una ráfaga sobre `/auth/login` desde la misma IP devuelve `429` con el sobre; sin `CORS_ORIGINS` no se emite cabecera de origen permitido; un cuerpo mayor de 64 KiB se rechaza. |
| NFR1.8 | El servicio no conoce credenciales de Spotify: ni token, ni client secret, ni scope. El `externalId` es un dato público y opaco. | NFR1, FR3.1, A4, reglas del proyecto (§Forbidden) | Ninguna variable, tabla ni registro del servicio menciona Spotify; `externalId` se guarda y devuelve como texto opaco. |

## NFR2 — Sesión

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR2.1 | El token de acceso vive 15 minutos y el refresh 30 días, ambos configurables por entorno (`ACCESS_TOKEN_TTL`, `REFRESH_TOKEN_TTL_DAYS`) con esos valores por defecto. | NFR2, FR1.2, BR2.1 | Un token recién emitido declara 900 s de vida y un refresh 30 días; cambiar la variable cambia ambos plazos sin tocar código. |
| NFR2.2 | La caducidad es exacta: en el instante de expiración el token deja de valer, sin margen de gracia ni reloj del cliente. | NFR2, FR1.2, BR2.2 | Una petición con un token emitido en el pasado más allá de su vida devuelve `401`; el servicio compara con su propio reloj y ninguna cabecera del cliente altera la decisión. |
| NFR2.3 | Cada refresh sirve una sola vez: al renovarse se revoca y se emite un sucesor de la misma familia; presentar uno ya rotado quema la familia entera. | NFR2, FR1.3, BR2.3, BR2.4 | Reutilizar un refresh rotado devuelve `401` y deja todos los eslabones de la familia revocados; el sucesor legítimo sigue renovando hasta su propio uso. |
| NFR2.4 | El token de acceso lleva solo lo necesario para identificar la cuenta (`sub` y `handle`); ni permisos, ni datos personales, ni estado de sesión. | NFR2, NFR1, `apps/api/src/plugins/auth.ts` | El token decodificado no contiene correo, nombre visible ni roles; un cambio de perfil no obliga a reemitir el token. |
| NFR2.5 | Cerrar sesión revoca la familia del refresh presentado y es idempotente: un refresh ya revocado o inexistente responde igual y no revela si existía. | NFR2, FR1.4, BR2.5 | Dos cierres seguidos con el mismo refresh devuelven ambos `204`; tras el cierre ninguna renovación de esa familia emite token. |

## NFR10 — Cumplimiento

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR10.1 | El registro exige consentimiento explícito y guarda su instante y la versión del aviso en la misma transacción que la cuenta; no existe cuenta sin evidencia ni evidencia sin cuenta. | NFR10, FR8.1, BR1.6 | Un registro con `consentAccepted: false` devuelve `422` con `field: "consentAccepted"` y no crea cuenta; un registro válido deja exactamente una fila en `consent_records` con `noticeVersion` y `acceptedAt`. |
| NFR10.2 | Se aplica minimización: ni correo, ni teléfono, ni datos de Spotify, ni direcciones IP persistidas; el perfil guarda solo `handle`, nombre visible, biografía y avatar como texto. | NFR10, FR8.2, A3, C1 | La tabla `users` no tiene columna de correo ni de IP; el contador del límite de peticiones vive en memoria y no se persiste. |
| NFR10.3 | La forma de los datos permite atender rectificación y borrado sin cambiar el esquema de U3: la evidencia de consentimiento y los refresh caen con la cuenta, y las opiniones quedan a la espera de la anonimización que hace U4. | NFR10, FR8.3, FR3.6, C1 | El borrado de cuenta de U4 no exige una migración nueva; U3 no introduce relaciones que impidan la anonimización. |

## Amenazas consideradas

- **Relleno de credenciales contra registro y acceso.** Mitigada por NFR1.7: límite por IP y ventana con `429` en el mismo sobre, y por NFR6.2: una sola derivación Argon2id por intento, que encarece la ráfaga sin bloquear a quien escribe bien.
- **Robo de tokens a través del registro.** Mitigada por NFR7.2: `Authorization`, cookies, `password`, `passwordHash` y `refreshToken` se tachan; ningún cuerpo completo llega al archivo de logs.
- **Enumeración de cuentas.** El `409` de `field: "handle"` revela que un handle existe, y es inevitable si el registro debe decir qué corregir; se acepta a cambio de que el acceso no distinga handle inexistente, contraseña equivocada y cuenta anonimizada (BR2.1, BR6.1).
- **Reutilización de un refresh robado.** Mitigada por NFR2.3: la rotación de un solo uso convierte el segundo uso en una alarma que quema la familia entera (SM1).
- **Fuga de secretos por configuración.** Mitigada por NFR1.3: obligatorios al arrancar, mensaje sin valor, `.env` fuera del repositorio y `.env.example` sin secretos reales.
- **Respuesta que miente con la base caída.** Mitigada por NFR7.4: `503` explícito, nunca `200` con lista vacía, que ocultaría el fallo y rompería la confianza en el feed.
- **Cuerpo desmedido o inyección en la consulta.** Mitigada por el límite de 64 KiB y por Prisma, que parametriza toda consulta; no se concatenan cadenas SQL.

## Aplicabilidad a U3

U3 ejecuta autenticación, publicación, lectura y feed: todos los NFR de esta lista salvo los puramente de pantalla, que son de U5 (guardar el par en almacenamiento seguro del dispositivo, renovación silenciosa y mensajes con «Reintentar»). El borrado y la rectificación de perfil son de U4; U3 solo garantiza que su forma de datos no los impida.
