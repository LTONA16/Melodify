import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type {
  CommentView,
  CursorPage,
  ToggleLikeResult,
} from "@melodify/contracts";
import {
  commentViewSchema,
  cursorPageSchema,
  toggleLikeResultSchema,
} from "@melodify/contracts/schemas";

import { buildApp } from "../src/app";
import { hashPassword } from "../src/lib/passwords";
import { clearDatabase, realPrisma } from "./helpers/real-prisma";
import { testEnv } from "./helpers/test-env";

const prisma = realPrisma();
const app = buildApp({ env: testEnv(), prisma, logger: false, docs: false });

const PASSWORD = "contrasena-larga";
let passwordHash = "";

interface TestUser {
  userId: string;
  handle: string;
  token: string;
}

beforeAll(async () => {
  await app.ready();
  passwordHash = await hashPassword(PASSWORD);
});

beforeEach(async () => {
  await clearDatabase(prisma);
});

afterAll(async () => {
  await app.close();
});

async function createUser(handle: string, displayName = handle): Promise<TestUser> {
  const user = await prisma.user.create({
    data: { id: randomUUID(), handle, displayName, passwordHash },
  });

  return {
    userId: user.id,
    handle: user.handle,
    token: app.jwt.sign({ sub: user.id, handle: user.handle }),
  };
}

async function createOpinion(author: TestUser, externalId = "TrackEng1"): Promise<string> {
  const workId = `cancion:${externalId}`;
  await prisma.work.upsert({
    where: { workId },
    create: {
      workId,
      type: "cancion",
      externalId,
      title: `Tema ${externalId}`,
      artist: "Artista",
    },
    update: {},
  });

  const opinion = await prisma.opinion.create({
    data: {
      id: randomUUID(),
      authorId: author.userId,
      workId,
      rating: 40,
      text: "Reseña base.",
    },
  });

  return opinion.id;
}

function auth(user: TestUser) {
  return { authorization: `Bearer ${user.token}` };
}

