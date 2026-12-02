import type {
  AuthorDetailView,
  AuthorView,
  CommentView,
  CursorPage,
  FollowingList,
  HealthResponse,
  OpinionView,
  ToggleFollowResult,
  ToggleLikeResult,
  UserView,
} from "@melodify/contracts";
import { createContentStore } from "@melodify/content-store";

import type { ApiClient, ApiRequestInput } from "../api-client";
import {
  createContentGateway,
  OFFLINE_WRITE_BLOCKED_MESSAGE,
} from "../content-gateway";
import { createDraftStore } from "../draft-store";
import type { HttpClient, HttpRequest } from "../http-client";
import { createServiceAvailability } from "../service-availability";
import type { ApiResult } from "../types";

function makeOpinion(
  id: string,
  overrides: Partial<OpinionView> = {},
): OpinionView {
  return {
    opinionId: id,
    work: {
      type: "cancion",
      externalId: "TrAcK_01",
      title: "Midnight City",
      artist: "M83",
    },
    author: {
      authorId: "author-1",
      displayName: "Ana Ruiz",
      handle: "anaruiz",
      followedByMe: false,
    },
    text: `Reseña ${id}`,
    rating: 4.5,
    createdAt: "2026-12-01T10:00:00.000Z",
    updatedAt: "2026-12-01T10:00:00.000Z",
    likeCount: 2,
    commentCount: 1,
    likedByMe: false,
    isOwn: false,
    ...overrides,
  };
}

function makeComment(
  id: string,
  opinionId = "op-1",
  overrides: Partial<CommentView> = {},
): CommentView {
  return {
    commentId: id,
    opinionId,
    author: {
      authorId: "author-2",
      displayName: "Luis Gómez",
      handle: "luis",
      followedByMe: false,
    },
    text: `Comentario ${id}`,
    createdAt: "2026-12-01T11:00:00.000Z",
    ...overrides,
  };
}

function createStubEnv() {
  const apiCalls: ApiRequestInput[] = [];
  const healthCalls: HttpRequest[] = [];
  let apiResponder: (input: ApiRequestInput) => Promise<ApiResult<unknown>> =
    async () => ({
      ok: false,
      kind: "notFound",
      status: 404,
      message: "No encontrado.",
    });
  let healthResponder: () => Promise<ApiResult<HealthResponse>> = async () => ({
    ok: true,
    status: 200,
    value: { status: "ok", version: "1.0.0", database: "up" },
  });

  const api: Pick<ApiClient, "request"> = {
    async request<T>(input: ApiRequestInput): Promise<ApiResult<T>> {
      apiCalls.push(input);
      return (await apiResponder(input)) as ApiResult<T>;
    },
  };

  const http: Pick<HttpClient, "request"> = {
    async request<T>(req: HttpRequest): Promise<ApiResult<T>> {
      healthCalls.push(req);
      return (await healthResponder()) as ApiResult<T>;
    },
  };

  const availability = createServiceAvailability({ http });
  const backup = createContentStore();
  const drafts = createDraftStore({
    now: () => 1700000000000,
    random: () => "abc",
  });
  const gateway = createContentGateway({
    api,
    availability,
    backup,
    drafts,
  });
  gateway.setViewer({ userId: "user-1", handle: "yo", displayName: "Yo" });
  drafts.activateUser("user-1");

  return {
    apiCalls,
    healthCalls,
    availability,
    backup,
    drafts,
    gateway,
    setApiResponder(fn: typeof apiResponder) {
      apiResponder = fn;
    },
    setHealthResponder(fn: typeof healthResponder) {
      healthResponder = fn;
    },
  };
}

