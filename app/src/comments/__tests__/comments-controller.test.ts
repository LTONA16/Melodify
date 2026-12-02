import type { CommentView, ContentResult } from "@melodify/content-store";
import type { CommentSheetState } from "@melodify/app-shell";
import type { SessionView } from "@melodify/app-session";

import type { ApiClient, ApiRequestInput } from "../../data/api-client";
import { createContentGateway } from "../../data/content-gateway";
import { createDraftStore } from "../../data/draft-store";
import { createServiceAvailability } from "../../data/service-availability";
import type { ApiResult } from "../../data/types";
import {
  COMMENT_COUNTER_FROM,
  GATEWAY_COMMENT_COUNTER_FROM,
  createCommentsController,
  type CommentsContentPort,
  type CommentsSessionPort,
} from "../createCommentsController";

/**
 * El controlador de la hoja (U3 + U5): los seis estados de la especificación,
 * más el modo conectado a `ContentGateway` con `idempotencyKey` estable y tope
 * de 1000 caracteres del contrato.
 */
function commentView(
  commentId: string,
  text: string,
  overrides: Partial<CommentView> = {},
): CommentView {
  return {
    commentId,
    opinionId: "op-4",
    author: {
      authorId: "ana",
      displayName: "Ana Ruiz",
      handle: "anaruiz",
      followedByMe: false,
    },
    text,
    createdAt: "2026-11-10T09:00:00.000Z",
    ...overrides,
  };
}

const SEED: CommentView[] = [
  commentView("cm-1", "Totalmente de acuerdo."),
  commentView("cm-2", "A mí me pasó lo mismo."),
];

function createContentDouble() {
  let nextList: ContentResult<CommentView[]> = {
    ok: true,
    code: 200,
    value: SEED,
  };
  let nextAdd: ContentResult<CommentView, 201> | null = null;

  return {
    listComments: jest.fn((): ContentResult<CommentView[]> => nextList),
    addComment: jest.fn((): ContentResult<CommentView, 201> => {
      if (nextAdd !== null) {
        return nextAdd;
      }

      return {
        ok: true,
        code: 201,
        value: commentView("cm-new", "Buenísima"),
      };
    }),
    willList(result: ContentResult<CommentView[]>): void {
      nextList = result;
    },
    willAdd(result: ContentResult<CommentView, 201> | null): void {
      nextAdd = result;
    },
  };
}

function createSessionDouble(
  authorId: string | null = "demo",
): CommentsSessionPort {
  const listeners = new Set<(view: SessionView) => void>();

  return {
    subscribeSession(listener) {
      listeners.add(listener);

      if (authorId !== null) {
        listener({
          status: "signedIn",
          authorId,
          userId: authorId,
          handle: authorId,
          remembered: true,
        });
      }

      return () => {
        listeners.delete(listener);
      };
    },
  };
}

function setup(options: { authorId?: string | null } = {}) {
  const content = createContentDouble();
  const session = createSessionDouble(options.authorId);
  const controller = createCommentsController({
    content: content as unknown as CommentsContentPort,
    session,
  });

  return { content, session, controller };
}

function record(controller: ReturnType<typeof createCommentsController>): {
  states: CommentSheetState[];
  stop: () => void;
} {
  const states: CommentSheetState[] = [];
  const stop = controller.subscribe((state) => states.push(state));

  return { states, stop };
}

describe("createCommentsController — el estado inicial", () => {
  it("arranca cerrada, sin comentarios y con los dos topes de C4", () => {
    const { controller } = setup();

    expect(controller.state).toEqual({
      opinionId: null,
      comments: [],
      status: "empty",
      failed: false,
      maxLength: 300,
      counterFrom: COMMENT_COUNTER_FROM,
    });
    expect(COMMENT_COUNTER_FROM).toBe(250);
  });

  it("emite el estado vigente al establecerse la suscripción", () => {
    const { controller } = setup();

    const seen: CommentSheetState[] = [];
    const stop = controller.subscribe((state) => seen.push(state));

    expect(seen).toEqual([controller.state]);

    stop();
  });

  it("deja de emitir tras darse de baja", () => {
    const { controller, content } = setup();
    const seen: CommentSheetState[] = [];
    const stop = controller.subscribe((state) => seen.push(state));

    stop();
    content.willList({ ok: true, code: 200, value: [] });
    controller.open("op-4");

    expect(seen).toHaveLength(1);
  });
});

