import { randomUUID } from "node:crypto";

import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { PrismaClient } from "@prisma/client";

import type { CursorPage, OpinionView, SessionView } from "@melodify/contracts";
import { cursorPageSchema, opinionViewSchema } from "@melodify/contracts/schemas";

import { buildApp } from "../src/app";
import { clearDatabase, realPrisma } from "./helpers/real-prisma";
import { TEST_DATABASE_URL, testEnv } from "./helpers/test-env";

const prisma = realPrisma();
const app = buildApp({ env: testEnv(), prisma, logger: false, docs: false });

const PASSWORD = "contrasena-larga";

async function createSeededUser(handle: string, displayName = "Usuario"): Promise<SessionView> {
  const user = await prisma.user.create({
    data: { id: randomUUID(), handle, displayName, passwordHash: "seeded-hash" },
  });
  return {
    user: {
      id: user.id,
      userId: user.id,
      handle: user.handle,
      displayName: user.displayName,
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt.toISOString(),
    },
    accessToken: app.jwt.sign({ sub: user.id, handle: user.handle }),
    refreshToken: "unused-in-opinions-tests",
    expiresIn: 900,
  };
}

async function registerUser(handle: string, displayName = "Usuario"): Promise<SessionView> {
  const response = await app.inject({
    method: "POST",
    url: "/api/v1/auth/register",
    payload: {
      handle,
      displayName,
      password: PASSWORD,
      consentAccepted: true,
    },
  });
  expect(response.statusCode).toBe(201);
  return response.json() as SessionView;
}

function publishOpinion(
  accessToken: string,
  overrides: Partial<{
    work: { type: string; externalId: string; title: string; artist: string };
    rating: number;
    text: string;
  }> = {},
) {
  return app.inject({
    method: "POST",
    url: "/api/v1/opinions",
    headers: { authorization: `Bearer ${accessToken}` },
    payload: {
      work: {
        type: "cancion",
        externalId: "0AbC01",
        title: "Tema Uno",
        artist: "Artista Uno",
      },
      rating: 4.5,
      text: "Muy buena producción.",
      ...overrides,
    },
  });
}

beforeEach(async () => {
  await clearDatabase(prisma);
});

afterAll(async () => {
  await app.close();
});

