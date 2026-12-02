/**
 * El contenido que ve Inicio (NFR8.4, BR3.1–BR3.5, BR5.1): soporta tanto el
 * modelo suscrito remoto (`ContentGateway`) con paginación por cursor y respaldo
 * `offline`, como el almacén local síncrono (`ContentStore`).
 */
import type {
  ContentSnapshot,
  ContentStore,
  OpinionView,
} from "@melodify/content-store";
import { useCallback, useEffect, useState } from "react";

import { logger, type AppLogger } from "../bootstrap/logger";
import type { ContentGateway } from "../data/content-gateway";
import type {
  AppOpinion,
  ResourceError,
  ResourceSnapshot,
  ResourceStatus,
} from "../data/types";

export type ContentStatus = "loading" | "ready" | "error";

export interface ContentState {
  status: ContentStatus;
  opinions: OpinionView[];
  revision: number;
  retry: () => void;
}

export interface GatewayFeedState {
  status: ResourceStatus;
  opinions: AppOpinion[];
  cursor: string | null;
  error: ResourceError | null;
  fromBackup: boolean;
  retry: () => void;
  loadMore: () => void;
}

interface Snapshot {
  status: ContentStatus;
  opinions: OpinionView[];
  revision: number;
}

const LOADING: Snapshot = { status: "loading", opinions: [], revision: 0 };

const GATEWAY_LOADING: ResourceSnapshot<AppOpinion> = {
  status: "loading",
  items: [],
  cursor: null,
  error: null,
  fromBackup: false,
};

export function useGatewayFeed(
  viewerId: string | null,
  gateway: ContentGateway,
): GatewayFeedState {
  const [snapshot, setSnapshot] = useState<ResourceSnapshot<AppOpinion>>(() =>
    gateway.getFeedSnapshot(),
  );

  useEffect(() => {
    if (viewerId === null) {
      return undefined;
    }

    const unsubscribe = gateway.subscribeFeed(setSnapshot);
    void gateway.loadFeed();
    return unsubscribe;
  }, [viewerId, gateway]);

  const retry = useCallback(() => {
    void gateway.loadFeed();
  }, [gateway]);

  const loadMore = useCallback(() => {
    void gateway.loadMoreFeed();
  }, [gateway]);

  const effective = viewerId === null ? GATEWAY_LOADING : snapshot;

  return {
    status: effective.status,
    opinions: effective.items,
    cursor: effective.cursor,
    error: effective.error,
    fromBackup: effective.fromBackup,
    retry,
    loadMore,
  };
}

export function useContent(
  viewerId: string | null,
  content: ContentStore,
  log: AppLogger = logger,
): ContentState {
  const [attempt, setAttempt] = useState(0);
  const [snapshot, setSnapshot] = useState<Snapshot>(LOADING);

  useEffect(() => {
    if (viewerId === null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSnapshot(LOADING);
      return undefined;
    }

    let active = true;
    setSnapshot(LOADING);

    const apply = (next: ContentSnapshot): void => {
      if (!active) {
        return;
      }
      setSnapshot({
        status: "ready",
        opinions: next.opinions,
        revision: next.revision,
      });
    };

    const fail = (message: string): void => {
      log.error("CONTENT_SUBSCRIBE_FAILED", message);
      if (active) {
        setSnapshot({ status: "error", opinions: [], revision: 0 });
      }
    };

    let unsubscribe: (() => void) | null = null;

    try {
      const result = content.subscribeContent(viewerId, apply);

      if (!result.ok) {
        fail(result.message);
        return undefined;
      }
      unsubscribe = result.value;
    } catch {
      fail("la suscripción al contenido lanzó al establecerse");
      return undefined;
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [viewerId, content, attempt, log]);

  const retry = useCallback(() => {
    setAttempt((previous) => previous + 1);
  }, []);

  return { ...snapshot, retry };
}
