import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type {
  AuthorDetailView,
  FollowingList,
  ToggleFollowResult,
} from "@melodify/contracts";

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
