# Decisiones de arquitectura — Backend de Melodify

Registro de las decisiones significativas de Domain Design. Cada una sigue el formato Contexto, Decisión, Consecuencias y Alternativas rechazadas. Los componentes que resultan están en `components.md`.

## ADR-001: Valoración en décimas como entero

- **Estado**: Aceptada
- **Fecha**: 2026-11-28

### Contexto

El requisito pide valoraciones de 0,5 a 5 en pasos de 0,5 (FR3.2), pero la columna `opinions.rating` es `SMALLINT` con una restricción `CHECK` de 1 a 5. Hoy no puede guardar 0,5 ni 4,5, y la app ya expresa medias estrellas. La decisión condiciona el contrato, la migración y las pruebas de frontera.

### Decisión

La valoración se guarda como entero de décimas (1 a 10) y el contrato y la app siguen hablando de 0,5 a 5 en pasos de 0,5. La conversión vive en el borde del contrato: la API recibe y devuelve 0,5–5,0 y el componente de opiniones persiste la décima.

### Consecuencias

- Positivas: la base no pierde precisión, las comparaciones y los `CHECK` siguen siendo enteros, y las pruebas de frontera (0,49, 5,1, 0,75) son exactas.
- Negativas: hay una conversión que documentar y probar en los dos sentidos; quien lea la tabla ve décimas y no estrellas.
- Neutrales: la restricción de la base pasa de 1–5 a 1–10; el cambio de semántica exige migración.

### Alternativas rechazadas

- **Decimal de un dígito (`Decimal(2,1)`)**: guarda 0,5–5,0 tal cual, pero introduce comparaciones decimales y un tipo que Prisma serializa de forma menos directa en JSON; no aporta nada frente a la décima entera.
- **Mantener enteros de 1 a 5 y corregir el requisito**: contradice FR3.2 y la experiencia ya acordada de medias estrellas.

## ADR-002: Título y artista como caché de presentación

- **Estado**: Aceptada
- **Fecha**: 2026-11-28

### Contexto

FR3.1 dice que el backend no consulta Spotify ni guarda metadatos, pero la tabla `works` ya guarda `title` y `artist` enviados por el cliente, y el segundo dispositivo necesita algo legible en el feed cuando no tiene sesión de Spotify. Sin esos campos, el feed mostraría IDs opacos.

### Decisión

El servicio guarda el título y el artista que envía el cliente como caché de presentación de la obra, escritos al publicar la primera opinión y nunca reescritos después. El servicio sigue sin consultar Spotify, sin guardar tokens y sin guardar credenciales. La redacción de FR3.1 se enmienda para decir exactamente eso.

### Consecuencias

- Positivas: el feed es legible en el segundo dispositivo y con el servicio de Spotify caído; la app no necesita resolver metadatos para leer.
- Negativas: la caché puede quedar desactualizada si Spotify cambia el título; se acepta y se ignora la discrepancia, sin reescribir la fila.
- Neutrales: el cliente es la fuente del texto; una obra sin opiniones no existe en el servicio.

### Alternativas rechazadas

- **Quitar los metadatos del servicio**: obliga a la app a resolver cada obra para pintar el feed y deja IDs opacos cuando no hay sesión de Spotify, justo en el estado degradado que FR7.2 exige.
- **Un único campo de presentación**: pierde la separación entre título y artista que la tarjeta compartida ya usa.

## ADR-003: Actividad pública derivada del estado actual

- **Estado**: Aceptada
- **Fecha**: 2026-11-28

### Contexto

FR4.2 pide mostrar publicación, edición, me gusta, comentario, seguimiento y dejar de seguir. Las ediciones sobrescriben la opinión y los «dejar de seguir» borran la fila, así que esas acciones no se pueden deducir del estado actual. La decisión de la persona fue: no mostrar los «dejar de seguir» y sí mostrar las ediciones.

### Decisión

La actividad es una proyección de solo lectura que se compone en el momento de la consulta: publicación y edición desde las opiniones (la edición se muestra cuando la fecha de actualización es posterior a la de creación), me gusta y comentarios desde las interacciones, y seguimiento desde las relaciones vigentes. No se muestra ningún «dejar de seguir» ni me gusta retirado, y no se escribe ninguna tabla de eventos.

### Consecuencias

- Positivas: no hay escritura adicional en cada mutación ni riesgo de que el registro de actividad se desincronice; la actividad refleja siempre el estado real.
- Negativas: de una opinión editada varias veces solo se conoce la última edición; un «dejar de seguir» no deja rastro visible; una acción que deja de existir desaparece del historial.
- Neutrales: FR4.2 y AC5.2.1 se enmiendan para excluir «dejar de seguir»; la actividad comparte cursor, orden y estados con el feed.

### Alternativas rechazadas

- **Tabla `ActivityEvent` de solo adición**: permite historial completo, pero obliga a escribir en cada mutación, a mantener la coherencia transaccional y a decidir qué hacer con acciones borradas; la persona pidió no mostrar los «dejar de seguir», así que el historial completo no compensa.
- **Híbrido con registro solo de ediciones y «dejar de seguir»**: añade una tabla para dos casos, uno de los cuales se descartó; la edición se obtiene de `updatedAt` sin tabla nueva.

