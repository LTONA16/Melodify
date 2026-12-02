# Requisitos de seguridad detallados — u1-schema-base

> Proveniencia: `functional-spec.md` y `rules.md` de `functional-design/`; `requirements.md` (FR1–FR9 y NFR1–NFR10); `contract-summary.md` (C1 y C4); `technology-stack.md`; y las reglas activas del espacio. U1 es `spec`: fija invariantes de esquema para U3 y U4, no expone rutas ni pantallas.

Los requisitos detallados heredan el ID del requisito de análisis y añaden un subnúmero. Los objetivos no numéricos de `requirements.md` se mantienen como reglas verificables, no se inventan SLO artificiales.

## NFR1 — Seguridad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR1.1 | La contraseña se persiste únicamente como hash Argon2id y nunca como texto plano. | NFR1, FR1.1, BR1.2 | `User.passwordHash` es el único campo de credencial; el valor plano no aparece en esquema, contratos, respuestas ni logs. |
| NFR1.2 | Los secretos se leen de variables de entorno y no se escriben en el repositorio ni en artefactos de esquema. | NFR1, reglas del proyecto | El esquema no contiene secretos; `.env.example` documenta nombres, nunca valores. |
| NFR1.3 | El servidor valida handle, contraseña, valoración, reseña, comentario y tipo de obra aunque la app ya los valide. | NFR1, FR1.5, FR3.5, BR1.1, BR3.3, BR3.4, BR4.2 | Las restricciones y reglas de `rules.md` son aplicables en U3 y U4 sin depender de la pantalla. |
| NFR1.4 | Contraseñas, hashes, refresh tokens y datos internos de sesión no aparecen en logs, URLs, respuestas ni mensajes. | NFR1, BR3.7, BR5.3, BR7.1 | El esquema separa `passwordHash` y `tokenHash`; `UserView` y `OpinionView` no los exponen en C2/C4. |
| NFR1.5 | El backend no recibe tokens, client secret ni credenciales de Spotify. | NFR1, restricciones del proyecto | Ninguna entidad ni contrato de U1 incluye credenciales de Spotify; el ID externo es opaco y público. |

## NFR2 — Sesión

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR2.1 | El access token caduca a los 15 minutos y deja de ser válido exactamente en ese instante. | NFR2, FR1.2 | El contrato publica `expiresIn: 900`; la comprobación usa un reloj de confianza sin margen de gracia. |
| NFR2.2 | El refresh caduca a los 30 días y se guarda solo como huella SHA-256. | NFR2, FR1.2, BR1.4 | `RefreshToken.tokenHash` es única; el valor plano solo vive en la respuesta de C4. |
| NFR2.3 | Cada renovación rota el refresh dentro de la misma familia y reutilizar uno rotado revoca toda la familia. | NFR2, FR1.3, BR1.5 | `familyId`, `revokedAt` y `expiresAt` permiten la rotación y la revocación sin guardar el plano. |
| NFR2.4 | El cierre de sesión revoca el refresh actual y sus derivados. | FR1.4, BR1.6 | La familia queda revocada; ningún token de esa familia renueva acceso después del cierre. |

## NFR3 — Fiabilidad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR3.1 | Toda llamada a base de datos o al servicio tiene timeout; el timeout acordado en C4 es de 10 s. | NFR3, C4 | Las unidades de servicio aplican el límite; U1 no crea operaciones sin límite. |
| NFR3.2 | Las escrituras multientidad usan transacción: cuenta con consentimiento, obra con primera opinión y acciones idempotentes. | NFR3, WF-2, WF-4, BR1.3 | El esquema permite las operaciones atómicas que U3 y U4 ejecutan. |
| NFR3.3 | Una escritura rechazada no se presenta como aceptada y el respaldo local no pierde escrituras confirmadas. | NFR3, FR7.2 | Las unicidades de U1 hacen explícito el conflicto; la app conserva lo escrito ante error. |

## NFR4 — Concurrencia y consistencia

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR4.1 | La base impone unicidad de handle case-insensitive, opinión por autor y obra, me gusta por par y seguimiento por par. | NFR4, BR1.1, BR3.5, BR4.1, BR5.1 | Dos dispositivos que actúan a la vez no crean duplicados; una operación prevalece y la otra se rechaza o es idempotente. |
| NFR4.2 | El auto-seguimiento se impide en el esquema. | FR6.1, BR5.1 | `Follow` incluye la restricción `followerId <> followeeId`. |
| NFR4.3 | Ninguna acción concurrente se pierde silenciosamente. | NFR4, BR7.6 | El resultado final equivale al de las mismas acciones en secuencia. |

