# Requisitos de fiabilidad detallados — u3-api-skeleton

> Proveniencia: `functional-spec.md` (W1, W3, W5, W8 y SM1) y `rules.md` de `functional-design/`; `requirements.md` (FR1.2, FR1.3, FR3.1, FR4.3, FR9.1 y NFR3–NFR5); `contract-summary.md` (C1, C3 y C4); `technology-stack.md`; y las reglas activas del espacio. U3 ejecuta las escrituras y lecturas reales sobre PostgreSQL; su fiabilidad es la de un proceso y una base en el portátil, sin reintentos distribuidos ni réplicas.

No hay objetivo numérico de disponibilidad: A5 y NFR6 lo excluyen, y prometer un 99,x % sobre un portátil sería una cifra inventada. Lo que se exige es que **el servicio diga la verdad**: que una escritura confirmada exista, que una escritura rechazada no se presente como aceptada, y que una base caída se vea como una base caída y no como una lista vacía.

## NFR3 — Fiabilidad

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR3.1 | Ninguna operación de base de datos queda sin plazo: la conexión tiene límite de establecimiento, la sonda de salud tiene su propio límite y ninguna ruta espera indefinidamente a PostgreSQL. | NFR3, BR7.1, C4 (Q5-A) | Una prueba con un doble que nunca resuelve la consulta de salud recibe `503` dentro del límite de la sonda; ninguna ruta de la superficie puede quedarse esperando más que el plazo de NFR6.1. |
| NFR3.2 | Las escrituras que tocan más de una entidad van en una sola transacción: alta de cuenta con su evidencia de consentimiento, y publicación con la resolución de la obra y la creación de la opinión. | NFR3, BR1.6, BR3.3 | Si la transacción falla, no queda cuenta sin evidencia ni obra huérfana sin opinión; las pruebas lo comprueban forzando el fallo de la segunda escritura. |
| NFR3.3 | Una escritura rechazada nunca se presenta como aceptada: el `201` o el `200` se emite después de que la transacción confirme, y un conflicto de unicidad se responde como conflicto. | NFR3, BR1.4, BR3.4, BR6.2 | Un registro o una publicación que la base rechaza devuelve `409` con sobre de error y no deja filas; ninguna prueba observa un `201` seguido de una fila ausente. |
| NFR3.4 | La rotación del refresh es atómica: revocar el presentado y emitir el sucesor ocurren en una sola transacción, y quemar una familia revoca todos sus eslabones de una vez. | NFR3, NFR2, BR2.3, BR2.4, SM1 | Tras una renovación existe exactamente un eslabón vigente de la familia; la reutilización de uno rotado deja la familia entera revocada y ninguna renovación posterior emite token. |
| NFR3.5 | Una base caída se manifiesta: `/health` responde `503` y las rutas de datos fallan con el sobre de error, nunca con un `200` de lista vacía. | NFR3, FR9.1, BR7.1 | Con el doble de base caído, `/health` devuelve `503` y el feed devuelve el sobre de error; ninguna respuesta declara éxito sin haber leído la base. |
| NFR3.6 | El arranque falla pronto y en español cuando falta configuración obligatoria, nombrando la variable y nunca su valor. | NFR3, NFR9, `apps/api/src/config/env.ts` | Un proceso sin `DATABASE_URL` o sin `JWT_ACCESS_SECRET` no arranca y el mensaje nombra la variable ausente; ninguna prueba imprime el valor del secreto. |

## NFR4 — Concurrencia y consistencia

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR4.1 | La unicidad la impone la base, no una comprobación previa: `handle` único y una sola opinión por autor y obra. Dos peticiones simultáneas no pueden crear dos filas. | NFR4, BR1.4, BR3.4, C1 | Dos registros con el mismo `handle` dejan una cuenta y un `409`; dos publicaciones simultáneas de la misma cuenta sobre la misma obra dejan una opinión y un `409`. |
| NFR4.2 | Toda operación que resuelve o crea varias filas —publicar resolviendo la obra, rotar un refresh— se comporta igual en concurrencia que en secuencia, apoyándose en transacción o en restricción de base. | NFR4, BR3.3, BR2.3 | Dos dispositivos que publican sobre la misma obra nueva a la vez dejan una sola fila de obra y ninguna opinión huérfana; el resultado es el mismo que si hubieran ido en orden. |
| NFR4.3 | Ninguna acción se pierde en silencio: un duplicado o una sesión caducada se responde con conflicto o con `401` y sobre de error, nunca con un éxito vacío. | NFR4, BR6.2, FR7.3 | Un segundo envío idéntico devuelve `409`; una petición con el token caducado devuelve `401` con mensaje que pide renovar; ninguno de los dos casos responde `2xx`. |

## NFR5 — Datos y tiempo

| ID | Requisito detallado | Fuente | Criterio verificable |
|---|---|---|---|
| NFR5.1 | El `externalId` de la obra es opaco y se conserva tal cual: mayúsculas, ceros a la izquierda y longitud exacta, sin recortar ni normalizar. | NFR5, FR3.1, BR3.1 | Publicar con `0AbC01` guarda y devuelve `0AbC01`; ninguna capa lo pasa a minúsculas ni lo recorta. |
| NFR5.2 | El `handle` se compara de forma insensible a mayúsculas y se escribe y devuelve siempre en minúsculas. | NFR5, FR2.2, BR1.1, BR1.4 | Registrar `Ana` crea `ana`; acceder con `ANA` encuentra la misma cuenta; la vista pública muestra `ana`. |
| NFR5.3 | Los instantes se guardan con zona horaria y se serializan como ISO 8601 con offset; el servicio compara caducidades con su propio reloj. | NFR5, BR2.2, C1 (`timestamptz`) | Las fechas de las vistas llevan offset; en el instante exacto de caducidad el token se rechaza sin margen; ninguna cabecera ni campo del cliente decide la caducidad. |
| NFR5.4 | El orden de las listas es estable: fecha de creación descendente y, en caso de empate, identificador descendente. El cursor codifica esa posición —fecha e identificador— y es opaco para el cliente. | NFR5, FR4.3, BR5.2, BR5.3, BR5.4 | Dos opiniones con el mismo instante aparecen una sola vez al paginar; el mismo cursor devuelve la misma página; un cursor que no decodifica o no tiene la forma esperada devuelve `422` con `field: "cursor"`. |
| NFR5.5 | Los textos se validan por caracteres visibles: emoji, marcas combinantes y saltos de línea cuentan como la persona los ve, no como unidades UTF-16. | NFR5, BR3.2, FR3.5 | Una reseña de 2000 caracteres visibles con emoji se acepta; una de 2001 se rechaza; una de solo espacios o solo saltos se rechaza con `field: "text"`. |

## Lo que esta etapa no promete

No hay réplicas, ni recuperación ante desastre, ni copias de seguridad automáticas: la base es un contenedor local que se recrea con sus migraciones. La durabilidad que se exige es la de PostgreSQL en el portátil, no la de un servicio gestionado, y decirlo evita que alguien lea estos requisitos como una promesa de disponibilidad.
