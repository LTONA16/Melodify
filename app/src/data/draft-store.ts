/**
 * El dueño de los borradores de acción (BR4.8, BR6.5).
 *
 * Por qué vive por encima de la cáscara y no en cada editor: un editor se
 * desmonta al caducar la sesión o al navegar, y lo escrito tiene que sobrevivir
 * a esa vuelta. Guarda el texto, la valoración, la obra y —solo en comentarios—
 * la clave de idempotencia, que se conserva mientras el texto no cambie
 * (BR4.2). Nunca escribe en el almacenamiento seguro ni envía nada a la API
 * hasta que la persona confirma.
 *
 * Cambiar de cuenta descarta todo: no se mezclan borradores entre cuentas.
 */
import type { CommentDraft, OpinionDraft, WorkRef } from "./types";
import { MAX_IDEMPOTENCY_KEY_CHARS } from "./validators";

export interface DraftStoreOptions {
  now?: () => number;
  random?: () => string;
}

export interface DraftStore {
  /** Fija la cuenta activa; si cambia, descarta lo de la anterior (BR6.5). */
  activateUser(userId: string): void;
  readComment(userId: string, opinionId: string): CommentDraft | null;
  saveComment(draft: CommentDraft): void;
  clearComment(userId: string, opinionId: string): void;
  /** La clave estable del comentario; cambia si cambia el texto (BR4.2). */
  idempotencyKeyFor(userId: string, opinionId: string, text: string): string;
  readOpinion(userId: string, work: Pick<WorkRef, "type" | "externalId">): OpinionDraft | null;
  saveOpinion(draft: OpinionDraft): void;
  clearOpinion(userId: string, work: Pick<WorkRef, "type" | "externalId">): void;
  discardForUser(userId: string): void;
  discardAll(): void;
  /** Cuántos borradores quedan; existe para las pruebas y el diagnóstico. */
  readonly size: number;
}

interface KeyEntry {
  text: string;
  key: string;
}

function separator(): string {
  // Un carácter que no puede aparecer en un identificador de la app.
  return "\u0000";
}

function commentKey(userId: string, opinionId: string): string {
  return `${userId}${separator()}${opinionId}`;
}

function workKey(
  userId: string,
  work: Pick<WorkRef, "type" | "externalId">,
): string {
  return `${userId}${separator()}${work.type}${separator()}${work.externalId}`;
}

export function createDraftStore(options: DraftStoreOptions = {}): DraftStore {
  const now = options.now ?? (() => Date.now());
  const random = options.random ?? (() => Math.random().toString(36).slice(2));

  const comments = new Map<string, CommentDraft>();
  const opinions = new Map<string, OpinionDraft>();
  const keys = new Map<string, KeyEntry>();
  let activeUserId: string | null = null;
  let counter = 0;

  function makeKey(): string {
    counter += 1;
    const candidate = `${now().toString(36)}${counter.toString(36)}${random()}`
      .replace(/[^a-z0-9]/gi, "")
      .slice(0, MAX_IDEMPOTENCY_KEY_CHARS);
    return candidate === "" ? `k${counter}` : candidate;
  }

  function discardAllInternal(): void {
    comments.clear();
    opinions.clear();
    keys.clear();
  }

  /**
   * Si la cuenta cambia, se descarta todo antes de seguir: es la única forma de
   * que `isOwn`/`likedByMe` y un borrador no salten de una cuenta a otra.
   *
   * Solo se llama al **escribir** o al activar una cuenta. Una lectura de otra
   * cuenta no toca el almacén: devuelve `null` porque la clave lleva el
   * `userId`, y borrar en una lectura destruiría el borrador de quien está
   * dentro ahora mismo.
   */
  function ensureUser(userId: string): void {
    if (activeUserId !== null && activeUserId !== userId) {
      discardAllInternal();
    }
    activeUserId = userId;
  }

  function discardForUserInternal(userId: string): void {
    for (const key of [...comments.keys()]) {
      if (key.startsWith(`${userId}${separator()}`)) {
        comments.delete(key);
      }
    }
    for (const key of [...opinions.keys()]) {
      if (key.startsWith(`${userId}${separator()}`)) {
        opinions.delete(key);
      }
    }
    for (const key of [...keys.keys()]) {
      if (key.startsWith(`${userId}${separator()}`)) {
        keys.delete(key);
      }
    }
  }

  return {
    activateUser(userId) {
      ensureUser(userId);
    },

    readComment(userId, opinionId) {
      // Sin `ensureUser`: leer la clave de otra cuenta devuelve `null` sin
      // descartar el borrador de la cuenta que está dentro.
      return comments.get(commentKey(userId, opinionId)) ?? null;
    },

    saveComment(draft) {
      ensureUser(draft.userId);
      const key = commentKey(draft.userId, draft.opinionId);
      comments.set(key, { ...draft });
      keys.set(key, { text: draft.text, key: draft.idempotencyKey });
    },

    clearComment(userId, opinionId) {
      const key = commentKey(userId, opinionId);
      comments.delete(key);
      keys.delete(key);
    },

    idempotencyKeyFor(userId, opinionId, text) {
      ensureUser(userId);
      const key = commentKey(userId, opinionId);
      const existing = keys.get(key);
      if (existing !== undefined && existing.text === text) {
        return existing.key;
      }
      const created = makeKey();
      keys.set(key, { text, key: created });
      return created;
    },

    readOpinion(userId, work) {
      // Igual que `readComment`: una lectura no cambia la cuenta activa.
      return opinions.get(workKey(userId, work)) ?? null;
    },

    saveOpinion(draft) {
      ensureUser(draft.userId);
      opinions.set(workKey(draft.userId, draft.work), { ...draft });
    },

    clearOpinion(userId, work) {
      opinions.delete(workKey(userId, work));
    },

    discardForUser(userId) {
      discardForUserInternal(userId);
      if (activeUserId === userId) {
        activeUserId = null;
      }
    },

    discardAll() {
      discardAllInternal();
      activeUserId = null;
    },

    get size() {
      return comments.size + opinions.size;
    },
  };
}