## NFR5 — Datos y tiempo

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR5.1 | Los IDs externos de obra se tratan como cadenas opacas y conservan caso, longitud y ceros a la izquierda. | NFR5, FR3.1, BR3.1 | `Work.externalId` es texto sin normalización; `workId` compone tipo e ID sin transformarlo. |
| NFR5.2 | El handle se compara de forma case-insensitive y se almacena en su forma normalizada. | NFR5, FR2.2, BR1.1 | `Ana` y `ana` no pueden coexistir. |
| NFR5.3 | Los instantes se guardan con offset. | NFR5, C1 | Las columnas temporales son `timestamptz`. |
| NFR5.4 | Los empates se ordenan por ID o clave estable. | NFR5, FR4.3, BR6.3 | El cursor de C3/C4 usa `createdAt` e `id`. |
| NFR5.5 | Los textos con emoji, marcas combinantes o saltos de línea se validan por caracteres visibles. | NFR5, BR3.4, BR4.2 | Los límites de reseña y comentario se comprueban sobre caracteres visibles. |

## NFR6 — Rendimiento y escalabilidad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR6.1 | No se declara objetivo numérico de latencia; el límite de respuesta es estructural: 20 elementos por defecto y 50 como máximo por página. | NFR6, FR4.3, BR6.3, C4 | `limit` queda acotado a 1–50 en C4 y las consultas usan cursor. |
| NFR6.2 | Las claves de unicidad y las columnas de fecha sirven de base para consultas paginadas sin respuestas ilimitadas. | NFR6, C1, BR6.3 | El esquema no fuerza barridos completos en las lecturas previstas por U3 y U4. |

## NFR7 — Observabilidad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR7.1 | La ruta de salud informa del servicio y de PostgreSQL sin exponer datos personales ni secretos. | NFR7, FR9.1, BR7.4, C4 | `/health` responde 200 solo con API y base disponibles; 503 en caso contrario. |
| NFR7.2 | Los logs identifican operación y resultado sin contraseñas, tokens ni datos personales. | NFR7 | Los nombres de campo sensibles quedan fuera del esquema público y de las vistas. |
| NFR7.3 | Los errores se registran en el servicio y se devuelven al cliente en español, con campo o acción. | NFR7, FR7.1, BR7.1, C4 | El sobre único es `{ error: { code, message, field? } }`. |

## NFR8 — Calidad y pruebas

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR8.1 | TypeScript estricto, ESLint y Prettier se aplican en todo el monorepo. | NFR8, reglas del equipo | `npm run typecheck` y `npm run lint` pasan en CI. |
| NFR8.2 | Contratos compartidos en `packages/contracts` y cadencia `test-after`. | NFR8, C2, reglas del equipo | `npm test` y Vitest de `apps/api` pasan antes del merge. |
| NFR8.3 | La cobertura exigida es 80 % de líneas en `app/src/**` y 80 % de líneas, sentencias y funciones con 70 % de ramas en `apps/api/src/**`, sin `server.ts`. | NFR8, puerta del equipo | Los umbrales no se bajan para hacer pasar una etapa. |

## NFR9 — Despliegue y compatibilidad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR9.1 | El esquema se ejecuta solo en PostgreSQL local con Docker; no hay staging, nube ni túneles. | NFR9, reglas del equipo | `apps/api/docker-compose.yml` levanta `postgres:16-alpine`; no hay configuración remota. |
| NFR9.2 | La API permanece bajo `/api/v1` con cambios solo aditivos; Swagger UI se sirve fuera de producción. | NFR9, C4, reglas del equipo | Un cambio incompatible obliga a `/api/v2`; Swagger no se sirve en producción. |
| NFR9.3 | El esquema y su reversión viajan en el mismo cambio, sin modificar migraciones ya aplicadas. | NFR9, ADR-006, BR7.5 | La migración inicial y su reversión se entregan juntas y la base existente se conserva. |

## NFR10 — Cumplimiento

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR10.1 | El registro exige consentimiento explícito con versión del aviso y fecha de aceptación. | NFR10, FR8.1, BR1.3 | `ConsentRecord` queda asociado a `User` en la misma operación lógica. |
| NFR10.2 | Se aplica minimización: no se persiste correo electrónico y el avatar es solo una referencia de texto. | NFR10, BR2.2, decisión de no añadir email | Ninguna entidad nueva añade datos personales sin requisito que lo justifique. |
| NFR10.3 | El borrado anonimiza de inmediato; el plazo máximo de conservación es 30 días y la decisión adoptada es 0 días. | NFR10, FR8.2, FR8.3, BR7.2, BR7.3 | No queda dato personal accesible desde la API tras completarse la eliminación. |

## Amenazas consideradas

- **Credenciales expuestas**: mitigadas por hash Argon2id, huella SHA-256 del refresh y exclusión de secretos de respuestas y logs.
- **Duplicación concurrente**: mitigada por unicidades de base y operaciones idempotentes.
- **Escalada de autoría**: mitigada por claves foráneas a `User` y reglas de propiedad en U3 y U4.
- **Fuga en borrado**: mitigada por anonimización inmediata y conservación del contenido público sin datos personales.
- **Cambio de esquema irreversible**: mitigado por migración nueva con reversión revisada y autorización en el PR.

## Aplicabilidad a U1

U1 no ejecuta autenticación, rutas ni paginación. Sus requisitos detallados describen las invariantes que el esquema debe hacer posibles y que U3 y U4 consumen. Ningún ID detallado se elimina: lo que U1 no implementa directamente queda como requisito de diseño heredado por las unidades de servicio.
