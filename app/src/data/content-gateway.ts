/**
 * La puerta única de lectura y escritura de contenido (BR3.1–BR3.7, BR4.1–BR4.6,
 * BR5.1–BR5.7, BR6.2–BR6.5).
 *
 * Por qué sustituye las llamadas directas a `ContentStore`: la API es asíncrona y
 * paginada por cursor, mientras que las pantallas consumen un modelo suscrito
 * (`loading | ready | empty | error | offline`). Este módulo mantiene colecciones
 * independientes, propaga cualquier `2xx` de escritura a todas las copias en
 * memoria y cae al respaldo de solo lectura (`ContentStore`) cuando el servicio
 * no responde, sin mutarlo ni mezclarlo jamás con datos frescos.
 */
import type {
  AuthorDetailView as ApiAuthorDetailView,
  AuthorView as ApiAuthorView,
  CommentView as ApiCommentView,
  CursorPage,
  FollowingList as ApiFollowingList,
  OpinionView as ApiOpinionView,
  ToggleFollowResult,
  ToggleLikeResult,
  UserView as ApiUserView,
} from "@melodify/contracts";
import type {
  ContentStore,
  OpinionView as BackupOpinionView,
} from "@melodify/content-store";

import type { ApiClient } from "./api-client";
import type { DraftStore } from "./draft-store";
import type { ServiceAvailability } from "./service-availability";
import type {
  ApiFailure,
  ApiResult,
  AppAuthor,
  AppAuthorDetail,
  AppComment,
  AppOpinion,
  AppProfile,
  ResourceError,
  ResourceSnapshot,
  WorkRef,
  WorkTypeName,
} from "./types";
import {
  validateCommentText,
  validateOpinionDraft,
  validateProfilePatch,
  validateWork,
  type ProfilePatch,
} from "./validators";
import {
  toAppAuthor,
  toAppAuthorDetail,
  toAppComment,
  toAppOpinion,
  toAppProfile,
} from "./view-mapper";

export const DEFAULT_PAGE_LIMIT = 20;
export const MAX_PAGE_LIMIT = 50;

export const OFFLINE_WRITE_BLOCKED_MESSAGE =
  "El servicio no responde. Las acciones están bloqueadas hasta que vuelva la conexión.";

export interface SingleResourceSnapshot<T> {
  status: ResourceSnapshot<T>["status"];
  item: T | null;
  error: ResourceError | null;
  fromBackup: boolean;
}

export interface FollowingSnapshot {
  status: ResourceSnapshot<AppAuthor>["status"];
  items: AppAuthor[];
  followingCount: number;
  error: ResourceError | null;
  fromBackup: boolean;
}

export interface ViewerIdentity {
  userId: string;
  handle?: string;
  displayName?: string;
}

export interface ContentGatewayOptions {
  api: Pick<ApiClient, "request">;
  availability: ServiceAvailability;
  backup?: ContentStore;
  drafts?: DraftStore;
}

export interface ContentGateway {
  setViewer(viewer: ViewerIdentity | null): void;
  reset(): void;
  dispose(): void;

  getFeedSnapshot(): ResourceSnapshot<AppOpinion>;
  subscribeFeed(
    listener: (snapshot: ResourceSnapshot<AppOpinion>) => void,
  ): () => void;
  loadFeed(limit?: number): Promise<void>;
  loadMoreFeed(limit?: number): Promise<void>;

  getWorkSnapshot(
    work: Pick<WorkRef, "type" | "externalId">,
  ): ResourceSnapshot<AppOpinion>;
  subscribeWork(
    work: Pick<WorkRef, "type" | "externalId">,
    listener: (snapshot: ResourceSnapshot<AppOpinion>) => void,
  ): () => void;
  loadWorkOpinions(
    work: Pick<WorkRef, "type" | "externalId">,
    limit?: number,
  ): Promise<void>;
  loadMoreWorkOpinions(
    work: Pick<WorkRef, "type" | "externalId">,
    limit?: number,
  ): Promise<void>;

  getOpinionSnapshot(opinionId: string): SingleResourceSnapshot<AppOpinion>;
  subscribeOpinion(
    opinionId: string,
    listener: (snapshot: SingleResourceSnapshot<AppOpinion>) => void,
  ): () => void;
  loadOpinion(opinionId: string): Promise<void>;

  getCommentsSnapshot(opinionId: string): ResourceSnapshot<AppComment>;
  subscribeComments(
    opinionId: string,
    listener: (snapshot: ResourceSnapshot<AppComment>) => void,
  ): () => void;
  loadComments(opinionId: string, limit?: number): Promise<void>;
  loadMoreComments(opinionId: string, limit?: number): Promise<void>;

  getProfileMeSnapshot(): SingleResourceSnapshot<AppProfile>;
  subscribeProfileMe(
    listener: (snapshot: SingleResourceSnapshot<AppProfile>) => void,
  ): () => void;
  loadProfileMe(): Promise<void>;

  getProfileSnapshot(handle: string): SingleResourceSnapshot<AppAuthorDetail>;
  subscribeProfile(
    handle: string,
    listener: (snapshot: SingleResourceSnapshot<AppAuthorDetail>) => void,
  ): () => void;
  loadProfile(handle: string): Promise<void>;

  getFollowersSnapshot(handle: string): ResourceSnapshot<AppAuthor>;
  subscribeFollowers(
    handle: string,
    listener: (snapshot: ResourceSnapshot<AppAuthor>) => void,
  ): () => void;
  loadFollowers(handle: string, limit?: number): Promise<void>;
  loadMoreFollowers(handle: string, limit?: number): Promise<void>;

  getFollowingSnapshot(handle: string): FollowingSnapshot;
  subscribeFollowing(
    handle: string,
    listener: (snapshot: FollowingSnapshot) => void,
  ): () => void;
  loadFollowing(handle: string): Promise<void>;

