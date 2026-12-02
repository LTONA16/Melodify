import { Prisma, type PrismaClient } from "@prisma/client";

import type { ActivityKind, ActivityView, CursorPage } from "@melodify/contracts";

import { decodeActivityCursor, encodeCursor, type CursorPosition } from "../../lib/cursor";
import { ApiError } from "../../lib/errors";
import { normalizeHandle } from "../../lib/handle";

/**
 * Proyección derivada de actividad pública (`GET /users/:handle/activity`).
 *
 * Combina en lectura cinco fuentes vigentes (`opinion_created`, `opinion_edited`,
 * `liked`, `commented`, `followed`) mediante keyset exacto por prefijo
 * lexicográfico (`oe:` > `oc:` > `lk:` > `fl:` > `cm:`), sin tabla propia ni
 * acciones retiradas (BR6.1, BR6.2).
 */
export interface ActivityServiceOptions {
  prisma: PrismaClient;
}

export interface ListActivityQuery {
  cursor?: string;
  limit: number;
}

export interface ActivityService {
  listActivity(
    handle: string,
    viewerId: string,
    query: ListActivityQuery,
  ): Promise<CursorPage<ActivityView>>;
}

interface ActivityCandidate {
  kind: ActivityKind;
  createdAt: Date;
  tieKey: string;
  subject: Record<string, unknown>;
}

const MAX_PAGE_LIMIT = 50;
const AUTHOR_NOT_FOUND_MESSAGE = "Ese perfil no existe.";

function extractOpinionIdFromLikeKey(tieKey: string): string {
  const rest = tieKey.slice(3);
  const sep = rest.lastIndexOf(":");
  return sep >= 0 ? rest.slice(0, sep) : rest;
}

function extractFolloweeIdFromFollowKey(tieKey: string): string {
  const rest = tieKey.slice(3);
  const sep = rest.lastIndexOf(":");
  return sep >= 0 ? rest.slice(sep + 1) : rest;
}

function buildSourceCursorFilter(
  cursor: CursorPosition | null,
  sourcePrefix: "oe:" | "oc:" | "lk:" | "fl:" | "cm:",
  dateField: "createdAt" | "updatedAt",
  idField: "id" | "opinionId" | "followeeId",
  extractCursorId: (tieKey: string) => string,
): Record<string, unknown> | undefined {
  if (cursor === null) {
    return undefined;
  }

  const cursorPrefix = cursor.id.slice(0, 3);
  if (sourcePrefix < cursorPrefix) {
    return { [dateField]: { lte: cursor.createdAt } };
  }
  if (sourcePrefix > cursorPrefix) {
    return { [dateField]: { lt: cursor.createdAt } };
  }

  const cursorId = extractCursorId(cursor.id);
  return {
    OR: [
      { [dateField]: { lt: cursor.createdAt } },
      { [dateField]: cursor.createdAt, [idField]: { lt: cursorId } },
    ],
  };
}

