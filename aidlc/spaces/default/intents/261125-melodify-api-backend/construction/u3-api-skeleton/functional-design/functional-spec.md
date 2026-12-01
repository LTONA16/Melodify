# Especificación funcional — u3-api-skeleton

> El comportamiento del tramo del esqueleto definido en `unit-of-work.md` §U3 `u3-api-skeleton`, contado como secuencias y transiciones. Es la fuente de verdad de los flujos y de los ciclos de vida de este tramo: las formas de dato están en `entities.md` y las decisiones en `rules.md`, que se citan aquí por su identificador. Los diagramas de relaciones y la tabla de reglas al final son vistas derivadas de esos dos documentos.

## Historias que implementa

| Historia | Criterios que atiende el servidor | Dónde se ve |
|---|---|---|
| **US1.1 — Crear cuenta real** | AC1.1.1, AC1.1.2, AC1.1.3 | W1 |
| **US1.2 — Acceder y renovar sesión** | AC1.2.1, AC1.2.2, AC1.2.3 | W2, W3, SM1 |
| **US1.3 — Cerrar sesión** | AC1.3.1, AC1.3.2 | W4, SM1 |
| **US3.1 — Publicar opinión sobre una obra** | AC3.1.1, AC3.1.2, AC3.1.3, AC3.1.4 | W5 |
| **US3.3 — Leer opiniones** | AC3.3.1, AC3.3.2 (AC3.3.3 es de U5) | W6 |
| **US5.1 — Ver feed global** | AC5.1.1, AC5.1.2, AC5.1.3 | W7 |
| **US6.2 — Consentimiento, rectificación y borrado** | AC6.2.1 (AC6.2.2 y AC6.2.3 son de U4) | W1 |
| **US7.1 — Errores comprensibles y acciones seguras** | AC7.1.1, AC7.1.2, AC7.1.3 (la presentación en pantalla es de U5) | W1–W8, BR6.1, BR7.2 |
| **US7.2 — Fallo del servicio y verificación de salud** | AC7.2.1 (AC7.2.2 y AC7.2.3 son de U5) | W8 |

## Superficie del tramo

| Método y ruta | Autenticación | Flujo | Estado actual en `apps/api` |
|---|---|---|---|
| `POST /api/v1/auth/register` | pública | W1 | existe |
| `POST /api/v1/auth/login` | pública | W2 | existe |
| `POST /api/v1/auth/refresh` | pública | W3 | existe |
| `POST /api/v1/auth/logout` | pública (lleva el refresh) | W4 | existe |
| `POST /api/v1/opinions` | Bearer | W5 | **falta** |
| `GET /api/v1/opinions/{id}` | Bearer | W6 | **falta** |
| `GET /api/v1/works/{type}/{externalId}/opinions` | Bearer | W6 | **falta** |
| `GET /api/v1/feed` | Bearer | W7 | **falta** |
| `GET /api/v1/health` | pública | W8 | existe |

## Flujos

### W1 — Registro de cuenta

1. La petición llega con `handle`, `password`, `displayName` y `consentAccepted`. El cuerpo se valida contra el esquema compartido antes de tocar el dominio.
2. El `handle` se recorta y se pasa a minúsculas (**BR1.1**).
3. Se comprueban el formato del `handle` (**BR1.3**), los límites de la contraseña (**BR1.5**) y la afirmación del consentimiento (**BR1.6**). Un fallo devuelve `422` con el campo responsable y termina aquí.
4. La contraseña se deriva con Argon2id (**BR1.2**).
5. En una sola transacción se escribe la cuenta y su evidencia de consentimiento con la versión del aviso vigente y el instante de aceptación (**BR1.6**). La unicidad del `handle` la impone la base (**BR1.4**).
6. Si la base rechaza el `handle` por duplicado, se devuelve `409` con `field: "handle"` y no se crea cuenta (**BR1.4**). Cualquier otro fallo de la transacción no deja ni cuenta ni evidencia.
7. Se emite la sesión completa —token de acceso de 15 minutos y refresh de 30 días— y se responde `201` con la vista de sesión y la vista pública de la cuenta (**S3**, **BR2.1**).

