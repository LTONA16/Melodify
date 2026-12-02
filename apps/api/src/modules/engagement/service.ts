import { randomUUID } from "node:crypto";

import { Prisma, type PrismaClient } from "@prisma/client";

import type {
  AuthorView,
  CommentInput,
  CommentView,
  CursorPage,
  ToggleLikeResult,
} from "@melodify/contracts";

import { decodeCursor, encodeCursor } from "../../lib/cursor";
import { ApiError } from "../../lib/errors";
import { assertValidCommentText } from "../../lib/text";

/**
 * Reacciones («me gusta») y comentarios sobre opiniones, sin Fastify ni HTTP.
 *
 * Qué garantiza este módulo:
 * - **Me gusta idempotentes**: `PUT` usa `upsert` y `DELETE` usa `deleteMany`
 *   sobre la clave compuesta `(opinionId, userId)` (BR3.1, BR3.2).
 * - **Comentarios con idempotencia en concurrencia**: cuando llega
 *   `idempotencyKey`, consulta antes y captura `P2002` ante doble envío
 *   simultáneo para devolver el comentario único ya persistido (BR4.1).
 * - **Paginación keyset sin N+1**: `(createdAt desc, id desc)` con carga por
 *   lote de `followedByMe` (BR4.2).
 */
export interface EngagementServiceOptions {
  prisma: PrismaClient;
}

export interface ListCommentsQuery {
  cursor?: string;
  limit: number;
}

export interface EngagementService {
  like(opinionId: string, viewerId: string): Promise<ToggleLikeResult>;
  unlike(opinionId: string, viewerId: string): Promise<ToggleLikeResult>;
  createComment(
    opinionId: string,
    viewerId: string,
    input: CommentInput,
  ): Promise<CommentView>;
  listComments(
    opinionId: string,
    viewerId: string,
    query: ListCommentsQuery,
  ): Promise<CursorPage<CommentView>>;
}

interface CommentRowWithAuthor {
  id: string;
  opinionId: string;
  authorId: string;
  text: string;
  createdAt: Date;
  author: {
    id: string;
    handle: string;
    displayName: string;
    deletedAt: Date | null;
  };
}

const MAX_PAGE_LIMIT = 50;
const MAX_IDEMPOTENCY_KEY_LENGTH = 128;

const SESSION_EXPIRED_MESSAGE = "Tu sesión caducó o no es válida. Vuelve a iniciar sesión.";
const OPINION_NOT_FOUND_MESSAGE = "No encontramos esa opinión.";

const COMMENT_SELECT = {
  id: true,
  opinionId: true,
  authorId: true,
  text: true,
  createdAt: true,
  author: {
    select: {
      id: true,
      handle: true,
      displayName: true,
      deletedAt: true,
    },
  },
} as const;

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function toAuthorView(
  author: CommentRowWithAuthor["author"],
  followedByMe: boolean,
): AuthorView {
  const isDeleted = author.deletedAt !== null;
  return {
    authorId: author.id,
    displayName: isDeleted ? "Cuenta eliminada" : author.displayName,
    handle: isDeleted ? "cuenta_eliminada" : author.handle,
    followedByMe: isDeleted ? false : followedByMe,
  };
}

function toCommentView(row: CommentRowWithAuthor, followedByMe: boolean): CommentView {
  return {
    commentId: row.id,
    opinionId: row.opinionId,
    author: toAuthorView(row.author, followedByMe),
    text: row.text,
    createdAt: row.createdAt.toISOString(),
  };
}