describe("POST /api/v1/opinions", () => {
  it("responde 401 sin token de acceso", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/opinions",
      payload: {
        work: { type: "cancion", externalId: "0AbC01", title: "T", artist: "A" },
        rating: 4,
        text: "Sin sesión",
      },
    });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: "token_expired" } });
  });

  it("crea la opinión, conserva externalId opaco y devuelve OpinionView sin secretos", async () => {
    const alice = await registerUser("alice", "Alice");

    const response = await publishOpinion(alice.accessToken, {
      work: {
        type: "cancion",
        externalId: "0AbC01",
        title: "Canción Original",
        artist: "Banda Original",
      },
      rating: 4.5,
      text: "Sonido limpio y directo.",
    });

    expect(response.statusCode).toBe(201);
    const view = response.json() as OpinionView;
    expect(opinionViewSchema.safeParse(view).success).toBe(true);
    expect(view).toMatchObject({
      work: {
        type: "cancion",
        externalId: "0AbC01",
        title: "Canción Original",
        artist: "Banda Original",
      },
      author: {
        authorId: alice.user.id,
        handle: "alice",
        displayName: "Alice",
        followedByMe: false,
      },
      rating: 4.5,
      text: "Sonido limpio y directo.",
      likeCount: 0,
      commentCount: 0,
      likedByMe: false,
      isOwn: true,
    });
    expect(view.createdAt).toBe(view.updatedAt);
    expect(JSON.stringify(view)).not.toContain("passwordHash");

    const storedOpinion = await prisma.opinion.findUnique({ where: { id: view.opinionId } });
    expect(storedOpinion?.rating).toBe(45);
    expect(storedOpinion?.workId).toBe("cancion:0AbC01");
  });

  it("no sobrescribe la caché de presentación de Work con una segunda opinión", async () => {
    const alice = await registerUser("alice_w", "Alice");
    const bob = await registerUser("bob_w", "Bob");

    await publishOpinion(alice.accessToken, {
      work: {
        type: "album",
        externalId: "00AlbumZ",
        title: "Título Inicial",
        artist: "Artista Inicial",
      },
    });

    const second = await publishOpinion(bob.accessToken, {
      work: {
        type: "album",
        externalId: "00AlbumZ",
        title: "Título Distinto",
        artist: "Artista Distinto",
      },
    });

    expect(second.statusCode).toBe(201);
    const secondView = second.json() as OpinionView;
    expect(secondView.work.title).toBe("Título Inicial");
    expect(secondView.work.artist).toBe("Artista Inicial");

    const work = await prisma.work.findUnique({ where: { workId: "album:00AlbumZ" } });
    expect(work?.title).toBe("Título Inicial");
    expect(work?.artist).toBe("Artista Inicial");
  });

  it("rechaza duplicado de la misma cuenta sobre la misma obra con 409", async () => {
    const alice = await registerUser("dup_user");
    const first = await publishOpinion(alice.accessToken);
    expect(first.statusCode).toBe(201);

    const duplicate = await publishOpinion(alice.accessToken, {
      rating: 3,
      text: "Intento duplicado",
    });

    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json()).toMatchObject({
      error: { code: "opinion_already_exists" },
    });
  });

  it("resuelve publicaciones concurrentes sobre una obra nueva con una única fila Work", async () => {
    const alice = await registerUser("conc_a");
    const bob = await registerUser("conc_b");

    const payload = {
      work: {
        type: "artista",
        externalId: "ArtConcurrent1",
        title: "Artista Concurrente",
        artist: "Artista Concurrente",
      },
      rating: 5,
      text: "Publicado a la vez.",
    };

    const [resA, resB] = await Promise.all([
      publishOpinion(alice.accessToken, payload),
      publishOpinion(bob.accessToken, payload),
    ]);

    expect([resA.statusCode, resB.statusCode]).toEqual([201, 201]);

    const works = await prisma.work.findMany({
      where: { workId: "artista:ArtConcurrent1" },
    });
    expect(works).toHaveLength(1);

    const opinions = await prisma.opinion.findMany({
      where: { workId: "artista:ArtConcurrent1" },
    });
    expect(opinions).toHaveLength(2);
  });

  it("valida valoración, reseña y límites físicos de Work devolviendo 422 con field", async () => {
    const alice = await registerUser("val_user");

    const invalidCases: {
      payload: Record<string, unknown>;
      expectedField: string;
    }[] = [
      {
        payload: {
          work: { type: "cancion", externalId: "1", title: "T", artist: "A" },
          rating: 0.49,
          text: "Ok",
        },
        expectedField: "rating",
      },
      {
        payload: {
          work: { type: "cancion", externalId: "1", title: "T", artist: "A" },
          rating: 0.75,
          text: "Ok",
        },
        expectedField: "rating",
      },
      {
        payload: {
          work: { type: "cancion", externalId: "1", title: "T", artist: "A" },
          rating: 5.1,
          text: "Ok",
        },
        expectedField: "rating",
      },
      {
        payload: {
          work: { type: "cancion", externalId: "1", title: "T", artist: "A" },
          rating: 4,
          text: "   \n\t ",
        },
        expectedField: "text",
      },
      {
        payload: {
          work: { type: "cancion", externalId: "1", title: "T", artist: "A" },
          rating: 4,
          text: "a".repeat(2001),
        },
        expectedField: "text",
      },
      {
        payload: {
          work: { type: "podcast", externalId: "1", title: "T", artist: "A" },
          rating: 4,
          text: "Ok",
        },
        expectedField: "work.type",
      },
      {
        payload: {
          work: { type: "cancion", externalId: "x".repeat(101), title: "T", artist: "A" },
          rating: 4,
          text: "Ok",
        },
        expectedField: "work.externalId",
      },
    ];

    for (const testCase of invalidCases) {
      const response = await app.inject({
        method: "POST",
        url: "/api/v1/opinions",
        headers: { authorization: `Bearer ${alice.accessToken}` },
        payload: testCase.payload,
      });

      expect(response.statusCode).toBe(422);
      expect(response.json()).toMatchObject({
        error: { code: "validation_failed", field: testCase.expectedField },
      });
    }
  });

  it("rechaza publicar desde una cuenta anonimizada (deletedAt) con 401", async () => {
    const alice = await registerUser("anon_pub");
    await prisma.user.update({
      where: { id: alice.user.id },
      data: { deletedAt: new Date() },
    });

    const response = await publishOpinion(alice.accessToken);
    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: "token_expired" } });
  });
});

