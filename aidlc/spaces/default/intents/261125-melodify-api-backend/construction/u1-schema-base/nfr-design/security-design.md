# Diseño de seguridad y restricciones NFR — u1-schema-base

> Proveniencia: `security-requirements.md` y `tech-stack-decisions.md` de `nfr-requirements/`; `functional-spec.md`; `contract-summary.md` (C1 y C4); y las reglas activas del espacio. La directiva de `nfr-design` reduce los productos de esta unidad a `security-design.md` y `traceability.json`; por eso las decisiones de rendimiento, escalabilidad, fiabilidad y observabilidad aplicables a U1 quedan consolidadas aquí. U1 es `spec`: no expone rutas ni ejecuta llamadas, pero fija invariantes que U3 y U4 consumen.

## Alcance y límites del diseño

- **Frontera de confianza**: el esquema C1 es propiedad de U1. Solo U3 y U4 abren conexiones a PostgreSQL y lo hacen a través de sus repositorios. La app U5 consume la API `/api/v1` (C4) y no accede a la base.
- **Superficie de U1**: migración inicial, reversión y restricciones. No hay middleware, controladores, pantallas ni llamadas a Spotify.
- **Datos en tránsito**: el despliegue es local, en el portátil y en la misma red local; el backend no recibe credenciales de Spotify y la app conserva el client ID público bajo `EXPO_PUBLIC_SPOTIFY_CLIENT_ID` con PKCE. TLS, HSTS y la cabecera `Strict-Transport-Security` no son objetivos de esta versión porque no hay despliegue remoto; no se introduce una capa de transporte nueva.
- **Datos en reposo**: PostgreSQL local. No hay cifrado de disco gestionado por la aplicación; la protección se apoya en el control de acceso al portátil, la minimización y la separación de secretos fuera del repositorio.
- **Numeración de objetivos**: no se declaran SLO numéricos de latencia ni disponibilidad. `requirements.md` NFR6 y la respuesta A5 lo excluyen; inventar porcentajes sería una promesa falsa para un servicio local sin entornos remotos.

## Decisiones de diseño por NFR

