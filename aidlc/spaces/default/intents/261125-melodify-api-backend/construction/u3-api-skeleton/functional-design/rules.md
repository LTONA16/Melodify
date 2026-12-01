# Reglas de negocio — u3-api-skeleton

> Las reglas que este tramo hace cumplir en el servidor. Cada una se ancla a un requisito de `requirements.md` y, cuando aplica, a un criterio de aceptación de `stories.md`. La forma de dato que dan por cierta está en `entities.md`; la secuencia en que se aplican, en `functional-spec.md`. Los siete grupos siguen el recorrido del tramo: registro, sesión, publicación, lectura, feed, errores y salud.

```yaml
rules:
  - id: BR1.1
    statement: "El handle se normaliza a minúsculas antes de comprobarlo y antes de escribirlo."
    category: calculation
    appliesTo: [User.handle]
    trigger: "Registro de cuenta; cualquier búsqueda de cuenta por handle."
    logic: >
      IF llega un handle THEN se recorta, se pasa a minúsculas y con ese valor se
      comprueba el formato, se busca la cuenta y se escribe la fila.
    violation: >
      No hay violación posible para el usuario: el handle en mayúsculas es el mismo
      handle. Una cuenta registrada como `Ana` responde a `ana` y a `ANA`.
    source: [FR2.2, NFR5]

  - id: BR1.2
    statement: "La contraseña se persiste solo como derivación Argon2id y nunca vuelve al cliente."
    category: constraint
    appliesTo: [User.passwordHash]
    trigger: "Registro de cuenta."
    logic: >
      IF la contraseña cumple los límites THEN se deriva con Argon2id y se guarda la
      derivación; la contraseña en claro no se guarda, no se registra y no se devuelve;
      la respuesta de sesión solo lleva los tokens y la vista pública de la cuenta.
    violation: >
      Una contraseña fuera de los límites se rechaza con error de campo y no se crea la
      cuenta. Ninguna respuesta, log ni mensaje de error contiene la contraseña ni su
      derivación.
    source: [FR1.1, NFR1]

  - id: BR1.3
    statement: "El handle ocupa de 3 a 30 caracteres y solo admite minúsculas, dígitos y guion bajo."
    category: validation
    appliesTo: [User.handle]
    trigger: "Registro de cuenta y acceso."
    logic: >
      IF el handle normalizado mide entre 3 y 30 caracteres y todos ellos pertenecen a
      `[a-z0-9_]` THEN se acepta; ELSE se rechaza con el campo `handle`.
    violation: >
      `422` con sobre de error, `field: "handle"` y mensaje en español que nombra el
      campo. No se crea cuenta ni sesión.
    source: [FR1.5, A1]

  - id: BR1.4
    statement: "El handle es único de forma case-insensitive: no pueden coexistir dos cuentas con el mismo handle."
    category: constraint
    appliesTo: [User.handle]
    trigger: "Registro de cuenta."
    logic: >
      IF ya existe una cuenta cuyo handle normalizado coincide THEN se rechaza el
      registro; ELSE se crea la cuenta. La unicidad la garantiza la base, no una
      comprobación previa, para que dos registros simultáneos no la esquiven.
    violation: >
      `409` con mensaje en español que dice que ese nombre de usuario ya está en uso y
      `field: "handle"`. La segunda cuenta no se crea.
    source: [FR1.1, FR2.2, NFR4]

  - id: BR1.5
    statement: "La contraseña ocupa de 8 a 128 caracteres y no puede ser solo espacios."
    category: validation
    appliesTo: [User.passwordHash]
    trigger: "Registro de cuenta."
    logic: >
      IF la contraseña mide entre 8 y 128 caracteres y contiene al menos un carácter
      visible THEN se acepta; ELSE se rechaza con el campo `password`.
    violation: >
      `422` con `field: "password"` y mensaje en español. No se crea la cuenta.
    source: [FR1.5, A1]

  - id: BR1.6
    statement: "El registro exige consentimiento explícito y guarda su fecha y la versión del aviso en la misma transacción que la cuenta."
    category: policy
    appliesTo: [ConsentRecord, User]
    trigger: "Registro de cuenta."
    logic: >
      IF el cuerpo no afirma el consentimiento THEN se rechaza con el campo
      `consentAccepted`; ELSE se escriben la cuenta y su evidencia de consentimiento en
      una sola transacción, con la versión del aviso vigente y el instante de aceptación.
    violation: >
      `422` con `field: "consentAccepted"` y mensaje en español. No queda cuenta sin
      evidencia, ni evidencia sin cuenta.
    source: [FR8.1, NFR10]

  - id: BR2.1
    statement: "El acceso válido emite un token de acceso de 15 minutos y un refresh de 30 días guardado solo como derivación."
    category: calculation
    appliesTo: [RefreshToken, User]
    trigger: "Acceso con handle y contraseña."
    logic: >
      IF el handle existe y la contraseña coincide con su derivación THEN se emite un
      token de acceso con caducidad de 15 minutos y un refresh con caducidad de 30 días
      del que se guarda solo la derivación SHA-256, junto con su familia.
    violation: >
      `401` con mensaje en español. No se emite ningún token. El mensaje no distingue
      entre un handle que no existe y una contraseña equivocada.
    source: [FR1.2, NFR2]

  - id: BR2.2
    statement: "En el instante exacto de caducidad el token deja de ser válido."
    category: constraint
    appliesTo: [RefreshToken.expiresAt]
    trigger: "Cualquier petición autenticada o renovación."
    logic: >
      IF el instante actual es igual o posterior a la caducidad THEN el token se trata
      como inválido, sin margen de gracia.
    violation: >
      `401` con mensaje en español que pide volver a entrar. La petición no llega al
      dominio.
    source: [FR1.2, NFR2]

  - id: BR2.3
    statement: "Cada renovación rota el refresh: el presentado se revoca y se emite uno nuevo de la misma familia."
    category: calculation
    appliesTo: [RefreshToken]
    trigger: "Renovación con un refresh vigente."
    logic: >
      IF el refresh existe, no está revocado y no ha caducado THEN se marca revocado, se
      emite un refresh nuevo con el mismo `familyId`, y se devuelve el par completo con
      un token de acceso nuevo.
    violation: >
      `401` con mensaje en español. No se emite par nuevo.
    source: [FR1.3]

  - id: BR2.4
    statement: "Reutilizar un refresh ya rotado revoca la familia entera y obliga a volver a entrar."
    category: policy
    appliesTo: [RefreshToken.familyId]
    trigger: "Renovación con un refresh que ya fue rotado."
    logic: >
      IF el refresh presentado está revocado y su familia sigue viva THEN se revocan
      todos los tokens de esa familia y se rechaza la petición.
    violation: >
      `401` con mensaje en español que pide iniciar sesión de nuevo. Ningún token de esa
      familia vuelve a renovar.
    source: [FR1.3, NFR2]

  - id: BR2.5
    statement: "Cerrar sesión revoca el refresh presentado y todos los derivados de su familia."
    category: policy
    appliesTo: [RefreshToken]
    trigger: "Cierre de sesión."
    logic: >
      IF se presenta un refresh THEN se revoca su familia completa y se responde sin
      cuerpo. La operación es idempotente: presentar un refresh ya revocado también
      responde igual.
    violation: >
      No hay violación visible: el cierre nunca falla por un token ya revocado ni
      revela si existía.
    source: [FR1.4]

  - id: BR2.6
    statement: "Un refresh revocado o caducado no produce token de acceso."
    category: authorization
    appliesTo: [RefreshToken]
    trigger: "Renovación con un refresh revocado o caducado."
    logic: >
      IF el refresh no está vigente THEN se rechaza la renovación sin emitir token de
      acceso ni refresh nuevo.
    violation: >
      `401` con mensaje en español. La sesión sigue cerrada.
    source: [FR1.4, FR1.3]

  - id: BR3.1
    statement: "El tipo y el ID externo identifican la obra, y el ID externo se conserva tal cual."
    category: constraint
    appliesTo: [Work.type, Work.externalId, Work.workId]
    trigger: "Publicación de una opinión."
    logic: >
      IF el tipo es `cancion`, `album` o `artista` y el ID externo no está vacío THEN se
      compone la obra con ambos valores sin normalizar el ID, se conservan mayúsculas,
      ceros a la izquierda y longitud, y no se consulta ningún servicio externo.
    violation: >
      `422` con el campo responsable (`work.type` o `work.externalId`) y mensaje en
      español. No se crea la obra ni la opinión.
    source: [FR3.1, A4, NFR5]

  - id: BR3.2
    statement: "La valoración va de 0,5 a 5 en pasos de 0,5 y la reseña de 1 a 2000 caracteres visibles."
    category: validation
    appliesTo: [Opinion.rating, Opinion.text]
    trigger: "Publicación de una opinión."
    logic: >
      IF la valoración está entre 0,5 y 5 y es múltiplo de 0,5 y la reseña tiene entre 1
      y 2000 caracteres visibles y no es solo espacios THEN se acepta; ELSE se rechaza
      con el campo responsable. La valoración se guarda multiplicada por 10.
    violation: >
      `422` con `field: "rating"` o `field: "text"` y mensaje en español. `0,49`, `5,1`,
      `0,75`, la reseña vacía, la de solo espacios y la de 2001 caracteres se rechazan;
      `0,5`, `5` y 2000 caracteres se aceptan.
    source: [FR3.2, FR3.5, A2, NFR5]

  - id: BR3.3
    statement: "Publicar crea una sola opinión y escribe la caché de presentación de la obra si aún no existe."
    category: calculation
    appliesTo: [Opinion, Work]
    trigger: "Publicación de una opinión válida."
    logic: >
      IF no existe opinión previa de esa cuenta sobre esa obra THEN, en una sola
      transacción, se crea la obra con el título y el artista recibidos si aún no está,
      o se reutiliza la fila existente sin reescribirla, y se crea la opinión con autor,
      obra, valoración y reseña.
    violation: >
      Si la transacción falla, no queda ni obra huérfana ni opinión a medias.
    source: [FR3.1, FR3.2, NFR3, NFR4]

  - id: BR3.4
    statement: "Solo existe una opinión por autor y obra; el duplicado se rechaza con conflicto."
    category: constraint
    appliesTo: [Opinion]
    trigger: "Publicación de una opinión."
    logic: >
      IF ya existe una opinión de esa cuenta sobre esa obra THEN se rechaza; la
      unicidad la garantiza la base para que dos publicaciones simultáneas no la
      esquiven.
    violation: >
      `409` con mensaje en español que dice que ya existe una opinión de esa cuenta
      sobre esa obra. No se crea una segunda opinión.
    source: [FR3.2, NFR4]

  - id: BR3.5
    statement: "La respuesta de publicación devuelve la opinión completa y sin secretos."
    category: constraint
    appliesTo: [Opinion]
    trigger: "Publicación correcta."
    logic: >
      IF la opinión se creó THEN se devuelve `201` con la vista de opinión: autor
      público, obra, valoración, reseña, fechas y contadores. Nunca lleva derivaciones de
      contraseña, tokens ni datos internos.
    violation: >
      No aplica: la vista se compone en la superficie y su forma la fija el contrato
      compartido.
    source: [FR3.4, NFR1]

  - id: BR4.1
    statement: "Leer una opinión devuelve autor público, obra, valoración, reseña y fechas, sin secretos."
    category: constraint
    appliesTo: [Opinion]
    trigger: "Lectura de una opinión por su identificador."
    logic: >
      IF la opinión existe THEN se devuelve su vista completa; ELSE se responde que no se
      encontró.
    violation: >
      `404` con mensaje en español que dice que no se encontró la opinión.
    source: [FR3.4, NFR1]

  - id: BR4.2
    statement: "Leer las opiniones de una obra devuelve una página con la misma forma que el feed."
    category: calculation
    appliesTo: [Opinion, Work]
    trigger: "Lectura de las opiniones de una obra."
    logic: >
      IF la obra existe o no existe THEN se devuelve una página de opiniones de esa obra
      con el mismo orden y cursor que el feed; una obra sin opiniones no es un error.
    violation: >
      Un `type` inválido o un `externalId` vacío devuelve `422` con el campo
      responsable.
    source: [FR3.4, FR4.3]

  - id: BR4.3
    statement: "Una lista vacía es una página vacía, no un error."
    category: policy
    appliesTo: [Opinion]
    trigger: "Lectura de las opiniones de una obra sin contenido."
    logic: >
      IF no hay opiniones que devolver THEN se responde `200` con la lista vacía y
      `nextCursor` nulo; el mensaje de «todavía no hay contenido» lo pone la app a
      partir de esa lista vacía.
    violation: >
      No aplica: confundir vacío con error es un defecto de la app, no del servicio.
    source: [FR4.4, FR3.4]

  - id: BR5.1
    statement: "El feed es global: toda cuenta autenticada ve todas las opiniones, siga o no a sus autores."
    category: policy
    appliesTo: [Opinion]
    trigger: "Lectura del feed."
    logic: >
      IF la petición está autenticada THEN se devuelven las opiniones de todas las
      cuentas, sin filtrar por seguimientos ni por autor.
    violation: >
      `401` si la petición no está autenticada, con mensaje en español.
    source: [FR4.1, FR6.3]

  - id: BR5.2
    statement: "El feed se pagina por cursor: 20 elementos por defecto, 50 como máximo, de más reciente a más antiguo y con el ID como desempate."
    category: calculation
    appliesTo: [Opinion]
    trigger: "Lectura del feed."
    logic: >
      IF la petición no trae límite THEN se usan 20 elementos; IF trae un límite entre 1
      y 50 THEN se respeta; IF trae más de 50 THEN se rechaza. El orden es por fecha de
      creación descendente y, en caso de empate, por identificador descendente. La
      respuesta trae el cursor del último elemento cuando queda más contenido.
    violation: >
      `422` con `field: "limit"` y mensaje en español para un límite fuera de rango.
    source: [FR4.3, NFR6]

  - id: BR5.3
    statement: "Un cursor inválido devuelve un error de campo, nunca una página vacía silenciosa."
    category: validation
    appliesTo: [Opinion]
    trigger: "Lectura del feed o de una lista con cursor."
    logic: >
      IF el cursor no se puede decodificar o no corresponde a la forma esperada THEN se
      rechaza la petición; ELSE se devuelven los elementos posteriores a su posición.
    violation: >
      `422` con `field: "cursor"` y mensaje en español. No se devuelve una lista vacía.
    source: [FR4.3]

  - id: BR5.4
    statement: "El cursor es opaco y estable: el cliente lo reenvía sin interpretarlo."
    category: constraint
    appliesTo: [Opinion]
    trigger: "Cualquier listado paginado."
    logic: >
      IF el servicio emite un cursor THEN codifica la posición (fecha e identificador)
      sin exponer detalles internos; el mismo cursor devuelve siempre la misma página
      mientras el contenido no cambie.
    violation: >
      Un cursor manipulado cae en BR5.3.
    source: [FR4.3, NFR5]

  - id: BR6.1
    statement: "Todo error que sale del servicio usa un sobre único, en español y con el campo responsable."
    category: policy
    appliesTo: [toda la superficie /api/v1]
    trigger: "Cualquier petición que no puede completarse."
    logic: >
      IF una petición falla THEN la respuesta lleva `{ error: { code, message, field? } }`
      con `code` estable, `message` en español y en lenguaje llano, y `field` cuando el
      fallo es de un campo. Nunca lleva traza de pila, código técnico en el texto ni
      mensaje en inglés.
    violation: >
      No aplica: una respuesta fuera de ese sobre es un defecto del servicio.
    source: [FR7.1, NFR7]

  - id: BR6.2
    statement: "Un envío duplicado o una sesión caducada a mitad de flujo no crea duplicados ni pierde lo escrito."
    category: policy
    appliesTo: [Opinion, User]
    trigger: "Reintento de una escritura; petición con token caducado."
    logic: >
      IF llega una segunda publicación idéntica de la misma cuenta sobre la misma obra
      THEN la unicidad de BR3.4 la rechaza con conflicto en lugar de duplicar el
      contenido; IF el token de acceso ha caducado THEN se responde `401` con un mensaje
      que pide renovar, para que la app renueve y reintente.
    violation: >
      `409` o `401`, ambos con sobre de error en español. El servicio nunca acepta dos
      veces la misma escritura.
    source: [FR7.3, NFR4]

  - id: BR6.3
    statement: "Ninguna respuesta incluye contraseña, derivación de contraseña, refresh plano ajeno ni datos internos."
    category: constraint
    appliesTo: [toda la superficie /api/v1]
    trigger: "Cualquier respuesta."
    logic: >
      IF se compone una respuesta THEN solo viajan los campos de la vista que fija el
      contrato compartido; los campos internos se quedan en el dominio.
    violation: >
      No aplica: un campo interno en una respuesta es un defecto del servicio.
    source: [NFR1]

  - id: BR7.1
    statement: "La ruta de salud responde que el servicio está sano solo si PostgreSQL responde."
    category: policy
    appliesTo: [servicio, PostgreSQL]
    trigger: "Consulta a la ruta de salud."
    logic: >
      IF la API responde y la consulta de sonda a la base responde en el tiempo previsto
      THEN se devuelve `200`; IF la base no responde o tarda más que el timeout THEN se
      devuelve `503` con sobre de error en español que dice que la base no está
      disponible.
    violation: >
      `503` explícito. La ruta nunca responde `200` con la base caída.
    source: [FR9.1, NFR3]

  - id: BR7.2
    statement: "Los logs identifican operación y resultado sin contraseñas, tokens ni datos personales."
    category: policy
    appliesTo: [servicio]
    trigger: "Cada petición atendida y cada error."
    logic: >
      IF se registra una petición o un error THEN el registro identifica la operación,
      el resultado y el identificador de correlación, y omite contraseñas, tokens,
      derivaciones, cuerpos completos y datos personales.
    violation: >
      No aplica: un secreto en un log es un defecto del servicio y se corrige antes del
      PR.
    source: [NFR7, FR7.1]
```

