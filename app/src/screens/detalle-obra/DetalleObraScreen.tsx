/**
 * El contenedor del detalle de obra (BR8.1–BR8.12, WF-U5-05, BR6.3, BR6.6).
 */
import type { AppSession } from "@melodify/app-session";
import { useGlobalServices } from "@melodify/app-shell";
import type { Catalog, WorkView } from "@melodify/catalog";
import type { ContentStore } from "@melodify/content-store";
import { useCallback, useEffect } from "react";

import { logger, type AppLogger } from "../../bootstrap/logger";
import type { ContentGateway } from "../../data/content-gateway";
import type { ServiceAvailability } from "../../data/service-availability";
import {
  useCardActions,
  useGatewayCardActions,
} from "../../state/useCardActions";
import { useNetwork } from "../../state/useNetwork";
import { useServiceAvailability } from "../../state/useServiceAvailability";
import { useViewerId } from "../../state/useViewerId";
import type { ScreenDependencies } from "../dependencies";
import { DetalleObraView } from "./DetalleObraView";
import {
  useDetalleObra,
  useGatewayDetalleObra,
} from "./useDetalleObra";

export interface DetalleObraScreenProps extends ScreenDependencies {
  work: { workId: string; data?: WorkView };
}

const NO_ACTION = () => undefined;
const NO_ACTIONS = () => ({});

export function DetalleObraScreen({
  work,
  session,
  content,
  catalog,
  gateway,
  availability,
  log = logger,
}: DetalleObraScreenProps) {
  if (
    session === undefined ||
    catalog === undefined ||
    (gateway === undefined && content === undefined)
  ) {
    return (
      <DetalleObraView
        status="loading"
        work={null}
        coverUrl={null}
        average={0}
        opinionCount={0}
        own={null}
        others={[]}
        actionsFor={NO_ACTIONS}
        online
        onRetry={NO_ACTION}
        onRetryCovers={NO_ACTION}
        onCreateOpinion={NO_ACTION}
      />
    );
  }

  if (gateway !== undefined) {
    return (
      <DetalleObraGatewayConnected
        workId={work.workId}
        data={work.data}
        session={session}
        gateway={gateway}
        catalog={catalog}
        availability={availability}
      />
    );
  }

  return (
    <DetalleObraConnected
      workId={work.workId}
      data={work.data}
      session={session}
      content={content!}
      catalog={catalog}
      log={log}
    />
  );
}

interface DetalleObraGatewayConnectedProps {
  workId: string;
  data?: WorkView;
  session: AppSession;
  gateway: ContentGateway;
  catalog: Catalog;
  availability?: ServiceAvailability;
}

function DetalleObraGatewayConnected({
  workId,
  data,
  session,
  gateway,
  catalog,
  availability,
}: DetalleObraGatewayConnectedProps) {
  const viewerId = useViewerId(session);
  const online = useNetwork();
  const { available, retrying, retryService } =
    useServiceAvailability(availability);
  const {
    status,
    work: resolvedWork,
    workView: resolvedWorkView,
    own,
    others,
    ownView,
    otherViews,
    average,
    opinionCount,
    cursor,
    loadMoreError,
    cover,
    retry,
    loadMore,
  } = useGatewayDetalleObra(workId, viewerId, gateway, catalog, online, data);
  const global = useGlobalServices();
  const cardActionsFor = useGatewayCardActions(gateway, viewerId, availability);

  const actionsFor = useCallback(
    (opinionId: string) => {
      if (ownView !== null && ownView.opinionId === opinionId) {
        return cardActionsFor(ownView);
      }
      const view = otherViews.find((item) => item.opinionId === opinionId);
      return view === undefined ? {} : cardActionsFor(view);
    },
    [ownView, otherViews, cardActionsFor],
  );

  useEffect(() => {
    global.setHeader({ title: "Detalle de obra" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <DetalleObraView
      status={status}
      work={resolvedWork}
      coverUrl={cover.kind === "url" ? cover.value : null}
      average={average}
      opinionCount={opinionCount}
      own={own}
      others={others}
      actionsFor={actionsFor}
      online={online}
      onRetry={retry}
      onRetryCovers={() => catalog.retryCovers()}
      onCreateOpinion={() =>
        global.openCreate({
          workId,
          ...(resolvedWorkView === null ? {} : { data: resolvedWorkView }),
        })
      }
      serviceAvailable={available}
      serviceRetrying={retrying}
      onRetryService={retryService}
      cursor={cursor}
      loadMoreError={loadMoreError}
      onLoadMore={loadMore}
      emptyText="Todavía no hay opiniones de esta obra."
      createLabel="Publicar la primera opinión"
    />
  );
}

interface DetalleObraConnectedProps {
  workId: string;
  data?: WorkView;
  session: AppSession;
  content: ContentStore;
  catalog: Catalog;
  log: AppLogger;
}

function DetalleObraConnected({
  workId,
  data,
  session,
  content,
  catalog,
  log,
}: DetalleObraConnectedProps) {
  const viewerId = useViewerId(session);
  const online = useNetwork();
  const {
    status,
    work: resolvedWork,
    workView: resolvedWorkView,
    own,
    others,
    ownView,
    otherViews,
    average,
    opinionCount,
    cover,
    retry,
  } = useDetalleObra(workId, viewerId, content, catalog, online, log, data);
  const global = useGlobalServices();
  const cardActionsFor = useCardActions(content, viewerId);

  const actionsFor = useCallback(
    (opinionId: string) => {
      if (ownView !== null && ownView.opinionId === opinionId) {
        return cardActionsFor(ownView);
      }
      const view = otherViews.find((item) => item.opinionId === opinionId);
      return view === undefined ? {} : cardActionsFor(view);
    },
    [ownView, otherViews, cardActionsFor],
  );

  useEffect(() => {
    global.setHeader({ title: "Detalle de obra" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <DetalleObraView
      status={status}
      work={resolvedWork}
      coverUrl={cover.kind === "url" ? cover.value : null}
      average={average}
      opinionCount={opinionCount}
      own={own}
      others={others}
      actionsFor={actionsFor}
      online={online}
      onRetry={retry}
      onRetryCovers={() => catalog.retryCovers()}
      onCreateOpinion={() =>
        global.openCreate({
          workId,
          ...(resolvedWorkView === null ? {} : { data: resolvedWorkView }),
        })
      }
    />
  );
}