describe("ContentGateway — lecturas y paginación", () => {
  it("carga el feed, obras, detalle, comentarios, perfil, seguidores y FollowingList sin cursor", async () => {
    const env = createStubEnv();
    const op1 = makeOpinion("op-1", { rating: 3.5 });
    const op2 = makeOpinion("op-2", { rating: 4.5 });
    const cm1 = makeComment("cm-1", "op-1");
    const me: UserView = {
      id: "user-1",
      handle: "yo",
      displayName: "Mi Nombre",
      bio: "Melómano",
      avatarUrl: null,
      createdAt: "2026-11-01T00:00:00.000Z",
    };
    const detail: AuthorDetailView = {
      authorId: "author-1",
      displayName: "Ana Ruiz",
      handle: "anaruiz",
      followedByMe: true,
      opinionCount: 5,
      followingCount: 3,
    };
    const following: FollowingList = {
      authorId: "author-1",
      followingCount: 1,
      following: [
        {
          authorId: "author-9",
          displayName: "Clara",
          handle: "clara",
          followedByMe: true,
        },
      ],
    };

    env.setApiResponder(async (req) => {
      if (req.path === "/feed") {
        const page: CursorPage<OpinionView> = {
          items: [op1],
          nextCursor: "cur-2",
        };
        return { ok: true, status: 200, value: page };
      }
      if (req.path === "/works/cancion/TrAcK_01/opinions") {
        const page: CursorPage<OpinionView> = {
          items: [op2],
          nextCursor: null,
        };
        return { ok: true, status: 200, value: page };
      }
      if (req.path === "/opinions/op-1") {
        return { ok: true, status: 200, value: op1 };
      }
      if (req.path === "/opinions/op-1/comments") {
        const page: CursorPage<CommentView> = {
          items: [cm1],
          nextCursor: null,
        };
        return { ok: true, status: 200, value: page };
      }
      if (req.path === "/me") {
        return { ok: true, status: 200, value: me };
      }
      if (req.path === "/users/anaruiz") {
        return { ok: true, status: 200, value: detail };
      }
      if (req.path === "/users/anaruiz/followers") {
        const page: CursorPage<AuthorView> = {
          items: [
            {
              authorId: "f-1",
              displayName: "Follower 1",
              handle: "follower1",
              followedByMe: false,
            },
          ],
          nextCursor: null,
        };
        return { ok: true, status: 200, value: page };
      }
      if (req.path === "/users/anaruiz/following") {
        return { ok: true, status: 200, value: following };
      }
      return { ok: false, kind: "notFound", status: 404, message: "No." };
    });

    await env.gateway.loadFeed(999);
    expect(env.apiCalls.at(-1)?.query).toEqual({ limit: 50 });
    expect(env.gateway.getFeedSnapshot().status).toBe("ready");
    expect(env.gateway.getFeedSnapshot().items[0]?.rating).toBe(3.5);
    expect(env.gateway.getFeedSnapshot().cursor).toBe("cur-2");

    await env.gateway.loadWorkOpinions({
      type: "cancion",
      externalId: "TrAcK_01",
    });
    expect(
      env.gateway.getWorkSnapshot({ type: "cancion", externalId: "TrAcK_01" })
        .items[0]?.workId,
    ).toBe("TrAcK_01");

    await env.gateway.loadOpinion("op-1");
    expect(env.gateway.getOpinionSnapshot("op-1").item?.opinionId).toBe("op-1");

    await env.gateway.loadComments("op-1");
    expect(env.gateway.getCommentsSnapshot("op-1").items).toHaveLength(1);

    await env.gateway.loadProfileMe();
    expect(env.gateway.getProfileMeSnapshot().item?.displayName).toBe(
      "Mi Nombre",
    );

    await env.gateway.loadProfile("anaruiz");
    expect(env.gateway.getProfileSnapshot("anaruiz").item?.opinionCount).toBe(
      5,
    );

    await env.gateway.loadFollowers("anaruiz");
    expect(env.gateway.getFollowersSnapshot("anaruiz").items).toHaveLength(1);

    await env.gateway.loadFollowing("anaruiz");
    const followingSnap = env.gateway.getFollowingSnapshot("anaruiz");
    expect(followingSnap.status).toBe("ready");
    expect(followingSnap.followingCount).toBe(1);
    expect(followingSnap.items[0]?.handle).toBe("clara");
    // `GET /users/:handle/following` no envía cursor ni limit.
    expect(env.apiCalls.at(-1)?.query).toBeUndefined();
  });

  it("«Cargar más» deduplica conservando el orden y un 422 conserva la lista y el cursor", async () => {
    const env = createStubEnv();
    const op1 = makeOpinion("op-1");
    const op2 = makeOpinion("op-2");
    const op3 = makeOpinion("op-3");

    env.setApiResponder(async (req) => {
      if (req.query?.cursor === undefined) {
        return {
          ok: true,
          status: 200,
          value: { items: [op1, op2], nextCursor: "c1" },
        };
      }
      if (req.query.cursor === "c1") {
        return {
          ok: true,
          status: 200,
          value: { items: [op2, op3], nextCursor: "c2" },
        };
      }
      return {
        ok: false,
        kind: "validation",
        status: 422,
        field: "cursor",
        message: "El cursor no es válido.",
      };
    });

    await env.gateway.loadFeed();
    await env.gateway.loadMoreFeed();

    let snap = env.gateway.getFeedSnapshot();
    expect(snap.items.map((i) => i.opinionId)).toEqual(["op-1", "op-2", "op-3"]);
    expect(snap.cursor).toBe("c2");

    await env.gateway.loadMoreFeed();
    snap = env.gateway.getFeedSnapshot();
    expect(snap.items.map((i) => i.opinionId)).toEqual(["op-1", "op-2", "op-3"]);
    expect(snap.cursor).toBe("c2");
    expect(snap.error?.message).toBe("El cursor no es válido.");
    expect(snap.status).toBe("ready");
  });

  it("distingue vacío de error", async () => {
    const env = createStubEnv();
    env.setApiResponder(async () => ({
      ok: true,
      status: 200,
      value: { items: [], nextCursor: null },
    }));
    await env.gateway.loadFeed();
    expect(env.gateway.getFeedSnapshot().status).toBe("empty");

    env.setApiResponder(async () => ({
      ok: false,
      kind: "server",
      status: 500,
      message: "Fallo interno.",
    }));
    await env.gateway.loadFeed();
    expect(env.gateway.getFeedSnapshot().status).toBe("error");
    expect(env.gateway.getFeedSnapshot().error?.message).toBe("Fallo interno.");
  });
});

