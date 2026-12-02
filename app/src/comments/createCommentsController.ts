/**
 * El controlador de la hoja de comentarios (U3 + U5): el dueño del estado que
 * la cáscara pinta y de las acciones de `ShellServices.comments`.
 *
 * En U5 se conecta al `ContentGateway` asíncrono y al `DraftStore` para enviar
 * con `idempotencyKey` estable por texto (BR4.2) y conservar el tope del
 * contrato (`MAX_COMMENT_CHARS = 1000`). Mantiene compatibilidad con el modo
 * síncrono sobre `ContentStore` para los consumidores que aún no inyectan
 * gateway.
 */
import type { AppSession } from "@melodify/app-session";
import type { CommentSheetState } from "@melodify/app-shell";
import {
  MAX_COMMENT_LENGTH,
  type CommentView,
  type ContentResult,
  type ContentStore,
} from "@melodify/content-store";
import type { CommentModel } from "@melodify/design-system";

import type { ContentGateway } from "../data/content-gateway";
import type { DraftStore } from "../data/draft-store";
import type { AppComment, ResourceSnapshot } from "../data/types";
import {
  MAX_COMMENT_CHARS,
  validateCommentText,
} from "../data/validators";
import { toCommentModel } from "./toCommentModel";

/**
 * Desde cuántos caracteres se pinta el contador del comentario en el respaldo
 * local (250 sobre 300) y en el contrato remoto (900 sobre 1000).
 */
export const COMMENT_COUNTER_FROM = 250;
export const GATEWAY_COMMENT_COUNTER_FROM = MAX_COMMENT_CHARS - 100;

/** Lo que el controlador necesita de C4 en modo síncrono. */
export type CommentsContentPort = Pick<
  ContentStore,
  "listComments" | "addComment"
>;

/** Lo que el controlador necesita de U5 en modo remoto. */
export type CommentsGatewayPort = Pick<
  ContentGateway,
  | "subscribeComments"
  | "loadComments"
  | "loadMoreComments"
  | "createComment"
>;

/** Lo que el controlador necesita de C3: quién escribe. */
export type CommentsSessionPort = Pick<AppSession, "subscribeSession">;

export type CommentsControllerDeps =
  | {
      content: CommentsContentPort;
      session: CommentsSessionPort;
      gateway?: undefined;
      drafts?: undefined;
    }
  | {
      gateway: CommentsGatewayPort;
      session: CommentsSessionPort;
      drafts?: DraftStore;
      content?: undefined;
      onSubmitted?: () => void;
    };

export interface CommentsController {
  /** El estado vigente; cambia de identidad solo cuando cambia algo. */
  readonly state: CommentSheetState;
  /** Emite el estado vigente al establecerse y en cada cambio. Devuelve la baja. */
  subscribe(listener: (state: CommentSheetState) => void): () => void;
  open(opinionId: string): void;
  close(): void;
  retry(): void;
  loadMore?(): void;
  submit(text: string): boolean;
}

function closedState(maxLength: number, counterFrom: number): CommentSheetState {
  return {
    opinionId: null,
    comments: [],
    status: "empty",
    failed: false,
    maxLength,
    counterFrom,
  };
}

function appCommentToModel(comment: AppComment): CommentModel {
  return {
    commentId: comment.commentId,
    authorName: comment.author.displayName,
    authorHandle: comment.author.handle,
    text: comment.text,
    createdAt: comment.createdAt,
  };
}

function mapGatewaySnapshot(
  snap: ResourceSnapshot<AppComment>,
): Pick<CommentSheetState, "status" | "comments"> {
  if (snap.status === "loading") {
    return { status: "loading", comments: [] };
  }
  if (snap.status === "empty") {
    return { status: "empty", comments: [] };
  }
  if (snap.status === "error") {
    return { status: "error", comments: [] };
  }
  if (snap.status === "offline") {
    if (snap.fromBackup) {
      return snap.items.length === 0
        ? { status: "empty", comments: [] }
        : { status: "ready", comments: snap.items.map(appCommentToModel) };
    }
    return { status: "error", comments: [] };
  }
  return {
    status: snap.items.length === 0 ? "empty" : "ready",
    comments: snap.items.map(appCommentToModel),
  };
}

export function createCommentsController(
  deps: CommentsControllerDeps,
): CommentsController {
  if (deps.gateway !== undefined) {
    return createGatewayCommentsController(
      deps.gateway,
      deps.session,
      deps.drafts,
      deps.onSubmitted,
    );
  }
  return createSyncCommentsController(deps.content, deps.session);
}

