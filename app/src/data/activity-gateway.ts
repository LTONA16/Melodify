/**
 * El adaptador de actividad pública (BR3.2–BR3.5, BR5.1, BR5.5, BR6.4).
 *
 * Consume `GET /users/:handle/activity` con paginación por cursor, traduce los
 * cinco `kind` del contrato descartando eventos sin sujeto válido, agrupa por
 * día natural del dispositivo y cae al respaldo `@melodify/activity` cuando el
 * servicio no responde, sin mutarlo ni mezclarlo con datos frescos.
 */
import type { ActivityFeed } from "@melodify/activity";
import type {
  ActivityView as ApiActivityView,
  CursorPage,
} from "@melodify/contracts";

import type { ApiClient } from "./api-client";
import { DEFAULT_PAGE_LIMIT, MAX_PAGE_LIMIT } from "./content-gateway";
import type { ServiceAvailability } from "./service-availability";
import type {
  ApiFailure,
  AppActivityEvent,
  AppActivityGroup,
  AppActivityKind,
  ResourceError,
  ResourceStatus,
} from "./types";
import { groupActivityByDay, toAppActivityEvents } from "./view-mapper";

export interface ActivitySnapshot {
  status: ResourceStatus;
  events: AppActivityEvent[];
  groups: AppActivityGroup[];
  cursor: string | null;
  error: ResourceError | null;
  fromBackup: boolean;
}

export interface ActivityGatewayOptions {
  api: Pick<ApiClient, "request">;
  availability: ServiceAvailability;
  backup?: ActivityFeed;
  now?: () => number;
}

export interface ActivityGateway {
  getSnapshot(handle: string): ActivitySnapshot;
  subscribe(
    handle: string,
    listener: (snapshot: ActivitySnapshot) => void,
  ): () => void;
  load(handle: string, limit?: number): Promise<void>;
  loadMore(handle: string, limit?: number): Promise<void>;
  retry(handle: string, limit?: number): Promise<void>;
  reset(): void;
  dispose(): void;
}

function clampLimit(limit?: number): number {
  if (limit === undefined || !Number.isFinite(limit)) {
    return DEFAULT_PAGE_LIMIT;
  }
  return Math.max(1, Math.min(MAX_PAGE_LIMIT, Math.floor(limit)));
}

function handleKey(handle: string): string {
  return handle.trim().toLowerCase();
}

