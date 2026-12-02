-- Contrato de esquema de U1 (261125-melodify-api-backend).
--
-- Esta migración es aditiva y viaja con su reversión en `down.sql`. No se editan
-- `20261125214327_init` ni `20261127024858_follows_following_index`: ya están
-- aplicadas y any editaría su checksum (BR7.5, DS9.3).

-- Cuenta: identificador público más corto que el contrato anterior y campos de
-- perfil y borrado. Los instantes se convierten desde TIMESTAMP(3) interpretando
-- los valores existentes como UTC, que es como Prisma los escribió.
ALTER TABLE "users" ALTER COLUMN "handle" TYPE VARCHAR(30);
ALTER TABLE "users" ADD COLUMN "bio" TEXT;
ALTER TABLE "users" ADD COLUMN "avatarUrl" TEXT;
ALTER TABLE "users" ADD COLUMN "deletedAt" TIMESTAMPTZ(3);
ALTER TABLE "users" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';
ALTER TABLE "users" ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';

-- Sesión: expiración, revocación y emisión pasan a instantes con offset.
ALTER TABLE "refresh_tokens" ALTER COLUMN "expiresAt" TYPE TIMESTAMPTZ(3) USING "expiresAt" AT TIME ZONE 'UTC';
ALTER TABLE "refresh_tokens" ALTER COLUMN "revokedAt" TYPE TIMESTAMPTZ(3) USING "revokedAt" AT TIME ZONE 'UTC';
ALTER TABLE "refresh_tokens" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';

-- Obra: el tipo se rellena con la única interpretación segura de una fila
-- anterior (toda obra antigua era implícitamente una canción) y el ID externo
-- se hereda del identificador opaco recortado a la nueva longitud. No hay
-- unicidad sobre `externalId`: solo la composición `workId` identifica la obra.
ALTER TABLE "works" ADD COLUMN "type" VARCHAR(16);
ALTER TABLE "works" ADD COLUMN "externalId" VARCHAR(100);
UPDATE "works" SET "type" = 'cancion' WHERE "type" IS NULL;
UPDATE "works" SET "externalId" = LEFT("workId", 100) WHERE "externalId" IS NULL;
ALTER TABLE "works" ALTER COLUMN "type" SET NOT NULL;
ALTER TABLE "works" ALTER COLUMN "externalId" SET NOT NULL;
ALTER TABLE "works" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';
ALTER TABLE "works" ADD CONSTRAINT "works_type_allowed" CHECK ("type" IN ('cancion', 'album', 'artista'));

-- Opinión: la reseña se amplía y la valoración pasa de 1-5 a décimas 5-50.
-- El CHECK antiguo se retira antes de convertir y se vuelve a crear con el
-- mismo nombre para que las pruebas de base sigan encontrándolo.
ALTER TABLE "opinions" ALTER COLUMN "text" TYPE VARCHAR(2000);
ALTER TABLE "opinions" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';
ALTER TABLE "opinions" ALTER COLUMN "updatedAt" TYPE TIMESTAMPTZ(3) USING "updatedAt" AT TIME ZONE 'UTC';
ALTER TABLE "opinions" DROP CONSTRAINT "opinions_rating_range";
UPDATE "opinions" SET "rating" = "rating" * 10 WHERE "rating" BETWEEN 1 AND 5;
ALTER TABLE "opinions" ADD CONSTRAINT "opinions_rating_range" CHECK ("rating" >= 5 AND "rating" <= 50);
CREATE INDEX "opinions_authorId_updatedAt_id_idx" ON "opinions"("authorId", "updatedAt" DESC, "id" DESC);

-- Interacciones: fechas con offset y unicidad de idempotencia. La restricción
-- compuesta permite varios NULL en `idempotencyKey` (PostgreSQL los trata como
-- distintos), así que los comentarios sin clave siguen siendo legítimos.
ALTER TABLE "likes" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';
ALTER TABLE "comments" ALTER COLUMN "text" TYPE VARCHAR(1000);
ALTER TABLE "comments" ADD COLUMN "idempotencyKey" TEXT;
ALTER TABLE "comments" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';
CREATE UNIQUE INDEX "comments_authorId_opinionId_idempotencyKey_key" ON "comments"("authorId", "opinionId", "idempotencyKey");
ALTER TABLE "follows" ALTER COLUMN "createdAt" TYPE TIMESTAMPTZ(3) USING "createdAt" AT TIME ZONE 'UTC';
-- `follows_no_self` se conserva: pertenece a la migración inicial.

-- Consentimiento: una evidencia como máximo por cuenta y borrado en cascada.
CREATE TABLE "consent_records" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "noticeVersion" VARCHAR(64) NOT NULL,
    "acceptedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "consent_records_userId_key" ON "consent_records"("userId");

ALTER TABLE "consent_records" ADD CONSTRAINT "consent_records_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