### W2 — Acceso

1. La petición llega con `handle` y `password` y se valida contra el esquema compartido, que exige el formato del `handle` (decisión heredada Q2).
2. El `handle` se normaliza (**BR1.1**) y se busca la cuenta.
3. La contraseña se compara con su derivación. Un `handle` inexistente, una contraseña equivocada y una cuenta anonimizada producen la misma respuesta: `401` con mensaje en español, sin distinguir cuál de las tres ocurrió (**BR2.1**, **BR6.1**).
4. Con credenciales válidas se emiten el token de acceso y el refresh, se guarda solo la derivación de este último y se responde `200` con la vista de sesión (**BR2.1**).
5. La ruta está limitada por IP y ventana (**decisión heredada Q3**): al superar el límite se responde `429` con el mismo sobre de error.

### W3 — Renovación rotatoria

1. La petición llega con el refresh y se busca su derivación.
2. Si no existe, está revocado o ha caducado, se responde `401` y no se emite nada (**BR2.2**, **BR2.6**).
3. Si el refresh presentado ya había sido rotado, se revoca toda su familia y se responde `401` pidiendo volver a entrar (**BR2.4**).
4. Si está vigente, se marca revocado y se emite un refresh nuevo con el mismo `familyId` más un token de acceso nuevo (**BR2.3**). La respuesta es la misma vista de sesión del acceso.
5. La rotación es la que hace que un refresh robado sirva una sola vez: la segunda vez que se presente, quema la familia.

### W4 — Cierre de sesión

1. La petición llega con el refresh.
2. Se revoca la familia completa de ese refresh (**BR2.5**).
3. Se responde `204` sin cuerpo. Si el refresh ya estaba revocado o no existe, la respuesta es la misma: el cierre no revela si el token existía (**S4**).

### W5 — Publicar una opinión

1. La petición llega autenticada, con `work` (tipo, ID externo, título y artista), `rating` y `text`.
2. Se valida la obra: tipo reconocido e ID externo no vacío, sin normalizar el ID (**BR3.1**).
3. Se validan la valoración y la reseña (**BR3.2**). Un fallo devuelve `422` con `field: "rating"` o `field: "text"` y no se escribe nada.
4. En una transacción se resuelve la obra: si `type` + `externalId` ya existen, se reutiliza la fila sin reescribir título ni artista; si no, se crea con los valores recibidos (**BR3.3**, **S2**).
5. Se crea la opinión con autor, obra, valoración en décimas y reseña (**BR3.3**). La unicidad por autor y obra la impone la base (**BR3.4**).
6. Si la base rechaza por duplicado, se devuelve `409` con mensaje en español y no se crea una segunda opinión (**BR3.4**). Si falla la transacción, no queda obra huérfana.
7. Se responde `201` con la vista de opinión completa y sin secretos (**BR3.5**).

### W6 — Leer opiniones

1. **Una opinión:** la petición llega autenticada con el identificador. Si existe, se responde `200` con la vista completa —autor público, obra, valoración, reseña, fechas y contadores—; si no, `404` con mensaje en español (**BR4.1**).
2. **Las de una obra:** la petición llega con el tipo, el ID externo y, opcionalmente, cursor y límite. Se valida el tipo y el ID (**BR4.2**), se valida el cursor si viene (**BR5.3**) y se devuelve una página con el mismo orden y la misma forma que el feed (**BR4.2**, **BR5.2**).
3. Una obra sin opiniones devuelve `200` con lista vacía y `nextCursor` nulo: la app es la que escribe «todavía no hay contenido» (**BR4.3**).

### W7 — Feed global