describe("GET /api/v1/opinions/:id", () => {
  it("permite leer desde una segunda cuenta con isOwn=false y devuelve 404 si no existe", async () => {
    const alice = await registerUser("read_a", "Alice");
    const bob = await registerUser("read_b", "Bob");

    const created = (await publishOpinion(alice.accessToken)).json() as OpinionView;

    const response = await app.inject({
      method: "GET",
      url: `/api/v1/opinions/${created.opinionId}`,
      headers: { authorization: `Bearer ${bob.accessToken}` },
    });

    expect(response.statusCode).toBe(200);
    const view = response.json() as OpinionView;
    expect(opinionViewSchema.safeParse(view).success).toBe(true);
    expect(view.isOwn).toBe(false);
    expect(view.author.handle).toBe("read_a");

    const missing = await app.inject({
      method: "GET",
      url: "/api/v1/opinions/00000000-0000-0000-0000-000000000000",
      headers: { authorization: `Bearer ${bob.accessToken}` },
    });
    expect(missing.statusCode).toBe(404);
    expect(missing.json()).toMatchObject({ error: { code: "not_found" } });
  });
});

describe("GET /api/v1/works/:type/:externalId/opinions", () => {
  it("devuelve opiniones de la obra, lista vacía si no hay y 422 si el tipo es inválido", async () => {
    const alice = await registerUser("work_a");
    await publishOpinion(alice.accessToken, {
      work: { type: "cancion", externalId: "00TrackX", title: "Track", artist: "Artist" },
    });

    const found = await app.inject({
      method: "GET",
      url: "/api/v1/works/cancion/00TrackX/opinions",
      headers: { authorization: `Bearer ${alice.accessToken}` },
    });
    expect(found.statusCode).toBe(200);
    const foundPage = found.json() as CursorPage<OpinionView>;
    expect(cursorPageSchema(opinionViewSchema).safeParse(foundPage).success).toBe(true);
    expect(foundPage.items).toHaveLength(1);
    expect(foundPage.nextCursor).toBeNull();

    const empty = await app.inject({
      method: "GET",
      url: "/api/v1/works/cancion/00trackx/opinions",
      headers: { authorization: `Bearer ${alice.accessToken}` },
    });
    expect(empty.statusCode).toBe(200);
    expect(empty.json()).toEqual({ items: [], nextCursor: null });

    const invalidType = await app.inject({
      method: "GET",
      url: "/api/v1/works/podcast/123/opinions",
      headers: { authorization: `Bearer ${alice.accessToken}` },
    });
    expect(invalidType.statusCode).toBe(422);
    expect(invalidType.json()).toMatchObject({
      error: { code: "validation_failed", field: "type" },
    });
  });
});