describe("PUT y DELETE /api/v1/opinions/:id/like", () => {
  it("es idempotente ante repetición y concurrencia (Promise.all) y devuelve 404 si no existe", async () => {
    const alice = await createUser("like_a");
    const bob = await createUser("like_b");
    const opinionId = await createOpinion(alice);

    const [first, second] = await Promise.all([
      app.inject({
        method: "PUT",
        url: `/api/v1/opinions/${opinionId}/like`,
        headers: auth(bob),
      }),
      app.inject({
        method: "PUT",
        url: `/api/v1/opinions/${opinionId}/like`,
        headers: auth(bob),
      }),
    ]);

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    const body = second.json() as ToggleLikeResult;
    expect(toggleLikeResultSchema.safeParse(body).success).toBe(true);
    expect(body).toEqual({ opinionId, likeCount: 1, likedByMe: true });
    expect(await prisma.like.count({ where: { opinionId } })).toBe(1);

    const del1 = await app.inject({
      method: "DELETE",
      url: `/api/v1/opinions/${opinionId}/like`,
      headers: auth(bob),
    });
    const del2 = await app.inject({
      method: "DELETE",
      url: `/api/v1/opinions/${opinionId}/like`,
      headers: auth(bob),
    });

    expect(del1.statusCode).toBe(200);
    expect(del2.statusCode).toBe(200);
    expect(del2.json()).toEqual({ opinionId, likeCount: 0, likedByMe: false });
    expect(await prisma.like.count({ where: { opinionId } })).toBe(0);

    const missing = await app.inject({
      method: "PUT",
      url: `/api/v1/opinions/${randomUUID()}/like`,
      headers: auth(bob),
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toMatchObject({ error: { code: "not_found" } });
  });
});

describe("POST /api/v1/opinions/:id/comments", () => {
  it("crea comentario (201) sin devolver idempotencyKey y valida 1..1000 caracteres", async () => {
    const alice = await createUser("comm_a", "Alice");
    const bob = await createUser("comm_b", "Bob");
    const opinionId = await createOpinion(alice);

    const created = await app.inject({
      method: "POST",
      url: `/api/v1/opinions/${opinionId}/comments`,
      headers: auth(bob),
      payload: { text: "Coincido totalmente.", idempotencyKey: "key-1" },
    });

    expect(created.statusCode).toBe(201);
    const view = created.json() as CommentView;
    expect(commentViewSchema.safeParse(view).success).toBe(true);
    expect(view.opinionId).toBe(opinionId);
    expect(view.text).toBe("Coincido totalmente.");
    expect(view.author).toEqual({
      authorId: bob.userId,
      displayName: "Bob",
      handle: "comm_b",
      followedByMe: false,
    });
    expect(JSON.stringify(view)).not.toContain("idempotencyKey");

    for (const invalidText of ["", "   \n\t ", "a".repeat(1001)]) {
      const bad = await app.inject({
        method: "POST",
        url: `/api/v1/opinions/${opinionId}/comments`,
        headers: auth(bob),
        payload: { text: invalidText },
      });
      expect(bad.statusCode).toBe(422);
      expect(bad.json()).toMatchObject({
        error: { code: "validation_failed", field: "text" },
      });
    }

    const extraField = await app.inject({
      method: "POST",
      url: `/api/v1/opinions/${opinionId}/comments`,
      headers: auth(bob),
      payload: { text: "Ok", extra: true },
    });
    expect(extraField.statusCode).toBe(422);
  });

  it("deduplica doble envío secuencial y concurrente con idempotencyKey", async () => {
    const alice = await createUser("idem_a");
    const bob = await createUser("idem_b");
    const opinionId = await createOpinion(alice);

    const [r1, r2] = await Promise.all([
      app.inject({
        method: "POST",
        url: `/api/v1/opinions/${opinionId}/comments`,
        headers: auth(bob),
        payload: { text: "Primer intento", idempotencyKey: "double-tap-1" },
      }),
      app.inject({
        method: "POST",
        url: `/api/v1/opinions/${opinionId}/comments`,
        headers: auth(bob),
        payload: { text: "Primer intento", idempotencyKey: "double-tap-1" },
      }),
    ]);

    expect(r1.statusCode).toBe(201);
    expect(r2.statusCode).toBe(201);
    const v1 = r1.json() as CommentView;
    const v2 = r2.json() as CommentView;
    expect(v1.commentId).toBe(v2.commentId);

    const seq = await app.inject({
      method: "POST",
      url: `/api/v1/opinions/${opinionId}/comments`,
      headers: auth(bob),
      payload: { text: "Primer intento", idempotencyKey: "double-tap-1" },
    });
    expect(seq.statusCode).toBe(201);
    expect((seq.json() as CommentView).commentId).toBe(v1.commentId);
    expect(await prisma.comment.count({ where: { opinionId } })).toBe(1);
  });
});

describe("GET /api/v1/opinions/:id/comments", () => {
  it("lista comentarios descendentes, desempata por id, diferencia vacío de error y valida cursor", async () => {
    const alice = await createUser("list_c_a", "Alice");
    const bob = await createUser("list_c_b", "Bob");
    const opinionId = await createOpinion(alice);

    const emptyRes = await app.inject({
      method: "GET",
      url: `/api/v1/opinions/${opinionId}/comments`,
      headers: auth(bob),
    });
    expect(emptyRes.statusCode).toBe(200);
    expect(emptyRes.json()).toEqual({ items: [], nextCursor: null });

    const tiedTime = new Date("2026-11-26T12:00:00.000Z");
    const olderTime = new Date("2026-11-26T11:00:00.000Z");
    await prisma.comment.createMany({
      data: [
        {
          id: "00000000-0000-0000-0000-000000000001",
          opinionId,
          authorId: alice.userId,
          text: "Más antiguo",
          createdAt: olderTime,
        },
        {
          id: "00000000-0000-0000-0000-000000000002",
          opinionId,
          authorId: bob.userId,
          text: "Empate menor",
          createdAt: tiedTime,
        },
        {
          id: "00000000-0000-0000-0000-000000000003",
          opinionId,
          authorId: alice.userId,
          text: "Empate mayor",
          createdAt: tiedTime,
        },
      ],
    });

    const page1Res = await app.inject({
      method: "GET",
      url: `/api/v1/opinions/${opinionId}/comments?limit=2`,
      headers: auth(bob),
    });
    expect(page1Res.statusCode).toBe(200);
    const page1 = page1Res.json() as CursorPage<CommentView>;
    expect(cursorPageSchema(commentViewSchema).safeParse(page1).success).toBe(true);
    expect(page1.items.map((c) => c.text)).toEqual(["Empate mayor", "Empate menor"]);
    expect(page1.nextCursor).not.toBeNull();

    const page2Res = await app.inject({
      method: "GET",
      url: `/api/v1/opinions/${opinionId}/comments?limit=2&cursor=${encodeURIComponent(page1.nextCursor ?? "")}`,
      headers: auth(bob),
    });
    expect(page2Res.statusCode).toBe(200);
    const page2 = page2Res.json() as CursorPage<CommentView>;
    expect(page2.items.map((c) => c.text)).toEqual(["Más antiguo"]);
    expect(page2.nextCursor).toBeNull();

    const badCursor = await app.inject({
      method: "GET",
      url: `/api/v1/opinions/${opinionId}/comments?cursor=invalido`,
      headers: auth(bob),
    });
    expect(badCursor.statusCode).toBe(422);
    expect(badCursor.json()).toMatchObject({
      error: { code: "validation_failed", field: "cursor" },
    });

    const missingOpinion = await app.inject({
      method: "GET",
      url: `/api/v1/opinions/${randomUUID()}/comments`,
      headers: auth(bob),
    });
    expect(missingOpinion.statusCode).toBe(404);
  });
});