1. La petición llega autenticada, con cursor y límite opcionales.
2. Sin autenticación se responde `401` (**BR5.1**).
3. Se valida el límite: ausente usa 20, entre 1 y 50 se respeta, fuera de rango devuelve `422` con `field: "limit"` (**BR5.2**).
4. Se valida el cursor: un cursor que no se puede decodificar devuelve `422` con `field: "cursor"`, nunca una página vacía (**BR5.3**, **BR5.4**).
5. Se devuelven las opiniones de todas las cuentas, sin filtrar por seguimientos, ordenadas por fecha de creación descendente con el identificador como desempate, y el cursor del último elemento cuando queda más contenido (**BR5.1**, **BR5.2**).
6. El recorrido que demuestra el esqueleto termina aquí: la opinión publicada en el dispositivo A aparece en el dispositivo B aunque B no siga a A (**AC5.1.1**).

### W8 — Salud

1. La petición llega sin autenticación.
2. Se ejecuta una sonda de base con tiempo límite (**BR7.1**).
3. Si la base responde, se devuelve `200`; si no responde o tarda más que el límite, se devuelve `503` con sobre de error en español que dice que la base no está disponible (**BR7.1**).
4. La ruta nunca responde `200` con la base caída, y nunca expone el detalle técnico del fallo.

## Ciclos de vida

### SM1 — Refresh token y su familia

Un refresh nace con una familia, vive hasta que se rota, se revoca o caduca, y no vuelve a servir. La familia es la unidad de revocación: quemar un eslabón quema la cadena.

```mermaid
stateDiagram-v2
    [*] --> Vigente: se emite al registrar o al entrar
    Vigente --> Rotado: se renueva (BR2.3)
    Rotado --> Vigente: el nuevo eslabón de la misma familia
    Vigente --> Revocado: cierre de sesión (BR2.5)
    Rotado --> Revocado: reutilización detectada, se revoca la familia (BR2.4)
    Vigente --> Caducado: 30 días (BR2.2)
    Revocado --> [*]
    Caducado --> [*]
```

Text fallback: un refresh emitido queda vigente; al renovarse se marca rotado y su sucesor hereda la familia y queda vigente; el cierre de sesión revoca; la reutilización de un eslabón rotado revoca la familia entera; a los 30 días caduca. Ni revocado ni caducado vuelven a estado vigente.

Estados y lo que permiten:

| Estado | Renueva | Cierra sesión | Vuelve a servir |
|---|---|---|---|
| Vigente | sí, y pasa a Rotado | sí, y pasa a Revocado | — |
| Rotado | no: revoca la familia (BR2.4) | responde `204` sin efecto | nunca |
| Revocado | no (BR2.6) | responde `204` sin efecto | nunca |
| Caducado | no (BR2.2) | responde `204` sin efecto | nunca |

### SM2 — Opinión

La opinión de este tramo nace y se lee. La edición pertenece a U4 y se marca aquí solo para que la frontera quede explícita.

```mermaid
stateDiagram-v2
    [*] --> Inexistente
    Inexistente --> Publicada: publicar con obra, valoración y reseña válidas (BR3.3)
    Publicada --> Publicada: se lee (BR4.1, BR4.2)
    Publicada --> Editada: edición de la cuenta autora (U4, FR3.3)
    Editada --> Editada: se lee
    Publicada --> [*]: anonimización al borrar la cuenta (U4, FR3.6)
```

Text fallback: una opinión no existe hasta que su autora la publica con una obra, una valoración y una reseña válidas; desde ahí se lee cuantas veces haga falta sin cambiar de estado; U4 añade la edición, que conserva autor y fecha de creación, y la anonimización que la retira al borrarse la cuenta.

## Máquina de la sesión vista desde la app

El tramo no tiene sesión de servidor: cada petición autenticada demuestra su token. Lo que sí tiene estados es el par de tokens que la app sostiene, y el servicio los fuerza así:

