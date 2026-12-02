import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { ActivityView, CursorPage, OpinionView } from "@melodify/contracts";
import { activityViewSchema, cursorPageSchema } from "@melodify/contracts/schemas";

import { buildApp } from "../src/app";
import { encodeCursor } from "../src/lib/cursor";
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

function auth(user: TestUser) {
  return { authorization: `Bearer ${user.token}` };
}

describe("GET /api/v1/users/:handle/activity", () => {
  it("proyecta los 5 tipos vigentes, excluye bajas/terceros y no emite opinion_edited sin editar", async () => {
    const alice = await createUser("act_alice", "Alice");
    const bob = await createUser("act_bob", "Bob");
    const carol = await createUser("act_carol", "Carol");

    const emptyRes = await app.inject({
      method: "GET",
      url: "/api/v1/users/act_alice/activity",
      headers: auth(bob),
    });
    expect(emptyRes.statusCode).toBe(200);
    expect(emptyRes.json()).toEqual({ items: [], nextCursor: null });

    const pubAlice = (
      await app.inject({
        method: "POST",
        url: "/api/v1/opinions",
        headers: auth(alice),
        payload: {
          work: { type: "cancion", externalId: "ActTrack1", title: "Tema 1", artist: "Artista" },
          rating: 4,
          text: "Reseña de Alice.",
        },
      })
    ).json() as OpinionView;

    // Sin editar aún: solo debe aparecer opinion_created, nunca opinion_edited.
    const beforeEdit = (
      await app.inject({
        method: "GET",
        url: "/api/v1/users/act_alice/activity",
        headers: auth(bob),
      })
    ).json() as CursorPage<ActivityView>;
    expect(beforeEdit.items.map((item) => item.kind)).toEqual(["opinion_created"]);

    // Acción de tercero sobre la opinión de Alice: no pertenece a la actividad de Alice.
    await app.inject({
      method: "PUT",
      url: `/api/v1/opinions/${pubAlice.opinionId}/like`,
      headers: auth(carol),
    });

    const pubBob = (
      await app.inject({
        method: "POST",
        url: "/api/v1/opinions",
        headers: auth(bob),
        payload: {
          work: { type: "album", externalId: "ActAlbum1", title: "Álbum", artist: "Banda" },
          rating: 5,
          text: "Reseña de Bob.",
        },
      })
    ).json() as OpinionView;

    await app.inject({
      method: "PATCH",
      url: `/api/v1/opinions/${pubAlice.opinionId}`,
      headers: auth(alice),
      payload: { rating: 4.5, text: "Reseña editada de Alice." },
    });
    await app.inject({
      method: "PUT",
      url: `/api/v1/opinions/${pubBob.opinionId}/like`,
      headers: auth(alice),
    });
    await app.inject({
      method: "POST",
      url: `/api/v1/opinions/${pubBob.opinionId}/comments`,
      headers: auth(alice),
      payload: { text: "Gran álbum." },
    });
    await app.inject({
      method: "PUT",
      url: "/api/v1/users/act_bob/follow",
      headers: auth(alice),
    });
    // Seguir y luego dejar de seguir a Carol: no debe aparecer en actividad.
    await app.inject({
      method: "PUT",
      url: "/api/v1/users/act_carol/follow",
      headers: auth(alice),
    });
    await app.inject({
      method: "DELETE",
      url: "/api/v1/users/act_carol/follow",
      headers: auth(alice),
    });

    const fullRes = await app.inject({
      method: "GET",
      url: "/api/v1/users/act_alice/activity",
      headers: auth(bob),
    });
    expect(fullRes.statusCode).toBe(200);
    const fullPage = fullRes.json() as CursorPage<ActivityView>;
    expect(cursorPageSchema(activityViewSchema).safeParse(fullPage).success).toBe(true);
    expect(new Set(fullPage.items.map((item) => item.kind))).toEqual(
      new Set(["opinion_created", "opinion_edited", "liked", "commented", "followed"]),
    );
    expect(fullPage.items).toHaveLength(5);

    // Quitar el me gusta elimina el evento de lecturas posteriores.
    await app.inject({
      method: "DELETE",
      url: `/api/v1/opinions/${pubBob.opinionId}/like`,
      headers: auth(alice),
    });
    const afterUnlike = (
      await app.inject({
        method: "GET",
        url: "/api/v1/users/act_alice/activity",
        headers: auth(bob),
      })
    ).json() as CursorPage<ActivityView>;
    expect(afterUnlike.items.some((item) => item.kind === "liked")).toBe(false);
    expect(afterUnlike.items).toHaveLength(4);
  });

  it("pagina sin duplicados ni saltos cuando los 5 eventos empatan en el mismo milisegundo y rechaza cursores inválidos", async () => {
    const alice = await createUser("tie_act_a", "Alice");
    const bob = await createUser("tie_act_b", "Bob");

    await prisma.work.create({
      data: {
        workId: "cancion:TieWork1",
        type: "cancion",
        externalId: "TieWork1",
        title: "Tema Empate",
        artist: "Artista",
      },
    });

    const tiedCreate = new Date("2026-11-26T15:00:00.000Z");
    const tiedEdit = new Date("2026-11-26T15:00:01.000Z");

    const aliceOpinion = await prisma.opinion.create({
      data: {
        id: randomUUID(),
        authorId: alice.userId,
        workId: "cancion:TieWork1",
        rating: 40,
        text: "Editada",
        createdAt: tiedEdit,
        updatedAt: tiedEdit,
      },
    });
    // Igualar `createdAt` después de `updatedAt` para que los 5 eventos ocurran en `tiedEdit`
    // (`opinion_created` tiene `createdAt = tiedEdit` y `updatedAt > createdAt` con `tiedEdit`? No,
    // ponemos `createdAt = tiedCreate` y `updatedAt = tiedEdit`, y los otros 3 en `tiedEdit`
    // para probar empate exacto entre `oe:`, `lk:`, `fl:`, `cm:` y otro `oc:` en `tiedEdit`).
    await prisma.opinion.update({
      where: { id: aliceOpinion.id },
      data: { createdAt: tiedCreate, updatedAt: tiedEdit },
    });

    await prisma.work.create({
      data: {
        workId: "album:TieWork2",
        type: "album",
        externalId: "TieWork2",
        title: "Álbum Empate",
        artist: "Artista",
      },
    });
    await prisma.opinion.create({
      data: {
        id: randomUUID(),
        authorId: alice.userId,
        workId: "album:TieWork2",
        rating: 50,
        text: "Creada en el mismo ms",
        createdAt: tiedEdit,
        updatedAt: tiedEdit,
      },
    });

    const bobOpinion = await prisma.opinion.create({
      data: {
        id: randomUUID(),
        authorId: bob.userId,
        workId: "cancion:TieWork1",
        rating: 30,
        text: "De Bob",
        createdAt: tiedCreate,
        updatedAt: tiedCreate,
      },
    });

    await prisma.like.create({
      data: { opinionId: bobOpinion.id, userId: alice.userId, createdAt: tiedEdit },
    });
    await prisma.comment.create({
      data: {
        id: randomUUID(),
        opinionId: bobOpinion.id,
        authorId: alice.userId,
        text: "Comentario empatado",
        createdAt: tiedEdit,
      },
    });
    await prisma.follow.create({
      data: { followerId: alice.userId, followeeId: bob.userId, createdAt: tiedEdit },
    });

    const page1 = (
      await app.inject({
        method: "GET",
        url: "/api/v1/users/tie_act_a/activity?limit=2",
        headers: auth(bob),
      })
    ).json() as CursorPage<ActivityView>;
    expect(page1.items.map((item) => item.kind)).toEqual(["opinion_edited", "opinion_created"]);
    expect(page1.nextCursor).not.toBeNull();

    const page2 = (
      await app.inject({
        method: "GET",
        url: `/api/v1/users/tie_act_a/activity?limit=2&cursor=${encodeURIComponent(page1.nextCursor ?? "")}`,
        headers: auth(bob),
      })
    ).json() as CursorPage<ActivityView>;
    expect(page2.items.map((item) => item.kind)).toEqual(["liked", "followed"]);
    expect(page2.nextCursor).not.toBeNull();

    const page3 = (
      await app.inject({
        method: "GET",
        url: `/api/v1/users/tie_act_a/activity?limit=2&cursor=${encodeURIComponent(page2.nextCursor ?? "")}`,
        headers: auth(bob),
      })
    ).json() as CursorPage<ActivityView>;
    expect(page3.items.map((item) => item.kind)).toEqual(["commented", "opinion_created"]);
    expect(page3.nextCursor).toBeNull();

    const unknownPrefixCursor = encodeCursor({ createdAt: tiedEdit, id: "xx:algo" });
    const badCursorRes = await app.inject({
      method: "GET",
      url: `/api/v1/users/tie_act_a/activity?cursor=${encodeURIComponent(unknownPrefixCursor)}`,
      headers: auth(bob),
    });
    expect(badCursorRes.statusCode).toBe(422);
    expect(badCursorRes.json()).toMatchObject({
      error: { code: "validation_failed", field: "cursor" },
    });

    const missingUser = await app.inject({
      method: "GET",
      url: "/api/v1/users/no_existe/activity",
      headers: auth(bob),
    });
    expect(missingUser.statusCode).toBe(404);
  });
});
