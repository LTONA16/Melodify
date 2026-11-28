# Domain Design — Preguntas

Estas decisiones fijan los bloques lógicos del servicio y resuelven los puntos donde los requisitos aprobados y el esquema ya existente no coinciden. No reabren el alcance, las historias ni la verificación entre dos dispositivos.

## Sources

- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/requirements-analysis/requirements.md`: FR1-FR9 y NFR1-NFR10.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/user-stories/stories.md`: 16 historias y 48 criterios de aceptación.
- `aidlc/spaces/default/codekb/Melodify/architecture.md`: modular monolith Fastify, contratos compartidos y flujo de datos.
- `aidlc/spaces/default/codekb/Melodify/component-inventory.md`: frontera entre API, contratos, app y paquetes compartidos.
- `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/practices-discovery/team-practices.md`: ramas, pruebas y ausencia de entornos remotos.
- `apps/api/prisma/schema.prisma` y `apps/api/prisma/migrations/20261125214327_init/migration.sql`: esquema vigente.

## Q1. [Producto] ¿Cómo se guarda una valoración de 0,5 a 5 en pasos de 0,5?

El requisito aprobado pide valoraciones de 0,5 a 5 en pasos de 0,5 (FR3.2), pero la columna actual `opinions.rating` es `SMALLINT` con una restricción `CHECK` de 1 a 5: hoy no puede guardar 0,5 ni 4,5. Hay que elegir cómo se representa antes de detallar el contrato.

A. Guardar décimas como entero (1 a 10): 0,5 se guarda como 1 y 5 como 10; el contrato y la app siguen hablando en pasos de 0,5. (Recommended)

B. Guardar la nota como decimal de un dígito (`Decimal(2,1)`): la base almacena 0,5 a 5,0 tal cual.

C. Mantener enteros de 1 a 5 y corregir el requisito y la app para que solo admitan notas enteras.

D. Not yet defined.

X. Other (please specify)

[Answer]: A

## Q2. [Producto] ¿El servicio guarda el título y el artista de la obra?

El requisito dice que el backend «no consulta Spotify ni guarda metadatos» (FR3.1), pero la tabla `works` ya guarda `title` y `artist` enviados por el cliente, y el feed del segundo dispositivo necesita algo legible que mostrar cuando no hay sesión de Spotify.

A. Mantener `title` y `artist` como caché de presentación enviada por el cliente y ajustar la redacción de FR3.1 a «no consulta Spotify ni guarda tokens»; una discrepancia posterior no reescribe la fila. (Recommended)

B. Quitar `title` y `artist` del servicio: la app resuelve los metadatos desde Spotify o el catálogo de ejemplo, y el feed muestra el ID cuando no puede resolverlos.

C. Guardar un único campo de presentación (el texto que el cliente quiera mostrar) en lugar de título y artista por separado.

D. Not yet defined.

X. Other (please specify)

[Answer]: A

## Q3. [Producto] ¿Cómo se construye la actividad pública de una cuenta?

El requisito pide mostrar publicación, edición, me gusta, comentario, seguimiento y dejar de seguir (FR4.2). Las ediciones sobrescriben la opinión y los «dejar de seguir» borran la fila, así que no se pueden deducir de las tablas actuales.

A. Tabla `ActivityEvent` de solo adición, escrita en la misma transacción que cada acción; la actividad se lee de ahí con el mismo cursor que el feed. (Recommended)

B. Deducir la actividad de las tablas actuales y aceptar que las ediciones y los «dejar de seguir» no aparezcan.

C. Híbrido: deducir el estado actual y registrar solo ediciones y «dejar de seguir» en un registro aparte.

D. Not yet defined.

X. Other (please specify)

[Answer]: X. Que no muestre los dejar de seguir; las ediciones sí se muestran.

## Q4. [Arquitectura] ¿Qué descomposición en componentes se adopta?

Los bloques candidatos son los que se van a escribir: cuentas y sesión, obras y opiniones, me gusta y comentarios, seguimientos, actividad, la superficie HTTP, los contratos compartidos y el adaptador de la app. La pregunta fija cuántos bloques separados se reconocen.

A. Ocho componentes: `AccountComponent`, `OpinionComponent`, `EngagementComponent`, `FollowComponent`, `ActivityComponent`, `HttpApiComponent`, `ContractsComponent` y `MobileClientComponent`. (Recommended)

B. Seis componentes: unir me gusta, comentarios y seguimientos en un solo componente social, y mantener el resto.

C. Diez componentes: separar cuentas de sesión y separar me gusta de comentarios.

D. Not yet defined.

X. Other (please specify)

[Answer]: A

## Q5. [Producto] ¿Cómo se cumple el borrado de cuenta en un máximo de 30 días?

El requisito permite eliminar o anonimizar cuenta, perfil, opiniones, me gusta, comentarios y seguimientos en un plazo máximo de 30 días (FR8.2), sin conservación adicional de datos personales. Las opiniones tienen `onDelete: Restrict` y los comentarios de otras personas las referencian.

A. Anonimizar de inmediato: se borran los datos personales y el contenido queda atribuido a «Cuenta eliminada», sin trabajo programado ni plazo pendiente. (Recommended)

B. Borrado físico inmediato: se eliminan usuario, opiniones, comentarios, me gusta y seguimientos; los comentarios de otras personas sobre esas opiniones desaparecen.

C. Registrar una solicitud con 30 días de gracia y un endpoint para cancelarla; un trabajo local ejecuta el borrado al vencer el plazo.

D. Not yet defined.

X. Other (please specify)

[Answer]: A
