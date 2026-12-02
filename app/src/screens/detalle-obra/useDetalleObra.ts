/**
 * Los datos del detalle de obra (BR8.1–BR8.8, BR3.2–BR3.5, BR6.3, BR6.6):
 * soporta lectura paginada remota vía `ContentGateway` (`GET /works/:type/:externalId/opinions`)
 * con `externalId` opaco, además del almacén local `ContentStore`.
 */
import type { Catalog, CoverDecision, WorkView } from "@melodify/catalog";
import type { ContentStore, OpinionView } from "@melodify/content-store";
import type { OpinionCardModel } from "@melodify/design-system";
import { useCallback, useEffect, useMemo, useState } from "react";

import { logger, type AppLogger } from "../../bootstrap/logger";
import type { ContentGateway } from "../../data/content-gateway";
import type {
  AppOpinion,
  ResourceSnapshot,
  ResourceStatus,
  WorkTypeName,
} from "../../data/types";
import {
  appOpinionToCardModel,
  toOpinionCardModel,
} from "../../state/opinionCardModel";
import { averageRating } from "../../state/ratings";
import { useCatalog } from "../../state/useCatalog";
import type { ContentStatus } from "../../state/useContent";

export interface DetalleObraWork {
  workId: string;
  title: string;
  artist: string;
  workKind?: WorkView["workKind"];
}

export interface DetalleObraState {
  status: ContentStatus;
  work: DetalleObraWork | null;
  workView: WorkView | null;
  own: OpinionCardModel | null;
  others: OpinionCardModel[];
  ownView: OpinionView | null;
  otherViews: OpinionView[];
  average: number;
  opinionCount: number;
  cover: CoverDecision;
  retry: () => void;
}

export interface GatewayDetalleObraState {
  status: ResourceStatus;
  work: DetalleObraWork | null;
  workView: WorkView | null;
  own: OpinionCardModel | null;
  others: OpinionCardModel[];
  ownView: AppOpinion | null;
  otherViews: AppOpinion[];
  average: number;
  opinionCount: number;
  cursor: string | null;
  loadMoreError: string | null;
  cover: CoverDecision;
  retry: () => void;
  loadMore: () => void;
}

interface Snapshot {
  key: string;
  status: ContentStatus;
  work: WorkView | null;
  opinions: OpinionView[];
  opinionCount: number;
}

const GATEWAY_LOADING: ResourceSnapshot<AppOpinion> = {
  status: "loading",
  items: [],
  cursor: null,
  error: null,
  fromBackup: false,
};

function keyOf(
  workId: string,
  viewerId: string | null,
  attempt: number,
): string {
  return `${workId}|${viewerId ?? ""}|${attempt}`;
}

function loadingSnapshot(key: string): Snapshot {
  return {
    key,
    status: "loading",
    work: null,
    opinions: [],
    opinionCount: 0,
  };
}

function workTypeFromData(data?: WorkView): WorkTypeName {
  if (data?.workKind === "album") {
    return "album";
  }
  return "cancion";
}

export function useGatewayDetalleObra(
  workId: string,
  viewerId: string | null,
  gateway: ContentGateway,
  catalog: Catalog,
  online: boolean,
  data?: WorkView,
): GatewayDetalleObraState {
  const workType = workTypeFromData(data);
  const workRef = useMemo(
    () => ({ type: workType, externalId: workId }),
    [workType, workId],
  );
  const [snapshot, setSnapshot] = useState<ResourceSnapshot<AppOpinion>>(() =>
    gateway.getWorkSnapshot(workRef),
  );
  const catalogVersion = useCatalog(catalog);

  useEffect(() => {
    if (viewerId === null) {
      return undefined;
    }

    const unsubscribe = gateway.subscribeWork(workRef, setSnapshot);
    void gateway.loadWorkOpinions(workRef);
    return unsubscribe;
  }, [viewerId, gateway, workRef]);

  const currentSnapshot = viewerId === null ? GATEWAY_LOADING : snapshot;

  const cover = useMemo(
    () => catalog.coverFor(workId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, workId, catalogVersion, online],
  );

  const resolvedWork = useMemo<DetalleObraWork | null>(() => {
    const first = currentSnapshot.items[0];
    if (first !== undefined) {
      return {
        workId: first.workId,
        title: first.workTitle,
        artist: first.workArtist,
        workKind: first.workType === "album" ? "album" : "track",
      };
    }
    if (data?.workId === workId) {
      return {
        workId: data.workId,
        title: data.title,
        artist: data.artist,
        workKind: data.workKind,
      };
    }
    const found = catalog.getWork(workId);
    if (found.ok) {
      return {
        workId: found.value.workId,
        title: found.value.title,
        artist: found.value.artist,
        workKind: found.value.workKind,
      };
    }
    return null;
  }, [currentSnapshot.items, data, workId, catalog]);

  const workView = useMemo<WorkView | null>(() => {
    if (resolvedWork === null) {
      return null;
    }
    return {
      workId: resolvedWork.workId,
      title: resolvedWork.title,
      artist: resolvedWork.artist,
      coverUrl: cover.kind === "url" ? cover.value : null,
      origin: data?.origin ?? "sample",
      workKind: resolvedWork.workKind,
    };
  }, [resolvedWork, cover, data]);

  const { own, others, ownView, otherViews } = useMemo(() => {
    const ownCards: OpinionCardModel[] = [];
    const otherCards: OpinionCardModel[] = [];
    const ownViews: AppOpinion[] = [];
    const otherViewsList: AppOpinion[] = [];

    for (const opinion of currentSnapshot.items) {
      const card = appOpinionToCardModel({ opinion, cover });
      if (opinion.isOwn) {
        ownCards.push(card);
        ownViews.push(opinion);
      } else {
        otherCards.push(card);
        otherViewsList.push(opinion);
      }
    }

    return {
      own: ownCards[0] ?? null,
      others: otherCards,
      ownView: ownViews[0] ?? null,
      otherViews: otherViewsList,
    };
  }, [currentSnapshot.items, cover]);

  const average = useMemo(
    () => averageRating(currentSnapshot.items.map((item) => item.rating)),
    [currentSnapshot.items],
  );

  const retry = useCallback(() => {
    void gateway.loadWorkOpinions(workRef);
  }, [gateway, workRef]);

  const loadMore = useCallback(() => {
    void gateway.loadMoreWorkOpinions(workRef);
  }, [gateway, workRef]);

  return {
    status: currentSnapshot.status,
    work: resolvedWork,
    workView,
    own,
    others,
    ownView,
    otherViews,
    average,
    opinionCount: currentSnapshot.items.length,
    cursor: currentSnapshot.cursor,
    loadMoreError:
      currentSnapshot.items.length > 0
        ? (currentSnapshot.error?.message ?? null)
        : null,
    cover,
    retry,
    loadMore,
  };
}