describe("createCommentsController — abrir y leer", () => {
  it("pasa por cargando y llega a vacía cuando no hay comentarios", () => {
    const { controller, content } = setup();
    content.willList({ ok: true, code: 200, value: [] });

    const { states } = record(controller);
    controller.open("op-4");

    expect(states.map((state) => state.status)).toEqual(["empty", "loading", "empty"]);
    expect(states.at(-1)?.opinionId).toBe("op-4");
  });

  it("con comentarios queda lista y conserva el orden de la lectura", () => {
    const { controller } = setup();

    controller.open("op-4");

    expect(controller.state.status).toBe("ready");
    expect(controller.state.comments.map((comment) => comment.commentId)).toEqual([
      "cm-1",
      "cm-2",
    ]);
    expect(controller.state.opinionId).toBe("op-4");
  });

  it("si la lectura falla queda en error de carga y sin lista a medias", () => {
    const { controller, content } = setup();
    controller.open("op-4");
    content.willList({ ok: false, code: 404, message: "no existe" });

    controller.retry();

    expect(controller.state.status).toBe("error");
    expect(controller.state.comments).toEqual([]);
    expect(controller.state.failed).toBe(false);
  });

  it("el reintento de la lista no hace nada con la hoja cerrada", () => {
    const { controller, content } = setup();

    controller.retry();

    expect(content.listComments).not.toHaveBeenCalled();
    expect(controller.state.opinionId).toBeNull();
  });

  it("cerrar descarta la opinión, la lista y el error de envío", () => {
    const { controller, content } = setup();
    controller.open("op-4");
    content.willAdd({ ok: false, code: 422, message: "falló" });
    controller.submit("Otra vez");

    controller.close();

    expect(controller.state).toEqual({
      opinionId: null,
      comments: [],
      status: "empty",
      failed: false,
      maxLength: 300,
      counterFrom: 250,
    });
  });
});

describe("createCommentsController — escribir", () => {
  it("un texto vacío o en blanco no escribe y devuelve falso", () => {
    const { controller, content } = setup();
    controller.open("op-4");

    expect(controller.submit("   ")).toBe(false);
    expect(content.addComment).not.toHaveBeenCalled();
    expect(controller.state.failed).toBe(false);
  });

  it("con la hoja cerrada no escribe", () => {
    const { controller, content } = setup();

    expect(controller.submit("Hola")).toBe(false);
    expect(content.addComment).not.toHaveBeenCalled();
  });

  it("escribe con el autor de la sesión y añade el comentario al final", () => {
    const { controller, content } = setup();

    controller.open("op-4");
    const wrote = controller.submit("  Buenísima  ");

    expect(wrote).toBe(true);
    expect(content.addComment).toHaveBeenCalledWith({
      opinionId: "op-4",
      authorId: "demo",
      text: "Buenísima",
    });
    expect(controller.state.status).toBe("ready");
    expect(controller.state.comments).toHaveLength(3);
    expect(controller.state.comments.at(-1)?.text).toBe("Buenísima");
    expect(controller.state.comments.at(-1)?.commentId).toBe("cm-new");
  });

  it("el primer comentario de una lista vacía la deja lista, no vacía", () => {
    const { controller, content } = setup();
    content.willList({ ok: true, code: 200, value: [] });
    controller.open("op-4");

    controller.submit("Buenísima");

    expect(controller.state.status).toBe("ready");
    expect(controller.state.comments).toHaveLength(1);
  });

  it("si la escritura falla marca `failed` sin tocar la lista", () => {
    const { controller, content } = setup();
    controller.open("op-4");
    content.willAdd({ ok: false, code: 422, message: "falló" });

    const wrote = controller.submit("Otra vez");

    expect(wrote).toBe(false);
    expect(controller.state.failed).toBe(true);
    expect(controller.state.comments.map((comment) => comment.commentId)).toEqual([
      "cm-1",
      "cm-2",
    ]);
    expect(controller.state.status).toBe("ready");
  });

  it("el reintento del envío limpia `failed` y añade el comentario", () => {
    const { controller, content } = setup();
    controller.open("op-4");
    content.willAdd({ ok: false, code: 422, message: "falló" });
    controller.submit("Otra vez");
    content.willAdd(null);

    const wrote = controller.submit("Otra vez");

    expect(wrote).toBe(true);
    expect(controller.state.failed).toBe(false);
    expect(controller.state.comments.at(-1)?.text).toBe("Buenísima");
  });

  it("sin sesión resuelta no escribe en nombre de nadie", () => {
    const { controller, content } = setup({ authorId: null });
    controller.open("op-4");

    expect(controller.submit("Hola")).toBe(false);
    expect(content.addComment).not.toHaveBeenCalled();
    expect(controller.state.failed).toBe(true);
  });
});

