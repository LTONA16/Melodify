# Diseño de escalabilidad — u3-api-skeleton

> Proveniencia: `scalability-requirements.md` (NFR6.5–NFR6.8), `performance-requirements.md` (NFR6.3, NFR6.4), `tech-stack-decisions.md` (NFR8.2, NFR9.1, NFR9.3, NFR9.4), `functional-spec.md` (W6, W7 y §Fronteras) y `contract-summary.md` (C1, C3 y C4). U3 opera como un único proceso Fastify frente a un PostgreSQL 16 local en Docker, atendiendo a dos dispositivos en la misma red local.

## Topología elegida: proceso único sin estado de sesión en memoria

El servicio se diseña como **monolito modular en un solo proceso Fastify** (NFR9.1) sin escalado horizontal, sin balanceador, sin colas y sin caché externa (NFR6.7, NFR9.3). Esta decisión evita complejidad artificial que el alcance prohíbe, pero conserva dos propiedades limpias que no cuestan nada extra:

- **Sesiones sin afinidad de proceso**: la autenticación por JWT es verificable sin estado y las familias de refresh tokens viven en PostgreSQL (`refresh_tokens`). El único estado en memoria del proceso son los contadores de `@fastify/rate-limit` y el hash dummy de igualación de tiempos.
- **Costo de lectura proporcional a la página**: ninguna ruta escala linealmente con el tamaño total de la tabla `opinions`.

## Paginación por keyset sobre índices de U1 (NFR6.5, NFR6.6, NFR5.4)

Toda lista expuesta por U3 (`GET /api/v1/feed` y `GET /api/v1/works/{type}/{externalId}/opinions`) usa **paginación por cursor (keyset)** compartida mediante la interfaz interna C3 (`encodeCursor` / `decodeCursor`):

- **Límites estrictos**: `limit` por defecto `20`, mínimo `1`, máximo `50` (`paginationQuerySchema`). Un `limit` fuera de rango devuelve `422` con `field: "limit"`. Ninguna ruta devuelve una colección sin tope.
- **Detección de página siguiente con `take: limit + 1`**: se solicitan `limit + 1` filas; si llegan más de `limit`, se descarta la fila sobrante y se emite `nextCursor` con `(createdAt, id)` del último elemento devuelto; si llegan `limit` o menos, `nextCursor` es `null`.
- **Alineación exacta con los índices existentes en C1** (`apps/api/prisma/schema.prisma`):
  - Feed global (`W7`): orden `createdAt DESC, id DESC`, cubierto por `@@index([createdAt(sort: Desc), id(sort: Desc)])`.
  - Opiniones de una obra (`W6`): filtro `workId = ?` y orden `createdAt DESC, id DESC`, cubierto por `@@index([workId, createdAt(sort: Desc), id(sort: Desc)])`.
- **Sin migraciones ni cambios de esquema en U3**: el predicado keyset `(createdAt < c.createdAt) OR (createdAt = c.createdAt AND id < c.id)` aprovecha directamente los índices ya creados por U1 (NFR6.6, NFR8.2).

```mermaid
flowchart LR
    q["Query: cursor?, limit (1..50, def 20)"] --> dec["decodeCursor (C3)"]
    dec -->|inválido| err["422 field: cursor"]
    dec -->|válido o ausente| sql["Prisma findMany (take: limit+1, orderBy: createdAt desc, id desc)"]
    sql --> idx["Índice B-Tree U1 en PostgreSQL"]
    idx --> page["Recorta a limit filas + encodeCursor del último si sobra 1"]
```

Text fallback: la consulta recibe un cursor opcional y un límite de 1 a 50 con defecto 20; `decodeCursor` valida el cursor y responde 422 con `field: "cursor"` si es inválido; si es válido o ausente, Prisma consulta `limit + 1` filas ordenadas por `createdAt desc, id desc` aprovechando los índices B-Tree de U1, recorta a `limit` elementos y calcula `nextCursor` solo cuando llegó una fila adicional.

## Gestión del cliente de base de datos (NFR6.7)

- **Singleton por instancia de aplicación**: `registerPrisma` crea un único `PrismaClient` (o acepta uno inyectado en pruebas) y registra su cierre en el hook `onClose`.
- **Ninguna ruta crea conexiones por petición**: todos los servicios (`auth`, `opinions`, `health`) reciben `app.prisma` por inyección en `buildApp`.
- **Sin caché externa ni capas adicionales**: no se añade Redis, Memcached ni caché en memoria de resultados de feed.

## Ciclo de vida y volumen de datos (NFR6.8)

- **Sin tareas programadas ni archivado en U3**: los volúmenes del entorno local no requieren particionado, compactación ni purgas automáticas de `refresh_tokens` expirados.
- **Reducción de datos delegada a U4**: el borrado de cuenta y anonimización pertenecen a `u4-api-social`; U3 solo respeta el esquema C1 y las cascadas definidas por U1 (`ConsentRecord` y `RefreshToken` en `Cascade`, `Opinion` en `Restrict` para anonimización).

## Evolución y techo explícito (NFR9.4)

| Dimensión | Diseño actual en U3 | Qué dispararía un cambio futuro |
|---|---|---|
| Tráfico HTTP | 1 proceso Fastify local, `rate-limit` en memoria | Despliegue multi-instancia (exigiría almacén compartido de rate-limit y proxy con TLS) |
| Lectura de opiniones | Keyset directo sobre PostgreSQL con índices U1 | Tráfico de lectura masivo que justifique réplica de lectura o caché invalidada por evento |
| Volumen de `refresh_tokens` | Retención en tabla sin cron | Millones de sesiones acumuladas (añadiría limpieza periódica de tokens revocados/expirados) |
| Contrato `/api/v1` | Evolución estrictamente aditiva (C2/C4) | Cambio incompatible en cualquier vista o parámetro (abriría `/api/v2`) |
