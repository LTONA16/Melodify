import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type {
  AuthorDetailView,
  AuthorView,
  CommentView,
  CursorPage,
  FollowingList,
  OpinionView,
  ToggleFollowResult,
  UserView,
} from "@melodify/contracts";
import { authorViewSchema, cursorPageSchema, userViewSchema } from "@melodify/contracts/schemas";

import { buildApp } from "../src/app";
import { hashPassword } from "../src/lib/passwords";
import { clearDatabase, realPrisma } from "./helpers/real-prisma";
import { testEnv } from "./helpers/test-env";

/**
 * Perfiles y seguimientos contra el Postgres de pruebas de verdad.
 *
 * Lo que se afirma no es que el servicio «devuelva algo», sino lo que quedó
 * escrito: la fila de `follows`, los contadores calculados en la base y el
 * `followedByMe` que depende de quién mira. Un doble podría decir que sí a
 * todo, y esta es justo la parte donde el «sí» tiene que ser cierto.
 *
 * Las cuentas se crean directamente en la base y el token se firma con el
 * mismo `app.jwt` que usa el servidor: el registro y el login ya tienen su
 * propia suite, y pasar por ellos aquí agotaría el límite de peticiones de las
 * credenciales sin probar nada nuevo.
 */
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

function headers(user: TestUser) {
  return { authorization: `Bearer ${user.token}` };
}

function getProfile(handle: string, viewer: TestUser) {
  return app.inject({
    method: "GET",
    url: `/api/v1/users/${handle}`,
    headers: headers(viewer),
  });
}

function getFollowing(handle: string, viewer: TestUser) {
  return app.inject({
    method: "GET",
    url: `/api/v1/users/${handle}/following`,
    headers: headers(viewer),
  });
}

function follow(handle: string, viewer: TestUser) {
  return app.inject({
    method: "PUT",
    url: `/api/v1/users/${handle}/follow`,
    headers: headers(viewer),
  });
}

function unfollow(handle: string, viewer: TestUser) {
  return app.inject({
    method: "DELETE",
    url: `/api/v1/users/${handle}/follow`,
    headers: headers(viewer),
  });
}

beforeEach(async () => {
  await clearDatabase(prisma);
});

afterAll(async () => {
  await app.close();
});

describe("GET /api/v1/users/:handle", () => {
  it("devuelve el perfil con sus contadores y sin seguir a nadie de entrada", async () => {
    const lucia = await createUser("lucia", "Lucía Ferrer");

    const response = await getProfile("lucia", lucia);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      authorId: lucia.userId,
      displayName: "Lucía Ferrer",
      handle: "lucia",
      followedByMe: false,
      opinionCount: 0,
      followingCount: 0,
    });
  });

  it("cuenta las opiniones y los seguimientos que hay en la base", async () => {
    const lucia = await createUser("lucia", "Lucía Ferrer");
    const ana = await createUser("ana", "Ana Ríos");
    const bruno = await createUser("bruno", "Bruno Salas");

    await prisma.work.create({
      data: {
        workId: "spotify-work-1",
        type: "cancion",
        externalId: "spotify-work-1",
        title: "Obra",
        artist: "Artista",
      },
    });
    await prisma.opinion.create({
      data: {
        id: randomUUID(),
        authorId: lucia.userId,
        workId: "spotify-work-1",
        text: "Una opinión",
        rating: 40,
      },
    });
    await prisma.follow.createMany({
      data: [
        { followerId: lucia.userId, followeeId: ana.userId },
        { followerId: lucia.userId, followeeId: bruno.userId },
        // Ana sigue a Lucía: `followedByMe` se mide contra quien mira, así que
        // leer el perfil de Lucía como Ana tiene que dar `true`.
        { followerId: ana.userId, followeeId: lucia.userId },
      ],
    });

    const profile = (await getProfile("lucia", ana)).json() as AuthorDetailView;

    expect(profile.opinionCount).toBe(1);
    expect(profile.followingCount).toBe(2);
    expect(profile.followedByMe).toBe(true);
  });

  it("calcula `followedByMe` contra quien mira, no contra el dueño del perfil", async () => {
    const lucia = await createUser("lucia", "Lucía Ferrer");
    const ana = await createUser("ana", "Ana Ríos");
    await follow("lucia", ana);

    const asAna = (await getProfile("lucia", ana)).json() as AuthorDetailView;
    const asLucia = (await getProfile("lucia", lucia)).json() as AuthorDetailView;

    expect(asAna.followedByMe).toBe(true);
    expect(asLucia.followedByMe).toBe(false);
  });

  it("encuentra el perfil aunque el handle venga en mayúsculas", async () => {
    const lucia = await createUser("lucia", "Lucía Ferrer");

    const response = await getProfile("LuCiA", lucia);

    expect(response.statusCode).toBe(200);
    expect((response.json() as AuthorDetailView).handle).toBe("lucia");
  });

  it("responde 404 con el sobre de error cuando el perfil no existe", async () => {
    const lucia = await createUser("lucia");

    const response = await getProfile("nadie", lucia);

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("responde 401 sin sesión", async () => {
    await createUser("lucia");

    const response = await app.inject({ method: "GET", url: "/api/v1/users/lucia" });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toMatchObject({ error: { code: "token_expired" } });
  });
});

