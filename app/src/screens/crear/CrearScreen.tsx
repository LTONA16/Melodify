/**
 * El contenedor de Crear y Editar (BR11.1–BR11.11, BR12.1–BR12.7, WF-U5-07):
 * conecta `ContentGateway` + `DraftStore` cuando están disponibles, o `ContentStore`
 * en modo local.
 */
import type { AppSession } from "@melodify/app-session";
import { useCreateEntry, useGlobalServices } from "@melodify/app-shell";
import type { Catalog } from "@melodify/catalog";
import type { ContentStore } from "@melodify/content-store";
import { useEffect, useMemo, useState } from "react";

import { logger, type AppLogger } from "../../bootstrap/logger";
import type { ContentGateway } from "../../data/content-gateway";
import type { DraftStore } from "../../data/draft-store";
import type { ServiceAvailability } from "../../data/service-availability";
import { MAX_OPINION_CHARS } from "../../data/validators";
import { useContent } from "../../state/useContent";
import { useNetwork } from "../../state/useNetwork";
import { useServiceAvailability } from "../../state/useServiceAvailability";
import { useSpotifyConnection } from "../../state/useSpotifyConnection";
import { useViewerId } from "../../state/useViewerId";
import { useWorkSearch } from "../../state/useWorkSearch";
import type { ScreenDependencies } from "../dependencies";
import { CrearView } from "./CrearView";
import {
  useCrear,
  useGatewayCrear,
  type CrearOutcome,
} from "./useCrear";
import type { SelectedWork } from "./validateOpinionDraft";

export type CrearScreenProps = ScreenDependencies;

const NO_ACTION = () => undefined;

export function CrearScreen({
  session,
  content,
  catalog,
  gateway,
  drafts,
  availability,
  log = logger,
}: CrearScreenProps) {
  if (
    session === undefined ||
    catalog === undefined ||
    (gateway === undefined && content === undefined)
  ) {
    return (
      <CrearView
        mode="create"
        screenStatus="loading"
        online
        spotifyStatus={null}
        onConnectSpotify={NO_ACTION}
        onRetrySpotify={NO_ACTION}
        work={null}
        text=""
        rating={0}
        canSubmit={false}
        alreadyOpined={false}
        submitError={null}
        searchVisible={false}
        query=""
        searchStatus="idle"
        results={[]}
        onChangeQuery={NO_ACTION}
        onClearQuery={NO_ACTION}
        onToggleSearch={NO_ACTION}
        onChooseWork={NO_ACTION}
        onSearchRetry={NO_ACTION}
        sampleWorks={[]}
        onPublish={NO_ACTION}
        onSave={NO_ACTION}
        onCancel={NO_ACTION}
        onEditExisting={NO_ACTION}
        onClearRating={NO_ACTION}
        onRate={NO_ACTION}
        onChangeText={NO_ACTION}
        onRetryLoad={NO_ACTION}
      />
    );
  }

  if (gateway !== undefined) {
    return (
      <CrearGatewayConnected
        session={session}
        gateway={gateway}
        catalog={catalog}
        drafts={drafts}
        availability={availability}
        log={log}
      />
    );
  }

  return (
    <CrearConnected
      session={session}
      content={content!}
      catalog={catalog}
      log={log}
    />
  );
}

interface CrearGatewayConnectedProps {
  session: AppSession;
  gateway: ContentGateway;
  catalog: Catalog;
  drafts?: DraftStore;
  availability?: ServiceAvailability;
  log: AppLogger;
}