describe("createCommentsController — modo ContentGateway e idempotencia", () => {
  it("usa el tope de 1000, envía con idempotencyKey estable al reintentar y limpia al confirmar", async () => {
    const requests: ApiRequestInput[] = [];
    let failPost = true;
    const onSubmitted = jest.fn();

    const api: Pick<ApiClient, "request"> = {
      async request<T>(input: ApiRequestInput): Promise<ApiResult<T>> {
        requests.push(input);
        if (input.method === "GET") {
          return {
            ok: true,
            status: 200,
            value: { items: [], nextCursor: null },
          } as ApiResult<T>;
        }
        if (failPost) {
          return {
            ok: false,
            kind: "server",
            status: 500,
            message: "Error temporal.",
          };
        }
        return {
          ok: true,
          status: 201,
          value: commentView("cm-real", "Comentario real"),
        } as ApiResult<T>;
      },
    };

    const availability = createServiceAvailability({
      http: {
        async request<T>() {
          return {
            ok: true,
            status: 200,
            value: { status: "ok", version: "1", database: "up" },
          } as ApiResult<T>;
        },
      },
    });
    const drafts = createDraftStore({
      now: () => 1700000000000,
      random: () => "xyz",
    });
    drafts.activateUser("user-1");

    const gateway = createContentGateway({ api, availability, drafts });
    gateway.setViewer({ userId: "user-1", handle: "yo" });

    const controller = createCommentsController({
      gateway,
      session: createSessionDouble("user-1"),
      drafts,
      onSubmitted,
    });

    expect(controller.state.maxLength).toBe(1000);
    expect(controller.state.counterFrom).toBe(GATEWAY_COMMENT_COUNTER_FROM);

    controller.open("op-4");
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.state.status).toBe("empty");

    // Primer intento falla: marca failed y guarda borrador con clave estable.
    controller.submit("Comentario real");
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.state.failed).toBe(true);
    const savedDraft = drafts.readComment("user-1", "op-4");
    expect(savedDraft?.idempotencyKey).toBeTruthy();

    // Segundo intento reutiliza exactamente la misma idempotencyKey.
    failPost = false;
    controller.submit("Comentario real");
    await Promise.resolve();
    await Promise.resolve();

    const posts = requests.filter((r) => r.method === "POST");
    expect(posts).toHaveLength(2);
    expect(posts[0]?.body).toEqual(posts[1]?.body);
    expect(controller.state.failed).toBe(false);
    expect(controller.state.status).toBe("ready");
    expect(controller.state.comments[0]?.commentId).toBe("cm-real");
    expect(onSubmitted).toHaveBeenCalledTimes(1);
    expect(drafts.readComment("user-1", "op-4")).toBeNull();
  });

  it("cubre retry, loadMore, error, offline sin respaldo, validación y close en modo gateway", async () => {
    let listMode: "ok" | "error" | "offline" = "error";
    const api: Pick<ApiClient, "request"> = {
      async request<T>(input: ApiRequestInput): Promise<ApiResult<T>> {
        if (listMode === "error") {
          return {
            ok: false,
            kind: "server",
            status: 500,
            message: "Fallo.",
          };
        }
        if (listMode === "offline") {
          return {
            ok: false,
            kind: "unreachable",
            status: null,
            message: "Sin red.",
          };
        }
        if (input.query?.cursor === "c1") {
          return {
            ok: true,
            status: 200,
            value: {
              items: [commentView("cm-2", "Segundo")],
              nextCursor: null,
            },
          } as ApiResult<T>;
        }
        return {
          ok: true,
          status: 200,
          value: {
            items: [commentView("cm-1", "Primero")],
            nextCursor: "c1",
          },
        } as ApiResult<T>;
      },
    };
    const availability = createServiceAvailability({
      http: {
        async request<T>() {
          return {
            ok: true,
            status: 200,
            value: { status: "ok", version: "1", database: "up" },
          } as ApiResult<T>;
        },
      },
    });
    const gateway = createContentGateway({ api, availability });
    const controller = createCommentsController({
      gateway,
      session: createSessionDouble("user-1"),
    });

    controller.open("op-4");
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.state.status).toBe("error");

    listMode = "offline";
    controller.retry();
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.state.status).toBe("error");

    listMode = "ok";
    controller.retry();
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.state.status).toBe("ready");

    controller.loadMore?.();
    await Promise.resolve();
    await Promise.resolve();
    expect(controller.state.comments).toHaveLength(2);

    // Texto mayor a 1000 caracteres falla validación localmente.
    expect(controller.submit("a".repeat(1001))).toBe(false);
    expect(controller.state.failed).toBe(true);

    controller.close();
    expect(controller.state.opinionId).toBeNull();
  });
});