  publishOpinion(input: {
    work: WorkRef;
    rating: number;
    text: string;
  }): Promise<ApiResult<AppOpinion>>;
  editOpinion(
    opinionId: string,
    input: { rating: number; text: string },
  ): Promise<ApiResult<AppOpinion>>;
  toggleLike(
    opinionId: string,
    like: boolean,
  ): Promise<ApiResult<ToggleLikeResult>>;
  createComment(
    opinionId: string,
    input: { text: string; idempotencyKey?: string },
  ): Promise<ApiResult<AppComment>>;
  toggleFollow(
    handle: string,
    follow: boolean,
  ): Promise<ApiResult<ToggleFollowResult>>;
  updateProfile(patch: ProfilePatch): Promise<ApiResult<AppProfile>>;
  deleteAccount(): Promise<ApiResult<void>>;
}

function clampLimit(limit?: number): number {
  if (limit === undefined || !Number.isFinite(limit)) {
    return DEFAULT_PAGE_LIMIT;
  }
  const rounded = Math.floor(limit);
  return Math.max(1, Math.min(MAX_PAGE_LIMIT, rounded));
}

function emptyListSnapshot<T>(): ResourceSnapshot<T> {
  return {
    status: "loading",
    items: [],
    cursor: null,
    error: null,
    fromBackup: false,
  };
}

function emptySingleSnapshot<T>(): SingleResourceSnapshot<T> {
  return {
    status: "loading",
    item: null,
    error: null,
    fromBackup: false,
  };
}

function emptyFollowingSnapshot(): FollowingSnapshot {
  return {
    status: "loading",
    items: [],
    followingCount: 0,
    error: null,
    fromBackup: false,
  };
}

function toResourceError(failure: ApiFailure): ResourceError {
  return {
    kind: failure.kind,
    message: failure.message,
    ...(failure.field === undefined ? {} : { field: failure.field }),
  };
}

function blockedWriteFailure(): ApiFailure {
  return {
    ok: false,
    kind: "unreachable",
    status: null,
    message: OFFLINE_WRITE_BLOCKED_MESSAGE,
  };
}

function validationFailure(field: string, message: string): ApiFailure {
  return {
    ok: false,
    kind: "validation",
    status: null,
    field,
    message,
  };
}

function workKey(work: Pick<WorkRef, "type" | "externalId">): string {
  return `${work.type}\u0000${work.externalId}`;
}

function parseWorkKey(key: string): Pick<WorkRef, "type" | "externalId"> {
  const split = key.indexOf("\u0000");
  return {
    type: key.slice(0, split) as WorkTypeName,
    externalId: key.slice(split + 1),
  };
}

function handleKey(handle: string): string {
  return handle.trim().toLowerCase();
}

function mergeUniqueById<T>(
  existing: readonly T[],
  incoming: readonly T[],
  idOf: (item: T) => string,
): T[] {
  const seen = new Set(existing.map(idOf));
  const merged = [...existing];
  for (const item of incoming) {
    const id = idOf(item);
    if (!seen.has(id)) {
      seen.add(id);
      merged.push(item);
    }
  }
  return merged;
}

