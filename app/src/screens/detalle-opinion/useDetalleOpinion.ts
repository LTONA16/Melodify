/**
 * El detalle de una opinión (F8, WF-U5-06): soporta lectura remota vía
 * `ContentGateway` (`GET /opinions/:id`) y el almacén local `ContentStore`.
 */
import type { Catalog, CoverDecision } from "@melodify/catalog";
import type { ContentStore, OpinionView } from "@melodify/content-store";
import { useCallback, useEffect, useMemo, useState } from "react";

import { logger, type AppLogger } from "../../bootstrap/logger";
import type { ContentGateway, SingleResourceSnapshot } from "../../data/content-gateway";
import type { AppOpinion, ResourceStatus } from "../../data/types";
import { averageRating } from "../../state/ratings";
import { useCatalog } from "../../state/useCatalog";
import type { ContentStatus } from "../../state/useContent";

export interface DetalleOpinionState {
  status: ContentStatus;
  opinion: OpinionView | null;
  workTitle: string;
  workArtist: string;
  average: number;
  opinionCount: number;
  cover: CoverDecision;
  retry: () => void;
}

export interface GatewayDetalleOpinionState {
  status: ResourceStatus;
  opinion: AppOpinion | null;
  workTitle: string;
  workArtist: string;
  average: number;
  opinionCount: number;
  cover: CoverDecision;
  retry: () => void;
}

interface Snapshot {
  key: string;
  status: ContentStatus;
  opinion: OpinionView | null;
  workTitle: string;
  workArtist: string;
  average: number;
  opinionCount: number;
}

const INITIAL_BLOCK: CoverDecision = { kind: "initialBlock", value: null };

const GATEWAY_LOADING: SingleResourceSnapshot<AppOpinion> = {
  status: "loading",
  item: null,
  error: null,
  fromBackup: false,
};

function keyOf(
  opinionId: string,
  viewerId: string | null,
  attempt: number,
): string {
  return `${opinionId}|${viewerId ?? ""}|${attempt}`;
}

function loadingSnapshot(key: string): Snapshot {
  return {
    key,
    status: "loading",
    opinion: null,
    workTitle: "",
    workArtist: "",
    average: 0,
    opinionCount: 0,
  };
}

export function useGatewayDetalleOpinion(
  opinionId: string,
  viewerId: string | null,
  gateway: ContentGateway,
  catalog: Catalog,
  online: boolean,
): GatewayDetalleOpinionState {
  const [snapshot, setSnapshot] = useState<SingleResourceSnapshot<AppOpinion>>(
    () => gateway.getOpinionSnapshot(opinionId),
  );
  const catalogVersion = useCatalog(catalog);

  useEffect(() => {
    if (viewerId === null) {
      return undefined;
    }

    const unsubscribe = gateway.subscribeOpinion(opinionId, setSnapshot);
    void gateway.loadOpinion(opinionId);
    return unsubscribe;
  }, [opinionId, viewerId, gateway]);

  const currentSnapshot = viewerId === null ? GATEWAY_LOADING : snapshot;
  const opinion = currentSnapshot.item;
  const workId = opinion?.workId ?? null;

  const cover = useMemo(
    () => (workId === null ? INITIAL_BLOCK : catalog.coverFor(workId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, workId, catalogVersion, online],
  );

  const retry = useCallback(() => {
    void gateway.loadOpinion(opinionId);
  }, [gateway, opinionId]);

  const workRef = useMemo(
    () =>
      opinion === null
        ? null
        : { type: opinion.workType, externalId: opinion.workId },
    [opinion],
  );

  const workItems = useMemo(
    () => (workRef === null ? [] : gateway.getWorkSnapshot(workRef).items),
    [gateway, workRef],
  );

  const average = useMemo(() => {
    if (opinion === null) {
      return 0;
    }
    if (workItems.length > 0) {
      return averageRating(workItems.map((item) => item.rating));
    }
    return opinion.rating;
  }, [opinion, workItems]);

  return {
    status: currentSnapshot.status,
    opinion,
    workTitle: opinion?.workTitle ?? "",
    workArtist: opinion?.workArtist ?? "",
    average,
    opinionCount: workItems.length > 0 ? workItems.length : opinion === null ? 0 : 1,
    cover,
    retry,
  };
}

export function useDetalleOpinion(
  opinionId: string,
  viewerId: string | null,
  content: ContentStore,
  catalog: Catalog,
  online: boolean,
  log: AppLogger = logger,
): DetalleOpinionState {
  const [attempt, setAttempt] = useState(0);
  const key = keyOf(opinionId, viewerId, attempt);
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

    const fail = (): void => {
      if (active) {
        setSnapshot({ ...loadingSnapshot(key), status: "error" });
      }
    };

    const apply = (): void => {
      const read = content.getOpinion({ opinionId, viewerId });

      if (!read.ok) {
        if (read.code !== 404) {
          log.error("CONTENT_READ_FAILED", read.message);
        }
        fail();
        return;
      }

      const opinion = read.value;
      const work = catalog.getWork(opinion.workId);
      const listed = content.listOpinions({ workId: opinion.workId, viewerId });

      if (active) {
        setSnapshot({
          key,
          status: "ready",
          opinion,
          workTitle: work.ok ? work.value.title : opinion.workTitle,
          workArtist: work.ok ? work.value.artist : opinion.workArtist,
          average: averageRating(
            listed.ok ? listed.value.map((item) => item.rating) : [opinion.rating],
          ),
          opinionCount: catalog.countOpinions(opinion.workId).count,
        });
      }
    };

    try {
      const result = content.subscribeContent(viewerId, apply);

      if (result.ok) {
        unsubscribe = result.value;
      } else {
        log.error("CONTENT_READ_FAILED", result.message);
        fail();
      }
    } catch {
      log.error(
        "CONTENT_READ_FAILED",
        "la suscripción al contenido lanzó al abrir la opinión",
      );
      fail();
    }

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [key, opinionId, viewerId, content, catalog, log]);

  const current = snapshot.key === key ? snapshot : loadingSnapshot(key);

  const workId = current.opinion?.workId ?? null;
  const cover = useMemo(
    () => (workId === null ? INITIAL_BLOCK : catalog.coverFor(workId)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, workId, catalogVersion, online],
  );

  const retry = useCallback(() => {
    setAttempt((previous) => previous + 1);
  }, []);

  return {
    status: current.status,
    opinion: current.opinion,
    workTitle: current.workTitle,
    workArtist: current.workArtist,
    average: current.average,
    opinionCount: current.opinionCount,
    cover,
    retry,
  };
}
