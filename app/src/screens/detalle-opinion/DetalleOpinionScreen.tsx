/**
 * El contenedor del detalle de opinión (F8, AC2.3.3, WF-U5-06).
 */
import type { AppSession } from "@melodify/app-session";
import { useGlobalServices } from "@melodify/app-shell";
import type { Catalog } from "@melodify/catalog";
import type { ContentStore } from "@melodify/content-store";
import { useEffect, useMemo } from "react";

import { logger, type AppLogger } from "../../bootstrap/logger";
import type { ContentGateway } from "../../data/content-gateway";
import type { ServiceAvailability } from "../../data/service-availability";
import {
  appOpinionToCardModel,
  toOpinionCardModel,
} from "../../state/opinionCardModel";
import {
  useCardActions,
  useGatewayCardActions,
} from "../../state/useCardActions";
import { useNetwork } from "../../state/useNetwork";
import { useServiceAvailability } from "../../state/useServiceAvailability";
import { useViewerId } from "../../state/useViewerId";
import type { ScreenDependencies } from "../dependencies";
import { DetalleOpinionView } from "./DetalleOpinionView";
import {
  useDetalleOpinion,
  useGatewayDetalleOpinion,
} from "./useDetalleOpinion";

export interface DetalleOpinionScreenProps extends ScreenDependencies {
  opinion: { opinionId: string };
}

const NO_ACTION = () => undefined;
const NO_ACTIONS = {};

export function DetalleOpinionScreen({
  opinion,
  session,
  content,
  catalog,
  gateway,
  availability,
  log = logger,
}: DetalleOpinionScreenProps) {
  if (
    session === undefined ||
    catalog === undefined ||
    (gateway === undefined && content === undefined)
  ) {
    return (
      <DetalleOpinionView
        status="loading"
        card={null}
        isOwn={false}
        actions={NO_ACTIONS}
        workTitle=""
        workArtist=""
        coverUrl={null}
        average={0}
        opinionCount={0}
        online
        onRetry={NO_ACTION}
        onRetryCovers={NO_ACTION}
      />
    );
  }

  if (gateway !== undefined) {
    return (
      <DetalleOpinionGatewayConnected
        opinionId={opinion.opinionId}
        session={session}
        gateway={gateway}
        catalog={catalog}
        availability={availability}
      />
    );
  }

  return (
    <DetalleOpinionConnected
      opinionId={opinion.opinionId}
      session={session}
      content={content!}
      catalog={catalog}
      log={log}
    />
  );
}

interface DetalleOpinionGatewayConnectedProps {
  opinionId: string;
  session: AppSession;
  gateway: ContentGateway;
  catalog: Catalog;
  availability?: ServiceAvailability;
}

function DetalleOpinionGatewayConnected({
  opinionId,
  session,
  gateway,
  catalog,
  availability,
}: DetalleOpinionGatewayConnectedProps) {
  const viewerId = useViewerId(session);
  const online = useNetwork();
  const { available, retrying, retryService } =
    useServiceAvailability(availability);
  const { status, opinion, workTitle, workArtist, average, opinionCount, cover, retry } =
    useGatewayDetalleOpinion(opinionId, viewerId, gateway, catalog, online);
  const global = useGlobalServices();

  useEffect(() => {
    global.setHeader({ title: "Detalle de opinión" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const card = useMemo(
    () =>
      opinion === null ? null : appOpinionToCardModel({ opinion, cover }),
    [opinion, cover],
  );
  const actionsFor = useGatewayCardActions(gateway, viewerId, availability);

  return (
    <DetalleOpinionView
      status={status}
      card={card}
      isOwn={opinion?.isOwn === true}
      actions={opinion === null ? NO_ACTIONS : actionsFor(opinion)}
      workTitle={workTitle}
      workArtist={workArtist}
      coverUrl={cover.kind === "url" ? cover.value : null}
      average={average}
      opinionCount={opinionCount}
      online={online}
      onRetry={retry}
      onRetryCovers={() => catalog.retryCovers()}
      serviceAvailable={available}
      serviceRetrying={retrying}
      onRetryService={retryService}
    />
  );
}

interface DetalleOpinionConnectedProps {
  opinionId: string;
  session: AppSession;
  content: ContentStore;
  catalog: Catalog;
  log: AppLogger;
}

function DetalleOpinionConnected({
  opinionId,
  session,
  content,
  catalog,
  log,
}: DetalleOpinionConnectedProps) {
  const viewerId = useViewerId(session);
  const online = useNetwork();
  const { status, opinion, workTitle, workArtist, average, opinionCount, cover, retry } =
    useDetalleOpinion(opinionId, viewerId, content, catalog, online, log);
  const global = useGlobalServices();

  useEffect(() => {
    global.setHeader({ title: "Detalle de opinión" });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const card = useMemo(
    () =>
      opinion === null ? null : toOpinionCardModel({ opinion, cover }),
    [opinion, cover],
  );
  const actionsFor = useCardActions(content, viewerId);

  return (
    <DetalleOpinionView
      status={status}
      card={card}
      isOwn={opinion?.isOwn === true}
      actions={opinion === null ? NO_ACTIONS : actionsFor(opinion)}
      workTitle={workTitle}
      workArtist={workArtist}
      coverUrl={cover.kind === "url" ? cover.value : null}
      average={average}
      opinionCount={opinionCount}
      online={online}
      onRetry={retry}
      onRetryCovers={() => catalog.retryCovers()}
    />
  );
}