export function createActivityService(options: ActivityServiceOptions): ActivityService {
  const { prisma } = options;

  async function listActivity(
    handle: string,
    _viewerId: string,
    query: ListActivityQuery,
  ): Promise<CursorPage<ActivityView>> {
    const cursor = query.cursor !== undefined ? decodeActivityCursor(query.cursor) : null;

    if (!Number.isInteger(query.limit) || query.limit < 1 || query.limit > MAX_PAGE_LIMIT) {
      throw new ApiError(
        422,
        "validation_failed",
        `El límite de página debe estar entre 1 y ${MAX_PAGE_LIMIT}.`,
        undefined,
        "limit",
      );
    }

    const target = await prisma.user.findUnique({
      where: { handle: normalizeHandle(handle) },
      select: { id: true, deletedAt: true },
    });

    if (target === null || target.deletedAt !== null) {
      throw new ApiError(404, "not_found", AUTHOR_NOT_FOUND_MESSAGE);
    }

    const take = query.limit + 1;

    const createdFilter = buildSourceCursorFilter(
      cursor,
      "oc:",
      "createdAt",
      "id",
      (key) => key.slice(3),
    ) as Prisma.OpinionWhereInput | undefined;

    const editedFilter = buildSourceCursorFilter(
      cursor,
      "oe:",
      "updatedAt",
      "id",
      (key) => key.slice(3),
    ) as Prisma.OpinionWhereInput | undefined;

    const likedFilter = buildSourceCursorFilter(
      cursor,
      "lk:",
      "createdAt",
      "opinionId",
      extractOpinionIdFromLikeKey,
    ) as Prisma.LikeWhereInput | undefined;

    const commentedFilter = buildSourceCursorFilter(
      cursor,
      "cm:",
      "createdAt",
      "id",
      (key) => key.slice(3),
    ) as Prisma.CommentWhereInput | undefined;

    const followedFilter = buildSourceCursorFilter(
      cursor,
      "fl:",
      "createdAt",
      "followeeId",
      extractFolloweeIdFromFollowKey,
    ) as Prisma.FollowWhereInput | undefined;

    const [createdOpinions, editedOpinions, likes, comments, follows] = await Promise.all([
      prisma.opinion.findMany({
        where:
          createdFilter === undefined
            ? { authorId: target.id }
            : { AND: [{ authorId: target.id }, createdFilter] },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take,
        select: {
          id: true,
          rating: true,
          createdAt: true,
          work: { select: { type: true, externalId: true, title: true, artist: true } },
        },
      }),
      prisma.opinion.findMany({
        where:
          editedFilter === undefined
            ? { authorId: target.id, updatedAt: { gt: prisma.opinion.fields.createdAt } }
            : {
                AND: [
                  { authorId: target.id, updatedAt: { gt: prisma.opinion.fields.createdAt } },
                  editedFilter,
                ],
              },
        orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        take,
        select: {
          id: true,
          rating: true,
          updatedAt: true,
          work: { select: { type: true, externalId: true, title: true, artist: true } },
        },
      }),
      prisma.like.findMany({
        where:
          likedFilter === undefined
            ? { userId: target.id }
            : { AND: [{ userId: target.id }, likedFilter] },
        orderBy: [{ createdAt: "desc" }, { opinionId: "desc" }],
        take,
        select: {
          opinionId: true,
          userId: true,
          createdAt: true,
          opinion: {
            select: {
              work: { select: { type: true, externalId: true, title: true, artist: true } },
            },
          },
        },
      }),
      prisma.comment.findMany({
        where:
          commentedFilter === undefined
            ? { authorId: target.id }
            : { AND: [{ authorId: target.id }, commentedFilter] },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take,
        select: {
          id: true,
          opinionId: true,
          text: true,
          createdAt: true,
        },
      }),
      prisma.follow.findMany({
        where:
          followedFilter === undefined
            ? { followerId: target.id, followee: { deletedAt: null } }
            : { AND: [{ followerId: target.id, followee: { deletedAt: null } }, followedFilter] },
        orderBy: [{ createdAt: "desc" }, { followeeId: "desc" }],
        take,
        select: {
          followerId: true,
          followeeId: true,
          createdAt: true,
          followee: { select: { id: true, handle: true, displayName: true } },
        },
      }),
    ]);

    const candidates: ActivityCandidate[] = [
      ...createdOpinions.map((row) => ({
        kind: "opinion_created" as const,
        createdAt: row.createdAt,
        tieKey: `oc:${row.id}`,
        subject: {
          opinionId: row.id,
          work: {
            type: row.work.type,
            externalId: row.work.externalId,
            title: row.work.title,
            artist: row.work.artist,
          },
          rating: row.rating / 10,
        },
      })),
      ...editedOpinions.map((row) => ({
        kind: "opinion_edited" as const,
        createdAt: row.updatedAt,
        tieKey: `oe:${row.id}`,
        subject: {
          opinionId: row.id,
          work: {
            type: row.work.type,
            externalId: row.work.externalId,
            title: row.work.title,
            artist: row.work.artist,
          },
          rating: row.rating / 10,
        },
      })),
      ...likes.map((row) => ({
        kind: "liked" as const,
        createdAt: row.createdAt,
        tieKey: `lk:${row.opinionId}:${row.userId}`,
        subject: {
          opinionId: row.opinionId,
          work: {
            type: row.opinion.work.type,
            externalId: row.opinion.work.externalId,
            title: row.opinion.work.title,
            artist: row.opinion.work.artist,
          },
        },
      })),
      ...comments.map((row) => ({
        kind: "commented" as const,
        createdAt: row.createdAt,
        tieKey: `cm:${row.id}`,
        subject: {
          commentId: row.id,
          opinionId: row.opinionId,
          text: row.text,
        },
      })),
      ...follows.map((row) => ({
        kind: "followed" as const,
        createdAt: row.createdAt,
        tieKey: `fl:${row.followerId}:${row.followeeId}`,
        subject: {
          authorId: row.followee.id,
          handle: row.followee.handle,
          displayName: row.followee.displayName,
        },
      })),
    ];

    candidates.sort((a, b) => {
      const timeDiff = b.createdAt.getTime() - a.createdAt.getTime();
      if (timeDiff !== 0) {
        return timeDiff;
      }
      if (a.tieKey === b.tieKey) {
        return 0;
      }
      return b.tieKey > a.tieKey ? 1 : -1;
    });

    const hasMore = candidates.length > query.limit;
    const pageItems = hasMore ? candidates.slice(0, query.limit) : candidates;
    const lastItem = pageItems[pageItems.length - 1];
    const nextCursor =
      hasMore && lastItem !== undefined
        ? encodeCursor({ createdAt: lastItem.createdAt, id: lastItem.tieKey })
        : null;

    return {
      items: pageItems.map((item) => ({
        kind: item.kind,
        createdAt: item.createdAt.toISOString(),
        subject: item.subject,
      })),
      nextCursor,
    };
  }

  return { listActivity };
}
