# Reglas de negocio — u1-schema-base

> Proveniencia: `requirements.md` (FR1–FR9 y NFR1–NFR10), `components.md` (comportamiento de los ocho componentes), `unit-of-work.md` (alcance de U1), `contract-summary.md` (C1 y C4) y `decisions.md` ADR-001 a ADR-006. U1 no implementa historias propias (`unit-of-work-story-map.md`), pero fija las invariantes que U3 y U4 consumen.

```yaml
rules:
  - id: BR1.1
    statement: "Un handle tiene entre 3 y 30 caracteres formados por letras minúsculas, dígitos o guion bajo; se normaliza a minúsculas y dos cuentas no pueden compartirlo con distinta capitalización."
    category: validation
    appliesTo: [User]
    trigger: "Al registrar una cuenta o al resolver un handle público"
    logic: "SI el handle normalizado no cumple el formato O ya existe en otra cuenta, ENTONCES rechazar la operación con el campo handle."
    violationBehaviour: "Error de campo en español, sin crear cuenta ni sesión."
    source: [FR1.1, FR2.2, NFR5]

  - id: BR1.2
    statement: "La contraseña tiene entre 8 y 128 caracteres no solo espacios y se persiste únicamente como hash Argon2id."
    category: validation
    appliesTo: [User]
    trigger: "Al registrar una cuenta"
    logic: "SI la contraseña está vacía, es solo espacios o sale del rango, ENTONCES rechazar; SI no, ENTONCES guardar solo su hash."
    violationBehaviour: "Error de campo password en español; la contraseña nunca aparece en respuestas ni registros legibles."
    source: [FR1.5, NFR1]

  - id: BR1.3
    statement: "No se crea una cuenta sin consentimiento explícito registrado con versión del aviso y fecha de aceptación."
    category: policy
    appliesTo: [User, ConsentRecord]
    trigger: "Al registrar una cuenta"
    logic: "SI no hay consentimiento afirmativo, ENTONCES no crear la cuenta; SI lo hay, ENTONCES asociar noticeVersion y acceptedAt."
    violationBehaviour: "Error en español que nombra el consentimiento; la cuenta no queda creada."
    source: [FR8.1, NFR10]

  - id: BR1.4
    statement: "El refresh se guarda solo como huella, caduca a los 30 días y deja de ser válido exactamente en el instante de caducidad."
    category: constraint
    appliesTo: [RefreshToken]
    trigger: "Al emitir, renovar o comprobar un refresh"
    logic: "SI el instante actual es igual o posterior a expiresAt, ENTONCES rechazar la renovación; SI no, ENTONCES comparar solo la huella."
    violationBehaviour: "Sesión no renovada y mensaje en español; el valor plano del refresh nunca se persiste."
    source: [FR1.2, NFR2]

  - id: BR1.5
    statement: "Cada renovación emite un par nuevo, revoca el refresh anterior y conserva la familia; reutilizar un refresh rotado revoca toda la familia."
    category: policy
    appliesTo: [RefreshToken]
    trigger: "Al renovar sesión"
    logic: "SI el refresh está activo, ENTONCES revocarlo y crear otro con la misma familyId; SI ya está revocado, ENTONCES revocar todos los tokens de esa familia."
    violationBehaviour: "Renovación rechazada y obligación de iniciar sesión de nuevo."
    source: [FR1.3, NFR2]

  - id: BR1.6
    statement: "El cierre de sesión revoca el refresh actual y los derivados de su familia."
    category: policy
    appliesTo: [RefreshToken]
    trigger: "Al cerrar sesión"
    logic: "SI la sesión es válida, ENTONCES marcar como revocados el token actual y los de su familia."
    violationBehaviour: "La sesión cerrada y sus derivados dejan de renovar acceso."
    source: [FR1.4]

  - id: BR2.1
    statement: "El perfil público expone handle, nombre visible, biografía y avatar; solo la cuenta dueña puede actualizar nombre, biografía y avatar."
    category: authorization
    appliesTo: [User]
    trigger: "Al leer o editar un perfil"
    logic: "SI la cuenta consultada es distinta de la autenticada en una edición, ENTONCES rechazar; SI no, ENTONCES permitir solo esos tres campos."
    violationBehaviour: "Error de autorización en español; el handle y los secretos no se modifican."
    source: [FR2.1, FR2.3]

  - id: BR2.2
    statement: "El avatar es una referencia de texto opcional; el servicio no almacena archivos de imagen."
    category: constraint
    appliesTo: [User]
    trigger: "Al guardar o leer un avatar"
    logic: "SI llega un avatar, ENTONCES conservarlo como texto de referencia; nunca como archivo."
    violationBehaviour: "Se rechaza cualquier intento de subida de archivo; no aplica a esta versión."
    source: [FR2.3, NFR1]

  - id: BR3.1
    statement: "Una obra se identifica por tipo y ID externo opaco; el ID conserva mayúsculas, ceros a la izquierda y longitud exacta."
    category: constraint
    appliesTo: [Work]
    trigger: "Al crear o resolver una obra"
    logic: "SI el tipo no está en la lista acordada O el ID externo se normaliza de algún modo, ENTONCES rechazar; SI no, ENTONCES usar la composición exacta."
    violationBehaviour: "Error de campo work en español; el servicio no consulta Spotify ni guarda credenciales."
    source: [FR3.1, NFR5]

  - id: BR3.2
    statement: "Título y artista son una caché de presentación aportada por el cliente, escrita con la primera opinión y nunca reescrita."
    category: calculation
    appliesTo: [Work, Opinion]
    trigger: "Al publicar la primera opinión de una obra"
    logic: "SI la obra no existe, ENTONCES crearla con el título y artista recibidos; SI ya existe, ENTONCES conservar los valores anteriores."
    violationBehaviour: "Se ignora cualquier título o artista posterior distinto; no se modifica la fila de la obra."
    source: [FR3.1, NFR5]

  - id: BR3.3
    statement: "La valoración aceptada es de 0.5 a 5.0 en pasos de 0.5 y se persiste como décima entera de 5 a 50."
    category: validation
    appliesTo: [Opinion]
    trigger: "Al publicar o editar una opinión"
    logic: "SI la valoración está fuera del rango O no es múltiplo de 0.5, ENTONCES rechazar; SI no, ENTONCES convertir a décimas antes de persistir."
    violationBehaviour: "Error de campo rating en español con límites 0.49, 5.1 y 0.75 como casos rechazados."
    source: [FR3.2, FR3.5, NFR5]

  - id: BR3.4
    statement: "La reseña tiene entre 1 y 2000 caracteres visibles y no puede contener solo espacios."
    category: validation
    appliesTo: [Opinion]
    trigger: "Al publicar o editar una opinión"
    logic: "SI el texto está vacío, es solo espacios o supera 2000 caracteres visibles, ENTONCES rechazar; SI no, ENTONCES aceptar."
    violationBehaviour: "Error de campo text en español; se conserva lo escrito en la pantalla que originó la petición."
    source: [FR3.2, FR3.5, NFR5]

  - id: BR3.5
    statement: "Existe como máximo una opinión por cuenta y obra."
    category: constraint
    appliesTo: [Opinion]
    trigger: "Al publicar una opinión"
    logic: "SI ya existe una opinión del autor sobre esa obra, ENTONCES rechazar el duplicado; SI no, ENTONCES crearla."
    violationBehaviour: "Conflicto con mensaje en español; la restricción también se cumple si dos dispositivos publican a la vez."
    source: [FR3.2, NFR4]

  - id: BR3.6
    statement: "Solo la cuenta autora puede editar una opinión, y la edición conserva autor, obra y fecha de creación."
    category: authorization
    appliesTo: [Opinion]
    trigger: "Al editar una opinión"
    logic: "SI la cuenta autenticada no es la autora, ENTONCES rechazar; SI lo es, ENTONCES actualizar solo valoración, reseña y fecha de actualización."
    violationBehaviour: "Error de autorización en español; la fila original de autoría y creación permanece intacta."
    source: [FR3.3]

  - id: BR3.7
    statement: "La lectura de opiniones expone autor público, obra, valoración, reseña y fechas, con contadores derivados y sin secretos."
    category: policy
    appliesTo: [Opinion, User, Work]
    trigger: "Al leer una opinión, las de una obra o el feed"
    logic: "SI la vista se compone desde entidades permitidas, ENTONCES incluir solo campos públicos y contadores calculados."
    violationBehaviour: "Nunca se devuelven contraseña, hash, refresh ni datos internos de sesión."
    source: [FR3.4, FR5.4]

  - id: BR4.1
    statement: "Dar y quitar me gusta es idempotente por el par opinión y cuenta."
    category: constraint
    appliesTo: [Like]
    trigger: "Al dar o quitar un me gusta"
    logic: "SI la fila ya existe al dar, ENTONCES no crear otra; SI no existe al quitar, ENTONCES no contar una baja."
    violationBehaviour: "El contador derivado no se duplica ni se decrementa dos veces."
    source: [FR5.1, NFR4]

  - id: BR4.2
    statement: "Un comentario tiene entre 1 y 1000 caracteres visibles y no puede contener solo espacios."
    category: validation
    appliesTo: [Comment]
    trigger: "Al comentar una opinión"
    logic: "SI el texto está vacío, es solo espacios o supera 1000 caracteres visibles, ENTONCES rechazar; SI no, ENTONCES asociarlo a autor y opinión."
    violationBehaviour: "Error de campo text en español."
    source: [FR5.2, NFR5]

  - id: BR4.3
    statement: "Una clave de idempotencia, cuando se envía, identifica un único comentario lógico por autor y opinión."
    category: constraint
    appliesTo: [Comment]
    trigger: "Al comentar una opinión con idempotencyKey"
    logic: "SI ya existe un comentario del mismo autor sobre la misma opinión con esa clave, ENTONCES devolver el existente; SI no, ENTONCES crear uno nuevo."
    violationBehaviour: "Un doble toque no crea dos comentarios; no se devuelve un error de duplicado."
    source: [FR5.2, FR7.3]

  - id: BR4.4
    statement: "Los contadores de me gusta y comentarios se derivan de las filas persistidas, no de números almacenados."
    category: calculation
    appliesTo: [Like, Comment, Opinion]
    trigger: "Al componer una vista de opinión"
    logic: "SI se consulta una opinión, ENTONCES contar sus filas de Like y Comment vigentes."
    violationBehaviour: "Dos dispositivos ven el mismo contador después de confirmarse la escritura."
    source: [FR5.4, NFR4]

  - id: BR5.1
    statement: "Seguir a otra cuenta es idempotente y existe como máximo una relación por par; nadie puede seguirse a sí mismo."
    category: constraint
    appliesTo: [Follow]
    trigger: "Al seguir una cuenta"
    logic: "SI followerId es igual a followeeId, ENTONCES rechazar; SI la relación ya existe, ENTONCES no crear otra; SI no, ENTONCES crearla."
    violationBehaviour: "Auto-seguimiento rechazado en español; duplicados imposibles por la clave compuesta."
    source: [FR6.1, NFR4]

  - id: BR5.2
    statement: "Dejar de seguir es idempotente."
    category: constraint
    appliesTo: [Follow]
    trigger: "Al dejar de seguir una cuenta"
    logic: "SI la relación existe, ENTONCES retirarla; SI no existe, ENTONCES no hacer nada y confirmar la operación."
    violationBehaviour: "No se contabilizan bajas duplicadas y no se muestra el retiro en actividad."
    source: [FR6.1, NFR4]

  - id: BR5.3
    statement: "Las listas de seguidores y seguidos devuelven perfiles públicos, nunca secretos."
    category: policy
    appliesTo: [User, Follow]
    trigger: "Al listar seguidores o seguidos"
    logic: "SI se devuelve una cuenta, ENTONCES incluir solo handle, nombre, biografía y avatar público."
    violationBehaviour: "Nunca se exponen contraseña, hash ni tokens."
    source: [FR6.2, NFR1]

  - id: BR6.1
    statement: "El feed es global y no se filtra por seguimientos."
    category: policy
    appliesTo: [Opinion, Follow]
    trigger: "Al consultar el feed"
    logic: "SI hay una opinión publicada, ENTONCES aparece para toda cuenta autenticada, siga o no a su autor."
    violationBehaviour: "No se aplica ningún filtro de red de seguidores."
    source: [FR4.1, FR6.3]

  - id: BR6.2
    statement: "La actividad pública se deriva del estado actual y no genera eventos persistentes."
    category: calculation
    appliesTo: [Opinion, Like, Comment, Follow]
    trigger: "Al consultar la actividad de una cuenta"
    logic: "SI la opinion existe, ENTONCES publicación desde createdAt y edición desde updatedAt cuando es posterior; SI hay Like, Comment o Follow vigente, ENTONCES acción correspondiente desde createdAt."
    violationBehaviour: "No se muestran me gusta retirados ni «dejar de seguir»; si la acción desaparece, desaparece de la actividad."
    source: [FR4.2, NFR3]

  - id: BR6.3
    statement: "Feed, actividad, comentarios y listas usan cursor opaco, orden de más reciente a más antiguo y desempate estable."
    category: constraint
    appliesTo: [Opinion, Comment, Like, Follow, User]
    trigger: "Al listar cualquier colección paginada"
    logic: "SI no hay cursor, ENTONCES entregar 20 elementos por defecto; SI hay cursor, ENTONCES continuar desde él; el tamaño nunca supera 50 y los empates se resuelven por identificador o clave estable."
    violationBehaviour: "Cursor inválido rechazado con error de campo en español; ninguna lista queda sin orden determinista."
    source: [FR4.3, FR5.3, FR6.2, NFR6]

  - id: BR6.4
    statement: "Lista vacía, lista en carga y error son estados distintos; el error nombra qué pasó y ofrece reintento en la app."
    category: policy
    appliesTo: [Opinion, Comment, User]
    trigger: "Al presentar una lista vacía o fallida"
    logic: "SI la consulta devuelve cero filas, ENTONCES decir que todavía no hay contenido; SI falla, ENTONCES devolver mensaje en español con acción de reintento."
    violationBehaviour: "No se confunde ausencia de datos con fallo del servicio."
    source: [FR4.4, FR7.1]

  - id: BR7.1
    statement: "Todo error de validación, autorización o conflicto se devuelve en español, nombra el campo o la acción y no expone códigos técnicos."
    category: policy
    appliesTo: [User, RefreshToken, Opinion, Comment, Follow]
    trigger: "Ante cualquier operación rechazada"
    logic: "SI la operación falla, ENTONCES devolver mensaje llano con campo o acción y sobre de error único."
    violationBehaviour: "Sin stack traces ni mensajes en inglés en lo que ve la persona."
    source: [FR7.1, NFR1]

  - id: BR7.2
    statement: "El borrado de cuenta anonimiza de inmediato: contraseña y consentimiento se eliminan, refresh se revoca y el handle se vuelve un marcador irreversible."
    category: policy
    appliesTo: [User, RefreshToken, ConsentRecord, Opinion, Like, Comment, Follow]
    trigger: "Al solicitar borrado de cuenta"
    logic: "SI la cuenta se borra, ENTONCES eliminar evidencia y secretos, sustituir el handle por un marcador único derivado de id y atribuir el contenido a «Cuenta eliminada»."
    violationBehaviour: "El contenido ajeno se conserva; no queda dato personal accesible desde la API."
    source: [FR3.6, FR8.2, FR8.3, NFR10]

  - id: BR7.3
    statement: "Cuenta, perfil, opiniones, me gusta, comentarios y seguimientos se conservan mientras la cuenta está activa y se anonimizan en el plazo acordado."
    category: policy
    appliesTo: [User, Opinion, Like, Comment, Follow]
    trigger: "Durante la vida de la cuenta y al borrarla"
    logic: "SI la cuenta está activa, ENTONCES conservar el contenido; SI se solicita borrado, ENTONCES anonimizar sin conservación adicional de datos personales."
    violationBehaviour: "El plazo máximo es 30 días y la decisión aceptada aplica 0 días."
    source: [FR8.2, NFR10]

  - id: BR7.4
    statement: "La comprobación de salud informa del estado del servicio y de la base sin exponer datos personales."
    category: policy
    appliesTo: [User, RefreshToken, ConsentRecord, Work, Opinion, Like, Comment, Follow]
    trigger: "Al consultar la ruta de salud"
    logic: "SI el servicio y la base responden, ENTONCES informar disponible; SI no, ENTONCES fallar de forma explícita."
    violationBehaviour: "La respuesta nunca incluye secretos ni datos de cuentas."
    source: [FR9.1, NFR7]

  - id: BR7.5
    statement: "Todo cambio de esquema se entrega como migración nueva con reversión revisada; la migración inicial y su reversión viajan juntas."
    category: constraint
    appliesTo: [User, RefreshToken, ConsentRecord, Work, Opinion, Like, Comment, Follow]
    trigger: "Al aplicar o revertir la base de esquema"
    logic: "SI el esquema debe cambiar, ENTONCES crear una migración nueva y su reversión; NUNCA editar una migración ya aplicada ni recrear el volumen como reversión."
    violationBehaviour: "La base existente conserva los datos; la vuelta atrás queda documentada y autorizada en el PR."
    source: [NFR3]

  - id: BR7.6
    statement: "Dos dispositivos que actúan a la vez producen el mismo resultado que en secuencia gracias a restricciones únicas."
    category: constraint
    appliesTo: [User, Opinion, Like, Follow, Comment]
    trigger: "Ante escrituras concurrentes"
    logic: "SI dos peticiones intentan la misma identidad única, ENTONCES una prevalece y la otra se rechaza o se devuelve idempotente; ninguna se pierde silenciosamente."
    violationBehaviour: "No aparecen handles duplicados, opiniones duplicadas, me gusta duplicados ni seguimientos duplicados."
    source: [NFR4]
```

## Resumen de reglas

| Grupo | Reglas | Qué fijan |
|---|---|---|
| Cuenta y sesión | BR1.1–BR1.6 | Formato de handle y contraseña, consentimiento, expiración y rotación del refresh. |
| Perfil | BR2.1–BR2.2 | Perfil público, edición por la persona dueña y avatar como texto. |
| Obras y opiniones | BR3.1–BR3.7 | ID externo opaco, caché de presentación, décimas, longitudes, unicidad, edición y vistas sin secretos. |
| Interacciones | BR4.1–BR4.4 y BR5.1–BR5.3 | Me gusta y seguimientos idempotentes, comentarios con idempotencia y contadores derivados. |
| Lectura | BR6.1–BR6.4 | Feed global, actividad derivada, cursor estable y estados vacío/error. |
| Seguridad, datos y esquema | BR7.1–BR7.6 | Errores en español, anonimización, retención, salud, migración con reversión y concurrencia. |
