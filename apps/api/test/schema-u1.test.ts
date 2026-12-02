import { Prisma, PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { TEST_DATABASE_URL } from "./helpers/test-env";

/**
 * Restricciones del contrato C1 comprobadas contra PostgreSQL real. No hay
 * dobles de base: lo que se afirma es lo que la base acepta o rechaza.
 *
 * Todas las filas usan el prefijo `u1_` y se retiran antes de cada prueba. Las
 * inserciones que deben fallar van en una transacción que siempre se deshace,
 * con un error explícito al final para que Prisma revierta aunque la restricción
 * no llegue a dispararse.
 */
const prisma = new PrismaClient({ datasourceUrl: TEST_DATABASE_URL });

type Db = PrismaClient | Prisma.TransactionClient;

const PREFIX = "u1_";
const PATTERN = `${PREFIX}%`;

async function cleanRows(): Promise<void> {
  await prisma.$executeRaw`DELETE FROM "comments" WHERE "authorId" LIKE ${PATTERN}`;
  await prisma.$executeRaw`DELETE FROM "likes" WHERE "userId" LIKE ${PATTERN}`;
  await prisma.$executeRaw`DELETE FROM "follows" WHERE "followerId" LIKE ${PATTERN} OR "followeeId" LIKE ${PATTERN}`;
  await prisma.$executeRaw`DELETE FROM "opinions" WHERE "authorId" LIKE ${PATTERN}`;
  await prisma.$executeRaw`DELETE FROM "consent_records" WHERE "userId" LIKE ${PATTERN}`;
  await prisma.$executeRaw`DELETE FROM "refresh_tokens" WHERE "userId" LIKE ${PATTERN}`;
  await prisma.$executeRaw`DELETE FROM "users" WHERE "id" LIKE ${PATTERN}`;
  await prisma.$executeRaw`DELETE FROM "works" WHERE "workId" LIKE ${PATTERN}`;
}

async function insertUser(db: Db, id: string, handle: string): Promise<void> {
  await db.$executeRaw`
    INSERT INTO "users" ("id", "handle", "displayName", "passwordHash", "createdAt", "updatedAt")
    VALUES (${id}, ${handle}, 'Prueba U1', 'hash-opaco', NOW(), NOW())
  `;
}

async function insertWork(
  db: Db,
  workId: string,
  type = "cancion",
  externalId = "externo-u1",
): Promise<void> {
  await db.$executeRaw`
    INSERT INTO "works" ("workId", "title", "artist", "type", "externalId", "createdAt")
    VALUES (${workId}, 'Título de prueba', 'Artista de prueba', ${type}, ${externalId}, NOW())
  `;
}

async function insertOpinion(
  db: Db,
  id: string,
  authorId: string,
  workId: string,
  rating: number,
  text: string,
): Promise<void> {
  await db.$executeRaw`
    INSERT INTO "opinions" ("id", "authorId", "workId", "text", "rating", "createdAt", "updatedAt")
    VALUES (${id}, ${authorId}, ${workId}, ${text}, ${rating}, NOW(), NOW())
  `;
}

async function insertComment(
  db: Db,
  id: string,
  authorId: string,
  opinionId: string,
  text: string,
  idempotencyKey: string | null = null,
): Promise<void> {
  await db.$executeRaw`
    INSERT INTO "comments" ("id", "authorId", "opinionId", "text", "idempotencyKey", "createdAt")
    VALUES (${id}, ${authorId}, ${opinionId}, ${text}, ${idempotencyKey}, NOW())
  `;
}

beforeEach(cleanRows);

afterAll(async () => {
  await cleanRows();
  await prisma.$disconnect();
});

describe("contrato de esquema U1", () => {
  it("tiene las ocho entidades del modelo, incluido consent_records", async () => {
    const rows = await prisma.$queryRaw<{ table_name: string }[]>`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `;

    expect(rows.map((row) => row.table_name)).toEqual(
      expect.arrayContaining([
        "users",
        "refresh_tokens",
        "consent_records",
        "works",
        "opinions",
        "likes",
        "comments",
        "follows",
      ]),
    );
  });

  it("guarda todas las columnas temporales con zona horaria", async () => {
    const rows = await prisma.$queryRaw<{ table_name: string; column_name: string }[]>`
      SELECT table_name, column_name
      FROM information_schema.columns
      WHERE table_schema = 'public' AND data_type = 'timestamp with time zone'
    `;

    const columns = rows.map((row) => `${row.table_name}.${row.column_name}`);

    expect(columns).toEqual(
      expect.arrayContaining([
        "users.createdAt",
        "users.updatedAt",
        "users.deletedAt",
        "refresh_tokens.expiresAt",
        "refresh_tokens.revokedAt",
        "refresh_tokens.createdAt",
        "consent_records.acceptedAt",
        "works.createdAt",
        "opinions.createdAt",
        "opinions.updatedAt",
        "likes.createdAt",
        "comments.createdAt",
        "follows.createdAt",
      ]),
    );
  });

  it("rechaza dos cuentas con el mismo handle normalizado", async () => {
    // El servicio normaliza a minúsculas antes de escribir (DS5.2); la base no
    // necesita citext porque solo ve el valor ya normalizado.
    const normalized = "U1_MIXED_HANDLE".toLowerCase();

    await expect(
      prisma.$transaction(async (tx) => {
        await insertUser(tx, "u1_case_1", normalized);
        await insertUser(tx, "u1_case_2", normalized);
        throw new Error("la restricción no se aplicó");
      }),
    ).rejects.toThrow(/23505[\s\S]*u1_mixed_handle/);
  });

  it("registra un consentimiento por cuenta y lo borra con la cuenta", async () => {
    await insertUser(prisma, "u1_consent_user", "u1_consent_handle");
    await prisma.$executeRaw`
      INSERT INTO "consent_records" ("id", "userId", "noticeVersion", "acceptedAt")
      VALUES ('u1_consent_1', 'u1_consent_user', '2026-11', NOW())
    `;

    const linked = await prisma.$queryRaw<{ user_id: string; notice_version: string }[]>`
      SELECT u."id" AS user_id, c."noticeVersion" AS notice_version
      FROM "consent_records" c
      JOIN "users" u ON u."id" = c."userId"
      WHERE c."userId" = 'u1_consent_user'
    `;
    expect(linked).toEqual([{ user_id: "u1_consent_user", notice_version: "2026-11" }]);

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRaw`
          INSERT INTO "consent_records" ("id", "userId", "noticeVersion", "acceptedAt")
          VALUES ('u1_consent_2', 'u1_consent_user', '2026-11', NOW())
        `;
        throw new Error("la restricción no se aplicó");
      }),
    ).rejects.toThrow(/23505[\s\S]*u1_consent_user/);

    await prisma.$executeRaw`DELETE FROM "users" WHERE "id" = 'u1_consent_user'`;
    const remaining = await prisma.$queryRaw<{ total: bigint }[]>`
      SELECT COUNT(*)::bigint AS total FROM "consent_records" WHERE "userId" = 'u1_consent_user'
    `;
    expect(Number(remaining[0]?.total ?? 0)).toBe(0);
  });

  it("acepta solo los tres tipos de obra acordados", async () => {
    await insertWork(prisma, "u1_work_cancion", "cancion", "u1-ext-1");
    await insertWork(prisma, "u1_work_album", "album", "u1-ext-2");
    await insertWork(prisma, "u1_work_artista", "artista", "u1-ext-3");

    const stored = await prisma.$queryRaw<{ type: string }[]>`
      SELECT "type" FROM "works" WHERE "workId" LIKE ${PATTERN} ORDER BY "workId"
    `;
    expect(stored.map((row) => row.type)).toEqual(["album", "artista", "cancion"]);

    await expect(
      prisma.$transaction(async (tx) => {
        await insertWork(tx, "u1_work_invalido", "podcast", "u1-ext-4");
        throw new Error("la restricción no se aplicó");
      }),
    ).rejects.toThrow(/works_type_allowed/);
  });

  it("acepta el rating en décimas 5 y 50 y rechaza 4 y 51", async () => {
    await insertUser(prisma, "u1_rating_a", "u1_rating_a");
    await insertUser(prisma, "u1_rating_b", "u1_rating_b");
    await insertWork(prisma, "u1_rating_work");
    await insertOpinion(prisma, "u1_rating_5", "u1_rating_a", "u1_rating_work", 5, "Media estrella");
    await insertOpinion(prisma, "u1_rating_50", "u1_rating_b", "u1_rating_work", 50, "Cinco estrellas");

    const stored = await prisma.$queryRaw<{ rating: number }[]>`
      SELECT "rating" FROM "opinions" WHERE "id" IN ('u1_rating_5', 'u1_rating_50') ORDER BY "rating"
    `;
    expect(stored.map((row) => row.rating)).toEqual([5, 50]);

    for (const rating of [4, 51]) {
      await expect(
        prisma.$transaction(async (tx) => {
          await insertUser(tx, `u1_rating_${rating}`, `u1_rating_${rating}`);
          await insertOpinion(
            tx,
            `u1_rating_bad_${rating}`,
            `u1_rating_${rating}`,
            "u1_rating_work",
            rating,
            "Fuera de rango",
          );
          throw new Error("la restricción no se aplicó");
        }),
      ).rejects.toThrow(/opinions_rating_range/);
    }
  });

  it("acepta una reseña de 2000 caracteres y rechaza 2001", async () => {
    await insertUser(prisma, "u1_text_user", "u1_text_user");
    await insertWork(prisma, "u1_text_work");
    await insertOpinion(prisma, "u1_text_ok", "u1_text_user", "u1_text_work", 30, "x".repeat(2000));

    const stored = await prisma.$queryRaw<{ length: number }[]>`
      SELECT LENGTH("text") AS length FROM "opinions" WHERE "id" = 'u1_text_ok'
    `;
    expect(Number(stored[0]?.length)).toBe(2000);

    await expect(
      prisma.$transaction(async (tx) => {
        await insertUser(tx, "u1_text_long_user", "u1_text_long_user");
        await insertOpinion(
          tx,
          "u1_text_long",
          "u1_text_long_user",
          "u1_text_work",
          30,
          "x".repeat(2001),
        );
        throw new Error("la restricción no se aplicó");
      }),
    ).rejects.toThrow(/value too long/);
  });

  it("impide dos opiniones del mismo autor sobre la misma obra", async () => {
    await insertUser(prisma, "u1_opinion_user", "u1_opinion_user");
    await insertWork(prisma, "u1_opinion_work");
    await insertOpinion(prisma, "u1_opinion_1", "u1_opinion_user", "u1_opinion_work", 25, "Primera");

    await expect(
      prisma.$transaction(async (tx) => {
        await insertOpinion(tx, "u1_opinion_2", "u1_opinion_user", "u1_opinion_work", 35, "Segunda");
        throw new Error("la restricción no se aplicó");
      }),
    ).rejects.toThrow(/23505[\s\S]*u1_opinion_user, u1_opinion_work/);
  });

  it("impide dos me gusta del mismo usuario sobre la misma opinión", async () => {
    await insertUser(prisma, "u1_like_user", "u1_like_user");
    await insertWork(prisma, "u1_like_work");
    await insertOpinion(prisma, "u1_like_opinion", "u1_like_user", "u1_like_work", 40, "Opinión");
    await prisma.$executeRaw`
      INSERT INTO "likes" ("opinionId", "userId", "createdAt")
      VALUES ('u1_like_opinion', 'u1_like_user', NOW())
    `;

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRaw`
          INSERT INTO "likes" ("opinionId", "userId", "createdAt")
          VALUES ('u1_like_opinion', 'u1_like_user', NOW())
        `;
        throw new Error("la restricción no se aplicó");
      }),
    ).rejects.toThrow(/23505[\s\S]*u1_like_opinion, u1_like_user/);
  });

  it("acepta un comentario de 1000 caracteres y rechaza 1001", async () => {
    await insertUser(prisma, "u1_comment_user", "u1_comment_user");
    await insertWork(prisma, "u1_comment_work");
    await insertOpinion(prisma, "u1_comment_opinion", "u1_comment_user", "u1_comment_work", 20, "Opinión");
    await insertComment(prisma, "u1_comment_ok", "u1_comment_user", "u1_comment_opinion", "y".repeat(1000));

    const stored = await prisma.$queryRaw<{ length: number }[]>`
      SELECT LENGTH("text") AS length FROM "comments" WHERE "id" = 'u1_comment_ok'
    `;
    expect(Number(stored[0]?.length)).toBe(1000);

    await expect(
      prisma.$transaction(async (tx) => {
        await insertComment(tx, "u1_comment_long", "u1_comment_user", "u1_comment_opinion", "y".repeat(1001));
        throw new Error("la restricción no se aplicó");
      }),
    ).rejects.toThrow(/value too long/);
  });

  it("hace única la clave de idempotencia y permite varios comentarios sin clave", async () => {
    await insertUser(prisma, "u1_idem_user", "u1_idem_user");
    await insertWork(prisma, "u1_idem_work");
    await insertOpinion(prisma, "u1_idem_opinion", "u1_idem_user", "u1_idem_work", 45, "Opinión");
    await insertComment(prisma, "u1_idem_1", "u1_idem_user", "u1_idem_opinion", "Con clave", "clave-u1");

    await expect(
      prisma.$transaction(async (tx) => {
        await insertComment(tx, "u1_idem_2", "u1_idem_user", "u1_idem_opinion", "Duplicado", "clave-u1");
        throw new Error("la restricción no se aplicó");
      }),
    ).rejects.toThrow(/23505[\s\S]*clave-u1/);

    await insertComment(prisma, "u1_idem_3", "u1_idem_user", "u1_idem_opinion", "Sin clave A");
    await insertComment(prisma, "u1_idem_4", "u1_idem_user", "u1_idem_opinion", "Sin clave B");

    const withoutKey = await prisma.$queryRaw<{ total: bigint }[]>`
      SELECT COUNT(*)::bigint AS total
      FROM "comments"
      WHERE "authorId" = 'u1_idem_user' AND "idempotencyKey" IS NULL
    `;
    expect(Number(withoutKey[0]?.total ?? 0)).toBe(2);
  });

  it("rechaza el auto-seguimiento y el seguimiento duplicado", async () => {
    await insertUser(prisma, "u1_follow_a", "u1_follow_a");
    await insertUser(prisma, "u1_follow_b", "u1_follow_b");

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRaw`
          INSERT INTO "follows" ("followerId", "followeeId", "createdAt")
          VALUES ('u1_follow_a', 'u1_follow_a', NOW())
        `;
        throw new Error("la restricción no se aplicó");
      }),
    ).rejects.toThrow(/follows_no_self/);

    await prisma.$executeRaw`
      INSERT INTO "follows" ("followerId", "followeeId", "createdAt")
      VALUES ('u1_follow_a', 'u1_follow_b', NOW())
    `;

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.$executeRaw`
          INSERT INTO "follows" ("followerId", "followeeId", "createdAt")
          VALUES ('u1_follow_a', 'u1_follow_b', NOW())
        `;
        throw new Error("la restricción no se aplicó");
      }),
    ).rejects.toThrow(/23505[\s\S]*u1_follow_a, u1_follow_b/);
  });
});
