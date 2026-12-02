# Plan de Bolts — Backend de Melodify

> Secuencia de construcción del intent `261125-melodify-api-backend`. Un **Bolt** es una pasada de construcción sobre una o varias Unidades de Trabajo que termina en algo que corre y se puede demostrar. La DAG de unidades manda el orden posible; este plan elige el camino y lo justifica en `risk-and-sequencing-rationale.md`. El motor de AI-DLC agrupa el trabajo real por la DAG de `unit-of-work-dependency.md`; este documento es el plan que lee la persona en la puerta.

## Resumen

| Bolt | Unidades | Papel | Depende de |
|---|---|---|---|
| B1 · `bolt-01-base` | U1 `u1-schema-base` + U2 `u2-contracts` | Base habilitadora (esquema y contratos) | — |
| B2 · `bolt-02-skeleton` | U3 `u3-api-skeleton` | Esqueleto que corre de punta a punta | B1 |
| B3 · `bolt-03-social` | U4 `u4-api-social` | Capacidades sociales sobre la base probada | B2 |
| B4 · `bolt-04-adapter` | U5 `u5-app-adapter` | Adaptador de app y respaldo local | B3 |

Ejecución **serial**: un Bolt activo a la vez, en este orden (Q2-A). El orden es topológico y no se desvía de la DAG.

## B1 · `bolt-01-base` — Esquema y contratos

- **Unidades**: U1 `u1-schema-base` (migración y reversión de PostgreSQL) y U2 `u2-contracts` (`packages/contracts`: esquemas Zod y tipos compartidos).
- **Marcador de esqueleto**: no. Son unidades base habilitadoras: no corren por sí solas; preparan el terreno del esqueleto.
- **Prerrequisitos**: ninguno dentro del trabajo. Fuera, PostgreSQL local en Docker (`postgres:16-alpine`).
- **Definición de terminado**:
  - Esquema físico completo (Prisma) con las ocho tablas y sus restricciones únicas: `handle` case-insensitive, una opinión por autor y obra, un me gusta por cuenta y opinión, un seguimiento por par y sin auto-seguimiento, valoración en décimas.
  - Migración aplicada y su script de reversión revisado, viajando en el mismo PR que el código que las usa.
  - `packages/contracts` publica tipos desde la raíz y esquemas desde `./schemas`, sin arrastrar React ni red al bundle móvil.
  - `npm run typecheck`, `npm run lint` y las pruebas de la capa en verde; CI verde.
- **Hipótesis de confianza**: la base de persistencia y contratos soporta el esqueleto sin re-trabajo.
- **Demo esperado**: `prisma migrate` aplica y revierte contra el PostgreSQL local, y el paquete de contratos compila y lo consumen servicio y app.

## B2 · `bolt-02-skeleton` — Esqueleto de punta a punta

- **Unidades**: U3 `u3-api-skeleton`.
- **Marcador de esqueleto**: **sí**. Es el tramo mínimo que corre de verdad: cuentas reales, opiniones, feed global y salud, con las pantallas que usan ese recorrido.
- **Prerrequisitos explícitos**: U1 y U2 completas (B1). El esqueleto no puede correr sin esquema ni contratos.
- **Definición de terminado**:
  - Registro con `handle` único y contraseña Argon2id; acceso con JWT de 15 minutos y refresh rotatorio; renovación y cierre de sesión.
  - Publicar una opinión con valoración y reseña válidas; leer una opinión o las de una obra; feed global paginado por cursor.
  - Ruta de salud que informa del estado de PostgreSQL.
  - Pantallas de registro, acceso, crear, leer opinión y feed.
  - **Recorrido real**: crear una cuenta real, publicar una opinión desde un dispositivo y verla en el segundo dispositivo de la misma red local, con el servicio y PostgreSQL levantados en el portátil.
  - Checkpoint de esqueleto aprobado por la persona, con el comando de verificación de Construction en verde.
- **Hipótesis de confianza**: el tramo de punta a punta funciona en dos dispositivos de la misma red local; si falla, el resto del plan se recalibra antes de construir encima.
- **Demo esperado**: el recorrido real de dos dispositivos descrito arriba, más la ruta de salud respondiendo con y sin base.
- **Verificación**: el comando de verificación de Construction que se registre en el intento demuestra el tramo; una revisión de diseño no lo demuestra.

## B3 · `bolt-03-social` — Perfiles e interacciones

- **Unidades**: U4 `u4-api-social`.
- **Marcador de esqueleto**: no. Se construye encima de B2.
- **Prerrequisitos**: B1 y B2.
- **Definición de terminado**:
  - Perfil público (lectura y edición por la cuenta dueña) con avatar como referencia de texto.
  - Me gusta idempotentes y sus contadores; comentarios con validación, protección de doble envío y listado paginado.
  - Seguir y dejar de seguir sin duplicados ni auto-seguimiento; listas de seguidores y seguidos con cursor estable.
  - Actividad pública derivada del estado actual, con el mismo cursor, orden y estados que el feed.
  - Edición de la propia opinión sin perder autoría ni fecha original.
  - `npm run typecheck`, `npm run lint` y las pruebas de la capa en verde; CI verde.
- **Hipótesis de confianza**: las interacciones idempotentes y la actividad derivada se sostienen sobre la base ya probada, sin reimplementar las reglas de U3.
- **Demo esperado**: publicar, comentar, dar me gusta y seguir desde un dispositivo y ver el estado persistido en el segundo.

## B4 · `bolt-04-adapter` — Adaptador de app y respaldo

- **Unidades**: U5 `u5-app-adapter`.
- **Marcador de esqueleto**: no. Cierra el recorrido completo.
- **Prerrequisitos**: B1, B2 y B3 (se construye contra las rutas reales, no contra dobles).
- **Definición de terminado**:
  - Adaptador HTTP de la app a los puertos de las pantallas, contra `/api/v1` real.
  - Renovación silenciosa de sesión antes de una acción cuando haga falta.
  - Cada fallo traducido a un mensaje en español, en lenguaje llano y con «Reintentar», conservando lo escrito.
  - Respaldo local de solo lectura cuando el servicio no responde: bloquea escrituras y sustituye por datos frescos al reintentar.
  - `npm run typecheck`, `npm run lint` y las pruebas de la capa en verde; CI verde.
- **Hipótesis de confianza**: la app se integra contra el servicio real y degrada con honestidad sin conexión, sin perder lo ya confirmado.
- **Demo esperado**: recorrido completo en dos dispositivos (publicar, comentar, dar me gusta, seguir) y degradación a solo lectura con «Reintentar» al apagar el servicio.

## Trazabilidad

- Cada Bolt traza a sus Unidades de `unit-of-work.md`, y estas a las historias de `unit-of-work-story-map.md` y a los requisitos de `requirements.md`.
- Los componentes de `inception/domain-design/components.md` se reparten sin dejar bloques huérfanos: B1 (U1) crea la persistencia que sostienen `AccountComponent`, `OpinionComponent`, `EngagementComponent` y `FollowComponent`, y (U2) publica `ContractsComponent`; B2 (U3) implementa `AccountComponent`, la parte de publicación, lectura y feed de `OpinionComponent` y `HttpApiComponent`; B3 (U4) completa `EngagementComponent`, `FollowComponent`, `ActivityComponent` y el resto de `OpinionComponent`; B4 (U5) implementa `MobileClientComponent`.
- U1 y U2 no tienen historia propia: son habilitadoras y se justifican por las unidades que las consumen.