function backupOpinionToApp(view: BackupOpinionView): AppOpinion {
  return {
    opinionId: view.opinionId,
    workId: view.workId,
    workTitle: view.workTitle,
    workArtist: view.workArtist,
    workType: "cancion",
    author: {
      authorId: view.author.authorId,
      displayName: view.author.displayName,
      handle: view.author.handle,
      followedByMe: view.author.followedByMe,
    },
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

interface ResourceChannel<S> {
  snapshot: S;
  listeners: Set<(snapshot: S) => void>;
}

function createChannel<S>(initial: S): ResourceChannel<S> {
  return { snapshot: initial, listeners: new Set() };
}

function publishChannel<S>(channel: ResourceChannel<S>, next: S): void {
  channel.snapshot = next;
  for (const listener of [...channel.listeners]) {
    listener(next);
  }
}

export function createContentGateway(
  options: ContentGatewayOptions,
): ContentGateway {
  const { api, availability, backup, drafts } = options;
  let viewer: ViewerIdentity | null = null;
  let epoch = 0;
  let previousStatus = availability.getStatus();

  const feedChannel = createChannel<ResourceSnapshot<AppOpinion>>(
    emptyListSnapshot(),
  );
  const profileMeChannel = createChannel<SingleResourceSnapshot<AppProfile>>(
    emptySingleSnapshot(),
  );

  const workChannels = new Map<
    string,
    {
      work: Pick<WorkRef, "type" | "externalId">;
      channel: ResourceChannel<ResourceSnapshot<AppOpinion>>;
    }
  >();
  const opinionChannels = new Map<
    string,
    ResourceChannel<SingleResourceSnapshot<AppOpinion>>
  >();
  const commentChannels = new Map<
    string,
    ResourceChannel<ResourceSnapshot<AppComment>>
  >();
  const profileChannels = new Map<
    string,
    {
      handle: string;
      channel: ResourceChannel<SingleResourceSnapshot<AppAuthorDetail>>;
    }
  >();
  const followerChannels = new Map<
    string,
    {
      handle: string;
      channel: ResourceChannel<ResourceSnapshot<AppAuthor>>;
    }
  >();
  const followingChannels = new Map<
    string,
    {
      handle: string;
      channel: ResourceChannel<FollowingSnapshot>;
    }
  >();

  const inFlightLoadMore = new Set<string>();

  function getWorkChannel(work: Pick<WorkRef, "type" | "externalId">) {
    const key = workKey(work);
    let entry = workChannels.get(key);
    if (entry === undefined) {
      entry = { work: { ...work }, channel: createChannel(emptyListSnapshot()) };
      workChannels.set(key, entry);
    }
    return entry.channel;
  }

  function getOpinionChannel(opinionId: string) {
    let channel = opinionChannels.get(opinionId);
    if (channel === undefined) {
      channel = createChannel(emptySingleSnapshot<AppOpinion>());
      opinionChannels.set(opinionId, channel);
    }
    return channel;
  }

  function getCommentsChannel(opinionId: string) {
    let channel = commentChannels.get(opinionId);
    if (channel === undefined) {
      channel = createChannel(emptyListSnapshot<AppComment>());
      commentChannels.set(opinionId, channel);
    }
    return channel;
  }

  function getProfileChannel(handle: string) {
    const key = handleKey(handle);
    let entry = profileChannels.get(key);
    if (entry === undefined) {
      entry = {
        handle,
        channel: createChannel(emptySingleSnapshot<AppAuthorDetail>()),
      };
      profileChannels.set(key, entry);
    }
    return entry.channel;
  }

  function getFollowersChannel(handle: string) {
    const key = handleKey(handle);
    let entry = followerChannels.get(key);
    if (entry === undefined) {
      entry = { handle, channel: createChannel(emptyListSnapshot<AppAuthor>()) };
      followerChannels.set(key, entry);
    }
    return entry.channel;
  }

  function getFollowingChannel(handle: string) {
    const key = handleKey(handle);
    let entry = followingChannels.get(key);
    if (entry === undefined) {
      entry = { handle, channel: createChannel(emptyFollowingSnapshot()) };
      followingChannels.set(key, entry);
    }
    return entry.channel;
  }

  function backupViewerId(): string {
    return viewer?.userId ?? "demo";
  }

  function resolveBackupAuthorId(handle: string): string {
    if (backup === undefined) {
      return handle;
    }
    const direct = backup.getAuthor({
      authorId: handle,
      viewerId: backupViewerId(),
    });
    if (direct.ok) {
      return handle;
    }
    const list = backup.listOpinions({ viewerId: "demo" });
    if (list.ok) {
      const normalized = handleKey(handle);
      const match = list.value.find(
        (item) => handleKey(item.author.handle) === normalized,
      );
      if (match !== undefined) {
        return match.author.authorId;
      }
    }
    return "demo";
  }

  function readBackupFeed(): ResourceSnapshot<AppOpinion> | null {
    if (backup === undefined) {
      return null;
    }
    const result = backup.listOpinions({ viewerId: backupViewerId() });
    if (!result.ok) {
      return null;
    }
    return {
      status: "offline",
      items: result.value.map(backupOpinionToApp),
      cursor: null,
      error: null,
      fromBackup: true,
    };
  }

  function readBackupWork(
    work: Pick<WorkRef, "type" | "externalId">,
  ): ResourceSnapshot<AppOpinion> | null {
    if (backup === undefined) {
      return null;
    }
    const result = backup.listOpinions({
      viewerId: backupViewerId(),
      workId: work.externalId,
    });
    if (!result.ok) {
      return null;
    }
    return {
      status: "offline",
      items: result.value.map(backupOpinionToApp),
      cursor: null,
      error: null,
      fromBackup: true,
    };
  }

  function readBackupOpinion(
    opinionId: string,
  ): SingleResourceSnapshot<AppOpinion> | null {
    if (backup === undefined) {
      return null;
    }
    const result = backup.getOpinion({
      opinionId,
      viewerId: backupViewerId(),
    });
    if (!result.ok) {
      return null;
    }
    return {
      status: "offline",
      item: backupOpinionToApp(result.value),
      error: null,
      fromBackup: true,
    };
  }

  function readBackupComments(
    opinionId: string,
  ): ResourceSnapshot<AppComment> | null {
    if (backup === undefined) {
      return null;
    }
    const result = backup.listComments({ opinionId });
    if (!result.ok) {
      return null;
    }
    return {
      status: "offline",
      items: result.value.map((comment) => ({
        commentId: comment.commentId,
        opinionId: comment.opinionId,
        author: {
          authorId: comment.author.authorId,
          displayName: comment.author.displayName,
          handle: comment.author.handle,
          followedByMe: comment.author.followedByMe,
        },
        text: comment.text,
        createdAt: comment.createdAt,
      })),
      cursor: null,
      error: null,
      fromBackup: true,
    };
  }

  function readBackupProfileMe(): SingleResourceSnapshot<AppProfile> | null {
    if (viewer !== null) {
      return {
        status: "offline",
        item: {
          id: viewer.userId,
          handle: viewer.handle ?? "demo",
          displayName: viewer.displayName ?? viewer.handle ?? "Melodify",
          bio: null,
          avatarUrl: null,
          createdAt: "",
        },
        error: null,
        fromBackup: true,
      };
    }
    if (backup === undefined) {
      return null;
    }
    const author = backup.getAuthor({ authorId: "demo", viewerId: "demo" });
    if (!author.ok) {
      return null;
    }
    return {
      status: "offline",
      item: {
        id: author.value.authorId,
        handle: author.value.handle,
        displayName: author.value.displayName,
        bio: null,
        avatarUrl: null,
        createdAt: "",
      },
      error: null,
      fromBackup: true,
    };
  }

  function readBackupProfile(
    handle: string,
  ): SingleResourceSnapshot<AppAuthorDetail> | null {
    if (backup === undefined) {
      return null;
    }
    const authorId = resolveBackupAuthorId(handle);
    const result = backup.getAuthor({
      authorId,
      viewerId: backupViewerId(),
    });
    if (!result.ok) {
      return null;
    }
    return {
      status: "offline",
      item: {
        authorId: result.value.authorId,
        displayName: result.value.displayName,
        handle: result.value.handle,
        followedByMe: result.value.followedByMe,
        opinionCount: result.value.opinionCount,
        followingCount: result.value.followingCount,
      },
      error: null,
      fromBackup: true,
    };
  }

  function readBackupFollowing(handle: string): FollowingSnapshot | null {
    if (backup === undefined) {
      return null;
    }
    const authorId = resolveBackupAuthorId(handle);
    const result = backup.listFollowing({
      authorId,
      viewerId: backupViewerId(),
    });
    if (!result.ok) {
      return null;
    }
    return {
      status: "offline",
      items: result.value.following.map((author) => ({
        authorId: author.authorId,
        displayName: author.displayName,
        handle: author.handle,
        followedByMe: author.followedByMe,
      })),
      followingCount: result.value.followingCount,
      error: null,
      fromBackup: true,
    };
  }

  async function loadPagedList<Raw, Mapped>(params: {
    channel: ResourceChannel<ResourceSnapshot<Mapped>>;
    path: string;
    limit?: number;
    map: (item: Raw) => Mapped;
    readBackup?: () => ResourceSnapshot<Mapped> | null;
  }): Promise<void> {
    const startEpoch = epoch;
    const { channel, path, map, readBackup } = params;

    if (
      channel.snapshot.items.length === 0 &&
      channel.snapshot.status !== "loading"
    ) {
      publishChannel(channel, {
        ...channel.snapshot,
        status: "loading",
        error: null,
      });
    }

    const result = await api.request<CursorPage<Raw>>({
      method: "GET",
      path,
      query: { limit: clampLimit(params.limit) },
    });

    if (epoch !== startEpoch) {
      return;
    }

    if (result.ok) {
      availability.noteRead({ ok: true });
      const items = result.value.items.map(map);
      publishChannel(channel, {
        status: items.length === 0 ? "empty" : "ready",
        items,
        cursor: result.value.nextCursor,
        error: null,
        fromBackup: false,
      });
      return;
    }

    availability.noteRead({ ok: false, kind: result.kind });

    if (result.kind === "unreachable") {
      const fallback = readBackup?.();
      if (fallback !== undefined && fallback !== null) {
        publishChannel(channel, {
          ...fallback,
          error: toResourceError(result),
        });
        return;
      }
      publishChannel(channel, {
        status: "offline",
        items: [],
        cursor: null,
        error: toResourceError(result),
        fromBackup: false,
      });
      return;
    }

    publishChannel(channel, {
      status: "error",
      items: [],
      cursor: null,
      error: toResourceError(result),
      fromBackup: false,
    });
  }

  async function loadMorePagedList<Raw, Mapped>(params: {
    lockKey: string;
    channel: ResourceChannel<ResourceSnapshot<Mapped>>;
    path: string;
    limit?: number;
    map: (item: Raw) => Mapped;
    idOf: (item: Mapped) => string;
  }): Promise<void> {
    const cursor = params.channel.snapshot.cursor;
    if (cursor === null || inFlightLoadMore.has(params.lockKey)) {
      return;
    }

    inFlightLoadMore.add(params.lockKey);
    const startEpoch = epoch;

    try {
      const result = await api.request<CursorPage<Raw>>({
        method: "GET",
        path: params.path,
        query: {
          cursor,
          limit: clampLimit(params.limit),
        },
      });

      if (epoch !== startEpoch) {
        return;
      }

      if (result.ok) {
        availability.noteRead({ ok: true });
        const incoming = result.value.items.map(params.map);
        const merged = mergeUniqueById(
          params.channel.snapshot.items,
          incoming,
          params.idOf,
        );
        publishChannel(params.channel, {
          status: merged.length === 0 ? "empty" : "ready",
          items: merged,
          cursor: result.value.nextCursor,
          error: null,
          fromBackup: false,
        });
        return;
      }

      availability.noteRead({ ok: false, kind: result.kind });

      // BR3.5: un cursor rechazado (422) o un fallo de página siguiente no
      // borra lo ya leído ni limpia el cursor vigente.
      publishChannel(params.channel, {
        ...params.channel.snapshot,
        error: toResourceError(result),
      });
    } finally {
      inFlightLoadMore.delete(params.lockKey);
    }
  }

  function mapAllOpinions(
    transform: (opinion: AppOpinion) => AppOpinion,
  ): void {
    if (feedChannel.snapshot.items.length > 0) {
      publishChannel(feedChannel, {
        ...feedChannel.snapshot,
        items: feedChannel.snapshot.items.map(transform),
      });
    }

    for (const entry of workChannels.values()) {
      if (entry.channel.snapshot.items.length > 0) {
        publishChannel(entry.channel, {
          ...entry.channel.snapshot,
          items: entry.channel.snapshot.items.map(transform),
        });
      }
    }

    for (const channel of opinionChannels.values()) {
      if (channel.snapshot.item !== null) {
        publishChannel(channel, {
          ...channel.snapshot,
          item: transform(channel.snapshot.item),
        });
      }
    }
  }

  function replaceOpinionEverywhere(updated: AppOpinion): void {
    mapAllOpinions((item) =>
      item.opinionId === updated.opinionId ? updated : item,
    );

    const detail = opinionChannels.get(updated.opinionId);
    if (detail !== undefined) {
      publishChannel(detail, {
        status: "ready",
        item: updated,
        error: null,
        fromBackup: false,
      });
    }
  }

  function insertOpinionEverywhere(created: AppOpinion): void {
    if (feedChannel.listeners.size > 0 || !feedChannel.snapshot.fromBackup) {
      const existing = feedChannel.snapshot.items;
      const without = existing.filter(
        (item) => item.opinionId !== created.opinionId,
      );
      publishChannel(feedChannel, {
        ...feedChannel.snapshot,
        status: "ready",
        items: [created, ...without],
        error: null,
        fromBackup: false,
      });
    }

    const wKey = workKey({
      type: created.workType,
      externalId: created.workId,
    });
    const workEntry = workChannels.get(wKey);
    if (workEntry !== undefined) {
      const existing = workEntry.channel.snapshot.items;
      const without = existing.filter(
        (item) => item.opinionId !== created.opinionId,
      );
      publishChannel(workEntry.channel, {
        ...workEntry.channel.snapshot,
        status: "ready",
        items: [created, ...without],
        error: null,
        fromBackup: false,
      });
    }

    const detail = opinionChannels.get(created.opinionId);
    if (detail !== undefined) {
      publishChannel(detail, {
        status: "ready",
        item: created,
        error: null,
        fromBackup: false,
      });
    }

    const authorProfile = profileChannels.get(handleKey(created.author.handle));
    if (
      authorProfile !== undefined &&
      authorProfile.channel.snapshot.item !== null
    ) {
      publishChannel(authorProfile.channel, {
        ...authorProfile.channel.snapshot,
        item: {
          ...authorProfile.channel.snapshot.item,
          opinionCount: authorProfile.channel.snapshot.item.opinionCount + 1,
        },
      });
    }
  }

  function reloadSubscribedBackupResources(): void {
    if (
      feedChannel.listeners.size > 0 &&
      (feedChannel.snapshot.fromBackup ||
        feedChannel.snapshot.status === "offline" ||
        feedChannel.snapshot.status === "error")
    ) {
      void gateway.loadFeed();
    }

    for (const [key, entry] of workChannels.entries()) {
      if (
        entry.channel.listeners.size > 0 &&
        (entry.channel.snapshot.fromBackup ||
          entry.channel.snapshot.status === "offline" ||
          entry.channel.snapshot.status === "error")
      ) {
        void gateway.loadWorkOpinions(parseWorkKey(key));
      }
    }

    for (const [opinionId, channel] of opinionChannels.entries()) {
      if (
        channel.listeners.size > 0 &&
        (channel.snapshot.fromBackup ||
          channel.snapshot.status === "offline" ||
          channel.snapshot.status === "error")
      ) {
        void gateway.loadOpinion(opinionId);
      }
    }

    for (const [opinionId, channel] of commentChannels.entries()) {
      if (
        channel.listeners.size > 0 &&
        (channel.snapshot.fromBackup ||
          channel.snapshot.status === "offline" ||
          channel.snapshot.status === "error")
      ) {
        void gateway.loadComments(opinionId);
      }
    }

    if (
      profileMeChannel.listeners.size > 0 &&
      (profileMeChannel.snapshot.fromBackup ||
        profileMeChannel.snapshot.status === "offline" ||
        profileMeChannel.snapshot.status === "error")
    ) {
      void gateway.loadProfileMe();
    }

    for (const entry of profileChannels.values()) {
      if (
        entry.channel.listeners.size > 0 &&
        (entry.channel.snapshot.fromBackup ||
          entry.channel.snapshot.status === "offline" ||
          entry.channel.snapshot.status === "error")
      ) {
        void gateway.loadProfile(entry.handle);
      }
    }

    for (const entry of followerChannels.values()) {
      if (
        entry.channel.listeners.size > 0 &&
        (entry.channel.snapshot.fromBackup ||
          entry.channel.snapshot.status === "offline" ||
          entry.channel.snapshot.status === "error")
      ) {
        void gateway.loadFollowers(entry.handle);
      }
    }

    for (const entry of followingChannels.values()) {
      if (
        entry.channel.listeners.size > 0 &&
        (entry.channel.snapshot.fromBackup ||
          entry.channel.snapshot.status === "offline" ||
          entry.channel.snapshot.status === "error")
      ) {
        void gateway.loadFollowing(entry.handle);
      }
    }
  }

  const detachAvailability = availability.subscribe((nextStatus) => {
    const wasOffline = previousStatus !== "online";
    previousStatus = nextStatus;
    if (wasOffline && nextStatus === "online") {
      reloadSubscribedBackupResources();
    }
  });

  const gateway: ContentGateway = {
    setViewer(nextViewer) {
      const changed =
        (viewer?.userId ?? null) !== (nextViewer?.userId ?? null);
      viewer = nextViewer;
      if (changed) {
        gateway.reset();
      }
    },

    reset() {
      epoch += 1;
      inFlightLoadMore.clear();

      publishChannel(feedChannel, emptyListSnapshot());
      publishChannel(profileMeChannel, emptySingleSnapshot());

      for (const entry of workChannels.values()) {
        publishChannel(entry.channel, emptyListSnapshot());
      }
      for (const channel of opinionChannels.values()) {
        publishChannel(channel, emptySingleSnapshot());
      }
      for (const channel of commentChannels.values()) {
        publishChannel(channel, emptyListSnapshot());
      }
      for (const entry of profileChannels.values()) {
        publishChannel(entry.channel, emptySingleSnapshot());
      }
      for (const entry of followerChannels.values()) {
        publishChannel(entry.channel, emptyListSnapshot());
      }
      for (const entry of followingChannels.values()) {
        publishChannel(entry.channel, emptyFollowingSnapshot());
      }
    },

    dispose() {
      detachAvailability();
    },

    getFeedSnapshot() {
      return feedChannel.snapshot;
    },

    subscribeFeed(listener) {
      feedChannel.listeners.add(listener);
      listener(feedChannel.snapshot);
      return () => {
        feedChannel.listeners.delete(listener);
      };
    },

    loadFeed(limit) {
      return loadPagedList<ApiOpinionView, AppOpinion>({
        channel: feedChannel,
        path: "/feed",
        limit,
        map: toAppOpinion,
        readBackup: readBackupFeed,
      });
    },

    loadMoreFeed(limit) {
      return loadMorePagedList<ApiOpinionView, AppOpinion>({
        lockKey: "feed",
        channel: feedChannel,
        path: "/feed",
        limit,
        map: toAppOpinion,
        idOf: (item) => item.opinionId,
      });
    },

    getWorkSnapshot(work) {
      return getWorkChannel(work).snapshot;
    },

    subscribeWork(work, listener) {
      const channel = getWorkChannel(work);
      channel.listeners.add(listener);
      listener(channel.snapshot);
      return () => {
        channel.listeners.delete(listener);
      };
    },

    loadWorkOpinions(work, limit) {
      const channel = getWorkChannel(work);
      return loadPagedList<ApiOpinionView, AppOpinion>({
        channel,
        path: `/works/${encodeURIComponent(work.type)}/${encodeURIComponent(work.externalId)}/opinions`,
        limit,
        map: toAppOpinion,
        readBackup: () => readBackupWork(work),
      });
    },

    loadMoreWorkOpinions(work, limit) {
      const channel = getWorkChannel(work);
      return loadMorePagedList<ApiOpinionView, AppOpinion>({
        lockKey: `work:${workKey(work)}`,
        channel,
        path: `/works/${encodeURIComponent(work.type)}/${encodeURIComponent(work.externalId)}/opinions`,
        limit,
        map: toAppOpinion,
        idOf: (item) => item.opinionId,
      });
    },

    getOpinionSnapshot(opinionId) {
      return getOpinionChannel(opinionId).snapshot;
    },

    subscribeOpinion(opinionId, listener) {
      const channel = getOpinionChannel(opinionId);
      channel.listeners.add(listener);
      listener(channel.snapshot);
      return () => {
        channel.listeners.delete(listener);
      };
    },

    async loadOpinion(opinionId) {
      const startEpoch = epoch;
      const channel = getOpinionChannel(opinionId);
      if (channel.snapshot.item === null && channel.snapshot.status !== "loading") {
        publishChannel(channel, {
          ...channel.snapshot,
          status: "loading",
          error: null,
        });
      }

      const result = await api.request<ApiOpinionView>({
        method: "GET",
        path: `/opinions/${encodeURIComponent(opinionId)}`,
      });

      if (epoch !== startEpoch) {
        return;
      }

      if (result.ok) {
        availability.noteRead({ ok: true });
        publishChannel(channel, {
          status: "ready",
          item: toAppOpinion(result.value),
          error: null,
          fromBackup: false,
        });
        return;
      }

      availability.noteRead({ ok: false, kind: result.kind });

      if (result.kind === "unreachable") {
        const fallback = readBackupOpinion(opinionId);
        if (fallback !== null) {
          publishChannel(channel, {
            ...fallback,
            error: toResourceError(result),
          });
          return;
        }
        publishChannel(channel, {
          status: "offline",
          item: null,
          error: toResourceError(result),
          fromBackup: false,
        });
        return;
      }

      publishChannel(channel, {
        status: "error",
        item: null,
        error: toResourceError(result),
        fromBackup: false,
      });
    },

    getCommentsSnapshot(opinionId) {
      return getCommentsChannel(opinionId).snapshot;
    },

    subscribeComments(opinionId, listener) {
      const channel = getCommentsChannel(opinionId);
      channel.listeners.add(listener);
      listener(channel.snapshot);
      return () => {
        channel.listeners.delete(listener);
      };
    },

    loadComments(opinionId, limit) {
      const channel = getCommentsChannel(opinionId);
      return loadPagedList<ApiCommentView, AppComment>({
        channel,
        path: `/opinions/${encodeURIComponent(opinionId)}/comments`,
        limit,
        map: toAppComment,
        readBackup: () => readBackupComments(opinionId),
      });
    },

    loadMoreComments(opinionId, limit) {
      const channel = getCommentsChannel(opinionId);
      return loadMorePagedList<ApiCommentView, AppComment>({
        lockKey: `comments:${opinionId}`,
        channel,
        path: `/opinions/${encodeURIComponent(opinionId)}/comments`,
        limit,
        map: toAppComment,
        idOf: (item) => item.commentId,
      });
    },

    getProfileMeSnapshot() {
      return profileMeChannel.snapshot;
    },

    subscribeProfileMe(listener) {
      profileMeChannel.listeners.add(listener);
      listener(profileMeChannel.snapshot);
      return () => {
        profileMeChannel.listeners.delete(listener);
      };
    },

    async loadProfileMe() {
      const startEpoch = epoch;
      if (
        profileMeChannel.snapshot.item === null &&
        profileMeChannel.snapshot.status !== "loading"
      ) {
        publishChannel(profileMeChannel, {
          ...profileMeChannel.snapshot,
          status: "loading",
          error: null,
        });
      }

      const result = await api.request<ApiUserView>({
        method: "GET",
        path: "/me",
      });

      if (epoch !== startEpoch) {
        return;
      }

      if (result.ok) {
        availability.noteRead({ ok: true });
        publishChannel(profileMeChannel, {
          status: "ready",
          item: toAppProfile(result.value),
          error: null,
          fromBackup: false,
        });
        return;
      }

      availability.noteRead({ ok: false, kind: result.kind });

      if (result.kind === "unreachable") {
        const fallback = readBackupProfileMe();
        if (fallback !== null) {
          publishChannel(profileMeChannel, {
            ...fallback,
            error: toResourceError(result),
          });
          return;
        }
        publishChannel(profileMeChannel, {
          status: "offline",
          item: null,
          error: toResourceError(result),
          fromBackup: false,
        });
        return;
      }

      publishChannel(profileMeChannel, {
        status: "error",
        item: null,
        error: toResourceError(result),
        fromBackup: false,
      });
    },

    getProfileSnapshot(handle) {
      return getProfileChannel(handle).snapshot;
    },

    subscribeProfile(handle, listener) {
      const channel = getProfileChannel(handle);
      channel.listeners.add(listener);
      listener(channel.snapshot);
      return () => {
        channel.listeners.delete(listener);
      };
    },

    async loadProfile(handle) {
      const startEpoch = epoch;
      const channel = getProfileChannel(handle);
      if (channel.snapshot.item === null && channel.snapshot.status !== "loading") {
        publishChannel(channel, {
          ...channel.snapshot,
          status: "loading",
          error: null,
        });
      }

      const result = await api.request<ApiAuthorDetailView>({
        method: "GET",
        path: `/users/${encodeURIComponent(handle)}`,
      });

      if (epoch !== startEpoch) {
        return;
      }

      if (result.ok) {
        availability.noteRead({ ok: true });
        publishChannel(channel, {
          status: "ready",
          item: toAppAuthorDetail(result.value),
          error: null,
          fromBackup: false,
        });
        return;
      }

      availability.noteRead({ ok: false, kind: result.kind });

      if (result.kind === "unreachable") {
        const fallback = readBackupProfile(handle);
        if (fallback !== null) {
          publishChannel(channel, {
            ...fallback,
            error: toResourceError(result),
          });
          return;
        }
        publishChannel(channel, {
          status: "offline",
          item: null,
          error: toResourceError(result),
          fromBackup: false,
        });
        return;
      }

      publishChannel(channel, {
        status: "error",
        item: null,
        error: toResourceError(result),
        fromBackup: false,
      });
    },

    getFollowersSnapshot(handle) {
      return getFollowersChannel(handle).snapshot;
    },

    subscribeFollowers(handle, listener) {
      const channel = getFollowersChannel(handle);
      channel.listeners.add(listener);
      listener(channel.snapshot);
      return () => {
        channel.listeners.delete(listener);
      };
    },

    loadFollowers(handle, limit) {
      const channel = getFollowersChannel(handle);
      return loadPagedList<ApiAuthorView, AppAuthor>({
        channel,
        path: `/users/${encodeURIComponent(handle)}/followers`,
        limit,
        map: toAppAuthor,
      });
    },

    loadMoreFollowers(handle, limit) {
      const channel = getFollowersChannel(handle);
      return loadMorePagedList<ApiAuthorView, AppAuthor>({
        lockKey: `followers:${handleKey(handle)}`,
        channel,
        path: `/users/${encodeURIComponent(handle)}/followers`,
        limit,
        map: toAppAuthor,
        idOf: (item) => item.authorId,
      });
    },

    getFollowingSnapshot(handle) {
      return getFollowingChannel(handle).snapshot;
    },

    subscribeFollowing(handle, listener) {
      const channel = getFollowingChannel(handle);
      channel.listeners.add(listener);
      listener(channel.snapshot);
      return () => {
        channel.listeners.delete(listener);
      };
    },

    async loadFollowing(handle) {
      const startEpoch = epoch;
      const channel = getFollowingChannel(handle);
      if (
        channel.snapshot.items.length === 0 &&
        channel.snapshot.status !== "loading"
      ) {
        publishChannel(channel, {
          ...channel.snapshot,
          status: "loading",
          error: null,
        });
      }

      const result = await api.request<ApiFollowingList>({
        method: "GET",
        path: `/users/${encodeURIComponent(handle)}/following`,
      });

      if (epoch !== startEpoch) {
        return;
      }

      if (result.ok) {
        availability.noteRead({ ok: true });
        const items = result.value.following.map(toAppAuthor);
        publishChannel(channel, {
          status: items.length === 0 ? "empty" : "ready",
          items,
          followingCount: result.value.followingCount,
          error: null,
          fromBackup: false,
        });
        return;
      }

      availability.noteRead({ ok: false, kind: result.kind });

      if (result.kind === "unreachable") {
        const fallback = readBackupFollowing(handle);
        if (fallback !== null) {
          publishChannel(channel, {
            ...fallback,
            error: toResourceError(result),
          });
          return;
        }
        publishChannel(channel, {
          status: "offline",
          items: [],
          followingCount: 0,
          error: toResourceError(result),
          fromBackup: false,
        });
        return;
      }

      publishChannel(channel, {
        status: "error",
        items: [],
        followingCount: 0,
        error: toResourceError(result),
        fromBackup: false,
      });
    },

    async publishOpinion({ work, rating, text }) {
      if (!availability.isWritable()) {
        return blockedWriteFailure();
      }

      const workIssue = validateWork(work);
      if (workIssue !== null) {
        return validationFailure(workIssue.field, workIssue.message);
      }

      const draftIssue = validateOpinionDraft({ rating, text });
      if (draftIssue !== null) {
        return validationFailure(draftIssue.field, draftIssue.message);
      }

      const result = await api.request<ApiOpinionView>({
        method: "POST",
        path: "/opinions",
        body: {
          work: {
            type: work.type,
            externalId: work.externalId,
            title: work.title,
            artist: work.artist,
          },
          rating,
          text,
        },
        fallbackMessage: "No pudimos publicar tu opinión. Vuelve a intentarlo.",
      });

      if (!result.ok) {
        return result;
      }

      const mapped = toAppOpinion(result.value);
      insertOpinionEverywhere(mapped);
      if (viewer !== null && drafts !== undefined) {
        drafts.clearOpinion(viewer.userId, work);
      }

      return { ok: true, status: result.status, value: mapped };
    },

    async editOpinion(opinionId, { rating, text }) {
      if (!availability.isWritable()) {
        return blockedWriteFailure();
      }

      const draftIssue = validateOpinionDraft({ rating, text });
      if (draftIssue !== null) {
        return validationFailure(draftIssue.field, draftIssue.message);
      }

      // `editOpinionBodySchema` es un `strictObject` sin `work`: la obra no se reenvía (BR4.1).
      const result = await api.request<ApiOpinionView>({
        method: "PATCH",
        path: `/opinions/${encodeURIComponent(opinionId)}`,
        body: { rating, text },
        fallbackMessage: "No pudimos guardar los cambios. Vuelve a intentarlo.",
      });

      if (!result.ok) {
        return result;
      }

      const mapped = toAppOpinion(result.value);
      replaceOpinionEverywhere(mapped);
      return { ok: true, status: result.status, value: mapped };
    },

    async toggleLike(opinionId, like) {
      if (!availability.isWritable()) {
        return blockedWriteFailure();
      }

      const result = await api.request<ToggleLikeResult>({
        method: like ? "PUT" : "DELETE",
        path: `/opinions/${encodeURIComponent(opinionId)}/like`,
        fallbackMessage: "No pudimos guardar tu me gusta.",
      });

      if (!result.ok) {
        return result;
      }

      mapAllOpinions((item) =>
        item.opinionId === result.value.opinionId
          ? {
              ...item,
              likeCount: result.value.likeCount,
              likedByMe: result.value.likedByMe,
            }
          : item,
      );

      return result;
    },

    async createComment(opinionId, { text, idempotencyKey }) {
      if (!availability.isWritable()) {
        return blockedWriteFailure();
      }

      const issue = validateCommentText(text);
      if (issue !== null) {
        return validationFailure(issue.field, issue.message);
      }

      const resolvedKey =
        idempotencyKey ??
        (viewer !== null && drafts !== undefined
          ? drafts.idempotencyKeyFor(viewer.userId, opinionId, text)
          : undefined);

      const body =
        resolvedKey === undefined
          ? { text }
          : { text, idempotencyKey: resolvedKey };

      const result = await api.request<ApiCommentView>({
        method: "POST",
        path: `/opinions/${encodeURIComponent(opinionId)}/comments`,
        body,
        fallbackMessage: "No pudimos enviar tu comentario.",
      });

      if (!result.ok) {
        return result;
      }

      const mapped = toAppComment(result.value);
      const channel = getCommentsChannel(opinionId);
      const alreadyPresent = channel.snapshot.items.some(
        (item) => item.commentId === mapped.commentId,
      );

      if (!alreadyPresent) {
        publishChannel(channel, {
          ...channel.snapshot,
          status: "ready",
          items: [mapped, ...channel.snapshot.items],
          error: null,
          fromBackup: false,
        });

        mapAllOpinions((item) =>
          item.opinionId === opinionId
            ? { ...item, commentCount: item.commentCount + 1 }
            : item,
        );
      }

      if (viewer !== null && drafts !== undefined) {
        drafts.clearComment(viewer.userId, opinionId);
      }

      return { ok: true, status: result.status, value: mapped };
    },

    async toggleFollow(handle, follow) {
      if (!availability.isWritable()) {
        return blockedWriteFailure();
      }

      const result = await api.request<ToggleFollowResult>({
        method: follow ? "PUT" : "DELETE",
        path: `/users/${encodeURIComponent(handle)}/follow`,
        fallbackMessage: "No pudimos guardar tu seguimiento.",
      });

      if (!result.ok) {
        return result;
      }

      const normalizedTarget = handleKey(handle);
      const matchesTarget = (author: AppAuthor): boolean =>
        author.authorId === result.value.authorId ||
        handleKey(author.handle) === normalizedTarget;

      mapAllOpinions((item) =>
        matchesTarget(item.author)
          ? {
              ...item,
              author: {
                ...item.author,
                followedByMe: result.value.followedByMe,
              },
            }
          : item,
      );

      for (const channel of commentChannels.values()) {
        if (channel.snapshot.items.some((item) => matchesTarget(item.author))) {
          publishChannel(channel, {
            ...channel.snapshot,
            items: channel.snapshot.items.map((item) =>
              matchesTarget(item.author)
                ? {
                    ...item,
                    author: {
                      ...item.author,
                      followedByMe: result.value.followedByMe,
                    },
                  }
                : item,
            ),
          });
        }
      }

      const targetProfile = profileChannels.get(normalizedTarget);
      if (
        targetProfile !== undefined &&
        targetProfile.channel.snapshot.item !== null
      ) {
        publishChannel(targetProfile.channel, {
          ...targetProfile.channel.snapshot,
          item: {
            ...targetProfile.channel.snapshot.item,
            followedByMe: result.value.followedByMe,
          },
        });
      }

      if (viewer?.handle !== undefined) {
        const ownProfile = profileChannels.get(handleKey(viewer.handle));
        if (
          ownProfile !== undefined &&
          ownProfile.channel.snapshot.item !== null
        ) {
          publishChannel(ownProfile.channel, {
            ...ownProfile.channel.snapshot,
            item: {
              ...ownProfile.channel.snapshot.item,
              followingCount: result.value.viewerFollowingCount,
            },
          });
        }
      }

      return result;
    },

    async updateProfile(patch) {
      if (!availability.isWritable()) {
        return blockedWriteFailure();
      }

      const issue = validateProfilePatch(patch);
      if (issue !== null) {
        return validationFailure(issue.field, issue.message);
      }

      const result = await api.request<ApiUserView>({
        method: "PATCH",
        path: "/users/me",
        body: patch,
        fallbackMessage: "No pudimos guardar tu perfil. Vuelve a intentarlo.",
      });

      if (!result.ok) {
        return result;
      }

      const mapped = toAppProfile(result.value);
      publishChannel(profileMeChannel, {
        status: "ready",
        item: mapped,
        error: null,
        fromBackup: false,
      });

      const targetProfile = profileChannels.get(handleKey(mapped.handle));
      if (
        targetProfile !== undefined &&
        targetProfile.channel.snapshot.item !== null
      ) {
        publishChannel(targetProfile.channel, {
          ...targetProfile.channel.snapshot,
          item: {
            ...targetProfile.channel.snapshot.item,
            displayName: mapped.displayName,
          },
        });
      }

      mapAllOpinions((item) =>
        item.author.authorId === mapped.id
          ? {
              ...item,
              author: {
                ...item.author,
                displayName: mapped.displayName,
              },
            }
          : item,
      );

      return { ok: true, status: result.status, value: mapped };
    },

    async deleteAccount() {
      if (!availability.isWritable()) {
        return blockedWriteFailure();
      }

      const result = await api.request<undefined>({
        method: "DELETE",
        path: "/users/me",
        fallbackMessage: "No pudimos borrar tu cuenta. Vuelve a intentarlo.",
      });

      if (!result.ok) {
        return result;
      }

      gateway.reset();
      return { ok: true, status: result.status, value: undefined };
    },
  };

  return gateway;
}