describe("PUT y DELETE /api/v1/users/:handle/follow", () => {
  it("seguir deja la fila escrita y devuelve los contadores al día", async () => {
    const lucia = await createUser("lucia", "Lucía Ferrer");
    const ana = await createUser("ana", "Ana Ríos");

    const response = await follow("ana", lucia);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      authorId: ana.userId,
      followedByMe: true,
      followerCount: 1,
      viewerFollowingCount: 1,
    });

    const stored = await prisma.follow.findMany({ where: { followerId: lucia.userId } });
    expect(stored.map((row) => row.followeeId)).toEqual([ana.userId]);
  });

  it("seguir dos veces no duplica ni falla: el estado es el mismo", async () => {
    const lucia = await createUser("lucia");
    await createUser("ana");

    const first = await follow("ana", lucia);
    const second = await follow("ana", lucia);

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect((second.json() as ToggleFollowResult).followerCount).toBe(1);
    expect(await prisma.follow.count()).toBe(1);
  });

  it("dejar de seguir borra la fila y es idempotente", async () => {
    const lucia = await createUser("lucia");
    const ana = await createUser("ana");
    await follow("ana", lucia);

    const first = await unfollow("ana", lucia);
    const second = await unfollow("ana", lucia);

    expect(first.statusCode).toBe(200);
    expect(first.json()).toMatchObject({
      authorId: ana.userId,
      followedByMe: false,
      followerCount: 0,
      viewerFollowingCount: 0,
    });
    expect(second.statusCode).toBe(200);
    expect(await prisma.follow.count()).toBe(0);
  });

  it("responde 409 cuando alguien intenta seguirse a sí mismo", async () => {
    const lucia = await createUser("lucia");

    const response = await follow("lucia", lucia);

    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({ error: { code: "cannot_follow_self" } });
    expect(await prisma.follow.count()).toBe(0);
  });

  it("responde 404 cuando la cuenta a seguir no existe", async () => {
    const lucia = await createUser("lucia");

    const following = await follow("fantasma", lucia);
    const unfollowing = await unfollow("fantasma", lucia);

    expect(following.statusCode).toBe(404);
    expect(unfollowing.statusCode).toBe(404);
    expect(following.json()).toMatchObject({ error: { code: "not_found" } });
  });

  it("responde 401 sin sesión", async () => {
    await createUser("ana");

    const response = await app.inject({ method: "PUT", url: "/api/v1/users/ana/follow" });

    expect(response.statusCode).toBe(401);
  });
});