function createGatewayCommentsController(
  gateway: CommentsGatewayPort,
  session: CommentsSessionPort,
  drafts?: DraftStore,
  onSubmitted?: () => void,
): CommentsController {
  const listeners = new Set<(state: CommentSheetState) => void>();
  let state = closedState(MAX_COMMENT_CHARS, GATEWAY_COMMENT_COUNTER_FROM);
  let viewerId: string | null = null;
  let sessionSignedIn = false;
  let detachGateway: (() => void) | null = null;
  let submitting = false;

  function emit(): void {
    for (const listener of [...listeners]) {
      listener(state);
    }
  }

  function update(patch: Partial<CommentSheetState>): void {
    state = { ...state, ...patch };
    emit();
  }

  function detach(): void {
    if (detachGateway !== null) {
      detachGateway();
      detachGateway = null;
    }
  }

  session.subscribeSession((view) => {
    sessionSignedIn = view.status === "signedIn";
    viewerId = view.userId ?? view.authorId;
  });

  return {
    get state() {
      return state;
    },

    subscribe(listener) {
      listeners.add(listener);
      listener(state);

      return () => {
        listeners.delete(listener);
      };
    },

    open(opinionId) {
      detach();
      submitting = false;
      state = {
        ...closedState(MAX_COMMENT_CHARS, GATEWAY_COMMENT_COUNTER_FROM),
        opinionId,
        status: "loading",
      };
      emit();

      detachGateway = gateway.subscribeComments(opinionId, (snap) => {
        if (state.opinionId !== opinionId) {
          return;
        }
        const mapped = mapGatewaySnapshot(snap);
        update({
          ...mapped,
          failed: snap.status === "error" ? false : state.failed,
        });
      });

      void gateway.loadComments(opinionId);
    },

    close() {
      detach();
      submitting = false;
      state = closedState(MAX_COMMENT_CHARS, GATEWAY_COMMENT_COUNTER_FROM);
      emit();
    },

    retry() {
      const opinionId = state.opinionId;
      if (opinionId === null) {
        return;
      }
      update({ status: "loading", failed: false });
      void gateway.loadComments(opinionId);
    },

    loadMore() {
      const opinionId = state.opinionId;
      if (opinionId === null) {
        return;
      }
      void gateway.loadMoreComments(opinionId);
    },

    submit(text) {
      const trimmed = text.trim();
      const opinionId = state.opinionId;

      if (opinionId === null || trimmed === "" || submitting) {
        return false;
      }

      if (!sessionSignedIn || viewerId === null) {
        update({ failed: true });
        return false;
      }

      if (validateCommentText(trimmed) !== null) {
        update({ failed: true });
        return false;
      }

      const idempotencyKey =
        drafts?.idempotencyKeyFor(viewerId, opinionId, trimmed) ?? undefined;

      if (drafts !== undefined && idempotencyKey !== undefined) {
        drafts.saveComment({
          userId: viewerId,
          opinionId,
          text: trimmed,
          idempotencyKey,
        });
      }

      submitting = true;
      void gateway
        .createComment(opinionId, { text: trimmed, idempotencyKey })
        .then(
          (result) => {
            submitting = false;
            if (state.opinionId !== opinionId) {
              return;
            }
            if (result.ok) {
              update({ failed: false, status: "ready" });
              onSubmitted?.();
            } else {
              update({ failed: true });
            }
          },
          () => {
            submitting = false;
            if (state.opinionId === opinionId) {
              update({ failed: true });
            }
          },
        );

      return false;
    },
  };
}

function createSyncCommentsController(
  content: CommentsContentPort,
  session: CommentsSessionPort,
): CommentsController {
  const listeners = new Set<(state: CommentSheetState) => void>();
  let state = closedState(MAX_COMMENT_LENGTH, COMMENT_COUNTER_FROM);
  let authorId: string | null = null;

  function emit(): void {
    for (const listener of [...listeners]) {
      listener(state);
    }
  }

  function update(patch: Partial<CommentSheetState>): void {
    state = { ...state, ...patch };
    emit();
  }

  function read(opinionId: string): void {
    const result = content.listComments({ opinionId });

    if (!result.ok) {
      update({ comments: [], status: "error", failed: false });
      return;
    }

    const comments = result.value.map(toCommentModel);

    update({
      comments,
      status: comments.length === 0 ? "empty" : "ready",
      failed: false,
    });
  }

  function addComment(
    opinionId: string,
    text: string,
  ): ContentResult<CommentView, 201> {
    return content.addComment({ opinionId, authorId: authorId ?? "", text });
  }

  session.subscribeSession((view) => {
    authorId = view.authorId;
  });

  return {
    get state() {
      return state;
    },

    subscribe(listener) {
      listeners.add(listener);
      listener(state);

      return () => {
        listeners.delete(listener);
      };
    },

    open(opinionId) {
      state = {
        ...closedState(MAX_COMMENT_LENGTH, COMMENT_COUNTER_FROM),
        opinionId,
        status: "loading",
      };
      emit();
      read(opinionId);
    },

    close() {
      state = closedState(MAX_COMMENT_LENGTH, COMMENT_COUNTER_FROM);
      emit();
    },

    retry() {
      const opinionId = state.opinionId;
      if (opinionId === null) {
        return;
      }

      update({ status: "loading" });
      read(opinionId);
    },

    submit(text) {
      const trimmed = text.trim();
      const opinionId = state.opinionId;

      if (opinionId === null || trimmed === "" || authorId === null) {
        if (opinionId !== null && trimmed !== "" && authorId === null) {
          update({ failed: true });
        }
        return false;
      }

      const result = addComment(opinionId, trimmed);

      if (!result.ok) {
        update({ failed: true });
        return false;
      }

      update({
        comments: [...state.comments, toCommentModel(result.value)],
        status: "ready",
        failed: false,
      });

      return true;
    },
  };
}