describe("ContentGateway — respaldo offline y recuperación", () => {
  it("sirve respaldo de solo lectura en offline, bloquea mutaciones y sustituye sin mezcla al volver online", async () => {
    const env = createStubEnv();
    const initialBackup = env.backup.listOpinions({ viewerId: "demo" });
    expect(initialBackup.ok).toBe(true);
    const initialCount = initialBackup.ok ? initialBackup.value.length : 0;

    const feedSnapshots: string[] = [];
    const unsub = env.gateway.subscribeFeed((snap) => {
      feedSnapshots.push(`${snap.status}:${snap.fromBackup}:${snap.items.length}`);
    });

    env.setApiResponder(async () => ({
      ok: false,
      kind: "unreachable",
      status: null,
      message: "Sin red.",
    }));

    await env.gateway.loadFeed();

    const offlineSnap = env.gateway.getFeedSnapshot();
    expect(offlineSnap.status).toBe("offline");
    expect(offlineSnap.fromBackup).toBe(true);
    expect(offlineSnap.items.length).toBe(initialCount);
    expect(env.availability.getStatus()).toBe("offline");

    // Mutaciones bloqueadas sin tocar API ni el respaldo.
    const likeBlocked = await env.gateway.toggleLike("op-001", true);
    expect(likeBlocked).toMatchObject({
      ok: false,
      kind: "unreachable",
      message: OFFLINE_WRITE_BLOCKED_MESSAGE,
    });
    const publishBlocked = await env.gateway.publishOpinion({
      work: {
        type: "cancion",
        externalId: "w-1",
        title: "Canción",
        artist: "Artista",
      },
      rating: 4,
      text: "Texto válido",
    });
    expect(publishBlocked.ok).toBe(false);
    expect(env.apiCalls.filter((c) => c.method !== "GET")).toHaveLength(0);

    // El respaldo local no sufrió mutación alguna.
    const afterBackup = env.backup.listOpinions({ viewerId: "demo" });
    expect(afterBackup.ok && afterBackup.value.length).toBe(initialCount);

    // Al volver online vía GET /health 200, recarga el recurso suscrito y sustituye entero el respaldo.
    const freshOp = makeOpinion("fresh-1");
    env.setApiResponder(async () => ({
      ok: true,
      status: 200,
      value: { items: [freshOp], nextCursor: null },
    }));

    const recovered = await env.availability.retry();
    expect(recovered).toBe(true);
    await Promise.resolve();
    await Promise.resolve();

    const freshSnap = env.gateway.getFeedSnapshot();
    expect(freshSnap.status).toBe("ready");
    expect(freshSnap.fromBackup).toBe(false);
    expect(freshSnap.items.map((i) => i.opinionId)).toEqual(["fresh-1"]);
    unsub();
  });
});

