# Resumen de código — u1-schema-base

## Alcance entregado

U1 es una unidad `spec`: no añade rutas HTTP, lógica de negocio, repositorios ni pantallas. Entrega el contrato de esquema, su migración aditiva con reversión y las pruebas de las invariantes de base que consumirán U3 y U4.

## Archivos tocados

- `apps/api/prisma/schema.prisma`: modelo completo del contrato C1 (ocho entidades), con `Timestamptz(3)`, `ConsentRecord`, `Work.type`/`externalId`, rating en décimas 5–50, longitudes de texto, índices de cursor y unicidad de `Comment.idempotencyKey`.
- `apps/api/prisma/migrations/20261130054500_schema_contract_u1/migration.sql`: migración nueva y aditiva, con backfill seguro y conversiones explícitas.
- `apps/api/prisma/migrations/20261130054500_schema_contract_u1/down.sql`: reversión revisada de la migración anterior.
- `apps/api/test/schema-u1.test.ts`: 12 pruebas reales contra PostgreSQL.
- `apps/api/test/users.test.ts`: ajuste mínimo obligado por el nuevo contrato de `Work` (campos `type` y `externalId`) y por el dominio de rating en décimas (`4` → `40`). La aserción de la prueba no cambia.

No se editaron `20261125214327_init` ni `20261127024858_follows_following_index`: ya están aplicadas, y editarlas cambiaría su checksum. Tampoco se cambiaron `vitest.config.mts`, `package.json`, `.env.example`, `docker-compose.yml` ni los umbrales de cobertura.

## Decisiones

- Handle: el servicio normaliza a minúsculas antes de escribir (DS5.2), así que la unicidad de base actúa sobre el valor normalizado sin introducir `citext`.
- `Work.externalId` se conserva como texto opaco sin normalizar; `workId` sigue siendo el identificador compuesto que ve el cliente. La longitud de `externalId` se acota a 100 para que la composición quepa en `workId VARCHAR(128)`.
- El rating antiguo de 1–5 se convierte a décimas 10–50 dentro de la migración, retirando y recreando el CHECK con el mismo nombre `opinions_rating_range` para no romper las pruebas de base existentes.
- `follows_no_self` no se toca ni en la migración ni en la reversión: pertenece a la migración inicial.
- La unicidad compuesta de `Comment.idempotencyKey` permite varios `NULL`, por lo que los comentarios sin clave siguen siendo legítimos (DS4.3).
- Se mantienen los índices descendentes por `createdAt`/`id` y se añade `(authorId, updatedAt DESC, id DESC)` para la actividad derivada.
- La reversión no recrea volúmenes ni restaura copias: retira solo lo añadido y documenta que requiere autorización del PR.

## Comprobaciones ejecutadas

- `npm --workspace @melodify/api run db:generate` — correcto; regenera el cliente Prisma 6.19.3.
- `DATABASE_URL='postgresql://melodify:melodify@localhost:55432/melodify_test?schema=public' npm --workspace @melodify/api exec prisma validate` — correcto: `The schema at prisma/schema.prisma is valid 🚀`.
- `npm --workspace @melodify/api run typecheck` — correcto, sin errores.
- `eslint apps/api/test/schema-u1.test.ts apps/api/test/users.test.ts` — correcto, sin errores ni avisos.
- `prisma migrate diff --from-empty --to-schema-datamodel apps/api/prisma/schema.prisma --script` — correcto; confirma que los tipos (`VARCHAR(30)`, `TIMESTAMPTZ(3)`, `SMALLINT`, `VARCHAR(2000)`/`VARCHAR(1000)`) y los nombres de índices/foreign keys coinciden con los escritos en la migración. Los CHECK siguen viviendo solo en SQL, como exige el diseño.
- Comando exacto de la unidad:
  `npm --workspace @melodify/api exec vitest run test/schema-u1.test.ts test/db.test.ts`
  → 2 archivos y 16 pruebas en verde (12 de U1 y 4 existentes de base).
- La misma ejecución contra la base desechable `melodify_u1_rollback_20261130` también terminó con 16 pruebas en verde, confirmando que las tres migraciones se aplican desde cero.
- Reversión verificada en esa base desechable: se aplicó `down.sql` con `ON_ERROR_STOP=1`, se retiró la fila de `20261130054500_schema_contract_u1` de `_prisma_migrations`, se volvió a ejecutar `prisma migrate deploy` y `prisma migrate status` devolvió `Database schema is up to date!`. La suite volvió a pasar después de reaplicar.
- Para restaurar las dependencias del workspace se ejecutó `npm ci --no-audit --no-fund` (mismo `package-lock.json`, sin paquetes nuevos y sin cambios en el lockfile).

## Desviaciones

- `apps/api/test/users.test.ts` no figuraba en el `Touches` del plan. Se tocó de forma mínima porque, sin ese ajuste, `npm --workspace @melodify/api run typecheck` falla con `TS2322: ... is missing the following properties from type 'WorkCreateInput': type, externalId`, y el rating `4` quedaría fuera del CHECK 5–50. Es una consecuencia necesaria del cambio de esquema, no una mejora oportunista.
- Las aserciones de unicidad en `apps/api/test/schema-u1.test.ts` verifican el código `23505` y las claves implicadas: los errores de Prisma para `$executeRaw` no incluyen el nombre del índice o constraint. La restricción comprobada es la misma; solo cambia el patrón del mensaje.
