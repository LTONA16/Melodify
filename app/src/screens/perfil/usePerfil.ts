/**
 * El perfil propio y ajeno (F10, BR6.2): soporta tanto el modo remoto con
 * `ContentGateway` (`GET /me` + `GET /users/:handle` para el propio; solo
 * `GET /users/:handle` para un perfil ajeno) como el almacén local `ContentStore`.
 */
import type {
  AuthorDetailView,
  ContentStore,
  OpinionView,
} from "@melodify/content-store";
import { useCallback, useEffect, useState } from "react";

import { logger, type AppLogger } from "../../bootstrap/logger";
import type {
  ContentGateway,
  SingleResourceSnapshot,
} from "../../data/content-gateway";
import type {
  AppAuthorDetail,
  AppProfile,
  ResourceStatus,
} from "../../data/types";
import type { ContentStatus } from "../../state/useContent";

export interface PerfilState {
  status: ContentStatus;
  author: AuthorDetailView | null;
  opinions: OpinionView[];
  retry: () => void;
}

export interface GatewayPerfilState {
  status: ResourceStatus;
  isOwnProfile: boolean;
  profile: AppProfile | null;
  detail: AppAuthorDetail | null;
  retry: () => void;
}

interface Snapshot {
  key: string;
  status: ContentStatus;
  author: AuthorDetailView | null;
  opinions: OpinionView[];
}

function keyOf(viewerId: string | null, attempt: number): string {
  return `${viewerId ?? ""}|${attempt}`;
}

function loadingSnapshot(key: string): Snapshot {
  return { key, status: "loading", author: null, opinions: [] };
}

const EMPTY_ME: SingleResourceSnapshot<AppProfile> = {
  status: "loading",
  item: null,
  error: null,
  fromBackup: false,
};

const EMPTY_DETAIL: SingleResourceSnapshot<AppAuthorDetail> = {
  status: "loading",
  item: null,
  error: null,
  fromBackup: false,
};

export function useGatewayPerfil(
  viewerId: string | null,
  ownHandle: string | null,
  targetHandle: string | undefined,
  gateway: ContentGateway,
): GatewayPerfilState {
  const effectiveHandle = targetHandle ?? ownHandle;
  const isOwnProfile =
    targetHandle === undefined ||
    (ownHandle !== null &&
      targetHandle.trim().toLowerCase() === ownHandle.trim().toLowerCase());

  const [meSnap, setMeSnap] = useState<SingleResourceSnapshot<AppProfile>>(() =>
    isOwnProfile ? gateway.getProfileMeSnapshot() : EMPTY_ME,
  );
  const [detailSnap, setDetailSnap] = useState<
    SingleResourceSnapshot<AppAuthorDetail>
  >(() =>
    effectiveHandle === null
      ? EMPTY_DETAIL
      : gateway.getProfileSnapshot(effectiveHandle),
  );

  useEffect(() => {
    if (viewerId === null || !isOwnProfile) {
      return undefined;
    }

    const unsub = gateway.subscribeProfileMe(setMeSnap);
    void gateway.loadProfileMe();
    return unsub;
  }, [viewerId, isOwnProfile, gateway]);

  const activeMeSnap = viewerId === null || !isOwnProfile ? EMPTY_ME : meSnap;
  const resolvedHandle = isOwnProfile
    ? (activeMeSnap.item?.handle ?? ownHandle)
    : effectiveHandle;

  useEffect(() => {
    if (viewerId === null || resolvedHandle === null) {
      return undefined;
    }

    const unsub = gateway.subscribeProfile(resolvedHandle, setDetailSnap);
    void gateway.loadProfile(resolvedHandle);
    return unsub;
  }, [viewerId, resolvedHandle, gateway]);

  const activeDetailSnap =
    viewerId === null || resolvedHandle === null ? EMPTY_DETAIL : detailSnap;

  const retry = useCallback(() => {
    if (isOwnProfile) {
      void gateway.loadProfileMe();
    }
    if (resolvedHandle !== null) {
      void gateway.loadProfile(resolvedHandle);
    }
  }, [isOwnProfile, resolvedHandle, gateway]);

  let status: ResourceStatus = activeDetailSnap.status;
  if (isOwnProfile) {
    if (activeMeSnap.status === "error" || activeDetailSnap.status === "error") {
      status = "error";
    } else if (
      activeMeSnap.status === "offline" ||
      activeDetailSnap.status === "offline"
    ) {
      status = "offline";
    } else if (activeMeSnap.status === "loading") {
      status = "loading";
    } else if (activeMeSnap.status === "ready") {
      status =
        activeDetailSnap.status === "loading" ? "ready" : activeDetailSnap.status;
    }
  }

  return {
    status,
    isOwnProfile,
    profile: isOwnProfile ? activeMeSnap.item : null,
    detail: activeDetailSnap.item,
    retry,
  };
}

export function usePerfil(
  viewerId: string | null,
  content: ContentStore,
  log: AppLogger = logger,
): PerfilState {
  const [attempt, setAttempt] = useState(0);
  const key = keyOf(viewerId, attempt);
  const [snapshot, setSnapshot] = useState<Snapshot>(() =>
    loadingSnapshot(key),
  );

  useEffect(() => {
    if (viewerId === null) {
      return undefined;
    }

    let active = true;
    let unsubscribe: (() => void) | null = null;

    const fail = (message: string): void => {
      log.error("CONTENT_READ_FAILED", message);
      if (active) {
        setSnapshot({ ...loadingSnapshot(key), status: "error" });
      }
    };

    const apply = (): void => {
      const author = content.getAuthor({ authorId: viewerId, viewerId });

      if (!author.ok) {
        fail(author.message);
        return;
      }

      const following = content.listFollowing({
        authorId: viewerId,
        viewerId,
      });
      const listed = content.listOpinions({ viewerId, authorId: viewerId });

      if (!listed.ok) {
        fail(listed.message);
        return;
      }

      if (active) {
        setSnapshot({
          key,
          status: "ready",
          author: {
            ...author.value,
            followingCount: following.ok
              ? following.value.followingCount
              : author.value.followingCount,
          },
          opinions: listed.value,
        });
      }
    };

    try {
      const result = content.subscribeContent(viewerId, apply);

      if (result.ok) {
        unsubscribe = result.value;
      } else {
        fail(result.message);
      }
    } catch {
      fail("la suscripción al contenido lanzó al abrir el perfil");
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [key, viewerId, content, log]);

  const current = snapshot.key === key ? snapshot : loadingSnapshot(key);

  const retry = useCallback(() => {
    setAttempt((previous) => previous + 1);
  }, []);

  return {
    status: current.status,
    author: current.author,
    opinions: current.opinions,
    retry,
  };
}