describe("GET /api/v1/feed", () => {
  it("muestra opiniones globales sin seguirse y pagina con límite por defecto 20", async () => {
    const alice = await registerUser("feed_a", "Alice");
    const bob = await registerUser("feed_b", "Bob");

    for (let i = 0; i < 22; i += 1) {
      const res = await publishOpinion(alice.accessToken, {
        work: {
          type: "cancion",
          externalId: `track-${i}`,
          title: `Tema ${i}`,
          artist: "Artista",
        },
        text: `Reseña ${i}`,
      });
      expect(res.statusCode).toBe(201);
    }

    const page1Res = await app.inject({
      method: "GET",
      url: "/api/v1/feed",
      headers: { authorization: `Bearer ${bob.accessToken}` },
    });
    expect(page1Res.statusCode).toBe(200);
    const page1 = page1Res.json() as CursorPage<OpinionView>;
    expect(page1.items).toHaveLength(20);
    expect(page1.items.every((item) => item.isOwn === false)).toBe(true);
    expect(page1.nextCursor).not.toBeNull();

    const page2Res = await app.inject({
      method: "GET",
      url: `/api/v1/feed?cursor=${encodeURIComponent(page1.nextCursor ?? "")}`,
      headers: { authorization: `Bearer ${bob.accessToken}` },
    });
    expect(page2Res.statusCode).toBe(200);
    const page2 = page2Res.json() as CursorPage<OpinionView>;
    expect(page2.items).toHaveLength(2);
    expect(page2.nextCursor).toBeNull();

    const allIds = new Set([...page1.items, ...page2.items].map((item) => item.opinionId));
    expect(allIds.size).toBe(22);
  });

  it("mantiene orden estable ante empates de timestamp y valida limit y cursor", async () => {
    const alice = await registerUser("tie_user");

    const op1 = (
      await publishOpinion(alice.accessToken, {
        work: { type: "cancion", externalId: "tie-1", title: "T1", artist: "A" },
      })
    ).json() as OpinionView;
    const op2 = (
      await publishOpinion(alice.accessToken, {
        work: { type: "cancion", externalId: "tie-2", title: "T2", artist: "A" },
      })
    ).json() as OpinionView;

    const tiedTime = new Date("2026-11-25T12:00:00.000Z");
    await prisma.opinion.updateMany({ data: { createdAt: tiedTime } });

    const first = (
      await app.inject({
        method: "GET",
        url: "/api/v1/feed?limit=1",
        headers: { authorization: `Bearer ${alice.accessToken}` },
      })
    ).json() as CursorPage<OpinionView>;
    expect(first.items).toHaveLength(1);
    expect(first.nextCursor).not.toBeNull();

    const second = (
      await app.inject({
        method: "GET",
        url: `/api/v1/feed?limit=1&cursor=${encodeURIComponent(first.nextCursor ?? "")}`,
        headers: { authorization: `Bearer ${alice.accessToken}` },
      })
    ).json() as CursorPage<OpinionView>;
    expect(second.items).toHaveLength(1);
    expect(second.nextCursor).toBeNull();
    expect(
      new Set([first.items[0]?.opinionId, second.items[0]?.opinionId]),
    ).toEqual(new Set([op1.opinionId, op2.opinionId]));

    const badLimit = await app.inject({
      method: "GET",
      url: "/api/v1/feed?limit=51",
      headers: { authorization: `Bearer ${alice.accessToken}` },
    });
    expect(badLimit.statusCode).toBe(422);
    expect(badLimit.json()).toMatchObject({
      error: { code: "validation_failed", field: "limit" },
    });

    const badCursor = await app.inject({
      method: "GET",
      url: "/api/v1/feed?cursor=cursor-corrupto",
      headers: { authorization: `Bearer ${alice.accessToken}` },
    });
    expect(badCursor.statusCode).toBe(422);
    expect(badCursor.json()).toMatchObject({
      error: { code: "validation_failed", field: "cursor" },
    });
  });

  it("ejecuta un número constante de consultas SQL sin patrón N+1", async () => {
    let queryCount = 0;
    const countedPrisma = new PrismaClient({
      datasourceUrl: TEST_DATABASE_URL,
      log: [{ emit: "event", level: "query" }],
    });
    countedPrisma.$on("query", () => {
      queryCount += 1;
    });

    const countedApp = buildApp({
      env: testEnv(),
      prisma: countedPrisma,
      logger: false,
      docs: false,
    });

    try {
      const alice = await registerUser("nplus1_a");
      const bob = await registerUser("nplus1_b");

      for (let i = 0; i < 10; i += 1) {
        await publishOpinion(i % 2 === 0 ? alice.accessToken : bob.accessToken, {
          work: {
            type: "cancion",
            externalId: `np-${i}`,
            title: `Tema ${i}`,
            artist: "Artista",
          },
        });
      }

      queryCount = 0;
      const smallPage = await countedApp.inject({
        method: "GET",
        url: "/api/v1/feed?limit=2",
        headers: { authorization: `Bearer ${alice.accessToken}` },
      });
      expect(smallPage.statusCode).toBe(200);
      const queriesForTwo = queryCount;

      queryCount = 0;
      const largerPage = await countedApp.inject({
        method: "GET",
        url: "/api/v1/feed?limit=10",
        headers: { authorization: `Bearer ${alice.accessToken}` },
      });
      expect(largerPage.statusCode).toBe(200);
      const queriesForTen = queryCount;

      expect(queriesForTwo).toBeGreaterThan(0);
      expect(queriesForTen).toBe(queriesForTwo);
      // 1 consulta de guardia auth + 3 consultas de findMany (opinions/users/works) + 4 de hidratación = 8 constantes.
      expect(queriesForTen).toBeLessThanOrEqual(8);
    } finally {
      await countedApp.close();
    }
  });
});

