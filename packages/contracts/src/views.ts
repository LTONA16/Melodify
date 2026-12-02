/**
 * Las vistas que la app ya consume, declaradas una sola vez para los dos lados.
 *
 * Por qué están duplicadas respecto a `@melodify/content-store` y no se importan
 * de allí: ese paquete es del móvil y el servidor no puede depender de él (la
 * frontera va en un solo sentido). La forma es deliberadamente idéntica, y una
 * prueba de tipos de `@melodify/data-access` comprueba que ambas declaraciones
 * siguen siendo asignables; si una se desvía, esa prueba falla.
 *
 * Los campos derivados —`followedByMe`, `likedByMe`, `isOwn`— los calcula el
 * servidor contra quien mira y no se guardan en ninguna tabla.
 */

export interface AuthorView {
  authorId: string;
  displayName: string;
  handle: string;
  followedByMe: boolean;
}

export interface AuthorDetailView extends AuthorView {
  /** Opiniones del autor: es el «N opiniones» de Perfil. */
  opinionCount: number;
  /** Autores que sigue: es el «N siguiendo» de Perfil. */
  followingCount: number;
}

/** El tipo de obra que el contrato reconoce; el catálogo externo no se consulta. */
export type WorkType = "cancion" | "album" | "artista";

/**
 * Una obra musical tal como viaja dentro de una opinión.
 *
 * `externalId` es texto opaco: conserva mayúsculas, ceros a la izquierda y su
 * longitud exacta. El backend no lo normaliza ni resuelve metadatos externos
 * (BR4.1, NFR5.1).
 */
export interface WorkView {
  type: WorkType;
  externalId: string;
  title: string;
  artist: string;
}

export interface OpinionView {
  opinionId: string;
  /** Forma canónica de la obra dentro de la opinión (CTR-012). */
  work: WorkView;
  /** @deprecated alias aditivo de `work.externalId`. */
  workId?: string;
  /** @deprecated alias aditivo de `work.title`. */
  workTitle?: string;
  /** @deprecated alias aditivo de `work.artist`. */
  workArtist?: string;
  author: AuthorView;
  text: string;
  rating: number;
  createdAt: string;
  updatedAt: string;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  isOwn: boolean;
  /** La portada no viaja aquí: la decide el catálogo de la app. */
}

/** Cuerpo para publicar o editar una opinión (CTR-013). */
export interface OpinionInput {
  work: WorkView;
  rating: number;
  text: string;
}

export interface CommentView {
  commentId: string;
  opinionId: string;
  author: AuthorView;
  text: string;
  createdAt: string;
}

/** Cuerpo para comentar; la clave de idempotencia no se devuelve en la vista. */
export interface CommentInput {
  text: string;
  idempotencyKey?: string;
}

export interface LikeView {
  opinionId: string;
  author: AuthorView;
  createdAt: string;
}

export interface LikeList {
  opinionId: string;
  likeCount: number;
  likes: LikeView[];
}

export interface FollowingList {
  authorId: string;
  followingCount: number;
  following: AuthorView[];
}

export interface ToggleLikeResult {
  opinionId: string;
  likeCount: number;
  likedByMe: boolean;
}

export interface ToggleFollowResult {
  authorId: string;
  followedByMe: boolean;
  followerCount: number;
  viewerFollowingCount: number;
}

/**
 * El estado final de alternar un me gusta o un seguimiento (CTR-018).
 *
 * Es la unión laxa de `ToggleLikeResult` y `ToggleFollowResult`: cada respuesta
 * trae solo el subconjunto que le corresponde, y el contrato confirma el estado
 * resultante, no cuántas veces se pulsó (BR5.2).
 */
export interface ToggleResult {
  opinionId?: string;
  authorId?: string;
  likeCount?: number;
  likedByMe?: boolean;
  followedByMe?: boolean;
  followerCount?: number;
  viewerFollowingCount?: number;
}

/** Acciones públicas que la actividad puede proyectar (BR5.3). */
export type ActivityKind =
  | "opinion_created"
  | "opinion_edited"
  | "liked"
  | "commented"
  | "followed";

/**
 * Una acción pública derivada del estado actual de una cuenta (CTR-020).
 *
 * No hay historial persistido: la actividad se proyecta en lectura y las
 * acciones retiradas (un me gusta quitado, un «dejar de seguir») no existen.
 * `subject` solo lleva datos públicos y admite `null`.
 */
export interface ActivityView {
  kind: ActivityKind;
  createdAt: string;
  subject?: Record<string, unknown> | null;
}

/** Métodos HTTP que el API reconoce bajo `/api/v1`. */
export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

/**
 * La forma abstracta de una petición ya validada antes de llegar a dominio
 * (CTR-022). El esquema compartido describe la forma; la autorización y los
 * efectos son responsabilidad del servicio.
 */
export interface ApiRequest<Body = unknown, Query = unknown> {
  method: HttpMethod;
  path: string;
  body?: Body;
  query?: Query;
}
