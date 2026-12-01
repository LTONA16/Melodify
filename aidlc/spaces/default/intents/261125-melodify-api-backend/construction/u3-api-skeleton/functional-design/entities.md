# Modelo de entidades — u3-api-skeleton

> Las cinco entidades que este tramo posee: las tres de `AccountComponent` y las dos de `OpinionComponent` (`components.md` §Entity Ownership). Las formas físicas ya existen en `apps/api/prisma/schema.prisma` y no cambian aquí; este documento fija el significado, las restricciones y las relaciones que las reglas de `rules.md` dan por ciertas. Los tipos son lógicos, no de un motor concreto.

```yaml
entities:
  - name: User
    description: >
      Una cuenta real de Melodify. Es la identidad que se registra, entra, renueva
      sesión y publica; el perfil público se deriva de aquí.
    owner: AccountComponent
    identifier: id
    attributes:
      - name: id
        type: uuid
        required: true
        unique: true
        generated: true
        description: Identificador interno y estable; nunca se deriva del handle.
      - name: handle
        type: text
        required: true
        unique: true
        uniqueScope: case-insensitive
        minLength: 3
        maxLength: 30
        allowedValues: "[a-z0-9_]"
        normalization: lowercase-before-write
        description: >
          Identificador público estable. Se compara y se guarda en minúsculas, así
          que `Ana` y `ana` son el mismo handle y no pueden coexistir.
      - name: displayName
        type: text
        required: true
        minLength: 1
        maxLength: 40
        constraints:
          - "no puede quedar vacío ni ser solo espacios tras recortar"
        description: Nombre visible; el máximo lo fija la columna, no los requisitos.
      - name: passwordHash
        type: text
        required: true
        unique: false
        description: >
          Única representación de la contraseña que se persiste: derivación Argon2id
          con sal incluida. La contraseña en claro no se guarda, no se registra y no
          se devuelve.
      - name: bio
        type: text
        required: false
        nullable: true
        default: null
        description: >
          Biografía opcional. Los requisitos no fijan máximo; una cadena vacía o solo
          espacios se guarda como ausencia (null), no como texto vacío.
      - name: avatarUrl
        type: text
        required: false
        nullable: true
        default: null
        description: >
          Referencia de texto al avatar, nunca un archivo alojado en el servicio (A3).
          El servicio no descarga ni valida que la URL responda.
      - name: createdAt
        type: instant
        required: true
        generated: true
        description: Instante de creación, con offset.
      - name: updatedAt
        type: instant
        required: true
        generated: true
        description: Instante de la última modificación de la cuenta.
      - name: deletedAt
        type: instant
        required: false
        nullable: true
        default: null
        description: >
          Marca de anonimización. La escribe U4 al borrar la cuenta; U3 solo la lee
          para no admitir sesión de una cuenta anonimizada.
    constraints:
      - id: EC-U1
        statement: "El handle es único de forma case-insensitive en toda la base."
      - id: EC-U2
        statement: "passwordHash nunca viaja en una respuesta ni aparece en un log."
      - id: EC-U3
        statement: "Una cuenta con deletedAt no nula no obtiene sesión nueva."
    relationships:
      - name: opinions
        target: Opinion
        cardinality: 1..N
        direction: User a Opinion
        description: Las opiniones que la cuenta escribió.
      - name: refreshTokens
        target: RefreshToken
        cardinality: 1..N
        direction: User a RefreshToken
        description: Las sesiones emitidas y su historia de rotación.
      - name: consentRecord
        target: ConsentRecord
        cardinality: 1..1
        direction: User a ConsentRecord
        description: La evidencia de consentimiento del registro.

  - name: RefreshToken
    description: >
      Una credencial de renovación emitida a una cuenta. Se guarda solo su derivación
      y forma una familia: cada renovación rota el token y cualquier reutilización de
      uno ya rotado revoca la familia entera.
    owner: AccountComponent
    identifier: id
    attributes:
      - name: id
        type: uuid
        required: true
        unique: true
        generated: true
      - name: userId
        type: uuid
        required: true
        references: User.id
        description: Cuenta dueña de la sesión.
      - name: tokenHash
        type: text
        required: true
        unique: true
        description: >
          Derivación unidireccional (SHA-256) del valor entregado al cliente. El valor
          plano del refresh no se persiste en ningún sitio.
      - name: familyId
        type: uuid
        required: true
        description: >
          Identifica la cadena de rotaciones de una misma sesión. Revocar una familia
          invalida todos sus eslabones a la vez.
      - name: expiresAt
        type: instant
        required: true
        description: "Instante de caducidad; se fija al emitir como instante de emisión más 30 días."
      - name: revokedAt
        type: instant
        required: false
        nullable: true
        default: null
        description: Instante de revocación; nulo mientras el token sirve.
      - name: createdAt
        type: instant
        required: true
        generated: true
    constraints:
      - id: EC-R1
        statement: "Un token caducado (expiresAt en el pasado) no renueva, aunque no esté revocado."
      - id: EC-R2
        statement: "Un token revocado no renueva nunca más."
      - id: EC-R3
        statement: "Reutilizar un token ya rotado revoca todos los tokens de su familyId."
      - id: EC-R4
        statement: "El valor plano del refresh no se persiste, no se registra y no se devuelve fuera de la respuesta de sesión."
    relationships:
      - name: user
        target: User
        cardinality: 1..1
        direction: RefreshToken a User
        description: La cuenta que renovó con este token.

  - name: ConsentRecord
    description: >
      La evidencia de que la cuenta aceptó el aviso de privacidad en el momento del
      registro, con la versión del aviso y la fecha. Es la prueba que sostiene el
      tratamiento de datos; se elimina con la cuenta.
    owner: AccountComponent
    identifier: id
    attributes:
      - name: id
        type: uuid
        required: true
        unique: true
        generated: true
      - name: userId
        type: uuid
        required: true
        unique: true
        references: User.id
        description: Una sola evidencia por cuenta.
      - name: noticeVersion
        type: text
        required: true
        description: Versión del aviso aceptado; queda fijada para siempre.
      - name: acceptedAt
        type: instant
        required: true
        generated: true
        description: Instante de aceptación, con offset.
    constraints:
      - id: EC-C1
        statement: "No existe cuenta sin evidencia de consentimiento: ambas se escriben en la misma transacción."
      - id: EC-C2
        statement: "La evidencia no se actualiza: una nueva versión del aviso no reescribe la aceptación anterior."
    relationships:
      - name: user
        target: User
        cardinality: 1..1
        direction: ConsentRecord a User

  - name: Work
    description: >
      Una obra musical, identificada por su tipo y un ID externo opaco de Spotify. El
      título y el artista son caché de presentación que el cliente envía con la primera
      opinión; no se reescriben. El servicio no consulta Spotify ni guarda tokens.
    owner: OpinionComponent
    identifier: workId
    attributes:
      - name: workId
        type: text
        required: true
        unique: true
        maxLength: 128
        derivedFrom: "type + externalId"
        description: >
          Composición opaca de tipo e ID externo; es la clave que expone el contrato y
          la que usa el cliente para referirse a la obra.
      - name: type
        type: enum
        required: true
        allowedValues: [cancion, album, artista]
        description: Naturaleza de la obra.
      - name: externalId
        type: text
        required: true
        maxLength: 100
        constraints:
          - "se conserva tal cual: mayúsculas, ceros a la izquierda y longitud exacta"
        description: ID externo opaco; el servicio no lo normaliza ni lo resuelve.
      - name: title
        type: text
        required: true
        maxLength: 300
        description: Título tal como lo envió el cliente con la primera opinión.
      - name: artist
        type: text
        required: true
        maxLength: 200
        description: Artista tal como lo envió el cliente con la primera opinión.
      - name: createdAt
        type: instant
        required: true
        generated: true
        description: Instante en que la obra entró en la base, con la primera opinión.
    constraints:
      - id: EC-W1
        statement: "type + externalId identifica la obra; dos opiniones sobre la misma obra comparten fila."
      - id: EC-W2
        statement: "Título y artista se escriben una sola vez y no se actualizan después."
      - id: EC-W3
        statement: "externalId no se normaliza: dos IDs que difieren en caso son dos obras distintas."
    relationships:
      - name: opinions
        target: Opinion
        cardinality: 1..N
        direction: Work a Opinion

  - name: Opinion
    description: >
      Lo que una cuenta opina sobre una obra: una valoración y una reseña. Una sola por
      autor y obra. Es el contenido que el feed global lista y el que el segundo
      dispositivo lee.
    owner: OpinionComponent
    identifier: id
    attributes:
      - name: id
        type: uuid
        required: true
        unique: true
        generated: true
      - name: authorId
        type: uuid
        required: true
        references: User.id
        description: Cuenta autora; no cambia nunca, ni al editar.
      - name: workId
        type: text
        required: true
        references: Work.workId
        description: Obra opinada; no cambia nunca, ni al editar.
      - name: rating
        type: integer
        required: true
        unit: décimas
        min: 5
        max: 50
        step: 5
        constraints:
          - "en la API se expresa como número de 0,5 a 5 en pasos de 0,5; se guarda multiplicado por 10"
        description: Valoración en décimas (ADR-001), para no perder medias estrellas.
      - name: text
        type: text
        required: true
        minLength: 1
        maxLength: 2000
        constrainedBy: visible-characters
        constraints:
          - "se mide en caracteres visibles: emoji, marcas combinantes y saltos de línea cuentan como uno"
          - "no puede ser solo espacios ni solo saltos de línea"
        description: Reseña escrita por la cuenta.
      - name: createdAt
        type: instant
        required: true
        generated: true
        description: Instante de publicación; no cambia al editar.
      - name: updatedAt
        type: instant
        required: true
        generated: true
        description: Instante de la última edición; igual a createdAt mientras no se edite.
    constraints:
      - id: EC-O1
        statement: "Existe como máximo una opinión por par (authorId, workId)."
      - id: EC-O2
        statement: "Editar no cambia authorId, workId ni createdAt."
      - id: EC-O3
        statement: "Una valoración o reseña inválida no se guarda: la fila anterior sigue vigente."
    relationships:
      - name: author
        target: User
        cardinality: 1..1
        direction: Opinion a User
        description: Cuenta que la escribió.
      - name: work
        target: Work
        cardinality: 1..1
        direction: Opinion a Work
        description: Obra opinada y su caché de presentación.

relationships:
  - from: User
    to: Opinion
    cardinality: 1..N
    direction: una cuenta escribe muchas opiniones; cada opinión tiene una cuenta
  - from: User
    to: RefreshToken
    cardinality: 1..N
    direction: una cuenta acumula sesiones; cada token pertenece a una cuenta
  - from: User
    to: ConsentRecord
    cardinality: 1..1
    direction: una cuenta tiene una evidencia de consentimiento
  - from: Work
    to: Opinion
    cardinality: 1..N
    direction: una obra reúne muchas opiniones; cada opinión señala una obra
```

