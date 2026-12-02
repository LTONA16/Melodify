# Diseño de rendimiento — u3-api-skeleton

> Proveniencia: `performance-requirements.md` (NFR6.1–NFR6.4), `scalability-requirements.md` (NFR6.5–NFR6.8), `reliability-requirements.md` (NFR3.1), `tech-stack-decisions.md` (NFR8.1–NFR8.3, NFR9.1), `functional-spec.md` (W1–W8 y §Fronteras) y `contract-summary.md` (C1, C2, C3 y C4). U3 es `service` y ejecuta el primer tramo real de `/api/v1` sobre un único proceso Fastify y un PostgreSQL local en Docker. Este documento fija los límites de trabajo, los presupuestos de tiempo y los patrones de consulta sin inventar objetivos de latencia excluidos por A5 y NFR6.

## Principio rector: límites de trabajo en lugar de objetivos inventados

U3 no persigue objetivos de p50/p95 ni pruebas de carga (A5 y NFR6 los excluyen en un entorno de portátil y dos dispositivos). El diseño garantiza dos invariantes verificables:

1. **Toda petición está acotada en tiempo**: ninguna ruta supera el plazo de 10 s que la app espera antes de ofrecer «Reintentar» (NFR6.1, C4 Q5-A).
2. **Toda lectura está acotada en trabajo**: el número de consultas a PostgreSQL y el volumen de filas devueltas dependen del tamaño de página y nunca del tamaño total de la tabla ni crecen en patrón N+1 (NFR6.3, NFR6.4).

## Presupuesto de tiempo por frontera (NFR6.1, NFR3.1)

| Frontera | Límite de diseño | Mecanismo | Efecto al agotarse |
|---|---|---|---|
| Cliente móvil (U5) | 10 000 ms (C4 Q5-A) | AbortController en el adaptador | Mensaje en español con «Reintentar» |
| Servidor HTTP (Fastify) | `requestTimeout: 10_000`, `connectionTimeout: 5_000`, `keepAliveTimeout: 5_000` | Opciones nativas de instancia Fastify en `buildApp` | Cierre ordenado de la petición sin colgar el proceso |
| Transacción Prisma | `maxWait: 2_000`, `timeout: 5_000` | Opciones por defecto en `prisma.$transaction` para W1, W3 y W5 | Rollback automático y respuesta `503`/`500` con sobre de error |
| Conexión PostgreSQL | `connect_timeout=5` | Parámetro de cadena `DATABASE_URL` | Fallo rápido si el contenedor Docker no responde |
| Sonda `/api/v1/health` | 2 000 ms | Carrera temporizada con limpieza en `finally` | `503` con `ErrorEnvelope` (`code: "database_unavailable"`) |

```mermaid
flowchart LR
    app["App móvil (10 s)"] -->|HTTP LAN| fastify["Fastify (requestTimeout 10 s)"]
    fastify -->|Validación Zod| domain["Servicios de dominio"]
    domain -->|Argon2id 1 pasada en W1/W2| crypto["@node-rs/argon2"]
    domain -->|Tx máx 5 s / Consulta| prisma["PrismaClient único"]
    prisma -->|connect_timeout 5 s| pg["PostgreSQL 16 local"]
    fastify -->|Sonda máx 2 s| health["GET /api/v1/health"]
    health --> prisma
```

Text fallback: la app móvil llama por HTTP con un límite de 10 segundos al servidor Fastify con `requestTimeout` de 10 segundos; Fastify valida con Zod y delega en servicios de dominio que ejecutan una sola pasada de Argon2id en registro y acceso y consultan PostgreSQL a través de un único `PrismaClient` con transacciones acotadas a 5 segundos y conexión a 5 segundos; la ruta `/api/v1/health` aplica su propio límite de 2 segundos sobre la sonda a PostgreSQL.

## Presupuesto criptográfico: una sola derivación por petición (NFR6.2)