describe("ContentGateway — comandos, idempotencia y propagación", () => {
  it("propaga me gusta, edición (sin work), publicación y comentario idempotente a todos los suscriptores", async () => {
    const env = createStubEnv();
    const op1 = makeOpinion("op-1", {
      likeCount: 1,
      likedByMe: false,
      commentCount: 0,
      author: {
        authorId: "author-1",
        displayName: "Ana",
        handle: "ana",
        followedByMe: false,
      },
    });

    env.setApiResponder(async (req) => {
      if (req.path === "/feed") {
        return {
          ok: true,
          status: 200,
          value: { items: [op1], nextCursor: null },
        };
      }
      if (req.path === "/opinions/op-1") {
        if (req.method === "GET") {
          return { ok: true, status: 200, value: op1 };
        }
        if (req.method === "PATCH") {
          // Strict body: solo rating y text, sin work (BR4.1).
          expect(req.body).toEqual({ rating: 4.5, text: "Editada" });
          return {
            ok: true,
            status: 200,
            value: { ...op1, rating: 4.5, text: "Editada" },
          };
        }
      }
      if (req.path === "/opinions/op-1/like") {
        const res: ToggleLikeResult = {
          opinionId: "op-1",
          likeCount: 2,
          likedByMe: true,
        };
        return { ok: true, status: 200, value: res };
      }
      if (req.path === "/opinions/op-1/comments" && req.method === "POST") {
        return {
          ok: true,
          status: 201,
          value: makeComment("cm-99", "op-1", { text: "Gran tema" }),
        };
      }
      if (req.path === "/users/ana/follow") {
        const res: ToggleFollowResult = {
          authorId: "author-1",
          followedByMe: true,
          followerCount: 10,
          viewerFollowingCount: 4,
        };
        return { ok: true, status: 200, value: res };
      }
      if (req.path === "/opinions" && req.method === "POST") {
        return {
          ok: true,
          status: 201,
          value: makeOpinion("op-new", { isOwn: true, text: "Nueva" }),
        };
      }
      return { ok: false, kind: "notFound", status: 404, message: "No." };
    });

    await env.gateway.loadFeed();
    await env.gateway.loadOpinion("op-1");

    // 1. Me gusta desde detalle se refleja en feed.
    const likeRes = await env.gateway.toggleLike("op-1", true);
    expect(likeRes.ok).toBe(true);
    expect(env.gateway.getFeedSnapshot().items[0]?.likedByMe).toBe(true);
    expect(env.gateway.getFeedSnapshot().items[0]?.likeCount).toBe(2);
    expect(env.gateway.getOpinionSnapshot("op-1").item?.likedByMe).toBe(true);

    // 2. Edición estricta sin `work` se refleja en ambos.
    const editRes = await env.gateway.editOpinion("op-1", {
      rating: 4.5,
      text: "Editada",
    });
    expect(editRes.ok).toBe(true);
    expect(env.gateway.getFeedSnapshot().items[0]?.text).toBe("Editada");
    expect(env.gateway.getOpinionSnapshot("op-1").item?.text).toBe("Editada");

    // 3. Comentario con idempotencyKey estable y deduplicado si llega la misma respuesta.
    const key = env.drafts.idempotencyKeyFor("user-1", "op-1", "Gran tema");
    const c1 = await env.gateway.createComment("op-1", {
      text: "Gran tema",
      idempotencyKey: key,
    });
    expect(c1.ok).toBe(true);
    expect(env.gateway.getCommentsSnapshot("op-1").items).toHaveLength(1);
    expect(env.gateway.getFeedSnapshot().items[0]?.commentCount).toBe(1);

    // Segundo envío idempotente con el mismo id de comentario no duplica ni suma doble contador.
    const c2 = await env.gateway.createComment("op-1", {
      text: "Gran tema",
      idempotencyKey: key,
    });
    expect(c2.ok).toBe(true);
    expect(env.gateway.getCommentsSnapshot("op-1").items).toHaveLength(1);
    expect(env.gateway.getFeedSnapshot().items[0]?.commentCount).toBe(1);

    // 4. Seguir actualiza followedByMe en tarjetas.
    await env.gateway.toggleFollow("ana", true);
    expect(env.gateway.getFeedSnapshot().items[0]?.author.followedByMe).toBe(
      true,
    );

    // 5. Publicar opinión inserta en el feed.
    const pub = await env.gateway.publishOpinion({
      work: {
        type: "album",
        externalId: "AlB_9",
        title: "Hurry Up",
        artist: "M83",
      },
      rating: 5,
      text: "Nueva",
    });
    expect(pub.ok).toBe(true);
    expect(env.gateway.getFeedSnapshot().items[0]?.opinionId).toBe("op-new");

    // 6. reset() limpia todo al cambiar de cuenta (BR6.5).
    env.gateway.reset();
    expect(env.gateway.getFeedSnapshot().items).toEqual([]);
    expect(env.gateway.getFeedSnapshot().status).toBe("loading");
  });

  it("cubre respaldos offline de obra/opinión/comentarios/perfiles/siguiendo, updateProfile, deleteAccount y paginación adicional", async () => {
    const env = createStubEnv();

    env.setApiResponder(async () => ({
      ok: false,
      kind: "unreachable",
      status: null,
      message: "Sin red.",
    }));

    await env.gateway.loadWorkOpinions({
      type: "cancion",
      externalId: "7tFiyTwD0nx5a1eklYtX2J",
    });
    expect(
      env.gateway.getWorkSnapshot({
        type: "cancion",
        externalId: "7tFiyTwD0nx5a1eklYtX2J",
      }).fromBackup,
    ).toBe(true);

    await env.gateway.loadOpinion("op-001");
    expect(env.gateway.getOpinionSnapshot("op-001").fromBackup).toBe(true);

    await env.gateway.loadComments("op-001");
    expect(env.gateway.getCommentsSnapshot("op-001").fromBackup).toBe(true);

    await env.gateway.loadProfileMe();
    expect(env.gateway.getProfileMeSnapshot().fromBackup).toBe(true);

    await env.gateway.loadProfile("demo");
    expect(env.gateway.getProfileSnapshot("demo").fromBackup).toBe(true);

    await env.gateway.loadFollowing("demo");
    expect(env.gateway.getFollowingSnapshot("demo").fromBackup).toBe(true);

    await env.gateway.loadFollowers("demo");
    expect(env.gateway.getFollowersSnapshot("demo").status).toBe("offline");

    // Recuperar salud y probar loadMore en obra/comentarios/seguidores + updateProfile + deleteAccount.
    const unsubWork = env.gateway.subscribeWork(
      { type: "cancion", externalId: "7tFiyTwD0nx5a1eklYtX2J" },
      () => {},
    );
    const unsubOp = env.gateway.subscribeOpinion("op-001", () => {});
    const unsubCm = env.gateway.subscribeComments("op-001", () => {});
    const unsubMe = env.gateway.subscribeProfileMe(() => {});
    const unsubProf = env.gateway.subscribeProfile("demo", () => {});
    const unsubFol = env.gateway.subscribeFollowers("demo", () => {});
    const unsubFing = env.gateway.subscribeFollowing("demo", () => {});

    env.setApiResponder(async (req) => {
      if (req.method === "PATCH" && req.path === "/users/me") {
        const me: UserView = {
          id: "user-1",
          handle: "yo",
          displayName: "Nuevo Yo",
          bio: "Bio",
          avatarUrl: null,
          createdAt: "2026-11-01T00:00:00.000Z",
        };
        return { ok: true, status: 200, value: me };
      }
      if (req.method === "DELETE" && req.path === "/users/me") {
        return { ok: true, status: 204, value: undefined };
      }
      if (req.path.endsWith("/opinions")) {
        return {
          ok: true,
          status: 200,
          value: {
            items: [makeOpinion("op-w1")],
            nextCursor: req.query?.cursor ? null : "cw1",
          },
        };
      }
      if (req.path.endsWith("/comments")) {
        return {
          ok: true,
          status: 200,
          value: {
            items: [makeComment("cm-w1")],
            nextCursor: req.query?.cursor ? null : "cc1",
          },
        };
      }
      if (req.path.endsWith("/followers")) {
        return {
          ok: true,
          status: 200,
          value: {
            items: [
              {
                authorId: "f-1",
                displayName: "F1",
                handle: "f1",
                followedByMe: false,
              },
            ],
            nextCursor: req.query?.cursor ? null : "cf1",
          },
        };
      }
      if (req.path === "/opinions/op-001") {
        return { ok: true, status: 200, value: makeOpinion("op-001") };
      }
      if (req.path === "/me") {
        return {
          ok: true,
          status: 200,
          value: {
            id: "user-1",
            handle: "yo",
            displayName: "Yo",
            bio: null,
            avatarUrl: null,
            createdAt: "2026-11-01T00:00:00.000Z",
          },
        };
      }
      if (req.path === "/users/demo") {
        return {
          ok: true,
          status: 200,
          value: {
            authorId: "user-1",
            displayName: "Yo",
            handle: "demo",
            followedByMe: false,
            opinionCount: 1,
            followingCount: 1,
          },
        };
      }
      return {
        ok: true,
        status: 200,
        value: { authorId: "user-1", followingCount: 0, following: [] },
      };
    });

    await env.availability.retry();
    await Promise.resolve();
    await Promise.resolve();

    await env.gateway.loadMoreWorkOpinions({
      type: "cancion",
      externalId: "7tFiyTwD0nx5a1eklYtX2J",
    });
    await env.gateway.loadMoreComments("op-001");
    await env.gateway.loadMoreFollowers("demo");

    // Validación local rechaza entradas inválidas antes de red.
    const badPatch = await env.gateway.updateProfile({});
    expect(badPatch.ok).toBe(false);
    const badComment = await env.gateway.createComment("op-001", { text: "   " });
    expect(badComment.ok).toBe(false);

    const updated = await env.gateway.updateProfile({ displayName: "Nuevo Yo" });
    expect(updated.ok).toBe(true);
    expect(env.gateway.getProfileMeSnapshot().item?.displayName).toBe("Nuevo Yo");

    const deleted = await env.gateway.deleteAccount();
    expect(deleted.ok).toBe(true);

    unsubWork();
    unsubOp();
    unsubCm();
    unsubMe();
    unsubProf();
    unsubFol();
    unsubFing();
    env.gateway.dispose();
  });
});