| Situación de la app | Lo que responde el servicio | Lo que la app debe hacer (U5) |
|---|---|---|
| Token de acceso vigente | la operación | nada especial |
| Token de acceso caducado | `401` (BR2.2) | renovar y reintentar la misma operación |
| Refresh vigente | par nuevo (BR2.3) | guardar el par y reintentar |
| Refresh rotado reutilizado | `401` y familia quemada (BR2.4) | volver a la pantalla de acceso |
| Refresh caducado o revocado | `401` (BR2.6) | volver a la pantalla de acceso |

## Vista derivada — relaciones entre entidades

Derivada de `entities.md`, que es la fuente de verdad de las formas.

```mermaid
erDiagram
    User ||--o{ Opinion : escribe
    User ||--o{ RefreshToken : posee
    User ||--|| ConsentRecord : acepta
    Work ||--o{ Opinion : recibe

    User {
        uuid id PK
        text handle UK
        text displayName
        text passwordHash
        text bio
        text avatarUrl
        instant createdAt
        instant updatedAt
        instant deletedAt
    }
    RefreshToken {
        uuid id PK
        uuid userId FK
        text tokenHash UK
        uuid familyId
        instant expiresAt
        instant revokedAt
        instant createdAt
    }
    ConsentRecord {
        uuid id PK
        uuid userId FK
        text noticeVersion
        instant acceptedAt
    }
    Work {
        text workId PK
        enum type
        text externalId
        text title
        text artist
        instant createdAt
    }
    Opinion {
        uuid id PK
        uuid authorId FK
        text workId FK
        integer rating
        text text
        instant createdAt
        instant updatedAt
    }
```

Text fallback: una cuenta escribe muchas opiniones y posee muchos refresh tokens, y acepta exactamente una evidencia de consentimiento; una obra recibe muchas opiniones; cada opinión pertenece a una cuenta y a una obra a la vez.

## Vista derivada — reglas por flujo

Derivada de `rules.md`, que es la fuente de verdad de la lógica.

| Flujo | Reglas que aplica |
|---|---|
| W1 registro | BR1.1, BR1.2, BR1.3, BR1.4, BR1.5, BR1.6, BR2.1, BR6.1 |
| W2 acceso | BR1.1, BR2.1, BR2.2, BR6.1 |
| W3 renovación | BR2.2, BR2.3, BR2.4, BR2.6, BR6.1 |
| W4 cierre | BR2.5, BR6.1 |
| W5 publicación | BR3.1, BR3.2, BR3.3, BR3.4, BR3.5, BR6.1, BR6.2 |
| W6 lectura | BR4.1, BR4.2, BR4.3, BR5.2, BR5.3, BR6.1, BR6.3 |
| W7 feed | BR5.1, BR5.2, BR5.3, BR5.4, BR6.1 |
| W8 salud | BR7.1, BR7.2 |
| Toda respuesta | BR6.1, BR6.3 |
| Todo registro | BR7.2 |

## Fronteras con otras unidades

- **U1 (`u1-schema-base`)** — este tramo no altera el esquema: usa las tablas ya creadas y no añade migración.
- **U2 (`u2-contracts`)** — la forma de toda petición y respuesta la fija el paquete compartido. Desviación anotada: el OpenAPI de `contract-summary.md` declara `OpinionView.id` y `author: UserView`, mientras el paquete publicado declara `opinionId` y `author: AuthorView`, con `likedByMe` e `isOwn` añadidos y `work` obligatorio. **Vigente: el paquete**, porque ya está construido y revisado; U4 debe implementar esa forma y no la del OpenAPI.
- **U4 (`u4-api-social`)** — consume las vistas de cuenta y opinión y el cursor de este tramo (C3); no los reimplementa. Los contadores de me gusta y comentarios que la vista de opinión publica se derivan de filas de U4: mientras U4 no exista, el tramo los devuelve en cero.
- **U5 (`u5-app-adapter`)** — consume estas rutas y traduce cada `401` de la tabla de sesión a renovación silenciosa o a vuelta al acceso; los estados de pantalla, el respaldo local y los mensajes con «Reintentar» son suyos.