| ID de solución | Decisión de diseño | Alternativa rechazada y motivo |
|---|---|---|
| DS1.1 | `User.passwordHash` es el único campo de credencial y contiene exclusivamente el resultado de Argon2id con `@node-rs/argon2` 2.2.2. La contraseña plano nunca entra en el esquema. | Guardar texto plano o derivaciones reversibles; contradice NFR1 y BR1.2. |
| DS1.2 | Secretos y configuración sensible se leen de variables de entorno validadas en `apps/api/src/config/env.ts`; `.env.example` documenta nombres, nunca valores. El esquema no contiene secretos. | Ficheros de configuración con valores en el repositorio; viola la regla permanente del equipo. |
| DS1.3 | La validación de handle, contraseña, valoración, reseña, comentario y tipo de obra vive en los esquemas Zod compartidos y se repite en el servidor. Las restricciones de base son la última línea de defensa, no la única. | Confiar solo en la validación de la app; C2 declara que el servidor vuelve a comprobar. |
| DS1.4 | Las vistas `UserView` y `OpinionView` excluyen `passwordHash`, `tokenHash` y cualquier dato interno de sesión. Los logs del servicio no incluyen el cuerpo de credenciales ni tokens. | Serializar entidades directamente; filtraría secretos hacia C4 o hacia los logs. |
| DS1.5 | El esquema guarda `Work.externalId` como texto opaco sin campos de token ni secreto de Spotify. La autenticación con Spotify permanece en la app con PKCE y client ID público. | Enviar tokens o el client secret al backend; está prohibido por las reglas del proyecto y por CT-04. |
| DS2.1 | El access token se emite con `expiresIn: 900` (15 minutos) y se valida con un reloj de confianza sin margen de gracia. U1 solo hace posible el campo de huella; U3 implementa la emisión. | Un margen de gracia amplio; cambiaría el significado exacto del contrato. |
| DS2.2 | `RefreshToken.tokenHash` guarda solo SHA-256 del valor plano y es única. El refresh plano aparece únicamente en la respuesta de C4 y no se persiste. | Guardar el refresh en texto plano; aumentaría el impacto de un volcado de base. |
| DS2.3 | `familyId`, `expiresAt` y `revokedAt` sostienen la rotación dentro de una familia. Reutilizar un token rotado revoca toda la familia y obliga a iniciar sesión de nuevo. | Rotar sin familia; no permitiría revocar todos los derivados de forma atómica. |
| DS2.4 | El cierre de sesión revoca la familia completa del refresh actual. Ningún token derivado puede renovar acceso después del cierre. | Revocar solo el token presentado; dejaría sesiones hijas vivas. |
| DS3.1 | U1 no crea operaciones sin límite. El timeout de 10 s de C4 se interpreta como timeout por petición en la app, con reintento manual «Reintentar». Los timeouts internos de PostgreSQL y de las operaciones de servicio quedan para U3 y U4, que los fijarán sobre esta base sin que U1 invente cifras adicionales. | Atribuir los 10 s de C4 a cada consulta interna; sería una lectura incorrecta del contrato y mezclaría dos capas distintas. |
| DS3.2 | El esquema permite transacciones para alta con consentimiento, creación de obra con primera opinión y escrituras idempotentes. La atomicidad se ejecuta en U3 y U4 con Prisma. | Escrituras parciales compensadas a mano; dejaría estados intermedios visibles. |
| DS3.3 | Las unicidades hacen explícito el conflicto: una escritura rechazada no se presenta como aceptada y la app conserva lo escrito ante error según FR7.2. | Silenciar el conflicto o sobrescribir la fila ganadora; perdería la intención del usuario. |
| DS4.1 | PostgreSQL impone unicidad de handle normalizado, opinión por autor y obra, me gusta por par y seguimiento por par. Dos dispositivos que actúan a la vez convergen en una sola fila o en un rechazo controlado. | Resolver duplicados en la app; dos dispositivos podrían crear filas distintas. |
| DS4.2 | `Follow` incluye `followerId <> followeeId`, de modo que el auto-seguimiento se rechaza en la base. | Confiar solo en el botón de la pantalla; una petición directa podría eludirlo. |
| DS4.3 | Las claves únicas y las operaciones idempotentes hacen que reenviar la misma acción no añada efectos. `Comment.idempotencyKey` es opcional en C4; cuando no se envía, el resultado de un reenvío sin clave no puede garantizarse como el mismo comentario y ese límite se documenta en U4. | Crear unicidad global sobre comentarios sin clave; cambiaría el significado de C4 y rechazaría comentarios legítimos. |
| DS5.1 | `Work.externalId` se conserva como texto sin normalizar; `workId` compone tipo e ID sin transformar caso, longitud ni ceros a la izquierda. | Convertir el ID a minúsculas o a número; destruiría identificadores de Spotify opacos. |
| DS5.2 | El handle se normaliza a minúsculas y se guarda en esa forma; la unicidad de base opera sobre el valor normalizado. | Comparar en la app con `toLowerCase` sin restricción de base; `Ana` y `ana` podrían coexistir por concurrencia. |
| DS5.3 | Todas las columnas temporales son `timestamptz`, incluidas `createdAt`, `updatedAt`, `deletedAt`, `expiresAt` y `acceptedAt`. | `timestamp without time zone`; mezclaría instantes de distintos dispositivos sin offset. |
| DS5.4 | Los cursores de C3 y C4 se apoyan en `createdAt` más `id` o una clave estable para desempatar. El orden es descendente por fecha. | Ordenar solo por fecha; dos filas con el mismo instante podrían saltarse o repetirse al paginar. |
| DS5.5 | Los límites de reseña y comentario se validan sobre caracteres visibles en U3 y U4, para contar emoji y marcas combinantes como un solo carácter. | Contar unidades de código UTF-16; daría longitudes distintas según el dispositivo. |
| DS6.1 | El límite estructural es 20 elementos por defecto y 50 como máximo por página en C4. No se declara latencia objetivo porque no hay medición acordada ni volumen remoto. | Prometer p99 o un SLO porcentual; sería una cifra arbitraria sin evidencia. |
| DS6.2 | Las unicidades y las columnas de fecha sirven de índices naturales para las lecturas paginadas previstas. No se introduce caché, Redis ni materializaciones. | Añadir Redis o vistas materializadas; aumentaría la complejidad sin un objetivo medible y NFR6.3 lo rechaza. |
| DS7.1 | La comprobación de salud de C4 verifica proceso y PostgreSQL y responde 200 solo si ambos están disponibles; 503 en caso contrario. No devuelve datos de cuentas ni secretos. | Una respuesta superficial sin comprobar la base; daría una señal engañosa. |
| DS7.2 | Los logs correlacionan operación y resultado con identificadores técnicos opacos; nunca incluyen contraseñas, hashes, refresh tokens ni datos personales. | Registrar el cuerpo de la petición; expondría credenciales en caso de error. |
| DS7.3 | El sobre único de error es `{ error: { code, message, field? } }`, con mensaje en español y campo o acción cuando corresponde. La capa de servicio registra el detalle técnico y la app muestra «Reintentar» cuando el fallo es transitorio. | Devolver códigos técnicos o mensajes en inglés; contradice las reglas de interfaz y BR7.1. |
| DS8.1 | TypeScript estricto, ESLint y Prettier se ejecutan como puertas de CI antes del merge. U1 no genera código TypeScript, pero hereda la puerta para U3 y U4. | Relajar reglas para acelerar una entrega; el equipo las afirmó como obligatorias. |
| DS8.2 | Los contratos viven en `packages/contracts` y la cadencia es `test-after`: se implementa una capa y después se escriben y ejecutan sus pruebas antes de la siguiente. | Probar solo al final; perdería la evidencia por capa exigida por el equipo. |
| DS8.3 | La cobertura exigida es 80 % de líneas en `app/src/**` y 80 % de líneas, sentencias y funciones con 70 % de ramas en `apps/api/src/**`, sin `server.ts`. Los umbrales no se bajan para pasar una etapa. | Ajustar umbrales al resultado; convertiría la puerta en una sugerencia. |
| DS9.1 | PostgreSQL 16 corre en `postgres:16-alpine` mediante `apps/api/docker-compose.yml` en el portátil. No hay staging, nube ni túnel. | Un servicio gestionado remoto; contradice la regla permanente de despliegue. |
| DS9.2 | La API permanece bajo `/api/v1` con cambios solo aditivos; un cambio incompatible obliga a `/api/v2`. Swagger UI se sirve solo fuera de producción. | Reescribir contratos en la misma versión; rompería a los dos dispositivos que consumen la app. |
| DS9.3 | La migración inicial y su reversión viajan juntas en el mismo cambio. Ninguna migración aplicada se edita; los cambios posteriores son migraciones nuevas con reversión revisada y autorizada en el PR. | Recrear el volumen o editar una migración aplicada; no ofrecería vuelta atrás documentada. |
| DS10.1 | `ConsentRecord` queda asociado a `User` en la misma operación lógica de registro, con `noticeVersion` y `acceptedAt`. La cuenta no puede crearse sin ese registro en WF-2. | Registrar el consentimiento después del alta; dejaría una ventana sin evidencia. |
| DS10.2 | Se aplica minimización: no hay correo electrónico en el esquema y `avatarUrl` es solo una referencia de texto. Ninguna entidad añade dato personal sin requisito que lo justifique. | Añadir email para «futuro»; ampliaría la superficie sin necesidad. |
| DS10.3 | El borrado anonimiza de inmediato: llaves del handle, nombre «Cuenta eliminada», biografía y avatar limpios, `passwordHash` inutilizable y `deletedAt`. El plazo máximo de conservación es 30 días y la decisión adoptada es 0 días. No queda dato personal accesible desde la API. | Eliminar las opiniones ajenas o mantener el handle original; destruiría contenido de otras personas o conservaría identidad. |

