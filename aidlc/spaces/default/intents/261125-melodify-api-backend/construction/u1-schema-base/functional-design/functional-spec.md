# Especificación funcional — u1-schema-base

> Proveniencia: `unit-of-work.md` (U1, alcance `spec` y C1), `unit-of-work-story-map.md` (U1 no implementa historias propias), `requirements.md` (FR1–FR9 y NFR1–NFR10), `components.md` (ocho componentes), `contract-summary.md` (C1 y C4) y `decisions.md` ADR-001 a ADR-006.

U1 es la base habilitadora de esquema. No produce pantallas ni componentes de interfaz, por lo que no se genera `frontend-components.md`. Los flujos siguientes describen las invariantes y secuencias que el esquema hace posibles; U3 y U4 implementan los criterios de aceptación de negocio apoyados en ellas.

## Flujos

### WF-1 — Aplicar y revertir la base de esquema

1. Confirmar que el destino es la base local acordada para el trabajo.
2. Aplicar la migración inicial que crea `User`, `RefreshToken`, `ConsentRecord`, `Work`, `Opinion`, `Like`, `Comment` y `Follow`.
3. Verificar que las identidades, relaciones, unicidades y restricciones coinciden con `entities.md`.
4. Confirmar que la migración de reversión revisada viaja con el mismo cambio y que puede devolver la base a su estado anterior sin recrear el volumen.
5. Si la verificación falla, detener la entrega y aplicar la reversión documentada antes de reintentar.

### WF-2 — Alta de cuenta con consentimiento

1. Recibir handle, contraseña, nombre visible y consentimiento afirmativo.
2. Normalizar el handle a minúsculas y comprobar que no exista otra cuenta con esa forma normalizada.
3. Validar longitud y formato del handle y longitud de la contraseña.
4. Guardar la contraseña únicamente como hash Argon2id.
5. Crear `User` y su `ConsentRecord` con versión del aviso y fecha de aceptación en la misma operación lógica.
6. Emitir la sesión inicial en el componente que corresponda a U3; el esquema solo garantiza que no se puede crear una cuenta sin consentimiento.

### WF-3 — Emitir, rotar y revocar refresh

1. Al iniciar sesión, crear un `RefreshToken` con valor plano solo en la respuesta, huella en la base, `familyId`, `expiresAt` y `createdAt`.
2. Al renovar, comprobar primero que el instante actual es anterior a `expiresAt`.
3. Si el token está activo, marcarlo como rotado o revocado y crear uno nuevo con la misma `familyId`.
4. Si el token ya estaba rotado o revocado, revocar todos los tokens de esa familia y exigir nuevo inicio de sesión.
5. Al cerrar sesión, revocar el token actual y los derivados de su familia.

### WF-4 — Publicar una opinión

1. Verificar que la cuenta esté autenticada.
2. Leer tipo e ID externo de la obra y conservar el ID exactamente como llegó.
3. Si la obra no existe, crearla con título y artista recibidos; si ya existe, reutilizarla sin reescribir su caché de presentación.
4. Validar valoración y reseña según BR3.3 y BR3.4.
5. Comprobar que no exista otra opinión de la misma cuenta sobre esa obra.
6. Crear `Opinion` con autor, obra, valoración en décimas, texto, `createdAt` e `updatedAt` inicial.
7. Componer la respuesta con autor público, obra, valoración convertida, reseña, fechas y contadores derivados.

### WF-5 — Editar una opinión

1. Verificar que la cuenta autenticada sea la autora.
2. Validar valoración y reseña con las mismas reglas que la publicación.
3. Actualizar solo valoración, reseña y `updatedAt`.
4. Mantener autor, obra y `createdAt` intactos.
5. La actividad derivada muestra la edición cuando `updatedAt` es posterior a `createdAt`.

### WF-6 — Dar y quitar me gusta

1. Verificar que la opinión existe.
2. Al dar, crear la fila `Like` solo si el par opinión y cuenta no existe.
3. Al quitar, eliminar la fila solo si existe.
4. Recalcular el contador desde las filas vigentes al componer la vista.
5. Los me gusta retirados no aparecen en la actividad.

### WF-7 — Comentar una opinión

1. Verificar que la opinión existe y validar el texto según BR4.2.
2. Si la petición trae `idempotencyKey`, buscar un comentario previo del mismo autor sobre la misma opinión con esa clave.
3. Si existe, devolver ese comentario sin crear otro.
4. Si no existe, crear `Comment` con autor, opinión, texto, fecha y clave cuando se haya enviado.
5. El listado posterior ordena por `createdAt` y clave estable.

### WF-8 — Seguir y dejar de seguir

1. Verificar que la cuenta objetivo existe y que no es la misma que la autenticada.
2. Al seguir, crear la fila `Follow` solo si el par seguidor y seguido no existe.
3. Al dejar de seguir, eliminar la fila solo si existe.
4. Las listas de seguidores y seguidos leen perfiles públicos desde `User`.
5. El feed no cambia: siga o no a nadie, la cuenta ve todas las opiniones publicadas.

### WF-9 — Leer feed, actividad y listas

