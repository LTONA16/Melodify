import type { PrismaClient, User } from "@prisma/client";

import type {
  AuthorDetailView,
  AuthorView,
  FollowingList,
  ToggleFollowResult,
} from "@melodify/contracts";

import { ApiError } from "../../lib/errors";
import { normalizeHandle } from "../../lib/handle";

/**
 * Perfiles y seguimientos, sin Fastify ni HTTP.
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
 *
 * Las reglas de integridad que la base ya impone (`follows_no_self`) se
 * comprueban antes para poder responder un mensaje llano en vez de un error de
 * restricción.
 */
export interface UsersServiceOptions {
  prisma: PrismaClient;
}

export interface UsersService {
  getProfile(handle: string, viewerId: string): Promise<AuthorDetailView>;
  listFollowing(handle: string, viewerId: string): Promise<FollowingList>;
  follow(handle: string, viewerId: string): Promise<ToggleFollowResult>;
  unfollow(handle: string, viewerId: string): Promise<ToggleFollowResult>;
}

const AUTHOR_NOT_FOUND_MESSAGE = "Ese perfil no existe.";
const CANNOT_FOLLOW_SELF_MESSAGE = "No puedes seguirte a ti mismo.";

function toAuthorView(user: User, followedByMe: boolean): AuthorView {
  return {
    authorId: user.id,
    displayName: user.displayName,
    handle: user.handle,
    followedByMe,
  };
}

export function createUsersService(options: UsersServiceOptions): UsersService {
  const { prisma } = options;

  /**
   * El autor de la ruta, o `404`. Se normaliza el `handle` igual que al
   * registrarse: `/users/Demo` y `/users/demo` son el mismo perfil.
   */
  async function requireAuthor(handle: string): Promise<User> {
    const user = await prisma.user.findUnique({ where: { handle: normalizeHandle(handle) } });

    if (user === null) {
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
      prisma.follow.count({ where: { followeeId: authorId } }),
      prisma.follow.count({ where: { followerId: viewerId } }),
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
      prisma.follow.count({ where: { followerId: author.id } }),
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

  async function listFollowing(handle: string, viewerId: string): Promise<FollowingList> {
    const author = await requireAuthor(handle);

    const follows = await prisma.follow.findMany({
      where: { followerId: author.id },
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

  return { getProfile, listFollowing, follow, unfollow };
}
