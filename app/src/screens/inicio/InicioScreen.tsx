/**
 * El contenedor de Inicio (BR7.1–BR7.10, WF-U5-05): conecta `ContentGateway` y
 * `ServiceAvailability` cuando están disponibles y conserva `ContentStore` para
 * el modo local sin servicio.
 */
import type { AppSession } from "@melodify/app-session";
import { useGlobalServices, useShellServices } from "@melodify/app-shell";
import type { Catalog } from "@melodify/catalog";
import type { ContentStore } from "@melodify/content-store";
import { useMemo } from "react";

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
import { useCatalog } from "../../state/useCatalog";
import { useContent, useGatewayFeed } from "../../state/useContent";
import { useNetwork } from "../../state/useNetwork";
import { useServiceAvailability } from "../../state/useServiceAvailability";
import { useSpotifyConnection } from "../../state/useSpotifyConnection";
import { useViewerId } from "../../state/useViewerId";
import type { ScreenDependencies } from "../dependencies";
import { InicioView } from "./InicioView";

export type InicioScreenProps = ScreenDependencies;

const NO_ACTION = () => undefined;

export function InicioScreen({
  session,
  content,
  catalog,
  gateway,
  availability,
  log = logger,
}: InicioScreenProps) {
  if (
    session === undefined ||
    catalog === undefined ||
    (gateway === undefined && content === undefined)
  ) {
    return (
      <InicioView
        status="loading"
        cards={[]}
        online
        metadataError={false}
        spotifyStatus="disconnected"
        onSpotifyPress={NO_ACTION}
        onOpenOpinion={NO_ACTION}
        onRetry={NO_ACTION}
        onRetryCovers={NO_ACTION}
        onCreate={NO_ACTION}
      />
    );
  }

  if (gateway !== undefined) {
    return (
      <InicioGatewayConnected
        session={session}
        gateway={gateway}
        catalog={catalog}
        availability={availability}
      />
    );
  }

  return (
    <InicioConnected
      session={session}
      content={content!}
      catalog={catalog}
      log={log}
    />
  );
}

interface InicioGatewayConnectedProps {
  session: AppSession;
  gateway: ContentGateway;
  catalog: Catalog;
  availability?: ServiceAvailability;
}

function InicioGatewayConnected({
  session,
  gateway,
  catalog,
  availability,
}: InicioGatewayConnectedProps) {
  const viewerId = useViewerId(session);
  const { status, opinions, cursor, error, retry, loadMore } = useGatewayFeed(
    viewerId,
    gateway,
  );
  const { available, retrying, retryService } =
    useServiceAvailability(availability);
  const online = useNetwork();
  const catalogVersion = useCatalog(catalog);
  const { spotify } = useShellServices();
  const { status: spotifyStatus } = useSpotifyConnection();
  const global = useGlobalServices();
  const actionsFor = useGatewayCardActions(gateway, viewerId, availability);

  const onSpotifyPress = () => {
    if (spotifyStatus === null) {
      return;
    }
    if (spotifyStatus === "connected") {
      global.goToTab({ name: "perfil" });
      return;
    }
    void spotify.connect();
  };

  const cards = useMemo(
    () =>
      opinions.map((opinion) => ({
        opinion: appOpinionToCardModel({
          opinion,
          cover: catalog.coverFor(opinion.workId),
        }),
        isOwn: opinion.isOwn,
        actions: actionsFor(opinion),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [opinions, catalogVersion, online, catalog, actionsFor],
  );

  return (
    <InicioView
      status={status}
      cards={cards}
      online={online}
      metadataError={catalog.getCoverFailure()}
      spotifyStatus={spotifyStatus}
      onSpotifyPress={onSpotifyPress}
      onOpenOpinion={(opinionId) => global.openOpinionDetail({ opinionId })}
      onRetry={retry}
      onRetryCovers={() => catalog.retryCovers()}
      onCreate={() => global.goToTab({ name: "crear" })}
      serviceAvailable={available}
      serviceRetrying={retrying}
      onRetryService={retryService}
      cursor={cursor}
      loadMoreError={opinions.length > 0 ? (error?.message ?? null) : null}
      onLoadMore={loadMore}
      emptyTitle="Todavía no hay opiniones. Publica la primera."
      emptyBody=""
      emptyActionLabel="Publicar la primera opinión"
    />
  );
}

interface InicioConnectedProps {
  session: AppSession;
  content: ContentStore;
  catalog: Catalog;
  log: AppLogger;
}

function InicioConnected({
  session,
  content,
  catalog,
  log,
}: InicioConnectedProps) {
  const viewerId = useViewerId(session);
  const { status, opinions, revision, retry } = useContent(
    viewerId,
    content,
    log,
  );
  const online = useNetwork();
  const catalogVersion = useCatalog(catalog);
  const { spotify } = useShellServices();
  const { status: spotifyStatus } = useSpotifyConnection();
  const global = useGlobalServices();
  const actionsFor = useCardActions(content, viewerId);

  const onSpotifyPress = () => {
    if (spotifyStatus === null) {
      return;
    }
    if (spotifyStatus === "connected") {
      global.goToTab({ name: "perfil" });
      return;
    }
    void spotify.connect();
  };

  const cards = useMemo(
    () =>
      opinions.map((opinion) => ({
        opinion: toOpinionCardModel({
          opinion,
          cover: catalog.coverFor(opinion.workId),
        }),
        isOwn: opinion.isOwn,
        actions: actionsFor(opinion),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [opinions, revision, catalogVersion, online, catalog, actionsFor],
  );

  return (
    <InicioView
      status={status}
      cards={cards}
      online={online}
      metadataError={catalog.getCoverFailure()}
      spotifyStatus={spotifyStatus}
      onSpotifyPress={onSpotifyPress}
      onOpenOpinion={(opinionId) => global.openOpinionDetail({ opinionId })}
      onRetry={retry}
      onRetryCovers={() => catalog.retryCovers()}
      onCreate={() => global.goToTab({ name: "crear" })}
    />
  );
}
