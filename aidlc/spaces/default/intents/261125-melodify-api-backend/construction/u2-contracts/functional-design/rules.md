# Reglas de negocio — u2-contracts

> Proveniencia: `requirements.md` (FR1–FR9 y NFR1–NFR10), `components.md` (`ContractsComponent`, `HttpApiComponent` y `MobileClientComponent`), `unit-of-work.md` (U2 y C2), `unit-of-work-story-map.md` (unidad habilitadora sin historias propias) y `contract-summary.md` (C2 y C4). Estas reglas gobiernan la forma y el significado de los contratos compartidos, no los efectos de negocio que implementan U3 y U4.

```yaml
rules:
  - id: BR1.1
    statement: "El handle canónico tiene entre 3 y 30 caracteres formados por letras minúsculas, dígitos o guion bajo; la entrada con mayúsculas se normaliza y la respuesta siempre usa la forma normalizada."
    category: validation
    appliesTo: [RegisterInput, LoginInput, UserView, AuthorView]
    trigger: "Al validar una petición que lleva handle o al componer una vista pública"
    logic: "SI el handle normalizado no cumple el formato o el rango, ENTONCES rechazar la petición con el campo handle; SI no, ENTONCES usar siempre la forma normalizada en la respuesta."
    violationBehaviour: "Error de campo en español; no se crea cuenta ni sesión y no se emite una vista con el handle sin normalizar."
    source: [FR1.1, FR1.5, FR2.2, NFR5]

  - id: BR1.2
    statement: "El registro exige consentimiento afirmativo explícito en la petición."
    category: validation
    appliesTo: [RegisterInput]
    trigger: "Al validar el cuerpo de registro"
    logic: "SI consentAccepted no es verdadero, ENTONCES rechazar la petición; SI lo es, ENTONCES permitir que el servicio registre la evidencia."
    violationBehaviour: "Error en español que nombra el consentimiento; la cuenta no se crea."
    source: [FR8.1, NFR10]

  - id: BR1.3
    statement: "La contraseña aceptada tiene entre 8 y 128 caracteres no solo espacios y nunca aparece en una vista."
    category: validation
    appliesTo: [RegisterInput, LoginInput, UserView]
    trigger: "Al validar registro o acceso y al componer una vista de cuenta"
    logic: "SI la contraseña está vacía, es solo espacios o sale del rango, ENTONCES rechazar; SI se compone una vista, ENTONCES omitir contraseña y hash."
    violationBehaviour: "Error de campo password en español; la vista nunca expone secretos."
    source: [FR1.1, FR1.5, NFR1]

  - id: BR1.4
    statement: "La sesión expone el access token, el refresh token y los segundos de vida restantes, pero nunca el hash del refresh, la familia ni fechas internas."
    category: policy
    appliesTo: [SessionView]
    trigger: "Al emitir o renovar una sesión"
    logic: "SI la sesión es válida, ENTONCES devolver solo los campos públicos de SessionView; SI no, ENTONCES devolver el sobre de error."
    violationBehaviour: "No se filtra estado interno de renovación; el refresh plano solo aparece en la respuesta que lo emite."
    source: [FR1.2, FR1.3, NFR1]

  - id: BR2.1
    statement: "Todo fallo de `/api/v1` usa el mismo sobre de error con código estable, mensaje en español y campo responsable cuando aplica."
    category: policy
    appliesTo: [ErrorEnvelope]
    trigger: "Ante cualquier validación, autorización, conflicto o fallo interno rechazado"
    logic: "SI la operación falla, ENTONCES devolver error.code, error.message y, si hay un campo culpable, error.field o su detalle equivalente."
    violationBehaviour: "Sin stack traces, mensajes en inglés ni formas de error alternativas."
    source: [FR7.1, NFR1, NFR7]

  - id: BR2.2
    statement: "Los esquemas compartidos son la única fuente de validación de forma para cuerpo, consulta, parámetros y respuesta."
    category: constraint
    appliesTo: [ApiRequest, ErrorEnvelope, RegisterInput, LoginInput, RefreshInput, OpinionInput, CommentInput]
    trigger: "Al recibir una petición o al documentar una respuesta"
    logic: "SI una petición no pasa su esquema, ENTONCES se rechaza antes de llamar al componente de dominio; SI pasa, ENTONCES el servicio aplica además sus reglas de negocio."
    violationBehaviour: "No se aceptan formas no validadas ni se documenta una respuesta que el esquema compartido no describe."
    source: [FR1.5, FR3.5, FR5.2, FR7.3, NFR1, NFR8]

  - id: BR2.3
    statement: "La raíz del paquete publica solo tipos y los esquemas Zod viven en el subpath `./schemas`; ninguno de los dos importa React ni acceso a red."
    category: constraint
    appliesTo: [ApiRequest]
    trigger: "Al importar `@melodify/contracts` desde el servicio o la app"
    logic: "SI el consumidor necesita tipos, ENTONCES importa desde la raíz; SI necesita validación, ENTONCES importa desde `./schemas`; NUNCA importa React, fetch ni un cliente HTTP desde el paquete."
    violationBehaviour: "La app no arrastra runtime de validación ni dependencias de interfaz por usar tipos compartidos."
    source: [NFR1, NFR8, NFR9]

  - id: BR3.1
    statement: "Toda lista usa el mismo par de parámetros de paginación: cursor opaco y límite de 1 a 50 con valor por defecto 20."
    category: constraint
    appliesTo: [PaginationQuery, CursorPage]
    trigger: "Al construir o continuar una lista paginada"
    logic: "SI no hay cursor, ENTONCESpedir la primera página con 20 elementos; SI hay cursor, ENTONCES reenviarlo sin interpretarlo; SI el límite supera 50, ENTONCES rechazarlo o acotarlo según la regla del servidor."
    violationBehaviour: "Cursor inválido o límite fuera de rango se devuelve como error de campo en español."
    source: [FR4.3, FR5.3, FR6.2, NFR6]

  - id: BR3.2
    statement: "`nextCursor` es opaco y `null` significa que no quedan más páginas; una lista vacía es una respuesta válida."
    category: calculation
    appliesTo: [CursorPage]
    trigger: "Al componer la respuesta de una colección"
    logic: "SI quedan elementos, ENTONCES entregar un cursor que el cliente solo reenvía; SI no quedan, ENTONCES entregar null; SI la colección está vacía, ENTONCES entregar items vacío con nextCursor null."
    violationBehaviour: "No se confunde una lista vacía con un error ni se obliga al cliente a interpretar el cursor."
    source: [FR4.3, FR4.4, FR5.3]

  - id: BR4.1
    statement: "Una obra viaja como tipo, ID externo opaco, título y artista; el ID conserva caso, ceros a la izquierda y longitud exacta."
    category: constraint
    appliesTo: [WorkView, OpinionInput]
    trigger: "Al validar una opinión o al componer su vista"
    logic: "SI el tipo no es canción, álbum o artista, ENTONCES rechazar; SI el ID externo se normaliza o se consulta un catálogo externo, ENTONCES rechazar esa transformación en el contrato."
    violationBehaviour: "Error de campo work en español; el backend no consulta Spotify ni guarda credenciales."
    source: [FR3.1, NFR5]

  - id: BR4.2
    statement: "La valoración aceptada es de 0.5 a 5 en pasos de 0.5 y la reseña tiene entre 1 y 2000 caracteres visibles sin texto solo en blanco."
    category: validation
    appliesTo: [OpinionInput, OpinionView]
    trigger: "Al publicar o editar una opinión"
    logic: "SI la valoración está fuera del rango o no es múltiplo de 0.5, ENTONCES rechazar; SI el texto está vacío, es solo espacios o supera 2000 caracteres, ENTONCES rechazar."
    violationBehaviour: "Error de campo rating o text en español; 0.5, 5 y 2000 caracteres son aceptados."
    source: [FR3.2, FR3.5, NFR5]

  - id: BR4.3
    statement: "Los campos dependientes de la persona que mira y los contadores son derivados: `followedByMe`, `likedByMe`, `isOwn`, `likeCount` y `commentCount`."
    category: calculation
    appliesTo: [AuthorView, AuthorDetailView, OpinionView, ToggleResult]
    trigger: "Al componer cualquier vista social"
    logic: "SI la vista se entrega a una cuenta autenticada, ENTONCES el servidor calcula esos valores contra esa cuenta y el estado actual; SI la petición los envía, ENTONCES se ignoran."
    violationBehaviour: "No se persisten ni se aceptan como entrada; dos dispositivos con la misma cuenta y el mismo estado ven el mismo valor."
    source: [FR3.4, FR5.4, FR6.2, NFR4]

  - id: BR5.1
    statement: "Un comentario tiene entre 1 y 1000 caracteres visibles no solo en blanco y puede llevar una clave de idempotencia estable."
    category: validation
    appliesTo: [CommentInput, CommentView]
    trigger: "Al comentar una opinión"
    logic: "SI el texto está vacío, es solo espacios o supera 1000 caracteres, ENTONCES rechazar; SI hay clave de idempotencia, ENTONCES conservarla como identificador del envío lógico y no como texto visible."
    violationBehaviour: "Error de campo text en español; un doble envío con la misma clave converge en un solo comentario."
    source: [FR5.2, FR7.3, NFR5]

  - id: BR5.2
    statement: "Alternar me gusta o seguimiento confirma el estado final resultante, no el número de pulsaciones."
    category: calculation
    appliesTo: [ToggleResult]
    trigger: "Al dar o quitar me gusta y al seguir o dejar de seguir"
    logic: "SI la acción es idempotente, ENTONCES devolver likedByMe o followedByMe con el contador derivado vigente."
    violationBehaviour: "Repetir la acción no duplica contadores ni cambia el estado final de forma contradictoria."
    source: [FR5.1, FR6.1, NFR4]

  - id: BR5.3
    statement: "La actividad pública solo puede expresar publicación, edición, me gusta vigente, comentario y seguimiento vigente."
    category: policy
    appliesTo: [ActivityView]
    trigger: "Al componer la actividad de una cuenta"
    logic: "SI la acción sigue vigente en el estado actual, ENTONCES puede aparecer; SI es un me gusta retirado o un «dejar de seguir», ENTONCES no existe en el contrato."
    violationBehaviour: "El consumidor nunca recibe un tipo de actividad no previsto ni una acción privada."
    source: [FR4.2, NFR1]

  - id: BR6.1
    statement: "Todas las marcas de tiempo del contrato son cadenas ISO 8601 con zona horaria."
    category: constraint
    appliesTo: [UserView, SessionView, OpinionView, CommentView, LikeView, ActivityView]
    trigger: "Al validar o componer cualquier campo de fecha"
    logic: "SI la fecha no es ISO 8601 con zona, ENTONCES rechazarla; SI es válida, ENTONCES conservar la zona en la representación."
    violationBehaviour: "No se aceptan fechas ambiguas ni se pierde el offset al cruzar dispositivos."
    source: [NFR5]

  - id: BR6.2
    statement: "El contrato es aditivo bajo `/api/v1`: los consumidores ignoran campos desconocidos y un cambio incompatible obliga a `/api/v2`."
    category: policy
    appliesTo: [ApiRequest]
    trigger: "Al añadir o cambiar una forma compartida"
    logic: "SI el cambio añade campos opcionales o alias sin alterar el significado, ENTONCES puede publicarse en `/api/v1`; SI cambia o elimina un campo existente de forma incompatible, ENTONCES se publica en `/api/v2`."
    violationBehaviour: "No se rompe silenciosamente a un consumidor ya desplegado en otro dispositivo."
    source: [NFR9]

  - id: BR6.3
    statement: "Los alias de compatibilidad presentes en el paquete se mantienen como campos opcionales y no sustituyen a la forma canónica."
    category: constraint
    appliesTo: [UserView, OpinionView, ErrorEnvelope]
    trigger: "Al migrar consumidores del paquete compartido"
    logic: "SI un consumidor aún usa userId, workId, workTitle, workArtist o details, ENTONCES el contrato puede seguir entregándolos como opcionales; SI se escribe una forma nueva, ENTONCES usar id, work y field."
    violationBehaviour: "La convivencia es temporal y aditiva; no se generan dos verdades contradictorias en la respuesta."
    source: [NFR4, NFR8, NFR9]

  - id: BR7.1
    statement: "La respuesta de salud distingue explícitamente servicio disponible o degradado y base arriba o abajo."
    category: policy
    appliesTo: [HealthResponse]
    trigger: "Al consultar la ruta pública de salud"
    logic: "SI el servicio y PostgreSQL responden, ENTONCES devolver ok con database up; SI la base falla, ENTONCES devolver degraded con database down."
    violationBehaviour: "No se devuelve una respuesta ambigua ni se incluyen datos de cuentas o secretos."
    source: [FR9.1, NFR7]

  - id: BR7.2
    statement: "Ninguna forma compartida transporta secretos ni datos personales innecesarios."
    category: policy
    appliesTo: [UserView, SessionView, ErrorEnvelope, ActivityView, HealthResponse]
    trigger: "Al definir o revisar una forma pública"
    logic: "SI un campo es contraseña, hash, token de Spotify, client secret, correo o dato interno de sesión, ENTONCES no pertenece al contrato compartido."
    violationBehaviour: "La revisión rechaza el campo; el servicio tampoco debe registrar su valor en logs."
    source: [NFR1, NFR10]
```

## Resumen de reglas

| Grupo | Reglas | Qué fijan |
|---|---|---|
| Cuentas y sesión | BR1.1–BR1.4 | Handle normalizado, consentimiento, contraseña y límites de la vista de sesión. |
| Errores y validación | BR2.1–BR2.3 | Sobre único en español, validación compartida y frontera limpia entre tipos y esquemas. |
| Paginación | BR3.1–BR3.2 | Cursor opaco, límite acotado y diferencia entre lista vacía y error. |
| Contenido y vistas | BR4.1–BR4.3 | Obra opaca, límites de opinión y campos derivados calculados por el servidor. |
| Interacciones | BR5.1–BR5.3 | Comentarios con idempotencia, resultados finales y tipos de actividad permitidos. |
| Tiempo y versionado | BR6.1–BR6.3 | Fechas ISO 8601 con zona, evolución aditiva y alias de compatibilidad. |
| Salud y privacidad | BR7.1–BR7.2 | Salud explícita y ausencia de secretos o datos personales innecesarios. |