## Patrones considerados y no aplicados en U1

| Patrón | Decisión | Motivo |
|---|---|---|
| Circuit breaker | No se aplica en U1 | No hay llamadas a servicios externos ni procesos que abrir/cerrar circuitos en una unidad `spec`. U3 y U4 pueden evaluarlo si aparece una dependencia real. |
| Bulkhead | No se aplica en U1 | No hay grupos de hilos ni pools por dependencia que aislar; el único recurso compartido es PostgreSQL local. |
| Retry con backoff | No se aplica en U1 | C4 define reintento manual en la app. Los reintentos automáticos de escrituras pertenecen a U3/U4 y deben exigir idempotencia. |
| Caché de respuestas | Rechazado por NFR6.3 | Sin objetivo de latencia ni volumen remoto, una caché añadiría invalidación y datos potencialmente obsoletos. |
| Sharding, réplicas de lectura y CQRS | Rechazado | El despliegue es una sola base local; no hay particionado ni demanda que lo justifique. |
| Failover y multi-región | Rechazado | No hay entornos remotos, regiones ni promesa de disponibilidad; sería arquitectura ficticia. |
| Trazas distribuidas | Diferido a U3/U4 | U1 no produce peticiones; los logs de operación y resultado bastan para esta unidad. |

## Consecuencias para las unidades que consumen C1

- U3 debe implementar Argon2id, emisión y validación JWT, rotación de refresh, transacciones y paginación con cursor apoyándose en las columnas y restricciones de U1.
- U4 debe reutilizar el cursor y las vistas de U3 para comentarios, me gusta, seguidores, seguidos y actividad, sin reimplementar validaciones de cuenta ni de opinión.
- La app U5 aplica el timeout de 10 s por petición y el reintento manual; no debe interpretar los 10 s como plazo de una consulta interna.
- Los dos hallazgos abiertos de `functional-design` siguen visibles para el gate final: el estado `eliminada` de `ConsentRecord` sin evidencia posterior y la opcionalidad de `idempotencyKey` en BR4.3. Este diseño no los reescribe y no los usa para relajar NFR1, NFR4 ni NFR10.

## Verificación aplicable a esta unidad

- La corrección del esquema y de su reversión se verifica sobre PostgreSQL local con `TEST_DATABASE_URL` en las pruebas de Vitest de `apps/api`, sin servicios externos.
- La demostración de extremo a extremo sigue siendo manual: crear cuenta, publicar, comentar, dar me gusta y seguir desde un dispositivo, y ver el contenido en el segundo dispositivo de la misma red local.
- `npm run typecheck`, `npm run lint`, `npm test` y la suite de `apps/api` permanecen como puertas de CI; ninguna se salta por tratarse de una unidad de solo especificación.