## Resumen

Cinco entidades, dos ciclos de vida. `User`, `RefreshToken` y `ConsentRecord` sostienen la identidad y la sesión: la cuenta se crea con su evidencia de consentimiento en la misma transacción, y la sesión vive como una familia de tokens que rota en cada renovación. `Work` y `Opinion` sostienen el contenido: la obra es una caché de presentación que se escribe una vez, y la opinión es el contenido central, único por autor y obra, con la valoración guardada en décimas y la reseña medida en caracteres visibles.

Tres decisiones de forma conviene tener presentes al leer `rules.md`:

- **El handle es la identidad pública, el id es la interna.** Todo lo que el cliente ve de una cuenta se resuelve por handle; el id nunca se deriva del handle ni se expone como identificador de perfil.
- **La obra no se actualiza.** Título y artista entran con la primera opinión y se quedan; una discrepancia posterior se ignora en lugar de reescribir la fila (S2).
- **La valoración viaja como número y se guarda como entero.** La API acepta 0,5 a 5 en pasos de 0,5; la base guarda décimas, así que 0,5 se guarda como 5 y 5 como 50.

`Like`, `Comment` y `Follow` no aparecen aquí: pertenecen a `EngagementComponent` y `FollowComponent`, que son U4. Este tramo los referencia solo por el contador que el feed necesita, y ese contador se deriva de sus filas cuando U4 las cree.
