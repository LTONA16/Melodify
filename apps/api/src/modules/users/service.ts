import { randomUUID } from "node:crypto";

import { Prisma, type PrismaClient, type User } from "@prisma/client";

import type {
  AuthorDetailView,
  AuthorView,
  CursorPage,
  FollowingList,
  ToggleFollowResult,
  UserView,
} from "@melodify/contracts";

import { decodeCursor, encodeCursor } from "../../lib/cursor";
import { ApiError } from "../../lib/errors";
import { normalizeHandle } from "../../lib/handle";
import { assertValidBio } from "../../lib/text";

/**
 * Perfiles, edición de cuenta, borrado transaccional y seguimientos, sin Fastify ni HTTP.
 *
 * Qué decide este módulo:
 * - **La identidad pública es el `handle`**, no el id interno: las rutas hablan
 *   de `/users/demo` porque es lo que una persona reconoce.
 * - **`followedByMe` se calcula contra quien mira**, nunca se guarda. Dos
 *   personas leyendo el mismo perfil ven valores distintos, y eso es lo
 *   correcto.
 * - **Seguir y dejar de seguir son idempotentes**: `PUT` deja el estado en
 *   «siguiendo» y `DELETE` en «no siguiendo». Un reintento de la app por mala
 *   cobertura no puede alternar el estado dos veces, que es lo que haría un
 *   `POST /toggle`.
 * - **Cuentas eliminadas (`deletedAt !== null`)**: quedan ocultas (`404`) en
 *   perfiles y listas de seguimiento y sus relaciones `Follow` se eliminan en
 *   la misma transacción que anonimiza la cuenta.
 *
 * Las reglas de integridad que la base ya impone (`follows_no_self`) se
 * comprueban antes para poder responder un mensaje llano en vez de un error de
 * restricción.
 */
export interface UsersServiceOptions {
  prisma: PrismaClient;
}

export interface ListFollowersQuery {
  cursor?: string;
  limit: number;
}

export interface UpdateProfileInput {
  displayName?: string;
  bio?: string | null;
  avatarUrl?: string | null;
}

export interface UsersService {
  getProfile(handle: string, viewerId: string): Promise<AuthorDetailView>;
  listFollowers(
    handle: string,
    viewerId: string,
    query: ListFollowersQuery,
  ): Promise<CursorPage<AuthorView>>;
  listFollowing(handle: string, viewerId: string): Promise<FollowingList>;
  follow(handle: string, viewerId: string): Promise<ToggleFollowResult>;
  unfollow(handle: string, viewerId: string): Promise<ToggleFollowResult>;
  updateProfile(viewerId: string, input: UpdateProfileInput): Promise<UserView>;
  deleteAccount(viewerId: string): Promise<void>;
}

const TX_OPTIONS = { maxWait: 2_000, timeout: 5_000 } as const;
const MAX_PAGE_LIMIT = 50;
const MAX_DISPLAY_NAME_LENGTH = 40;
const MAX_AVATAR_URL_LENGTH = 512;

const AUTHOR_NOT_FOUND_MESSAGE = "Ese perfil no existe.";
const CANNOT_FOLLOW_SELF_MESSAGE = "No puedes seguirte a ti mismo.";
const SESSION_EXPIRED_MESSAGE = "Tu sesión caducó o no es válida. Vuelve a iniciar sesión.";

function toUserView(user: User): UserView {
  return {
    id: user.id,
    userId: user.id,
    handle: user.handle,
    displayName: user.displayName,
    bio: user.bio,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt.toISOString(),
  };
}

function toAuthorView(user: User, followedByMe: boolean): AuthorView {
  return {
    authorId: user.id,
    displayName: user.displayName,
    handle: user.handle,
    followedByMe,
  };
}

function validationError(field: string, message: string): ApiError {
  return new ApiError(422, "validation_failed", message, undefined, field);
}

