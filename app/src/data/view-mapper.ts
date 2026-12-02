/**
 * La traducción de las vistas del servicio a las vistas de la app (BR3.6).
 *
 * Por qué es puro y vive aparte: es la única pieza que conoce las dos formas, así
 * que una prueba puede afirmar el mapeo sin red y las pantallas reciben siempre
 * el mismo vocabulario. `OpinionView.id` se proyecta a `opinionId`, `externalId`
 * se conserva opaco y los cinco `kind` de actividad se traducen aquí (BR6.4).
 *
 * Un evento de actividad sin el sujeto que su `kind` necesita se descarta en
 * silencio: la lista no pinta filas vacías ni se rompe por un dato del servicio.
 */
import type {
  ActivityView as ApiActivityView,
  AuthorDetailView as ApiAuthorDetailView,
  AuthorView as ApiAuthorView,
  CommentView as ApiCommentView,
  OpinionView as ApiOpinionView,
  UserView as ApiUserView,
  WorkType as ApiWorkType,
} from "@melodify/contracts";

import type {
  ActivityDay,
  AppActivityEvent,
  AppActivityGroup,
  AppActivityKind,
  AppAuthor,
  AppAuthorDetail,
  AppComment,
  AppOpinion,
  AppProfile,
  WorkTypeName,
} from "./types";

/** El tipo de obra del contrato, tal cual. La app usa el mismo nombre. */
export function toAppWorkType(type: ApiWorkType): WorkTypeName {
  return type;
}

/**
 * El tipo de obra del catálogo de Spotify (`track`/`album`) al del contrato.
 * `artista` no existe en el catálogo de búsqueda, pero se acepta en lecturas.
 */
export function toApiWorkType(
  kind: WorkTypeName | "track" | "artist",
): ApiWorkType {
  if (kind === "track") {
    return "cancion";
  }
  if (kind === "artist") {
    return "artista";
  }
  return kind;
}

export function toAppAuthor(author: ApiAuthorView): AppAuthor {
  return {
    authorId: author.authorId,
    displayName: author.displayName,
    handle: author.handle,
    followedByMe: author.followedByMe,
  };
}

export function toAppAuthorDetail(
  detail: ApiAuthorDetailView,
): AppAuthorDetail {
  return {
    ...toAppAuthor(detail),
    opinionCount: detail.opinionCount,
    followingCount: detail.followingCount,
  };
}

/**
 * Una opinión del servicio a la forma de la tarjeta. Los alias planos del
 * contrato (`workId`, `workTitle`, `workArtist`) sirven de respaldo si una
 * respuesta antigua no trae `work`; `externalId` nunca se normaliza.
 */
export function toAppOpinion(view: ApiOpinionView): AppOpinion {
  const work = view.work as ApiOpinionView["work"] | undefined;

  return {
    opinionId: view.opinionId,
    workId: work?.externalId ?? view.workId ?? "",
    workTitle: work?.title ?? view.workTitle ?? "",
    workArtist: work?.artist ?? view.workArtist ?? "",
    workType: work?.type ?? "cancion",
    author: toAppAuthor(view.author),
    text: view.text,
    rating: view.rating,
    createdAt: view.createdAt,
    updatedAt: view.updatedAt,
    likeCount: view.likeCount,
    commentCount: view.commentCount,
    likedByMe: view.likedByMe,
    isOwn: view.isOwn,
  };
}

export function toAppComment(view: ApiCommentView): AppComment {
  return {
    commentId: view.commentId,
    opinionId: view.opinionId,
    author: toAppAuthor(view.author),
    text: view.text,
    createdAt: view.createdAt,
  };
}

/** La cuenta propia: `id` canónico y `userId` descartado por alias (BR3.6). */
export function toAppProfile(user: ApiUserView): AppProfile {
  // `id` es obligatorio en el contrato, pero una respuesta antigua puede traer
  // solo el alias: se comprueba el tipo para no publicar `undefined` como id.
  const id =
    typeof user.id === "string" && user.id !== ""
      ? user.id
      : (user.userId ?? "");

  return {
    id,
    handle: user.handle,
    displayName: user.displayName,
    bio: user.bio ?? null,
    avatarUrl: user.avatarUrl ?? null,
    createdAt: user.createdAt,
  };
}