describe("servicio de opiniones (edición e hidratación real en U4)", () => {
  it("edit actualiza nota y texto conservando createdAt/work/author y rechaza a terceros con 403", async () => {
    const alice = await createSeededUser("svc_edit_a", "Alice");
    const bob = await createSeededUser("svc_edit_b", "Bob");

    const created = (
      await publishOpinion(alice.accessToken, {
        work: { type: "album", externalId: "AlbEdit1", title: "Álbum Original", artist: "Banda" },
        rating: 3.5,
        text: "Primera impresión.",
      })
    ).json() as OpinionView;

    await expect(
      app.opinions.edit(created.opinionId, bob.user.id, {
        rating: 1,
        text: "Intento de tercero",
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: "not_opinion_owner" });

    const edited = await app.opinions.edit(created.opinionId, alice.user.id, {
      rating: 5,
      text: "Tras más escuchas es redondo.",
    });

    expect(edited.opinionId).toBe(created.opinionId);
    expect(edited.rating).toBe(5);
    expect(edited.text).toBe("Tras más escuchas es redondo.");
    expect(edited.createdAt).toBe(created.createdAt);
    expect(new Date(edited.updatedAt).getTime()).toBeGreaterThan(
      new Date(created.createdAt).getTime(),
    );
    expect(edited.work).toEqual(created.work);
    expect(edited.author.authorId).toBe(alice.user.id);
  });

  it("hidrata likeCount, commentCount, likedByMe y author.followedByMe reales tras interacciones", async () => {
    const alice = await createSeededUser("hyd_a", "Alice");
    const bob = await createSeededUser("hyd_b", "Bob");

    const created = (await publishOpinion(alice.accessToken)).json() as OpinionView;

    await prisma.follow.create({
      data: { followerId: bob.user.id, followeeId: alice.user.id },
    });
    await prisma.like.createMany({
      data: [
        { opinionId: created.opinionId, userId: alice.user.id },
        { opinionId: created.opinionId, userId: bob.user.id },
      ],
    });
    await prisma.comment.create({
      data: {
        id: "00000000-0000-0000-0000-0000000000c1",
        opinionId: created.opinionId,
        authorId: bob.user.id,
        text: "Totalmente de acuerdo.",
      },
    });

    const single = await app.opinions.getOpinionView(created.opinionId, bob.user.id);
    expect(single.likeCount).toBe(2);
    expect(single.commentCount).toBe(1);
    expect(single.likedByMe).toBe(true);
    expect(single.isOwn).toBe(false);
    expect(single.author.followedByMe).toBe(true);

    const feed = await app.opinions.listFeed(bob.user.id, { limit: 10 });
    expect(feed.items[0]).toMatchObject({
      opinionId: created.opinionId,
      likeCount: 2,
      commentCount: 1,
      likedByMe: true,
      author: { followedByMe: true },
    });
  });
});

describe("PATCH /api/v1/opinions/:id", () => {
  it("edita rating y text del autor, conserva obra/createdAt e hidrata contadores reales", async () => {
    const alice = await createSeededUser("http_edit_a", "Alice");
    const bob = await createSeededUser("http_edit_b", "Bob");

    const created = (
      await publishOpinion(alice.accessToken, {
        work: { type: "cancion", externalId: "SongEdit1", title: "Tema", artist: "Artista" },
        rating: 3,
        text: "Texto original.",
      })
    ).json() as OpinionView;

    await app.inject({
      method: "PUT",
      url: `/api/v1/opinions/${created.opinionId}/like`,
      headers: { authorization: `Bearer ${bob.accessToken}` },
    });
    await app.inject({
      method: "POST",
      url: `/api/v1/opinions/${created.opinionId}/comments`,
      headers: { authorization: `Bearer ${bob.accessToken}` },
      payload: { text: "Buen tema" },
    });

    const editedRes = await app.inject({
      method: "PATCH",
      url: `/api/v1/opinions/${created.opinionId}`,
      headers: { authorization: `Bearer ${alice.accessToken}` },
      payload: { rating: 4.5, text: "Texto actualizado tras segunda escucha." },
    });

    expect(editedRes.statusCode).toBe(200);
    const edited = editedRes.json() as OpinionView;
    expect(opinionViewSchema.safeParse(edited).success).toBe(true);
    expect(edited.rating).toBe(4.5);
    expect(edited.text).toBe("Texto actualizado tras segunda escucha.");
    expect(edited.createdAt).toBe(created.createdAt);
    expect(edited.work).toEqual(created.work);
    expect(edited.likeCount).toBe(1);
    expect(edited.commentCount).toBe(1);
    expect(edited.likedByMe).toBe(false);
    expect(edited.isOwn).toBe(true);
  });

  it("rechaza work/campos extra con 422 y rechaza a terceros con 403 conservando el texto previo", async () => {
    const alice = await createSeededUser("http_own_a", "Alice");
    const bob = await createSeededUser("http_own_b", "Bob");

    const created = (
      await publishOpinion(alice.accessToken, {
        rating: 4,
        text: "Texto intacto.",
      })
    ).json() as OpinionView;

    const withWork = await app.inject({
      method: "PATCH",
      url: `/api/v1/opinions/${created.opinionId}`,
      headers: { authorization: `Bearer ${alice.accessToken}` },
      payload: {
        work: { type: "cancion", externalId: "Otro", title: "Otro", artist: "Otro" },
        rating: 5,
        text: "Nuevo texto",
      },
    });
    expect(withWork.statusCode).toBe(422);
    expect(withWork.json()).toMatchObject({ error: { code: "validation_failed" } });

    const badText = await app.inject({
      method: "PATCH",
      url: `/api/v1/opinions/${created.opinionId}`,
      headers: { authorization: `Bearer ${alice.accessToken}` },
      payload: { rating: 5, text: "   " },
    });
    expect(badText.statusCode).toBe(422);
    expect(badText.json()).toMatchObject({
      error: { code: "validation_failed", field: "text" },
    });

    const forbidden = await app.inject({
      method: "PATCH",
      url: `/api/v1/opinions/${created.opinionId}`,
      headers: { authorization: `Bearer ${bob.accessToken}` },
      payload: { rating: 1, text: "Intento de Bob" },
    });
    expect(forbidden.statusCode).toBe(403);
    expect(forbidden.json()).toMatchObject({ error: { code: "not_opinion_owner" } });

    const stored = await prisma.opinion.findUnique({ where: { id: created.opinionId } });
    expect(stored?.text).toBe("Texto intacto.");
    expect(stored?.rating).toBe(40);
  });

  it("hidrata contadores reales y followedByMe en GET /opinions/:id, /works/... y /feed", async () => {
    const alice = await createSeededUser("hyd_http_a", "Alice");
    const bob = await createSeededUser("hyd_http_b", "Bob");

    const created = (
      await publishOpinion(alice.accessToken, {
        work: { type: "cancion", externalId: "TrackHyd1", title: "Track", artist: "Artist" },
      })
    ).json() as OpinionView;

    await app.inject({
      method: "PUT",
      url: "/api/v1/users/hyd_http_a/follow",
      headers: { authorization: `Bearer ${bob.accessToken}` },
    });
    await app.inject({
      method: "PUT",
      url: `/api/v1/opinions/${created.opinionId}/like`,
      headers: { authorization: `Bearer ${bob.accessToken}` },
    });
    await app.inject({
      method: "POST",
      url: `/api/v1/opinions/${created.opinionId}/comments`,
      headers: { authorization: `Bearer ${bob.accessToken}` },
      payload: { text: "Comentario HTTP" },
    });

    const single = (
      await app.inject({
        method: "GET",
        url: `/api/v1/opinions/${created.opinionId}`,
        headers: { authorization: `Bearer ${bob.accessToken}` },
      })
    ).json() as OpinionView;
    expect(single).toMatchObject({
      likeCount: 1,
      commentCount: 1,
      likedByMe: true,
      isOwn: false,
      author: { followedByMe: true },
    });

    const byWork = (
      await app.inject({
        method: "GET",
        url: "/api/v1/works/cancion/TrackHyd1/opinions",
        headers: { authorization: `Bearer ${bob.accessToken}` },
      })
    ).json() as CursorPage<OpinionView>;
    expect(byWork.items[0]).toMatchObject({
      likeCount: 1,
      commentCount: 1,
      likedByMe: true,
      author: { followedByMe: true },
    });

    const feed = (
      await app.inject({
        method: "GET",
        url: "/api/v1/feed",
        headers: { authorization: `Bearer ${bob.accessToken}` },
      })
    ).json() as CursorPage<OpinionView>;
    expect(feed.items[0]).toMatchObject({
      likeCount: 1,
      commentCount: 1,
      likedByMe: true,
      author: { followedByMe: true },
    });
  });
});