1. Verificar que la cuenta esté autenticada en las lecturas privadas del servicio.
2. Elegir el conjunto de origen: opiniones para feed, proyección derivada para actividad, comentarios para una opinión, o relaciones para seguidores y seguidos.
3. Ordenar por fecha de creación descendente y desempatar con identificador o clave estable.
4. Aplicar cursor opaco con 20 elementos por defecto y 50 como máximo.
5. Distinguir lista vacía de error; el error nombra la acción y ofrece reintento en la app.

### WF-10 — Anonimizar una cuenta

1. Recibir la solicitud de borrado de la cuenta autenticada.
2. Eliminar `ConsentRecord` y revocar o eliminar los `RefreshToken` de la cuenta.
3. Volver inutilizable el `passwordHash`, limpiar biografía y avatar, y fijar nombre visible como «Cuenta eliminada».
4. Sustituir el handle por un marcador único e irreversible derivado de `id` y registrar `deletedAt`.
5. Conservar opiniones, me gusta, comentarios y seguimientos para no destruir contenido de otras personas.
6. Verificar que ningún campo personal original siga accesible desde la API.

### WF-11 — Comprobar salud del servicio

1. Recibir la petición pública de salud.
2. Comprobar que el proceso responde y que la base de esquema está disponible.
3. Devolver disponible solo cuando ambas condiciones se cumplen.
4. Ante fallo de la base, responder de forma explícita sin incluir datos de cuentas ni secretos.

## Máquinas de estado

| Entidad | Estados | Transiciones |
|---|---|---|
| `User` | `activa`, `anonimizada` | `activa -> anonimizada` al borrar la cuenta. No hay vuelta atrás ni periodo de gracia. |
| `RefreshToken` | `activa`, `rotada`, `revocada`, `caducada` | `activa -> rotada` al renovar; `activa -> revocada` al cerrar sesión; `rotada -> revocada` al crear el sucesor; `activa -> caducada` en `expiresAt`; cualquier token rotado reutilizado fuerza `revocada` para toda su familia. |
| `ConsentRecord` | `vigente`, `eliminada` | `vigente -> eliminada` con el borrado de cuenta. No se guarda evidencia una vez eliminada. |
| `Work` | `ausente`, `presente` | `ausente -> presente` con la primera opinión. Título y artista quedan fijos; `presente` nunca vuelve a `ausente` en este alcance. |
| `Opinion` | `publicada`, `editada` | `publicada -> editada` cuando cambia valoración o reseña. No hay borrado suelto de opinión fuera del borrado de cuenta. |
| `Like` | `ausente`, `presente` | `ausente <-> presente` con dar y quitar. La acción de retirada no genera evento de actividad. |
| `Comment` | `no enviado`, `enviado` | `no enviado -> enviado` al crear el comentario. Con idempotencyKey, varios envíos del mismo comentario lógico convergen en el mismo estado `enviado`. No hay edición de comentario en este alcance. |
| `Follow` | `ausente`, `presente` | `ausente <-> presente` con seguir y dejar de seguir. La retirada no genera evento de actividad. |

## Vista derivada de entidades

```mermaid
erDiagram
    USER ||--o{ REFRESH_TOKEN : "posee"
    USER ||--o| CONSENT_RECORD : "consiente"
    USER ||--o{ OPINION : "autoriza"
    WORK ||--o{ OPINION : "recibe"
    OPINION ||--o{ LIKE : "recibe"
    USER ||--o{ LIKE : "emite"
    OPINION ||--o{ COMMENT : "tiene"
    USER ||--o{ COMMENT : "escribe"
    USER ||--o{ FOLLOW : "sigue"
    USER ||--o{ FOLLOW : "es seguido"
```

Equivalente en texto: una cuenta posee muchos refresh y comentarios, registra un consentimiento, es autora de opiniones, emite me gusta y participa en seguimientos como seguidora y seguida. Una obra recibe opiniones. Una opinión recibe me gusta y comentarios. La actividad no aparece porque no es una entidad persistida.

## Resumen derivado de reglas

|Ámbito|Reglas|Observación para U3 y U4|
|---|---|---|
| Cuenta y sesión | BR1.1–BR1.6 y BR2.1–BR2.2 | U3 implementa registro y sesión; U4 reutiliza el perfil sin duplicar validaciones. |
| Obras y opiniones | BR3.1–BR3.7 | U3 implementa publicación, lectura y feed; U4 implementa edición apoyada en el mismo esquema. |
| Interacciones | BR4.1–BR4.4 y BR5.1–BR5.3 | U4 implementa me gusta, comentarios y seguimientos sobre las claves únicas de U1. |
| Lectura | BR6.1–BR6.4 | Cursor, orden y estados son comunes a U3 y U4. |
| Seguridad, datos y esquema | BR7.1–BR7.6 | Reglas transversales: errores en español, anonimización, retención, salud, reversión de esquema y concurrencia. |

La fuente de verdad de las reglas es `rules.md`; la fuente de verdad de la forma de las entidades es `entities.md`. Esta tabla y el diagrama son vistas derivadas para lectura.