## ADR-004: Ocho componentes

- **Estado**: Aceptada
- **Fecha**: 2026-11-28

### Contexto

El servicio necesita identidad y sesión, obras y opiniones, me gusta y comentarios, seguimientos, actividad, la superficie HTTP, los contratos compartidos y el adaptador de la app. Había al menos tres descomposiciones viables y la elección afecta a la propiedad de entidades y al orden de las unidades de Construction.

### Decisión

Se adoptan ocho componentes: `AccountComponent`, `OpinionComponent`, `EngagementComponent`, `FollowComponent`, `ActivityComponent`, `HttpApiComponent`, `ContractsComponent` y `MobileClientComponent`. Cada entidad tiene un solo dueño; la actividad no posee entidades y los contratos no dependen de nadie.

### Consecuencias

- Positivas: cada bloque tiene un ciclo de cambio y una responsabilidad nombrables; las entidades no se comparten; la actividad puede cambiar sin tocar las mutaciones.
- Negativas: ocho bloques son más ceremonia que un monolito de tres módulos; el adaptador móvil y los contratos añaden dos piezas al grafo.
- Neutrales: el grafo es acíclico y simétrico; Units Generation decidirá cómo se agrupan en unidades desplegables.

### Alternativas rechazadas

- **Seis componentes** (unir me gusta, comentarios y seguimientos): mezcla tres ciclos de cambio y dos restricciones de unicidad distintas en un bloque que crecería sin límite.
- **Diez componentes** (separar cuentas de sesión y separar me gusta de comentarios): fragmenta la identidad y la sesión, que comparten el mismo ciclo de seguridad y la misma entidad `User`, y convierte un caso pequeño en dos módulos que siempre cambian juntos.

## ADR-005: Anonimización inmediata al borrar la cuenta

- **Estado**: Aceptada
- **Fecha**: 2026-11-28

### Contexto

FR8.2 permite eliminar o anonimizar cuenta, perfil, opiniones, me gusta, comentarios y seguimientos en un plazo máximo de 30 días, sin conservación adicional de datos personales. Las opiniones tienen `onDelete: Restrict` y los comentarios de otras personas las referencian; un borrado físico en cascada se llevaría contenido ajeno.

### Decisión

El borrado anonimiza de inmediato, sin plazo pendiente ni trabajo programado: se borran contraseña, consentimiento y refresh, el handle se sustituye por un marcador no reversible y el contenido queda atribuido a «Cuenta eliminada». No queda ningún dato personal accesible por la API.

### Consecuencias

- Positivas: cumple el plazo con margen (0 días frente a 30), no necesita planificador local y no destruye comentarios de otras personas.
- Negativas: la fila de la cuenta permanece para sostener las referencias; hay que probar que ningún campo personal sobrevive y que el handle original queda libre.
- Neutrales: el borrado es irreversible; no hay cancelación porque no hay periodo de gracia.

### Alternativas rechazadas

- **Borrado físico inmediato**: elimina también opiniones y los comentarios de otras personas sobre ellas; destruye conversación ajena y complica las referencias.
- **Solicitud con 30 días de gracia y cancelación**: añade una entidad, un endpoint y un trabajo programado para un plazo que se puede cumplir de inmediato; más superficie y más modos de fallo.

## ADR-006: Migración nueva con reversión revisada

- **Estado**: Aceptada
- **Fecha**: 2026-11-28

### Contexto

El diseño necesita cambios de esquema que la migración inicial no cubre: la semántica de la valoración (ADR-001), el tipo de obra, la biografía y el avatar del perfil, el registro de consentimiento y el borrado de cuenta (ADR-005), además de las longitudes de reseña y comentario que fijan FR3.2 y FR5.2. La regla del equipo exige que todo cambio de esquema en PostgreSQL lleve una migración de reversión revisada y la autorización de quien aprueba el PR.

### Decisión

Los cambios se aplican en una migración nueva sobre la base de la inicial, con su script de reversión revisado y probado, y no editando la migración ya aplicada. La migración y su reversión viajan en el mismo PR que el código que las usa.

### Consecuencias

- Positivas: la base local existente se puede actualizar y revertir sin recrear el volumen; el PR deja el cambio y su vuelta atrás en el mismo sitio.
- Negativas: hay que mantener dos scripts y probar ambos; la migración inicial queda con una semántica antigua de `rating` que solo la nueva corrige.
- Neutrales: Functional Design detallará los tipos y las restricciones exactas; aquí solo se fija que hay migración nueva y reversión.

### Alternativas rechazadas

- **Editar la migración inicial**: funciona en una base recién creada, pero no en la que ya está migrada en el portátil y no deja reversión; incumple la regla del equipo.
- **Recrear el volumen**: pierde los datos locales y no es una reversión; no sirve como procedimiento.