function assertValidAvatarUrl(avatarUrl: string): void {
  if (avatarUrl.length === 0 || avatarUrl.length > MAX_AVATAR_URL_LENGTH) {
    throw validationError(
      "avatarUrl",
      `La URL del avatar debe tener como máximo ${MAX_AVATAR_URL_LENGTH} caracteres.`,
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(avatarUrl);
  } catch {
    throw validationError("avatarUrl", "La URL del avatar no es válida.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw validationError(
      "avatarUrl",
      "La URL del avatar debe comenzar por http:// o https://.",
    );
  }
}

export function createUsersService(options: UsersServiceOptions): UsersService {
  const { prisma } = options;

  /**
   * El autor activo de la ruta, o `404`. Se normaliza el `handle` igual que al
   * registrarse: `/users/Demo` y `/users/demo` son el mismo perfil.
   */
  async function requireAuthor(handle: string): Promise<User> {
    const user = await prisma.user.findUnique({ where: { handle: normalizeHandle(handle) } });

    if (user === null || user.deletedAt !== null) {
      throw new ApiError(404, "not_found", AUTHOR_NOT_FOUND_MESSAGE);
    }

    return user;
  }

  /** Lo que devuelve seguir o dejar de seguir: el estado ya aplicado. */
  async function followState(authorId: string, viewerId: string): Promise<ToggleFollowResult> {
    const [existing, followerCount, viewerFollowingCount] = await Promise.all([
      prisma.follow.findUnique({
        where: { followerId_followeeId: { followerId: viewerId, followeeId: authorId } },
        select: { followerId: true },
      }),
      prisma.follow.count({ where: { followeeId: authorId, follower: { deletedAt: null } } }),
      prisma.follow.count({ where: { followerId: viewerId, followee: { deletedAt: null } } }),
    ]);

    return {
      authorId,
      followedByMe: existing !== null,
      followerCount,
      viewerFollowingCount,
    };
  }

  async function getProfile(handle: string, viewerId: string): Promise<AuthorDetailView> {
    const author = await requireAuthor(handle);

    const [opinionCount, followingCount, existing] = await Promise.all([
      prisma.opinion.count({ where: { authorId: author.id } }),
      prisma.follow.count({ where: { followerId: author.id, followee: { deletedAt: null } } }),
      prisma.follow.findUnique({
        where: { followerId_followeeId: { followerId: viewerId, followeeId: author.id } },
        select: { followerId: true },
      }),
    ]);

    return {
      ...toAuthorView(author, existing !== null),
      opinionCount,
      followingCount,
    };
  }

  async function listFollowers(
    handle: string,
    viewerId: string,
    query: ListFollowersQuery,
  ): Promise<CursorPage<AuthorView>> {
    const cursor = query.cursor !== undefined ? decodeCursor(query.cursor) : null;

    if (!Number.isInteger(query.limit) || query.limit < 1 || query.limit > MAX_PAGE_LIMIT) {
      throw validationError(
        "limit",
        `El límite de página debe estar entre 1 y ${MAX_PAGE_LIMIT}.`,
      );
    }

    const author = await requireAuthor(handle);

    const baseWhere: Prisma.FollowWhereInput = {
      followeeId: author.id,
      follower: { deletedAt: null },
    };

    const cursorWhere: Prisma.FollowWhereInput | undefined =
      cursor === null
        ? undefined
        : {
            OR: [
              { createdAt: { lt: cursor.createdAt } },
              { createdAt: cursor.createdAt, followerId: { lt: cursor.id } },
            ],
          };

    const where: Prisma.FollowWhereInput =
      cursorWhere === undefined ? baseWhere : { AND: [baseWhere, cursorWhere] };

    const follows = await prisma.follow.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { followerId: "desc" }],
      take: query.limit + 1,
      include: { follower: true },
    });

    const hasMore = follows.length > query.limit;
    const pageRows = hasMore ? follows.slice(0, query.limit) : follows;
    const followerIds = pageRows.map((row) => row.followerId);

    const viewerFollows =
      followerIds.length === 0
        ? []
        : await prisma.follow.findMany({
            where: { followerId: viewerId, followeeId: { in: followerIds } },
            select: { followeeId: true },
          });
    const followedByViewer = new Set(viewerFollows.map((follow) => follow.followeeId));

    const lastRow = pageRows[pageRows.length - 1];
    const nextCursor =
      hasMore && lastRow !== undefined
        ? encodeCursor({ createdAt: lastRow.createdAt, id: lastRow.followerId })
        : null;

    return {
      items: pageRows.map((row) =>
        toAuthorView(row.follower, followedByViewer.has(row.followerId)),
      ),
      nextCursor,
    };
  }

  async function listFollowing(handle: string, viewerId: string): Promise<FollowingList> {
    const author = await requireAuthor(handle);

    const follows = await prisma.follow.findMany({
      where: { followerId: author.id, followee: { deletedAt: null } },
      // Desempata por id para que dos seguimientos del mismo instante no
      // cambien de orden entre lecturas.
      orderBy: [{ createdAt: "desc" }, { followeeId: "desc" }],
      include: { followee: true },
    });

    // Una sola consulta para saber a cuáles de esos autores sigue quien mira:
    // preguntarlo uno a uno sería el N+1 clásico.
    const followeeIds = follows.map((follow) => follow.followeeId);
    const viewerFollows =
      followeeIds.length === 0
        ? []
        : await prisma.follow.findMany({
            where: { followerId: viewerId, followeeId: { in: followeeIds } },
            select: { followeeId: true },
          });
    const followedByViewer = new Set(viewerFollows.map((follow) => follow.followeeId));

    return {
      authorId: author.id,
      followingCount: follows.length,
      following: follows.map((follow) =>
        toAuthorView(follow.followee, followedByViewer.has(follow.followeeId)),
      ),
    };
  }

  async function follow(handle: string, viewerId: string): Promise<ToggleFollowResult> {
    const author = await requireAuthor(handle);

    if (author.id === viewerId) {
      throw new ApiError(409, "cannot_follow_self", CANNOT_FOLLOW_SELF_MESSAGE);
    }

    // `upsert` y no `create`: reintentar una petición que ya llegó no es un
    // error, es la misma intención.
    await prisma.follow.upsert({
      where: { followerId_followeeId: { followerId: viewerId, followeeId: author.id } },
      create: { followerId: viewerId, followeeId: author.id },
      update: {},
    });

    return followState(author.id, viewerId);
  }

  async function unfollow(handle: string, viewerId: string): Promise<ToggleFollowResult> {
    const author = await requireAuthor(handle);

    if (author.id === viewerId) {
      throw new ApiError(409, "cannot_follow_self", CANNOT_FOLLOW_SELF_MESSAGE);
    }

    // `deleteMany` no falla si la fila no estaba: dejar de seguir algo que no
    // seguías deja el estado donde se quería.
    await prisma.follow.deleteMany({
      where: { followerId: viewerId, followeeId: author.id },
    });

    return followState(author.id, viewerId);
  }

  async function updateProfile(viewerId: string, input: UpdateProfileInput): Promise<UserView> {
    if (
      input.displayName === undefined &&
      input.bio === undefined &&
      input.avatarUrl === undefined
    ) {
      throw validationError(
        "cuerpo",
        "Debes enviar al menos un campo para actualizar el perfil.",
      );
    }

    const data: Prisma.UserUpdateInput = {};

    if (input.displayName !== undefined) {
      if (
        input.displayName.trim().length === 0 ||
        input.displayName.length > MAX_DISPLAY_NAME_LENGTH
      ) {
        throw validationError(
          "displayName",
          `El nombre visible debe tener entre 1 y ${MAX_DISPLAY_NAME_LENGTH} caracteres.`,
        );
      }
      data.displayName = input.displayName.trim();
    }

    if (input.bio !== undefined) {
      if (input.bio !== null) {
        assertValidBio(input.bio);
      }
      data.bio = input.bio;
    }

    if (input.avatarUrl !== undefined) {
      if (input.avatarUrl !== null) {
        assertValidAvatarUrl(input.avatarUrl);
      }
      data.avatarUrl = input.avatarUrl;
    }

    const existing = await prisma.user.findUnique({
      where: { id: viewerId },
      select: { id: true, deletedAt: true },
    });

    if (existing === null || existing.deletedAt !== null) {
      throw new ApiError(401, "token_expired", SESSION_EXPIRED_MESSAGE);
    }

    const updated = await prisma.user.update({
      where: { id: viewerId },
      data,
    });

    return toUserView(updated);
  }

  async function deleteAccount(viewerId: string): Promise<void> {
    const now = new Date();
    const anonymizedHandle = `del_${randomUUID().replace(/-/g, "").slice(0, 24)}`;

    await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SET LOCAL statement_timeout = 5000`;

      await tx.refreshToken.deleteMany({ where: { userId: viewerId } });
      await tx.consentRecord.deleteMany({ where: { userId: viewerId } });
      await tx.follow.deleteMany({
        where: { OR: [{ followerId: viewerId }, { followeeId: viewerId }] },
      });

      // `updateMany` con `deletedAt: null` evita `P2025` bajo doble DELETE concurrente.
      const result = await tx.user.updateMany({
        where: { id: viewerId, deletedAt: null },
        data: {
          handle: anonymizedHandle,
          displayName: "Cuenta eliminada",
          bio: null,
          avatarUrl: null,
          passwordHash: `deleted:${randomUUID()}`,
          deletedAt: now,
        },
      });

      if (result.count !== 1) {
        throw new ApiError(401, "token_expired", SESSION_EXPIRED_MESSAGE);
      }
    }, TX_OPTIONS);
  }

  return {
    getProfile,
    listFollowers,
    listFollowing,
    follow,
    unfollow,
    updateProfile,
    deleteAccount,
  };
}
