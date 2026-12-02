/**
 * El vocabulario propio de la capa de datos (`app/src/data/`).
 *
 * Por qué existe un tipo aquí y no se usa tal cual el del contrato: el contrato
 * habla HTTP (`OpinionView`, `Paginated<T>`, códigos y sobres) y las pantallas
 * hablan de listas con estado, de resultados con código de acción y de vistas
 * planas. Esta capa es la traducción, así que necesita nombrar las dos orillas
 * sin que ninguna pantalla importe `@melodify/contracts` ni sepa de `fetch`
 * (BR3.6).
 *
 * Solo hay tipos: ninguna constante ni valor viaja en este archivo, de modo que
 * importarlo no arrastra Zod ni código de ejecución al bundle del móvil.
 */

/** Los tipos de obra que reconoce el contrato, con el nombre que usa la app. */
export type WorkTypeName = "cancion" | "album" | "artista";

/** La obra tal como la elige Explorar y la envía Crear (`externalId` opaco). */
export interface WorkRef {
  type: WorkTypeName;
  externalId: string;
  title: string;
  artist: string;
}

/** Un autor en una tarjeta: `followedByMe` se calcula contra quien mira. */
export interface AppAuthor {
  authorId: string;
  displayName: string;
  handle: string;
  followedByMe: boolean;
}

/** Un perfil consultado: añade los contadores que `GET /me` no publica. */
export interface AppAuthorDetail extends AppAuthor {
  opinionCount: number;
  followingCount: number;
}

/**
 * Una opinión ya traducida a la forma de las pantallas.
 *
 * `workId`, `workTitle` y `workArtist` son los alias planos que
 * `OpinionCardModel` y las vistas ya consumen; `opinionId` es el identificador
 * real del servicio (BR3.6). `workType` viaja aparte porque editar la obra no se
 * reescribe y el detalle necesita saber qué obra abrió (BR6.3).
 */
export interface AppOpinion {
  opinionId: string;
  workId: string;
  workTitle: string;
  workArtist: string;
  workType: WorkTypeName;
  author: AppAuthor;
  text: string;
  rating: number;
  createdAt: string;
  updatedAt: string;
  likeCount: number;
  commentCount: number;
  likedByMe: boolean;
  isOwn: boolean;
}

export interface AppComment {
  commentId: string;
  opinionId: string;
  author: AppAuthor;
  text: string;
  createdAt: string;
}

/** La cuenta propia (`GET /me`), sin contadores: el contrato no los publica. */
export interface AppProfile {
  id: string;
  handle: string;
  displayName: string;
  bio: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

/** Los cinco `kind` públicos que la app sabe pintar (BR6.4). */
export type AppActivityKind =
  | "opinionCreated"
  | "opinionEdited"
  | "opinionLiked"
  | "opinionCommented"
  | "followed";

/**
 * Un evento de actividad ya traducido. Todos los campos de sujeto son
 * opcionales porque `followed` no tiene opinión y el contrato admite `subject`
 * nulo: un evento sin el sujeto que su `kind` necesita se descarta (BR6.4).
 */
export interface AppActivityEvent {
  eventId: string;
  kind: AppActivityKind;
  opinionId?: string;
  workTitle?: string;
  excerpt?: string;
  subjectHandle?: string;
  subjectName?: string;
  createdAt: string;
}

export type ActivityDay = "today" | "yesterday" | "date";

export interface AppActivityGroup {
  day: ActivityDay;
  label: string;
  events: AppActivityEvent[];
}

/** Los estados de un recurso suscrito (BR3.1). */
export type ResourceStatus = "loading" | "ready" | "empty" | "error" | "offline";

/** Los códigos de diagnóstico que esta capa puede emitir (NFR9.1, BR2.7). */
export type DataLogCode =
  | "DATA_REQUEST"
  | "DATA_REQUEST_FAILED"
  | "SESSION_CONFIRM_FAILED"
  | "SESSION_REFRESH_FAILED"
  | "SESSION_LOGOUT_FAILED"
  | "SERVICE_HEALTH_FAILED"
  | "DRAFT_DISCARDED";

/** Por qué falló una petición, ya clasificado (BR2.4). */
export type FailureKind =
  | "validation"
  | "session"
  | "conflict"
  | "notFound"
  | "rateLimit"
  | "server"
  | "client"
  | "unreachable";

/**
 * Un fallo con la forma que consumen las pantallas: `kind` decide el
 * tratamiento, `message` es el texto en español que se pinta y `field` dice bajo
 * qué campo va (BR2.3, BR2.5). `status` y `code` existen para diagnóstico y
 * pruebas, no para la interfaz.
 */
export interface ApiFailure {
  ok: false;
  kind: FailureKind;
  status: number | null;
  message: string;
  field?: string;
  code?: string;
}

export interface ApiSuccess<T> {
  ok: true;
  status: number;
  value: T;
}

export type ApiResult<T> = ApiSuccess<T> | ApiFailure;

/** Una página ya normalizada: `nextCursor` nulo cierra la colección (BR3.2). */
export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

/** El error de un recurso, tal como lo lee la vista. */
export interface ResourceError {
  kind: FailureKind;
  message: string;
  field?: string;
}

/**
 * La instantánea que un recurso publica. `fromBackup` distingue el respaldo
 * local de los datos frescos: nunca se presentan como lo mismo (BR5.1).
 */
export interface ResourceSnapshot<T> {
  status: ResourceStatus;
  items: T[];
  cursor: string | null;
  error: ResourceError | null;
  fromBackup: boolean;
}

/** Los cuatro estados de la sesión que consume `AuthGate` (BR1.2, BR1.5). */
export type SessionStatus = "checking" | "signedIn" | "signedOut" | "expired";

export interface Identity {
  userId: string;
  handle: string;
  displayName: string;
}

/** El par real de tokens; vive en el almacenamiento seguro y en memoria (BR1.1). */
export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

/** El registro completo que se persiste y se publica al entrar. */
export interface StoredSession extends Identity, TokenPair {}

/** El resultado de entrar, ya traducido para la pantalla de Acceso (BR1.3). */
export type SignInOutcome =
  | { kind: "ok"; identity: Identity }
  | { kind: "invalid" }
  | { kind: "unreachable" }
  | { kind: "failure"; message: string; field?: string };

/** El resultado de renovar: `expired` cierra la sesión, `unreachable` no. */
export type RefreshOutcome =
  | { kind: "refreshed"; pair: TokenPair }
  | { kind: "expired" }
  | { kind: "unreachable" };

/** La disponibilidad del servicio, que decide si se puede escribir (BR5.3). */
export type ServiceStatus = "online" | "offline" | "retrying";

/** Un borrador de comentario etiquetado por cuenta y acción (BR4.8, BR6.5). */
export interface CommentDraft {
  userId: string;
  opinionId: string;
  text: string;
  idempotencyKey: string;
  returnRoute?: string;
}

/** Un borrador de opinión: lo escrito y la obra, sin clave (BR4.8). */
export interface OpinionDraft {
  userId: string;
  work: WorkRef;
  text: string;
  rating: number;
  returnRoute?: string;
}
