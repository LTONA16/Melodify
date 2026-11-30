-- Reversión de `20261130054500_schema_contract_u1`.
--
-- Su aplicación requiere la autorización explícita de quien aprueba el PR
-- (BR7.5, DS9.3). No recrea el volumen ni restaura copias ad hoc: solo retira
-- lo añadido por la migración. Los datos de las columnas y tabla retiradas se
-- pierden por diseño; por eso la autorización. Después de aplicarla a mano hay
-- que marcar la migración como revertida en el historial de Prisma antes de
-- volver a desplegar:
--   prisma migrate resolve --rolled-back 20261130054500_schema_contract_u1

DROP TABLE "consent_records";

-- Comentario: con clave, la unicidad desaparece con el índice; sin clave, los
-- comentarios ya podían convivir y no hay nada que restaurar.
DROP INDEX "comments_authorId_opinionId_idempotencyKey_key";
ALTER TABLE "comments" DROP COLUMN "idempotencyKey";
ALTER TABLE "comments" ALTER COLUMN "text" TYPE VARCHAR(300);
ALTER TABLE "comments" ALTER COLUMN "createdAt" TYPE TIMESTAMP(3) USING "createdAt" AT TIME ZONE 'UTC';

ALTER TABLE "follows" ALTER COLUMN "createdAt" TYPE TIMESTAMP(3) USING "createdAt" AT TIME ZONE 'UTC';
ALTER TABLE "likes" ALTER COLUMN "createdAt" TYPE TIMESTAMP(3) USING "createdAt" AT TIME ZONE 'UTC';

-- La conversión a décimas es reversible por redondeo al entero original: los
-- valores 5, 15, 25, 35 y 50 vuelven a 1, 2, 3, 4 y 5 respectivamente.
DROP INDEX "opinions_authorId_updatedAt_id_idx";
ALTER TABLE "opinions" DROP CONSTRAINT "opinions_rating_range";
UPDATE "opinions" SET "rating" = ROUND("rating"::numeric / 10.0)::smallint;
ALTER TABLE "opinions" ADD CONSTRAINT "opinions_rating_range" CHECK ("rating" >= 1 AND "rating" <= 5);
ALTER TABLE "opinions" ALTER COLUMN "text" TYPE VARCHAR(500);
ALTER TABLE "opinions" ALTER COLUMN "createdAt" TYPE TIMESTAMP(3) USING "createdAt" AT TIME ZONE 'UTC';
ALTER TABLE "opinions" ALTER COLUMN "updatedAt" TYPE TIMESTAMP(3) USING "updatedAt" AT TIME ZONE 'UTC';

ALTER TABLE "works" DROP CONSTRAINT "works_type_allowed";
ALTER TABLE "works" DROP COLUMN "type";
ALTER TABLE "works" DROP COLUMN "externalId";
ALTER TABLE "works" ALTER COLUMN "createdAt" TYPE TIMESTAMP(3) USING "createdAt" AT TIME ZONE 'UTC';

ALTER TABLE "refresh_tokens" ALTER COLUMN "expiresAt" TYPE TIMESTAMP(3) USING "expiresAt" AT TIME ZONE 'UTC';
ALTER TABLE "refresh_tokens" ALTER COLUMN "revokedAt" TYPE TIMESTAMP(3) USING "revokedAt" AT TIME ZONE 'UTC';
ALTER TABLE "refresh_tokens" ALTER COLUMN "createdAt" TYPE TIMESTAMP(3) USING "createdAt" AT TIME ZONE 'UTC';

-- Un handle de 25 a 30 caracteres escrito después de esta migración no cabe en
-- el contrato anterior: la reversión fallará en ese caso y debe revisarse en el
-- PR en lugar de truncar la identidad pública de la cuenta.
ALTER TABLE "users" ALTER COLUMN "handle" TYPE VARCHAR(24);
ALTER TABLE "users" DROP COLUMN "bio";
ALTER TABLE "users" DROP COLUMN "avatarUrl";
ALTER TABLE "users" DROP COLUMN "deletedAt";
ALTER TABLE "users" ALTER COLUMN "createdAt" TYPE TIMESTAMP(3) USING "createdAt" AT TIME ZONE 'UTC';
ALTER TABLE "users" ALTER COLUMN "updatedAt" TYPE TIMESTAMP(3) USING "updatedAt" AT TIME ZONE 'UTC';

-- `follows_no_self` no se toca: pertenece a la migración inicial y sigue vigente
-- después de la reversión.