describe("GET /api/v1/users/:handle/following", () => {
  it("lista a quién sigue, del más reciente al más antiguo y con `followedByMe` de quien mira", async () => {
    const lucia = await createUser("lucia", "Lucía Ferrer");
    const ana = await createUser("ana", "Ana Ríos");
    const bruno = await createUser("bruno", "Bruno Salas");
    const marcos = await createUser("marcos", "Marcos Vega");

    await prisma.follow.createMany({
      data: [
        {
          followerId: lucia.userId,
          followeeId: ana.userId,
          createdAt: new Date("2026-01-01T10:00:00.000Z"),
        },
        {
          followerId: lucia.userId,
          followeeId: bruno.userId,
          createdAt: new Date("2026-01-02T10:00:00.000Z"),
        },
        {
          followerId: lucia.userId,
          followeeId: marcos.userId,
          createdAt: new Date("2026-01-03T10:00:00.000Z"),
        },
      ],
    });
    // Quien mira sigue solo a Bruno: el listado lo tiene que reflejar sin
    // consultar autor por autor.
    await follow("bruno", ana);

    const response = await getFollowing("lucia", ana);

    expect(response.statusCode).toBe(200);

    const body = response.json() as FollowingList;
    expect(body.authorId).toBe(lucia.userId);
    expect(body.followingCount).toBe(3);
    expect(body.following.map((author) => author.handle)).toEqual(["marcos", "bruno", "ana"]);
    expect(
      body.following.filter((author) => author.followedByMe).map((author) => author.handle),
    ).toEqual(["bruno"]);
  });

  it("devuelve una lista vacía cuando la cuenta no sigue a nadie", async () => {
    const lucia = await createUser("lucia");

    const response = await getFollowing("lucia", lucia);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      authorId: lucia.userId,
      followingCount: 0,
      following: [],
    });
  });

  it("responde 404 cuando la cuenta no existe", async () => {
    const lucia = await createUser("lucia");

    const response = await getFollowing("fantasma", lucia);

    expect(response.statusCode).toBe(404);
    expect(response.json()).toMatchObject({ error: { code: "not_found" } });
  });
});

describe("cuentas eliminadas (deletedAt) en perfiles y contadores", () => {
  it("devuelve 404 en lectura/seguimiento y excluye cuentas eliminadas de contadores", async () => {
    const lucia = await createUser("lucia_del");
    const ana = await createUser("ana_del");
    await createUser("bruno_del");

    await follow("ana_del", lucia);
    await follow("bruno_del", lucia);
    await follow("lucia_del", ana);

    await prisma.user.update({
      where: { id: ana.userId },
      data: { deletedAt: new Date() },
    });

    expect((await getProfile("ana_del", lucia)).statusCode).toBe(404);
    expect((await follow("ana_del", lucia)).statusCode).toBe(404);
    expect((await unfollow("ana_del", lucia)).statusCode).toBe(404);
    expect((await getFollowing("ana_del", lucia)).statusCode).toBe(404);

    const luciaProfile = (await getProfile("lucia_del", lucia)).json() as AuthorDetailView;
    expect(luciaProfile.followingCount).toBe(1);

    const luciaFollowing = (await getFollowing("lucia_del", lucia)).json() as FollowingList;
    expect(luciaFollowing.followingCount).toBe(1);
    expect(luciaFollowing.following.map((a) => a.handle)).toEqual(["bruno_del"]);
  });
});

