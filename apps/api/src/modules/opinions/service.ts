import { randomUUID } from "node:crypto";

import { Prisma, type PrismaClient } from "@prisma/client";

import type {
  AuthorView,
  CursorPage,
  OpinionInput,
  OpinionView,
  WorkType,
} from "@melodify/contracts";

import { decodeCursor, encodeCursor } from "../../lib/cursor";
import { ApiError } from "../../lib/errors";
import { assertValidOpinionText } from "../../lib/text";

/**
 * Reglas y lecturas de opiniones, obras y feed global, sin Fastify ni HTTP.
 *
 * Qué garantiza este módulo:
 * - **Obra opaca e inmutable en caché** (BR3.1, BR3.3): `externalId` se
 *   conserva tal cual llega y `works` se inserta con `ON CONFLICT DO NOTHING`
 *   (`skipDuplicates: true`), de modo que la primera opinión fija el título y
 *   el artista y una segunda opinión concurrente no los reescribe.
 * - **Unicidad garantizada por PostgreSQL** (BR3.4): `@@unique([authorId, workId])`
 *   impide duplicados incluso bajo peticiones simultáneas.
 * - **Lectura constante sin N+1** (NFR6.3, NFR6.4): una consulta paginada con
 *   `take: limit + 1` proyecta autor y obra en lote y deja los contadores de U4
 *   en cero hasta que U4 entre en servicio.
 */
export interface OpinionsServiceOptions {
  prisma: PrismaClient;
}

export interface ListOpinionsQuery {
  cursor?: string;
  limit: number;
}

export interface EditOpinionInput {
  rating: number;
  text: string;
}

export interface OpinionsService {
  publish(authorId: string, input: OpinionInput): Promise<OpinionView>;
  edit(opinionId: string, viewerId: string, input: EditOpinionInput): Promise<OpinionView>;
  getOpinionView(opinionId: string, viewerId: string): Promise<OpinionView>;
  listByWork(
    type: WorkType,
    externalId: string,
    viewerId: string,
    query: ListOpinionsQuery,
  ): Promise<CursorPage<OpinionView>>;
  listFeed(viewerId: string, query: ListOpinionsQuery): Promise<CursorPage<OpinionView>>;
}

export interface OpinionRowWithRelations {
  id: string;
  authorId: string;
  rating: number;
  text: string;
  createdAt: Date;
  updatedAt: Date;
  author: {
    id: string;
    handle: string;
    displayName: string;
    deletedAt: Date | null;
  };
  work: {
    type: string;
    externalId: string;
    title: string;
    artist: string;
  };
}

const TX_OPTIONS = { maxWait: 2_000, timeout: 5_000 } as const;
const VALID_WORK_TYPES: ReadonlySet<string> = new Set(["cancion", "album", "artista"]);

const MAX_WORK_ID_LENGTH = 128;
const MAX_EXTERNAL_ID_LENGTH = 100;
const MAX_WORK_TITLE_LENGTH = 300;
const MAX_WORK_ARTIST_LENGTH = 200;
const MAX_PAGE_LIMIT = 50;

const SESSION_EXPIRED_MESSAGE = "Tu sesión caducó. Vuelve a iniciar sesión.";
const OPINION_NOT_FOUND_MESSAGE = "No encontramos esa opinión.";
const OPINION_EXISTS_MESSAGE = "Ya publicaste una opinión sobre esta obra.";
const NOT_OPINION_OWNER_MESSAGE = "Solo puedes editar tus propias opiniones.";

const OPINION_VIEW_SELECT = {
  id: true,
  authorId: true,
  rating: true,
  text: true,
  createdAt: true,
  updatedAt: true,
  author: {
    select: {
      id: true,
      handle: true,
      displayName: true,
      deletedAt: true,
    },
  },
  work: {
    select: {
      type: true,
      externalId: true,
      title: true,
      artist: true,
    },
  },
} as const;