- **Parámetros fijos de Argon2id** (`apps/api/src/lib/passwords.ts`): `algorithm: Argon2id`, `memoryCost: 19_456` KiB (19 MiB), `timeCost: 2`, `parallelism: 1`.
- **Una sola derivación por petición**:
  - `POST /api/v1/auth/register` (W1) ejecuta exactamente un `hashPassword`.
  - `POST /api/v1/auth/login` (W2) ejecuta exactamente un `verifyPassword` (contra el hash real o contra un hash dummy precalculado una sola vez por proceso para igualar tiempos sin derivar dos veces).
  - Ninguna otra ruta invoca Argon2id: el JWT de acceso se verifica con HMAC-SHA256 en memoria (`@fastify/jwt`) y el refresh token usa SHA-256 (`node:crypto`), de coste despreciable (NFR8.3).
- **Límite de concurrencia natural**: el límite por IP de 20 peticiones por minuto en registro y acceso (NFR1.7) acota el pico de memoria concurrente de Argon2id en el portátil (incluso bajo ráfaga, el trabajo criptográfico no satura el equipo).

## Patrón de consultas sin N+1 (NFR6.3, NFR6.4)

Las lecturas de opiniones (`GET /api/v1/opinions/{id}`, `GET /api/v1/works/{type}/{externalId}/opinions` y `GET /api/v1/feed`) componen la vista `OpinionView` en un número constante de consultas independiente del tamaño de la página:

1. **Carga agrupada con proyección estricta**: la consulta Prisma sobre `opinions` incluye `work` y `author` con `select` explícito (`id`, `handle`, `displayName`, `deletedAt`). Prisma resuelve las relaciones mediante consultas agrupadas por lote (`IN (...)`), de modo que una página de 1 opinión y una página de 20 o 50 opiniones ejecutan el mismo número constante de consultas SQL (sin consulta por fila).
2. **Paginación por keyset con `take: limit + 1`**: el servidor nunca ejecuta `COUNT(*)` ni `OFFSET` para saber si hay más páginas; pide exactamente un elemento adicional para decidir `nextCursor`.
3. **Cero acceso a tablas de U4 en U3 (NFR6.4)**: mientras U4 (`u4-api-social`) no exista, la consulta no toca `likes`, `comments` ni `follows`. El ensamblador de `OpinionView` rellena `likeCount: 0`, `commentCount: 0`, `likedByMe: false` y `followedByMe: false` en memoria, y calcula `isOwn` comparando `opinion.authorId === viewerId`. Cuando U4 entre, ampliará este ensamblador por la interfaz C3 sin cambiar la forma del contrato.

```typescript
// Firma ilustrativa del ensamblador de vista sin consultas por elemento (C3, NFR6.3, NFR6.4)
export interface OpinionRowWithRelations {
  id: string;
  authorId: string;
  rating: number;
  text: string;
  createdAt: Date;
  updatedAt: Date;
  author: { id: string; handle: string; displayName: string; deletedAt: Date | null };
  work: { type: string; externalId: string; title: string; artist: string };
}
```

## Estrategia de caché y recursos compartidos

- **Sin caché de aplicación ni Redis**: el volumen local (dos dispositivos, un PostgreSQL en Docker) no justifica invalidación distribuida ni una dependencia nueva (`scalability-requirements.md`, `tech-stack-decisions.md`).
- **Única excepción local ya existente**: `dummyPasswordHash` en `modules/auth/service.ts` se calcula una vez por proceso (constante inmutable en memoria) para evitar pagar el coste de `hashPassword` en cada intento de acceso con handle inexistente.
- **Pool único de Prisma**: un solo `PrismaClient` por proceso Fastify, decorado en `app.prisma` y desconectado en `onClose` (NFR6.7).

## Trade-offs aceptados

- **Sin `COUNT(*)` en listados**: el cliente no recibe un total global de opiniones, a cambio de que cada página tenga coste estable y predecible sin escaneo de tabla.
- **Sin caché HTTP ni ETags**: el feed debe reflejar de inmediato una opinión publicada desde el otro dispositivo (recorrido del esqueleto AC5.1.1); priorizamos frescura inmediata sobre ahorro de lecturas locales.
- **Sin objetivos p50/p95 ni pruebas de carga**: aplazados de forma explícita conforme a A5 y NFR6.