function CrearGatewayConnected({
  session,
  gateway,
  catalog,
  drafts,
  availability,
  log,
}: CrearGatewayConnectedProps) {
  const entry = useCreateEntry();
  const global = useGlobalServices();
  const viewerId = useViewerId(session);
  const online = useNetwork();
  const { available, retrying, retryService } =
    useServiceAvailability(availability);
  const { status: spotifyStatus, connect, retry } = useSpotifyConnection();
  const spotifyConnected = spotifyStatus === "connected";
  const search = useWorkSearch(catalog, spotifyConnected, log);

  const [searchVisible, setSearchVisible] = useState(
    entry.mode === "create" && entry.preselectedWorkId === null,
  );

  const { state, actions } = useGatewayCrear({
    entry,
    viewerId,
    gateway,
    catalog,
    drafts,
    availability,
    onDone: (outcome: CrearOutcome) => {
      if (outcome.kind === "published") {
        global.goToTab({ name: "inicio" });
        global.showSnackbar({ message: "Opinión publicada" });
        return;
      }

      if (outcome.kind === "saved") {
        global.closeCreate();
        global.showSnackbar({ message: "Opinión actualizada" });
        return;
      }

      global.closeCreate();
    },
    onEditExisting: (opinionId) => global.openEdit({ opinionId }),
  });

  const { clear: clearSearch } = search;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearchVisible(
      entry.mode === "create" && entry.preselectedWorkId === null,
    );
    clearSearch();
  }, [
    entry.formKey,
    entry.mode,
    entry.preselectedWorkId,
    clearSearch,
  ]);

  const sampleWorks = useMemo(
    () =>
      catalog.listSampleWorks().works.map((work) => ({
        work,
        // BR6.6: sin consulta remota por tarjeta, las tarjetas de muestra no inventan recuentos.
        opinionCount: 0,
      })),
    [catalog],
  );

  const chooseWork = (work: SelectedWork): void => {
    actions.chooseWork(work);
    clearSearch();
    setSearchVisible(false);
  };

  const toggleSearch = (): void => {
    clearSearch();
    setSearchVisible(true);
  };

  return (
    <CrearView
      mode={state.mode}
      screenStatus={state.status}
      online={online}
      spotifyStatus={spotifyStatus}
      onConnectSpotify={connect}
      onRetrySpotify={retry}
      work={state.work}
      text={state.text}
      rating={state.rating}
      canSubmit={state.canSubmit}
      alreadyOpined={state.alreadyOpined}
      submitError={state.submitError}
      submitErrorMessage={state.submitErrorMessage}
      fieldError={state.fieldError}
      submitting={state.submitting}
      maxOpinionLength={MAX_OPINION_CHARS}
      serviceAvailable={available}
      serviceRetrying={retrying}
      onRetryService={retryService}
      searchVisible={searchVisible}
      query={search.query}
      searchStatus={search.status}
      results={search.results}
      onChangeQuery={search.setQuery}
      onClearQuery={search.clear}
      onToggleSearch={toggleSearch}
      onChooseWork={chooseWork}
      onSearchRetry={search.retry}
      sampleWorks={sampleWorks}
      onPublish={actions.publish}
      onSave={actions.save}
      onCancel={global.closeCreate}
      onEditExisting={actions.editExisting}
      onClearRating={actions.clearRating}
      onRate={actions.rate}
      onChangeText={actions.changeText}
      onRetryLoad={actions.retryLoad}
    />
  );
}

interface CrearConnectedProps {
  session: AppSession;
  content: ContentStore;
  catalog: Catalog;
  log: AppLogger;
}

function CrearConnected({
  session,
  content,
  catalog,
  log,
}: CrearConnectedProps) {
  const entry = useCreateEntry();
  const global = useGlobalServices();
  const viewerId = useViewerId(session);
  const online = useNetwork();
  const { revision } = useContent(viewerId, content, log);
  const { status: spotifyStatus, connect, retry } = useSpotifyConnection();
  const spotifyConnected = spotifyStatus === "connected";
  const search = useWorkSearch(catalog, spotifyConnected, log);

  const [searchVisible, setSearchVisible] = useState(
    entry.mode === "create" && entry.preselectedWorkId === null,
  );

  const { state, actions } = useCrear({
    entry,
    viewerId,
    content,
    catalog,
    onDone: (outcome: CrearOutcome) => {
      if (outcome.kind === "published") {
        global.goToTab({ name: "inicio" });
        global.showSnackbar({ message: "Opinión publicada" });
        return;
      }

      if (outcome.kind === "saved") {
        global.closeCreate();
        global.showSnackbar({ message: "Opinión actualizada" });
        return;
      }

      global.closeCreate();
    },
    onEditExisting: (opinionId) => global.openEdit({ opinionId }),
  });

  const { clear: clearSearch } = search;

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSearchVisible(
      entry.mode === "create" && entry.preselectedWorkId === null,
    );
    clearSearch();
  }, [
    entry.formKey,
    entry.mode,
    entry.preselectedWorkId,
    clearSearch,
  ]);

  const sampleWorks = useMemo(
    () =>
      catalog.listSampleWorks().works.map((work) => ({
        work,
        opinionCount: catalog.countOpinions(work.workId).count,
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [catalog, revision],
  );

  const chooseWork = (work: SelectedWork): void => {
    actions.chooseWork(work);
    clearSearch();
    setSearchVisible(false);
  };

  const toggleSearch = (): void => {
    clearSearch();
    setSearchVisible(true);
  };

  return (
    <CrearView
      mode={state.mode}
      screenStatus={state.status}
      online={online}
      spotifyStatus={spotifyStatus}
      onConnectSpotify={connect}
      onRetrySpotify={retry}
      work={state.work}
      text={state.text}
      rating={state.rating}
      canSubmit={state.canSubmit}
      alreadyOpined={state.alreadyOpined}
      submitError={state.submitError}
      searchVisible={searchVisible}
      query={search.query}
      searchStatus={search.status}
      results={search.results}
      onChangeQuery={search.setQuery}
      onClearQuery={search.clear}
      onToggleSearch={toggleSearch}
      onChooseWork={chooseWork}
      onSearchRetry={search.retry}
      sampleWorks={sampleWorks}
      onPublish={actions.publish}
      onSave={actions.save}
      onCancel={global.closeCreate}
      onEditExisting={actions.editExisting}
      onClearRating={actions.clearRating}
      onRate={actions.rate}
      onChangeText={actions.changeText}
      onRetryLoad={actions.retryLoad}
    />
  );
}