export function useDetalleObra(
  workId: string,
  viewerId: string | null,
  content: ContentStore,
  catalog: Catalog,
  online: boolean,
  log: AppLogger = logger,
  data?: WorkView,
): DetalleObraState {
  const [attempt, setAttempt] = useState(0);
  const key = keyOf(workId, viewerId, attempt);
  const [snapshot, setSnapshot] = useState<Snapshot>(() =>
    loadingSnapshot(key),
  );
  const catalogVersion = useCatalog(catalog);

  useEffect(() => {
    if (viewerId === null) {
      return undefined;
    }

    let active = true;
    let unsubscribe: (() => void) | null = null;

    const fail = (
      code: "CONTENT_READ_FAILED" | "CONTENT_SUBSCRIBE_FAILED",
      message: string,
      work: WorkView | null,
    ): void => {
      log.error(code, message);
      if (active) {
        setSnapshot({
          key,
          status: "error",
          work,
          opinions: [],
          opinionCount: 0,
        });
      }
    };

    const apply = (): void => {
      const work = catalog.getWork(workId);
      const fallback = data?.workId === workId ? data : null;
      const source = work.ok ? work.value : fallback;

      if (source === null) {
        fail(
          "CONTENT_READ_FAILED",
          work.ok ? "La obra no está disponible." : work.message,
          null,
        );
        return;
      }

      const identity: WorkView = source;
      const opinions = content.listOpinions({ workId, viewerId });

      if (!opinions.ok) {
        fail("CONTENT_READ_FAILED", opinions.message, identity);
        return;
      }

      if (active) {
        setSnapshot({
          key,
          status: "ready",
          work: identity,
          opinions: opinions.value,
          opinionCount: catalog.countOpinions(workId).count,
        });
      }
    };

    try {
      const result = content.subscribeContent(viewerId, apply);

      if (result.ok) {
        unsubscribe = result.value;
      } else {
        fail("CONTENT_SUBSCRIBE_FAILED", result.message, null);
      }
    } catch {
      fail(
        "CONTENT_SUBSCRIBE_FAILED",
        "la suscripción al contenido lanzó al establecerse",
        null,
      );
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [key, workId, viewerId, content, catalog, log, data]);

  const current = snapshot.key === key ? snapshot : loadingSnapshot(key);

  const cover = useMemo(
    () => catalog.coverFor(workId),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, workId, catalogVersion, online],
  );

  const { own, others, ownView, otherViews } = useMemo(() => {
    const own: OpinionCardModel[] = [];
    const others: OpinionCardModel[] = [];
    const ownViews: OpinionView[] = [];
    const otherViews: OpinionView[] = [];

    for (const opinion of current.opinions) {
      const card = toOpinionCardModel({ opinion, cover });
      if (opinion.isOwn) {
        own.push(card);
        ownViews.push(opinion);
      } else {
        others.push(card);
        otherViews.push(opinion);
      }
    }

    return {
      own: own[0] ?? null,
      others,
      ownView: ownViews[0] ?? null,
      otherViews,
    };
  }, [current.opinions, cover]);

  const average = useMemo(
    () => averageRating(current.opinions.map((opinion) => opinion.rating)),
    [current.opinions],
  );

  const retry = useCallback(() => {
    setAttempt((previous) => previous + 1);
  }, []);

  return {
    status: current.status,
    work: current.work,
    workView: current.work,
    own,
    others,
    ownView,
    otherViews,
    average,
    opinionCount: current.opinionCount,
    cover,
    retry,
  };
}