describe("PATCH /api/v1/users/me", () => {
  it("actualiza parcialmente displayName, bio (hasta 300 grafemas con emoji) y avatarUrl sin tocar handle", async () => {
    const lucia = await createUser("lucia_me", "Lucía");
    const longEmojiBio = `${"a".repeat(299)}👨‍👩‍👧‍👦`;

    const first = await app.inject({
      method: "PATCH",
      url: "/api/v1/users/me",
      headers: headers(lucia),
      payload: {
        displayName: "  Lucía Nueva  ",
        bio: longEmojiBio,
        avatarUrl: "https://cdn.melodify.local/avatar.png",
      },
    });

    expect(first.statusCode).toBe(200);
    const updated = first.json() as UserView;
    expect(userViewSchema.safeParse(updated).success).toBe(true);
    expect(updated.handle).toBe("lucia_me");
    expect(updated.displayName).toBe("Lucía Nueva");
    expect(updated.bio).toBe(longEmojiBio);
    expect(updated.avatarUrl).toBe("https://cdn.melodify.local/avatar.png");

    const cleared = await app.inject({
      method: "PATCH",
      url: "/api/v1/users/me",
      headers: headers(lucia),
      payload: { bio: null, avatarUrl: null },
    });

    expect(cleared.statusCode).toBe(200);
    expect(cleared.json()).toMatchObject({
      handle: "lucia_me",
      displayName: "Lucía Nueva",
      bio: null,
      avatarUrl: null,
    });
  });

  it("rechaza cuerpo vacío, campos desconocidos, bio inválida o avatarUrl hostil con 422", async () => {
    const lucia = await createUser("lucia_val", "Lucía Original");

    const invalidCases: { payload: Record<string, unknown>; expectedField?: string }[] = [
      { payload: {}, expectedField: "cuerpo" },
      { payload: { handle: "hacked" } },
      { payload: { displayName: "   " }, expectedField: "displayName" },
      { payload: { bio: "   " }, expectedField: "bio" },
      { payload: { bio: "a".repeat(301) }, expectedField: "bio" },
      { payload: { avatarUrl: "javascript:alert(1)" }, expectedField: "avatarUrl" },
      { payload: { avatarUrl: "ftp://cdn.melodify.local/a.png" }, expectedField: "avatarUrl" },
      { payload: { avatarUrl: `https://a.test/${"x".repeat(512)}` }, expectedField: "avatarUrl" },
    ];

    for (const testCase of invalidCases) {
      const response = await app.inject({
        method: "PATCH",
        url: "/api/v1/users/me",
        headers: headers(lucia),
        payload: testCase.payload,
      });

      expect(response.statusCode).toBe(422);
      expect(response.json()).toMatchObject({
        error: {
          code: "validation_failed",
          ...(testCase.expectedField !== undefined ? { field: testCase.expectedField } : {}),
        },
      });
    }

    const stored = await prisma.user.findUnique({ where: { id: lucia.userId } });
    expect(stored?.displayName).toBe("Lucía Original");
  });
});

describe("DELETE /api/v1/users/me", () => {
  it("anonimiza la cuenta, limpia sesiones/consentimiento/follows y revoca el JWT al instante", async () => {
    const lucia = await createUser("lucia_erase", "Lucía");
    const ana = await createUser("ana_keep", "Ana");

    await prisma.consentRecord.create({
      data: {
        id: randomUUID(),
        userId: lucia.userId,
        noticeVersion: "2026-11-v1",
        acceptedAt: new Date(),
      },
    });
    await prisma.refreshToken.create({
      data: {
        id: randomUUID(),
        userId: lucia.userId,
        tokenHash: "h".repeat(64),
        familyId: randomUUID(),
        expiresAt: new Date(Date.now() + 86_400_000),
      },
    });
    await follow("ana_keep", lucia);
    await follow("lucia_erase", ana);

    const workId = "cancion:EraseTrack1";
    await prisma.work.create({
      data: {
        workId,
        type: "cancion",
        externalId: "EraseTrack1",
        title: "Canción",
        artist: "Artista",
      },
    });
    const opinion = await prisma.opinion.create({
      data: {
        id: randomUUID(),
        authorId: lucia.userId,
        workId,
        rating: 40,
        text: "Opinión previa al borrado.",
      },
    });
    await prisma.comment.create({
      data: {
        id: randomUUID(),
        opinionId: opinion.id,
        authorId: lucia.userId,
        text: "Comentario previo.",
      },
    });

    const deleted = await app.inject({
      method: "DELETE",
      url: "/api/v1/users/me",
      headers: headers(lucia),
    });
    expect(deleted.statusCode).toBe(204);
    expect(deleted.body).toBe("");

    expect(await prisma.refreshToken.count({ where: { userId: lucia.userId } })).toBe(0);
    expect(await prisma.consentRecord.count({ where: { userId: lucia.userId } })).toBe(0);
    expect(
      await prisma.follow.count({
        where: { OR: [{ followerId: lucia.userId }, { followeeId: lucia.userId }] },
      }),
    ).toBe(0);

    const anonymized = await prisma.user.findUnique({ where: { id: lucia.userId } });
    expect(anonymized?.deletedAt).not.toBeNull();
    expect(anonymized?.handle).toMatch(/^del_[a-f0-9]{24}$/);
    expect(anonymized?.displayName).toBe("Cuenta eliminada");
    expect(anonymized?.bio).toBeNull();
    expect(anonymized?.avatarUrl).toBeNull();

    const meAfter = await app.inject({
      method: "GET",
      url: "/api/v1/me",
      headers: headers(lucia),
    });
    expect(meAfter.statusCode).toBe(401);
    expect(meAfter.json()).toMatchObject({ error: { code: "token_expired" } });

    expect((await getProfile("lucia_erase", ana)).statusCode).toBe(404);

    const opRes = await app.inject({
      method: "GET",
      url: `/api/v1/opinions/${opinion.id}`,
      headers: headers(ana),
    });
    expect(opRes.statusCode).toBe(200);
    expect((opRes.json() as OpinionView).author).toEqual({
      authorId: lucia.userId,
      displayName: "Cuenta eliminada",
      handle: "cuenta_eliminada",
      followedByMe: false,
    });

    const commentsRes = await app.inject({
      method: "GET",
      url: `/api/v1/opinions/${opinion.id}/comments`,
      headers: headers(ana),
    });
    expect(commentsRes.statusCode).toBe(200);
    const commentsPage = commentsRes.json() as CursorPage<CommentView>;
    expect(commentsPage.items[0]?.author).toEqual({
      authorId: lucia.userId,
      displayName: "Cuenta eliminada",
      handle: "cuenta_eliminada",
      followedByMe: false,
    });
  });

  it("resuelve dos DELETE /users/me concurrentes sin error 500 (204 y 401)", async () => {
    const lucia = await createUser("lucia_race");

    const [r1, r2] = await Promise.all([
      app.inject({ method: "DELETE", url: "/api/v1/users/me", headers: headers(lucia) }),
      app.inject({ method: "DELETE", url: "/api/v1/users/me", headers: headers(lucia) }),
    ]);

    expect([r1.statusCode, r2.statusCode].sort()).toEqual([204, 401]);
  });
});