const ACTIVITY_KIND: Record<ApiActivityView["kind"], AppActivityKind> = {
  opinion_created: "opinionCreated",
  opinion_edited: "opinionEdited",
  liked: "opinionLiked",
  commented: "opinionCommented",
  followed: "followed",
};

function readString(
  subject: Record<string, unknown>,
  key: string,
): string | null {
  const value = subject[key];
  return typeof value === "string" && value !== "" ? value : null;
}

function readWorkTitle(subject: Record<string, unknown>): string | null {
  const work = subject.work;
  if (typeof work !== "object" || work === null) {
    return null;
  }
  return readString(work as Record<string, unknown>, "title");
}

/**
 * Traduce un `ActivityView` plano al evento de la app. Devuelve `null` si el
 * `kind` es desconocido o falta el sujeto que ese `kind` necesita (BR6.4).
 */
export function toAppActivityEvent(
  view: ApiActivityView,
): AppActivityEvent | null {
  const kind = ACTIVITY_KIND[view.kind];
  if (kind === undefined) {
    return null;
  }

  if (typeof view.createdAt !== "string" || view.createdAt === "") {
    return null;
  }

  const subject = view.subject;
  if (typeof subject !== "object" || subject === null) {
    return null;
  }
  const fields = subject as Record<string, unknown>;
  const subjectId =
    readString(fields, "commentId") ??
    readString(fields, "opinionId") ??
    readString(fields, "authorId");

  if (subjectId === null) {
    return null;
  }

  const event: AppActivityEvent = {
    eventId: `${kind}:${view.createdAt}:${subjectId}`,
    kind,
    createdAt: view.createdAt,
  };

  if (kind === "followed") {
    const handle = readString(fields, "handle");
    if (handle === null) {
      return null;
    }
    event.subjectHandle = handle;
    const displayName = readString(fields, "displayName");
    if (displayName !== null) {
      event.subjectName = displayName;
    }
    return event;
  }

  const opinionId = readString(fields, "opinionId");
  const workTitle = readWorkTitle(fields);
  if (opinionId === null || workTitle === null) {
    return null;
  }

  event.opinionId = opinionId;
  event.workTitle = workTitle;

  if (kind === "opinionCommented") {
    const excerpt = readString(fields, "text");
    if (excerpt !== null) {
      event.excerpt = excerpt;
    }
  }

  return event;
}

/** Traduce una página de actividad descartando los eventos inválidos. */
export function toAppActivityEvents(
  views: readonly ApiActivityView[],
): AppActivityEvent[] {
  const events: AppActivityEvent[] = [];
  for (const view of views) {
    const event = toAppActivityEvent(view);
    if (event !== null) {
      events.push(event);
    }
  }
  return events;
}

const MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
] as const;

function localDayKey(ms: number): string {
  const date = new Date(ms);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function localYesterdayKey(now: number): string {
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  return localDayKey(yesterday.getTime());
}

function formatLocalDate(ms: number): string {
  const date = new Date(ms);
  return `${date.getDate()} ${MONTHS[date.getMonth()] ?? ""} ${date.getFullYear()}`;
}

/**
 * Agrupa por día natural del dispositivo **conservando el orden recibido**
 * (BR6.4): el servicio ya entrega de más reciente a más antiguo y la app no
 * reordena. `now` se inyecta para que «Hoy» y «Ayer» sean deterministas.
 */
export function groupActivityByDay(
  events: readonly AppActivityEvent[],
  now: number = Date.now(),
): AppActivityGroup[] {
  const todayKey = localDayKey(now);
  const yesterdayKey = localYesterdayKey(now);
  const groups: AppActivityGroup[] = [];
  const byDay = new Map<string, AppActivityGroup>();

  for (const event of events) {
    const parsed = Date.parse(event.createdAt);
    if (Number.isNaN(parsed)) {
      // Un instante ilegible no se inventa: se descarta como un evento sin sujeto.
      continue;
    }

    const key = localDayKey(parsed);
    let group = byDay.get(key);

    if (group === undefined) {
      const day: ActivityDay =
        key === todayKey
          ? "today"
          : key === yesterdayKey
            ? "yesterday"
            : "date";
      const label =
        day === "today"
          ? "Hoy"
          : day === "yesterday"
            ? "Ayer"
            : formatLocalDate(parsed);

      group = { day, label, events: [] };
      byDay.set(key, group);
      groups.push(group);
    }

    group.events.push(event);
  }

  return groups;
}
