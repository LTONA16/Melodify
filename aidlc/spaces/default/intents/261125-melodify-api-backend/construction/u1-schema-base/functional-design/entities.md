# Modelo de entidades — u1-schema-base

> Proveniencia: `unit-of-work.md` (U1 y C1), `unit-of-work-story-map.md` (unidad habilitadora sin historias propias), `requirements.md` (FR y NFR), `components.md` (ocho componentes y propiedad de entidades) y `contract-summary.md` (C1 y C4). Las decisiones `decisions.md` ADR-001 a ADR-006 se aplican sin reabrirlas.

```yaml
entities:
  - id: ENT-001
    name: User
    description: Cuenta real con identidad pública, credencial secreta y estado de borrado.
    attributes:
      - name: id
        logicalType: identifier
        required: true
        unique: true
        constraints: [opaque, stable]
      - name: handle
        logicalType: text
        required: true
        unique: true
        min: 3
        max: 30
        allowedValues: "letras minúsculas, dígitos y guion bajo"
        constraints:
          - "se normaliza a minúsculas antes de escribir"
          - "unicidad comparada sin distinción de mayúsculas"
          - "identificador público estable"
          - "se sustituye por un marcador irreversible al anonimizar"
      - name: displayName
        logicalType: text
        required: true
        constraints: [nonblank]
      - name: bio
        logicalType: text
        required: false
        constraints: [visible-character-length]
      - name: avatarUrl
        logicalType: textReference
        required: false
        constraints: ["referencia de texto", "sin subida de archivos"]
      - name: passwordHash
        logicalType: secretHash
        required: true
        constraints: ["Argon2id", "nunca se devuelve", "se vuelve inutilizable al anonimizar"]
      - name: createdAt
        logicalType: instant
        required: true
        constraints: [stored-with-offset]
      - name: updatedAt
        logicalType: instant
        required: true
        constraints: [stored-with-offset]
      - name: deletedAt
        logicalType: instant
        required: false
        constraints: [stored-with-offset]
    entityConstraints:
      - "Una sola cuenta por handle normalizado, aunque la entrada original use otra capitalización."
      - "Después del borrado no queda handle original, biografía, avatar ni hash de contraseña accesible."
    relationships:
      - { to: RefreshToken, cardinality: "1 a 0..*", via: userId, direction: "User -> RefreshToken" }
      - { to: ConsentRecord, cardinality: "1 a 0..1", via: userId, direction: "User -> ConsentRecord" }
      - { to: Opinion, cardinality: "1 a 0..*", via: authorId, direction: "User -> Opinion" }
      - { to: Like, cardinality: "1 a 0..*", via: userId, direction: "User -> Like" }
      - { to: Comment, cardinality: "1 a 0..*", via: authorId, direction: "User -> Comment" }
      - { to: Follow, cardinality: "1 a 0..*", via: followerId, direction: "User -> Follow" }
      - { to: Follow, cardinality: "1 a 0..*", via: followeeId, direction: "User -> Follow" }

  - id: ENT-002
    name: RefreshToken
    description: Sesión renovable representada solo por su huella criptográfica y su familia de rotación.
    attributes:
      - name: id
        logicalType: identifier
        required: true
        unique: true
      - name: userId
        logicalType: identifier
        required: true
        references: User.id
      - name: tokenHash
        logicalType: secretHash
        required: true
        unique: true
        constraints: ["huella del valor plano", "nunca se guarda el valor plano"]
      - name: familyId
        logicalType: identifier
        required: true
        constraints: [groups-rotated-tokens]
      - name: expiresAt
        logicalType: instant
        required: true
        constraints: [stored-with-offset]
      - name: revokedAt
        logicalType: instant
        required: false
        constraints: [stored-with-offset]
      - name: createdAt
        logicalType: instant
        required: true
        constraints: [stored-with-offset]
    entityConstraints:
      - "Un token rotado queda revocado y su sucesor conserva la misma familyId."
      - "La reutilización de un token revocado revoca todos los tokens de su familia."
    relationships:
      - { to: User, cardinality: "0..* a 1", via: userId, direction: "RefreshToken -> User" }

  - id: ENT-003
    name: ConsentRecord
    description: Evidencia de consentimiento explícito asociada a una cuenta.
    attributes:
      - name: id
        logicalType: identifier
        required: true
        unique: true
      - name: userId
        logicalType: identifier
        required: true
        unique: true
        references: User.id
      - name: noticeVersion
        logicalType: text
        required: true
        constraints: [nonblank]
      - name: acceptedAt
        logicalType: instant
        required: true
        constraints: [stored-with-offset]
    entityConstraints:
      - "No existe cuenta sin evidencia de consentimiento."
      - "La evidencia se elimina con la cuenta."
    relationships:
      - { to: User, cardinality: "0..1 a 1", via: userId, direction: "ConsentRecord -> User" }

  - id: ENT-004
    name: Work
    description: Obra musical identificada por tipo e ID externo opaco, con caché de presentación.
    attributes:
      - name: workId
        logicalType: identifier
        required: true
        unique: true
        constraints: ["compuesto canónicamente por tipo e ID externo", "opaco para el cliente"]
      - name: type
        logicalType: enumeration
        required: true
        allowedValues: [cancion, album, artista]
      - name: externalId
        logicalType: text
        required: true
        constraints: ["opaco", "conserva mayúsculas, ceros a la izquierda y longitud exacta"]
      - name: title
        logicalType: text
        required: true
        constraints: ["caché de presentación", "no se reescribe después de la primera opinión"]
      - name: artist
        logicalType: text
        required: true
        constraints: ["caché de presentación", "no se reescribe después de la primera opinión"]
      - name: createdAt
        logicalType: instant
        required: true
        constraints: [stored-with-offset]
    entityConstraints:
      - "La combinación de type y externalId identifica una sola obra."
      - "El servicio no consulta Spotify ni guarda credenciales de Spotify."
    relationships:
      - { to: Opinion, cardinality: "1 a 0..*", via: workId, direction: "Work -> Opinion" }

  - id: ENT-005
    name: Opinion
    description: Valoración y reseña publicadas por una cuenta sobre una obra.
    attributes:
      - name: id
        logicalType: identifier
        required: true
        unique: true
      - name: authorId
        logicalType: identifier
        required: true
        references: User.id
        constraints: [immutable]
      - name: workId
        logicalType: identifier
        required: true
        references: Work.workId
        constraints: [immutable]
      - name: rating
        logicalType: integer
        required: true
        min: 5
        max: 50
        constraints: ["décimas de la valoración", "corresponde a 0.5–5.0 en pasos de 0.5"]
      - name: text
        logicalType: text
        required: true
        min: 1
        max: 2000
        constraints: ["caracteres visibles", "no solo espacios"]
      - name: createdAt
        logicalType: instant
        required: true
        constraints: [immutable, stored-with-offset]
      - name: updatedAt
        logicalType: instant
        required: true
        constraints: [stored-with-offset]
    entityConstraints:
      - "Una sola opinión por par authorId y workId."
      - "La edición no cambia autor, obra ni fecha de creación."
    relationships:
      - { to: User, cardinality: "0..* a 1", via: authorId, direction: "Opinion -> User" }
      - { to: Work, cardinality: "0..* a 1", via: workId, direction: "Opinion -> Work" }
      - { to: Like, cardinality: "1 a 0..*", via: opinionId, direction: "Opinion -> Like" }
      - { to: Comment, cardinality: "1 a 0..*", via: opinionId, direction: "Opinion -> Comment" }

  - id: ENT-006
    name: Like
    description: Reacción afirmativa de una cuenta a una opinión.
    attributes:
      - name: opinionId
        logicalType: identifier
        required: true
        references: Opinion.id
        uniqueWith: [userId]
      - name: userId
        logicalType: identifier
        required: true
        references: User.id
        uniqueWith: [opinionId]
      - name: createdAt
        logicalType: instant
        required: true
        constraints: [stored-with-offset]
    entityConstraints:
      - "La identidad de la fila es el par opinionId y userId."
      - "No existen dos filas para el mismo par."
    relationships:
      - { to: Opinion, cardinality: "0..* a 1", via: opinionId, direction: "Like -> Opinion" }
      - { to: User, cardinality: "0..* a 1", via: userId, direction: "Like -> User" }

  - id: ENT-007
    name: Comment
    description: Comentario de una cuenta sobre una opinión, protegido contra doble envío.
    attributes:
      - name: id
        logicalType: identifier
        required: true
        unique: true
      - name: opinionId
        logicalType: identifier
        required: true
        references: Opinion.id
      - name: authorId
        logicalType: identifier
        required: true
        references: User.id
      - name: text
        logicalType: text
        required: true
        min: 1
        max: 1000
        constraints: ["caracteres visibles", "no solo espacios"]
      - name: createdAt
        logicalType: instant
        required: true
        constraints: [stored-with-offset]
      - name: idempotencyKey
        logicalType: text
        required: false
        uniqueWith: [authorId, opinionId]
        constraints:
          - "campo de soporte añadido desde C4"
          - "cuando está presente, identifica un único envío lógico"
    entityConstraints:
      - "Con clave de idempotencia, no existen dos comentarios del mismo autor sobre la misma opinión con la misma clave."
      - "Sin clave, el comentario se crea una sola vez por petición aceptada."
    relationships:
      - { to: Opinion, cardinality: "0..* a 1", via: opinionId, direction: "Comment -> Opinion" }
      - { to: User, cardinality: "0..* a 1", via: authorId, direction: "Comment -> User" }

  - id: ENT-008
    name: Follow
    description: Relación dirigida y vigente entre una cuenta seguidora y una cuenta seguida.
    attributes:
      - name: followerId
        logicalType: identifier
        required: true
        references: User.id
        uniqueWith: [followeeId]
      - name: followeeId
        logicalType: identifier
        required: true
        references: User.id
        uniqueWith: [followerId]
      - name: createdAt
        logicalType: instant
        required: true
        constraints: [stored-with-offset]
    entityConstraints:
      - "La identidad de la fila es el par followerId y followeeId."
      - "followerId y followeeId nunca son iguales."
    relationships:
      - { to: User, cardinality: "0..* a 1", via: followerId, direction: "Follow -> User" }
      - { to: User, cardinality: "0..* a 1", via: followeeId, direction: "Follow -> User" }

excludedEntities:
  - name: ActivityEvent
    reason: "ADR-003: la actividad se deriva en lectura del estado actual; no se escribe historial."
```

## Resumen del conjunto de entidades

El esquema cubre ocho entidades con un solo dueño por entidad. `User`, `RefreshToken` y `ConsentRecord` sostienen identidad, sesión y consentimiento. `Work` y `Opinion` sostienen contenido y valoración. `Like`, `Comment` y `Follow` sostienen interacciones. No hay entidad de actividad: la proyección de actividad se calcula en lectura a partir de las fechas de estas entidades, según ADR-003.

No se persiste correo electrónico porque no aparece en los requisitos ni en C1 y NFR10 exige minimización. Se añade `idempotencyKey` a `Comment` como campo de soporte porque C4 ya lo acepta en la petición y es la forma verificable de cumplir FR5.2 y FR7.3 en el servidor.