describe("GET /api/v1/users/:handle/followers", () => {
  it("pagina seguidores por cursor con empates en el mismo milisegundo y lista vacía", async () => {
    const target = await createUser("star");
    const f1 = await createUser("follower_1", "Seguidor 1");
    const f2 = await createUser("follower_2", "Seguidor 2");
    const viewer = await createUser("viewer");

    const emptyRes = await app.inject({
      method: "GET",
      url: "/api/v1/users/star/followers",
      headers: headers(viewer),
    });
    expect(emptyRes.statusCode).toBe(200);
    expect(emptyRes.json()).toEqual({ items: [], nextCursor: null });

    const tiedTime = new Date("2026-11-26T10:00:00.000Z");
    await prisma.follow.createMany({
      data: [
        { followerId: f1.userId, followeeId: target.userId, createdAt: tiedTime },
        { followerId: f2.userId, followeeId: target.userId, createdAt: tiedTime },
      ],
    });
    await follow("follower_1", viewer);

    const page1Res = await app.inject({
      method: "GET",
      url: "/api/v1/users/star/followers?limit=1",
      headers: headers(viewer),
    });
    expect(page1Res.statusCode).toBe(200);
    const page1 = page1Res.json() as CursorPage<AuthorView>;
    expect(cursorPageSchema(authorViewSchema).safeParse(page1).success).toBe(true);
    expect(page1.items).toHaveLength(1);
    expect(page1.nextCursor).not.toBeNull();

    const page2Res = await app.inject({
      method: "GET",
      url: `/api/v1/users/star/followers?limit=1&cursor=${encodeURIComponent(page1.nextCursor ?? "")}`,
      headers: headers(viewer),
    });
    expect(page2Res.statusCode).toBe(200);
    const page2 = page2Res.json() as CursorPage<AuthorView>;
    expect(page2.items).toHaveLength(1);
    expect(page2.nextCursor).toBeNull();

    const combined = [...page1.items, ...page2.items];
    expect(new Set(combined.map((a) => a.handle))).toEqual(new Set(["follower_1", "follower_2"]));
    expect(combined.find((a) => a.handle === "follower_1")?.followedByMe).toBe(true);
    expect(combined.find((a) => a.handle === "follower_2")?.followedByMe).toBe(false);

    const badCursor = await app.inject({
      method: "GET",
      url: "/api/v1/users/star/followers?cursor=corrupto",
      headers: headers(viewer),
    });
    expect(badCursor.statusCode).toBe(422);
    expect(badCursor.json()).toMatchObject({
      error: { code: "validation_failed", field: "cursor" },
    });
  });
});