function isOpinionDuplicate(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

function validationError(field: string, message: string): ApiError {
  return new ApiError(422, "validation_failed", message, undefined, field);
}

function assertValidWorkType(type: string, field: string): WorkType {
  if (!VALID_WORK_TYPES.has(type)) {
    throw validationError(field, "El tipo de obra debe ser canción, álbum o artista.");
  }
  return type as WorkType;
}

function assertValidExternalId(externalId: string, field: string): void {
  if (
    externalId.trim().length === 0 ||
    externalId.length < 1 ||
    externalId.length > MAX_EXTERNAL_ID_LENGTH
  ) {
    throw validationError(
      field,
      `El identificador externo de la obra debe tener entre 1 y ${MAX_EXTERNAL_ID_LENGTH} caracteres.`,
    );
  }
}

function assertValidWorkMetadata(work: OpinionInput["work"]): string {
  const type = assertValidWorkType(work.type, "work.type");
  assertValidExternalId(work.externalId, "work.externalId");

  if (work.title.trim().length === 0 || work.title.length > MAX_WORK_TITLE_LENGTH) {
    throw validationError(
      "work.title",
      `El título de la obra debe tener entre 1 y ${MAX_WORK_TITLE_LENGTH} caracteres.`,
    );
  }

  if (work.artist.trim().length === 0 || work.artist.length > MAX_WORK_ARTIST_LENGTH) {
    throw validationError(
      "work.artist",
      `El nombre del artista debe tener entre 1 y ${MAX_WORK_ARTIST_LENGTH} caracteres.`,
    );
  }

  const workId = `${type}:${work.externalId}`;
  if (workId.length > MAX_WORK_ID_LENGTH) {
    throw validationError(
      "work.externalId",
      "El identificador compuesto de la obra supera el máximo permitido.",
    );
  }

  return workId;
}

function assertValidRating(rating: number): number {
  if (!Number.isFinite(rating) || rating < 0.5 || rating > 5 || !Number.isInteger(rating * 2)) {
    throw validationError(
      "rating",
      "La valoración debe estar entre 0,5 y 5 en pasos de 0,5.",
    );
  }
  return Math.round(rating * 10);
}

function toAuthorView(
  author: OpinionRowWithRelations["author"],
  followedByMe = false,
): AuthorView {
  const isDeleted = author.deletedAt !== null;
  return {
    authorId: author.id,
    displayName: isDeleted ? "Cuenta eliminada" : author.displayName,
    handle: isDeleted ? "cuenta_eliminada" : author.handle,
    followedByMe: isDeleted ? false : followedByMe,
  };
}

export interface OpinionHydrationCounts {
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  followedByMe: boolean;
}

export function toOpinionView(
  row: OpinionRowWithRelations,
  viewerId: string,
  hydration: OpinionHydrationCounts = {
    likeCount: 0,
    commentCount: 0,
    likedByMe: false,
    followedByMe: false,
  },
): OpinionView {
  return {
    opinionId: row.id,
    work: {
      type: row.work.type as WorkType,
      externalId: row.work.externalId,
      title: row.work.title,
      artist: row.work.artist,
    },
    author: toAuthorView(row.author, hydration.followedByMe),
    text: row.text,
    rating: row.rating / 10,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    likeCount: hydration.likeCount,
    commentCount: hydration.commentCount,
    likedByMe: hydration.likedByMe,
    isOwn: row.authorId === viewerId,
  };
}

export function createOpinionsService(options: OpinionsServiceOptions): OpinionsService {
  const { prisma } = options;

  /**
   * Hidrata contadores reales (`likeCount`, `commentCount`, `likedByMe`,
   * `author.followedByMe`) en 4 consultas paralelas por lote, sin N+1 (NFR6.3).
   */
  async function hydrateOpinionRows(
    rows: OpinionRowWithRelations[],
    viewerId: string,
  ): Promise<OpinionView[]> {
    if (rows.length === 0) {
      return [];
    }

    const opinionIds = rows.map((row) => row.id);
    const activeAuthorIds = Array.from(
      new Set(
        rows.filter((row) => row.author.deletedAt === null).map((row) => row.authorId),
      ),
    );

    const [likeGroups, commentGroups, viewerLikes, viewerFollows] = await Promise.all([
      prisma.like.groupBy({
        by: ["opinionId"],
        where: { opinionId: { in: opinionIds } },
        _count: { _all: true },
      }),
      prisma.comment.groupBy({
        by: ["opinionId"],
        where: { opinionId: { in: opinionIds } },
        _count: { _all: true },
      }),
      prisma.like.findMany({
        where: { userId: viewerId, opinionId: { in: opinionIds } },
        select: { opinionId: true },
      }),
      activeAuthorIds.length === 0
        ? Promise.resolve([])
        : prisma.follow.findMany({
            where: { followerId: viewerId, followeeId: { in: activeAuthorIds } },
            select: { followeeId: true },
          }),
    ]);

    const likeCounts = new Map(likeGroups.map((entry) => [entry.opinionId, entry._count._all]));
    const commentCounts = new Map(
      commentGroups.map((entry) => [entry.opinionId, entry._count._all]),
    );
    const likedSet = new Set(viewerLikes.map((entry) => entry.opinionId));
    const followedSet = new Set(viewerFollows.map((entry) => entry.followeeId));

    return rows.map((row) =>
      toOpinionView(row, viewerId, {
        likeCount: likeCounts.get(row.id) ?? 0,
        commentCount: commentCounts.get(row.id) ?? 0,
        likedByMe: likedSet.has(row.id),
        followedByMe: followedSet.has(row.authorId),
      }),
    );
  }

  async function publish(authorId: string, input: OpinionInput): Promise<OpinionView> {
    const author = await prisma.user.findUnique({
      where: { id: authorId },
      select: { id: true, deletedAt: true },
    });

    if (author === null || author.deletedAt !== null) {
      throw new ApiError(401, "token_expired", SESSION_EXPIRED_MESSAGE);
    }

    const workId = assertValidWorkMetadata(input.work);
    const ratingTenths = assertValidRating(input.rating);
    assertValidOpinionText(input.text);

    try {
      const created = await prisma.$transaction(async (tx) => {
        // Solo crea la caché de presentación si aún no existe; nunca la reescribe.
        await tx.work.createMany({
          data: [
            {
              workId,
              type: input.work.type,
              externalId: input.work.externalId,
              title: input.work.title,
              artist: input.work.artist,
            },
          ],
          skipDuplicates: true,
        });

        // Fija el mismo instante en `createdAt` y `updatedAt` para que una opinión
        // recién publicada nunca dispare `opinion_edited` en `/activity` (NFR4.2).
        const now = new Date();
        return tx.opinion.create({
          data: {
            id: randomUUID(),
            authorId,
            workId,
            rating: ratingTenths,
            text: input.text,
            createdAt: now,
            updatedAt: now,
          },
          select: OPINION_VIEW_SELECT,
        });
      }, TX_OPTIONS);

      const [view] = await hydrateOpinionRows([created], authorId);
      return view ?? toOpinionView(created, authorId);
    } catch (error) {
      if (isOpinionDuplicate(error)) {
        throw new ApiError(409, "opinion_already_exists", OPINION_EXISTS_MESSAGE);
      }
      throw error;
    }
  }

  async function edit(
    opinionId: string,
    viewerId: string,
    input: EditOpinionInput,
  ): Promise<OpinionView> {
    const caller = await prisma.user.findUnique({
      where: { id: viewerId },
      select: { deletedAt: true },
    });

    if (caller === null || caller.deletedAt !== null) {
      throw new ApiError(401, "token_expired", SESSION_EXPIRED_MESSAGE);
    }

    const existing = await prisma.opinion.findUnique({
      where: { id: opinionId },
      select: { id: true, authorId: true },
    });

    if (existing === null) {
      throw new ApiError(404, "not_found", OPINION_NOT_FOUND_MESSAGE);
    }

    if (existing.authorId !== viewerId) {
      throw new ApiError(403, "not_opinion_owner", NOT_OPINION_OWNER_MESSAGE);
    }

    const ratingTenths = assertValidRating(input.rating);
    assertValidOpinionText(input.text);

    const updated = await prisma.opinion.update({
      where: { id: opinionId },
      data: {
        rating: ratingTenths,
        text: input.text,
        updatedAt: new Date(),
      },
      select: OPINION_VIEW_SELECT,
    });

    const [view] = await hydrateOpinionRows([updated], viewerId);
    return view ?? toOpinionView(updated, viewerId);
  }

  async function getOpinionView(opinionId: string, viewerId: string): Promise<OpinionView> {
    const row = await prisma.opinion.findUnique({
      where: { id: opinionId },
      select: OPINION_VIEW_SELECT,
    });

    if (row === null) {
      throw new ApiError(404, "not_found", OPINION_NOT_FOUND_MESSAGE);
    }

    const [view] = await hydrateOpinionRows([row], viewerId);
    return view ?? toOpinionView(row, viewerId);
  }

  async function listOpinionsPage(
    baseWhere: Prisma.OpinionWhereInput,
    viewerId: string,
    query: ListOpinionsQuery,
  ): Promise<CursorPage<OpinionView>> {
    // Validar el cursor antes de consultar para nunca devolver vacío ante uno roto (BR5.3).
    const cursor = query.cursor !== undefined ? decodeCursor(query.cursor) : null;

    if (!Number.isInteger(query.limit) || query.limit < 1 || query.limit > MAX_PAGE_LIMIT) {
      throw validationError(
        "limit",
        `El límite de página debe estar entre 1 y ${MAX_PAGE_LIMIT}.`,
      );
    }

    const cursorWhere: Prisma.OpinionWhereInput | undefined =
      cursor === null
        ? undefined
        : {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              { createdAt: cursor.createdAt, id: { lt: cursor.id } },
            ],
          };

    const where: Prisma.OpinionWhereInput =
      cursorWhere === undefined ? baseWhere : { AND: [baseWhere, cursorWhere] };

    const rows = await prisma.opinion.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: query.limit + 1,
      select: OPINION_VIEW_SELECT,
    });

    const hasMore = rows.length > query.limit;
    const pageRows = hasMore ? rows.slice(0, query.limit) : rows;
    const lastRow = pageRows[pageRows.length - 1];
    const nextCursor =
      hasMore && lastRow !== undefined
        ? encodeCursor({ createdAt: lastRow.createdAt, id: lastRow.id })
        : null;

    return {
      items: await hydrateOpinionRows(pageRows, viewerId),
      nextCursor,
    };
  }

  async function listByWork(
    type: WorkType,
    externalId: string,
    viewerId: string,
    query: ListOpinionsQuery,
  ): Promise<CursorPage<OpinionView>> {
    const validType = assertValidWorkType(type, "type");
    assertValidExternalId(externalId, "externalId");

    const workId = `${validType}:${externalId}`;
    if (workId.length > MAX_WORK_ID_LENGTH) {
      throw validationError(
        "externalId",
        "El identificador compuesto de la obra supera el máximo permitido.",
      );
    }

    return listOpinionsPage({ workId }, viewerId, query);
  }

  async function listFeed(
    viewerId: string,
    query: ListOpinionsQuery,
  ): Promise<CursorPage<OpinionView>> {
    return listOpinionsPage({}, viewerId, query);
  }

  return { publish, edit, getOpinionView, listByWork, listFeed };
}