## Resumen

| Grupo | Qué cubre | Reglas |
|---|---|---|
| **BR1** Registro | Normalización del handle, derivación de la contraseña, límites, unicidad y consentimiento | BR1.1 – BR1.6 |
| **BR2** Sesión | Emisión, caducidad exacta, rotación, revocación de familia y cierre | BR2.1 – BR2.6 |
| **BR3** Publicación | Obra opaca, límites de valoración y reseña, caché de presentación y duplicado | BR3.1 – BR3.5 |
| **BR4** Lectura | Vista completa sin secretos, página por obra y lista vacía | BR4.1 – BR4.3 |
| **BR5** Feed | Alcance global, cursor acotado, cursor inválido y opacidad | BR5.1 – BR5.4 |
| **BR6** Errores | Sobre único en español, duplicados y sesión caducada, nada interno en respuestas | BR6.1 – BR6.3 |
| **BR7** Salud y log | Sonda de base y registros sin secretos | BR7.1 – BR7.2 |

Tres reglas conviene leer juntas porque se sostienen entre sí: **BR2.3**, **BR2.4** y **BR2.6** son la misma historia contada en el orden en que ocurre. Renovar rota (BR2.3); reutilizar un token rotado quema la familia (BR2.4); y un token quemado no vuelve a emitir acceso (BR2.6). Sin las tres, la rotación no protege nada.

Y dos parejas que no deben separarse al implementar: **BR1.4** con **BR3.4** (la unicidad la impone la base, no una comprobación previa, para que dos peticiones simultáneas no la esquiven) y **BR5.2** con **BR5.3** (el cursor se valida antes de paginar, para que un cursor roto no se disfrace de lista vacía).