function emptySnapshot(): ActivitySnapshot {
  return {
    status: "loading",
    events: [],
    groups: [],
    cursor: null,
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

const BACKUP_KIND_MAP: Record<string, AppActivityKind> = {
  ownOpinion: "opinionCreated",
  likeReceived: "opinionLiked",
  commentReceived: "opinionCommented",
};

function mergeUniqueEvents(
  existing: readonly AppActivityEvent[],
  incoming: readonly AppActivityEvent[],
): AppActivityEvent[] {
  const seen = new Set(existing.map((item) => item.eventId));
  const merged = [...existing];
  for (const event of incoming) {
    if (!seen.has(event.eventId)) {
      seen.add(event.eventId);
      merged.push(event);
    }
  }
  return merged;
}

interface Channel {
  handle: string;
  snapshot: ActivitySnapshot;
  listeners: Set<(snapshot: ActivitySnapshot) => void>;
}

export function createActivityGateway(
  options: ActivityGatewayOptions,
): ActivityGateway {
  const { api, availability, backup } = options;
  const now = options.now ?? (() => Date.now());
  const channels = new Map<string, Channel>();
  const inFlightLoadMore = new Set<string>();
  let epoch = 0;
  let previousStatus = availability.getStatus();

  function getChannel(handle: string): Channel {
    const key = handleKey(handle);
    let channel = channels.get(key);
    if (channel === undefined) {
      channel = {
        handle,
        snapshot: emptySnapshot(),
        listeners: new Set(),
      };
      channels.set(key, channel);
    }
    return channel;
  }

  function publish(channel: Channel, next: ActivitySnapshot): void {
    channel.snapshot = next;
    for (const listener of [...channel.listeners]) {
      listener(next);
    }
  }

  function mapBackupView(
    view: ReturnType<ActivityFeed["getActivity"]>,
  ): ActivitySnapshot | null {
    if (view.status === "error" || view.status === "loading") {
      return null;
    }

    const events: AppActivityEvent[] = [];
    const groups: AppActivityGroup[] = [];

    for (const group of view.groups ?? []) {
      const mappedEvents: AppActivityEvent[] = [];
      for (const item of group.events) {
        const kind = BACKUP_KIND_MAP[item.kind];
        if (kind === undefined) {
          continue;
        }
        const mapped: AppActivityEvent = {
          eventId: item.eventId,
          kind,
          opinionId: item.opinionId,
          workTitle: item.workTitle,
          createdAt: item.createdAt,
          ...(item.actorHandle === undefined
            ? {}
            : { subjectHandle: item.actorHandle }),
        };
        events.push(mapped);
        mappedEvents.push(mapped);
      }
      if (mappedEvents.length > 0) {
        groups.push({
          day: group.day,
          label: group.label,
          events: mappedEvents,
        });
      }
    }

    return {
      status: "offline",
      events,
      groups,
      cursor: null,
      error: null,
      fromBackup: true,
    };
  }

  async function readBackup(
    startEpoch: number,
  ): Promise<ActivitySnapshot | null> {
    if (backup === undefined) {
      return null;
    }

    const immediate = mapBackupView(backup.getActivity());
    if (immediate !== null) {
      return immediate;
    }

    return new Promise<ActivitySnapshot | null>((resolve) => {
      let settled = false;
      let detach: (() => void) | null = null;
      const finish = (value: ActivitySnapshot | null): void => {
        if (settled) {
          return;
        }
        settled = true;
        detach?.();
        resolve(value);
      };

      detach = backup.subscribeActivity((view) => {
        if (epoch !== startEpoch || availability.getStatus() === "online") {
          finish(null);
          return;
        }
        if (view.status === "loading") {
          return;
        }
        finish(mapBackupView(view));
      });

      if (settled) {
        detach();
      }
    });
  }

  const detachAvailability = availability.subscribe((nextStatus) => {
    const wasOffline = previousStatus !== "online";
    previousStatus = nextStatus;
    if (wasOffline && nextStatus === "online") {
      for (const channel of channels.values()) {
        if (
          channel.listeners.size > 0 &&
          (channel.snapshot.fromBackup ||
            channel.snapshot.status === "offline" ||
            channel.snapshot.status === "error")
        ) {
          void gateway.load(channel.handle);
        }
      }
    }
  });

  const gateway: ActivityGateway = {
    getSnapshot(handle) {
      return getChannel(handle).snapshot;
    },

    subscribe(handle, listener) {
      const channel = getChannel(handle);
      channel.listeners.add(listener);
      listener(channel.snapshot);
      return () => {
        channel.listeners.delete(listener);
      };
    },

    async load(handle, limit) {
      const startEpoch = epoch;
      const channel = getChannel(handle);

      if (
        channel.snapshot.events.length === 0 &&
        channel.snapshot.status !== "loading"
      ) {
        publish(channel, {
          ...channel.snapshot,
          status: "loading",
          error: null,
        });
      }

      const result = await api.request<CursorPage<ApiActivityView>>({
        method: "GET",
        path: `/users/${encodeURIComponent(handle)}/activity`,
        query: { limit: clampLimit(limit) },
      });

      if (epoch !== startEpoch) {
        return;
      }

      if (result.ok) {
        availability.noteRead({ ok: true });
        const events = toAppActivityEvents(result.value.items);
        const groups = groupActivityByDay(events, now());
        publish(channel, {
          status: groups.length === 0 ? "empty" : "ready",
          events,
          groups,
          cursor: result.value.nextCursor,
          error: null,
          fromBackup: false,
        });
        return;
      }

      availability.noteRead({ ok: false, kind: result.kind });

      if (result.kind === "unreachable") {
        const error = toResourceError(result);
        const fallback = await readBackup(startEpoch);
        if (epoch !== startEpoch) {
          return;
        }
        if (fallback !== null) {
          publish(channel, {
            ...fallback,
            error,
          });
          return;
        }
        publish(channel, {
          status: "offline",
          events: [],
          groups: [],
          cursor: null,
          error,
          fromBackup: false,
        });
        return;
      }

      publish(channel, {
        status: "error",
        events: [],
        groups: [],
        cursor: null,
        error: toResourceError(result),
        fromBackup: false,
      });
    },

    async loadMore(handle, limit) {
      const key = handleKey(handle);
      const channel = getChannel(handle);
      const cursor = channel.snapshot.cursor;

      if (cursor === null || inFlightLoadMore.has(key)) {
        return;
      }

      inFlightLoadMore.add(key);
      const startEpoch = epoch;

      try {
        const result = await api.request<CursorPage<ApiActivityView>>({
          method: "GET",
          path: `/users/${encodeURIComponent(handle)}/activity`,
          query: {
            cursor,
            limit: clampLimit(limit),
          },
        });

        if (epoch !== startEpoch) {
          return;
        }

        if (result.ok) {
          availability.noteRead({ ok: true });
          const incoming = toAppActivityEvents(result.value.items);
          const events = mergeUniqueEvents(channel.snapshot.events, incoming);
          const groups = groupActivityByDay(events, now());
          publish(channel, {
            status: groups.length === 0 ? "empty" : "ready",
            events,
            groups,
            cursor: result.value.nextCursor,
            error: null,
            fromBackup: false,
          });
          return;
        }

        availability.noteRead({ ok: false, kind: result.kind });
        publish(channel, {
          ...channel.snapshot,
          error: toResourceError(result),
        });
      } finally {
        inFlightLoadMore.delete(key);
      }
    },

    retry(handle, limit) {
      return gateway.load(handle, limit);
    },

    reset() {
      epoch += 1;
      inFlightLoadMore.clear();
      for (const channel of channels.values()) {
        publish(channel, emptySnapshot());
      }
    },

    dispose() {
      detachAvailability();
    },
  };

  return gateway;
}
