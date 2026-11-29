# Unidades de trabajo — Backend de Melodify

> Descomposición de los ocho componentes de `aidlc/spaces/default/intents/261125-melodify-api-backend/inception/domain-design/components.md` en cinco unidades que se construyen y prueban por separado. Las decisiones que las fijan están en `decisions.md`; los requisitos, en `requirements.md`; el reparto de historias, en `unit-of-work-story-map.md`; la topología, en `unit-of-work-dependency.md`.

## Resumen de unidades

| Unit ID | Directory | Kind | Complejidad | Qué entrega |
|---|---|---|---|---|
| U1 | `u1-schema-base` | `spec` | S | Migración inicial de esquema y su reversión |
| U2 | `u2-contracts` | `library` | M | `packages/contracts`: esquemas Zod y tipos compartidos |
| U3 | `u3-api-skeleton` | `service` | L | El tramo del esqueleto: cuentas, opiniones, feed, salud y sus pantallas |
| U4 | `u4-api-social` | `service` | L | Perfiles, me gusta, comentarios, seguimientos y actividad |
| U5 | `u5-app-adapter` | `ui` | L | Adaptador HTTP de la app y respaldo local de solo lectura |

La elección de fronteras sigue la respuesta Q1-B (cuatro unidades con el esqueleto como primera capacidad), ampliada con la unidad base de esquema que fija Q6-B, lo que da cinco unidades. Las respuestas Q2-A, Q3-A, Q4-A, Q5-A y Q7-A fijan el alcance del tramo, los contratos como base, un solo servicio desplegable, el orden topológico estricto y la dependencia del adaptador respecto de las rutas reales.

## U1 — `u1-schema-base` (`spec`)

- **Descripción**: la migración inicial de PostgreSQL y su script de reversión. Crea las tablas `User`, `RefreshToken`, `ConsentRecord`, `Work`, `Opinion`, `Like`, `Comment` y `Follow` con sus claves, restricciones de unicidad y relaciones, y deja la valoración en décimas que fija ADR-001.
- **Responsabilidades**:
  - Definir el esquema físico completo (Prisma) con un solo dueño por entidad, tal como fija `components.md` §Entity Ownership.
  - Incluir la migración de reversión revisada que exige ADR-006 y la regla del equipo.
  - Fijar las restricciones únicas: `handle` case-insensitive, una opinión por autor y obra, un me gusta por cuenta y opinión, un seguimiento por par de cuentas y la prohibición de auto-seguimiento.
- **Modelo de despliegue**: embebida; el esquema viaja dentro de `apps/api` y se aplica contra el PostgreSQL local en Docker. No es un artefacto desplegable por sí sola.
- **Notas de implementación**: es la base de toda persistencia; ninguna otra unidad puede guardar nada antes de que exista. La migración y su reversión viajan en el mismo PR que el código que las usa (ADR-006).

## U2 — `u2-contracts` (`library`)

- **Descripción**: `packages/contracts`, la única fuente de esquemas Zod y tipos TypeScript que comparten el servicio y la app.
- **Responsabilidades**:
  - Publicar los tipos desde la raíz del paquete y los esquemas desde `./schemas`, sin arrastrar React ni red al bundle móvil.
  - Mantener una sola definición de paginación por cursor, vistas de sesión, vistas sociales y sobre de error.
  - Versionar los contratos de petición, respuesta y error de todas las capacidades del alcance.
- **Modelo de despliegue**: embebida; paquete consumido en el lugar por el servicio y por la app. No tiene runtime propio.
- **Notas de implementación**: al ser la base de contratos (Q3-A), cada unidad que la necesita depende de ella. Cambiar el paquete obliga a recompilar servicio y app.

## U3 — `u3-api-skeleton` (`service`)

- **Descripción**: el tramo del esqueleto. Reúne `AccountComponent` (registro, acceso, renovación y cierre de sesión reales), `OpinionComponent` (publicar y leer una opinión y el feed global), la ruta de salud de `HttpApiComponent` y las pantallas de la app que usan ese recorrido. Es el primer tramo que corre de punta a punta.
- **Responsabilidades**:
  - Registro con `handle` único y contraseña Argon2id, acceso con JWT de 15 minutos y refresh rotatorio, renovación y cierre de sesión (FR1).
  - Publicar una opinión con valoración y reseña válidas y leer una opinión o las de una obra (FR3.1, FR3.2, FR3.4, FR3.5).
  - Feed global paginado por cursor (FR4.1, FR4.3) y ruta de salud que informa del estado de PostgreSQL (FR9.1).
  - Las pantallas de la app que consumen ese recorrido (registro, acceso, crear y leer opinión, feed).
- **Modelo de despliegue**: compartido; forma parte del único servicio Fastify desplegable (Q4-A).
- **Notas de implementación**: demuestra el recorrido afirmado del esqueleto: crear una cuenta real, publicar una opinión desde un dispositivo y verla en el segundo dispositivo de la misma red local. Depende de `u1-schema-base` y `u2-contracts`. Es el tramo que pasa por el checkpoint de esqueleto del equipo.

## U4 — `u4-api-social` (`service`)

- **Descripción**: el resto de las capacidades del servicio sobre la base ya probada: perfil público (lectura y edición), me gusta, comentarios, seguimientos y actividad pública.
- **Responsabilidades**:
  - Perfil público y edición por la cuenta dueña, con avatar como referencia de texto (FR2, FR8.3 rectificación).
  - Me gusta idempotentes y sus contadores; comentarios con validación, protección de doble envío y listado paginado (FR5).
  - Seguir y dejar de seguir sin duplicados ni auto-seguimiento, y listas de seguidores y seguidos con cursor estable (FR6).
  - Actividad pública derivada del estado actual, con el mismo cursor, orden y estados que el feed (FR4.2, ADR-003).
  - Edición de la propia opinión (FR3.3).
- **Modelo de despliegue**: compartido; parte del mismo servicio Fastify (Q4-A).
- **Notas de implementación**: depende de `u1-schema-base`, `u2-contracts` y `u3-api-skeleton` porque reutiliza cuentas, opiniones y el esquema de cursor ya construidos.

## U5 — `u5-app-adapter` (`ui`)

- **Descripción**: `MobileClientComponent`, el adaptador HTTP de la app a los puertos que consumen las pantallas, con renovación silenciosa de sesión y respaldo local de solo lectura.
- **Responsabilidades**:
  - Traducir `/api/v1` a los puertos de la app y `SessionView`/`UserView` a la sesión de la app.
  - Renovar la sesión en silencio antes de una acción cuando haga falta.
  - Traducir cada fallo a un mensaje en español, en lenguaje llano y con «Reintentar», conservando lo escrito.
  - Servir el respaldo local en solo lectura cuando el servicio no responde, bloquear las escrituras y sustituirlo por datos frescos al reintentar (FR7.2, FR7.3).
- **Modelo de despliegue**: embebido en la app Expo Go; no hay compilación nativa ni tienda.
- **Notas de implementación**: depende de `u2-contracts` y de las rutas reales de `u3-api-skeleton` y `u4-api-social` (Q7-A), porque se construye contra el servicio que ya expone esas rutas, no contra dobles.

## Modelo de despliegue

Un solo servicio desplegable (Fastify + PostgreSQL en Docker en el portátil) para U1, U3 y U4; U2 es un paquete compartido embebido; U5 corre en Expo Go sobre el teléfono. Las unidades son de construcción, no de despliegue (Q4-A). «Desplegar» significa arrancar el servicio local y abrir la app en el dispositivo.