export function createEngagementService(
  options: EngagementServiceOptions,
): EngagementService {
  const { prisma } = options;

  async function requireOpinion(opinionId: string): Promise<void> {
    const opinion = await prisma.opinion.findUnique({
      where: { id: opinionId },
      select: { id: true },
    });

    if (opinion === null) {
      throw new ApiError(404, "not_found", OPINION_NOT_FOUND_MESSAGE);
    }
  }

  async function resolveFollowedAuthors(
    rows: CommentRowWithAuthor[],
    viewerId: string,
  ): Promise<Set<string>> {
    const activeAuthorIds = Array.from(
      new Set(
        rows.filter((row) => row.author.deletedAt === null).map((row) => row.authorId),
      ),
    );

    if (activeAuthorIds.length === 0) {
      return new Set();
    }

    const follows = await prisma.follow.findMany({
      where: { followerId: viewerId, followeeId: { in: activeAuthorIds } },
      select: { followeeId: true },
    });

    return new Set(follows.map((entry) => entry.followeeId));
  }

  async function like(opinionId: string, viewerId: string): Promise<ToggleLikeResult> {
    await requireOpinion(opinionId);

    await prisma.like.upsert({
      where: { opinionId_userId: { opinionId, userId: viewerId } },
      create: { opinionId, userId: viewerId },
      update: {},
    });

    const likeCount = await prisma.like.count({ where: { opinionId } });

    return {
      opinionId,
      likeCount,
      likedByMe: true,
    };
  }

  async function unlike(opinionId: string, viewerId: string): Promise<ToggleLikeResult> {
    await requireOpinion(opinionId);

    await prisma.like.deleteMany({
      where: { opinionId, userId: viewerId },
    });

    const likeCount = await prisma.like.count({ where: { opinionId } });

    return {
      opinionId,
      likeCount,
      likedByMe: false,
    };
  }

  async function createComment(
    opinionId: string,
    viewerId: string,
    input: CommentInput,
  ): Promise<CommentView> {
    const caller = await prisma.user.findUnique({
      where: { id: viewerId },
      select: { deletedAt: true },
    });

    if (caller === null || caller.deletedAt !== null) {
      throw new ApiError(401, "token_expired", SESSION_EXPIRED_MESSAGE);
    }

    await requireOpinion(opinionId);
    assertValidCommentText(input.text);

    if (input.idempotencyKey !== undefined) {
      if (
        input.idempotencyKey.trim().length === 0 ||
        input.idempotencyKey.length > MAX_IDEMPOTENCY_KEY_LENGTH
      ) {
        throw new ApiError(
          422,
          "validation_failed",
          `La clave de idempotencia debe tener entre 1 y ${MAX_IDEMPOTENCY_KEY_LENGTH} caracteres.`,
          undefined,
          "idempotencyKey",
        );
      }

      const existing = await prisma.comment.findUnique({
        where: {
          authorId_opinionId_idempotencyKey: {
            authorId: viewerId,
            opinionId,
            idempotencyKey: input.idempotencyKey,
          },
        },
        select: COMMENT_SELECT,
      });

      if (existing !== null) {
        const followed = await resolveFollowedAuthors([existing], viewerId);
        return toCommentView(existing, followed.has(existing.authorId));
      }
    }

    let created: CommentRowWithAuthor;
    try {
      created = await prisma.comment.create({
        data: {
          id: randomUUID(),
          opinionId,
          authorId: viewerId,
          text: input.text,
          ...(input.idempotencyKey !== undefined
            ? { idempotencyKey: input.idempotencyKey }
            : {}),
        },
        select: COMMENT_SELECT,
      });
    } catch (error) {
      if (input.idempotencyKey !== undefined && isUniqueConstraintError(error)) {
        const existing = await prisma.comment.findUnique({
          where: {
            authorId_opinionId_idempotencyKey: {
              authorId: viewerId,
              opinionId,
              idempotencyKey: input.idempotencyKey,
            },
          },
          select: COMMENT_SELECT,
        });

        if (existing !== null) {
          const followed = await resolveFollowedAuthors([existing], viewerId);
          return toCommentView(existing, followed.has(existing.authorId));
        }
      }
      throw error;
    }

    const followed = await resolveFollowedAuthors([created], viewerId);
    return toCommentView(created, followed.has(created.authorId));
  }

  async function listComments(
    opinionId: string,
    viewerId: string,
    query: ListCommentsQuery,
  ): Promise<CursorPage<CommentView>> {
    const cursor = query.cursor !== undefined ? decodeCursor(query.cursor) : null;

    if (!Number.isInteger(query.limit) || query.limit < 1 || query.limit > MAX_PAGE_LIMIT) {
      throw new ApiError(
        422,
        "validation_failed",
        `El límite de página debe estar entre 1 y ${MAX_PAGE_LIMIT}.`,
        undefined,
        "limit",
      );
    }

    await requireOpinion(opinionId);

    const baseWhere: Prisma.CommentWhereInput = { opinionId };
    const cursorWhere: Prisma.CommentWhereInput | undefined =
      cursor === null
        ? undefined
        : {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              { createdAt: cursor.createdAt, id: { lt: cursor.id } },
            ],
          };

    const where: Prisma.CommentWhereInput =
      cursorWhere === undefined ? baseWhere : { AND: [baseWhere, cursorWhere] };

    const rows = await prisma.comment.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      select: COMMENT_SELECT,
    });

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const followedSet = await resolveFollowedAuthors(pageRows, viewerId);

    const lastRow = pageRows[pageRows.length - 1];
    const nextCursor =
      hasMore && lastRow !== undefined
        ? encodeCursor({ createdAt: lastRow.createdAt, id: lastRow.id })
        : null;

    return {
      items: pageRows.map((row) => toCommentView(row, followedSet.has(row.authorId))),
      nextCursor,
    };
  }

  return { like, unlike, createComment, listComments };
}
