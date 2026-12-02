/**
 * Contenedor de Actividad (BR23.5, BR24.1, BR24.3, WF-U5-11, BR6.4):
 * usa `ActivityGateway` cuando se inyecta y resuelve la navegación tanto a
 * `DetalleOpinion` como a perfil ajeno (`@handle`) al pulsar eventos `followed`.
 */
import type { AppSession } from "@melodify/app-session";
import { useGlobalServices } from "@melodify/app-shell";
import { useEffect, useMemo, useState } from "react";
import { Modal } from "react-native";

import { logger } from "../../bootstrap/logger";
import type { ActivityGateway } from "../../data/activity-gateway";
import type { ContentGateway } from "../../data/content-gateway";
import type { ServiceAvailability } from "../../data/service-availability";
import { useActividad, useGatewayActividad } from "../../state/useActividad";
import { useNetwork } from "../../state/useNetwork";
import { useServiceAvailability } from "../../state/useServiceAvailability";
import type { ScreenDependencies } from "../dependencies";
import { PerfilScreen } from "../perfil/PerfilScreen";
import {
  toActividadSections,
  toGatewayActividadSections,
} from "./activityModel";
import { ActividadView } from "./ActividadView";

export interface ActividadScreenProps extends ScreenDependencies {
  onOpenProfile?: (handle: string) => void;
}

const NO_ACTION = () => undefined;

export function ActividadScreen({
  activity,
  activityGateway,
  session,
  gateway,
  content,
  catalog,
  availability,
  drafts,
  sessionController,
  log = logger,
  onOpenProfile,
}: ActividadScreenProps) {
  if (activityGateway !== undefined && session !== undefined) {
    return (
      <ActividadGatewayConnected
        activityGateway={activityGateway}
        session={session}
        gateway={gateway}
        content={content}
        catalog={catalog}
        availability={availability}
        drafts={drafts}
        sessionController={sessionController}
        log={log}
        onOpenProfile={onOpenProfile}
      />
    );
  }

  if (activity === undefined) {
    return (
      <ActividadView
        status="loading"
        sections={[]}
        online
        onOpenOpinion={NO_ACTION}
        onRetry={NO_ACTION}
        onCreate={NO_ACTION}
      />
    );
  }

  return <ActividadConnected activity={activity} log={log} />;
}

interface ActividadGatewayConnectedProps {
  activityGateway: ActivityGateway;
  session: AppSession;
  gateway?: ContentGateway;
  content?: ScreenDependencies["content"];
  catalog?: ScreenDependencies["catalog"];
  availability?: ServiceAvailability;
  drafts?: ScreenDependencies["drafts"];
  sessionController?: ScreenDependencies["sessionController"];
  log: NonNullable<ScreenDependencies["log"]>;
  onOpenProfile?: (handle: string) => void;
}

function ActividadGatewayConnected({
  activityGateway,
  session,
  gateway,
  content,
  catalog,
  availability,
  drafts,
  sessionController,
  log,
  onOpenProfile,
}: ActividadGatewayConnectedProps) {
  const [handle, setHandle] = useState<string | null>(null);
  const [selectedProfileHandle, setSelectedProfileHandle] = useState<
    string | null
  >(null);

  useEffect(() => {
    const unsub = session.subscribeSession((view) => {
      setHandle(
        view.status === "signedIn"
          ? (view.handle ?? view.authorId)
          : null,
      );
    });
    return unsub;
  }, [session]);

  const { status, groups, cursor, error, retry, loadMore } = useGatewayActividad(
    handle,
    activityGateway,
    log,
  );
  const online = useNetwork();
  const { available, retrying, retryService } =
    useServiceAvailability(availability);
  const global = useGlobalServices();
  const sections = useMemo(
    () => toGatewayActividadSections(groups),
    [groups],
  );

  const handleOpenProfile = (targetHandle: string) => {
    if (onOpenProfile !== undefined) {
      onOpenProfile(targetHandle);
      return;
    }
    setSelectedProfileHandle(targetHandle);
  };

  return (
    <>
      <ActividadView
        status={status}
        sections={sections}
        online={online}
        onOpenOpinion={(opinionId) => global.openOpinionDetail({ opinionId })}
        onOpenProfile={handleOpenProfile}
        onRetry={retry}
        onCreate={() => global.goToTab({ name: "crear" })}
        serviceAvailable={available}
        serviceRetrying={retrying}
        onRetryService={retryService}
        cursor={cursor}
        loadMoreError={groups.length > 0 ? (error?.message ?? null) : null}
        onLoadMore={loadMore}
        emptyTitle="Todavía no hay actividad pública."
      />

      {selectedProfileHandle !== null ? (
        <Modal
          visible
          animationType="slide"
          onRequestClose={() => setSelectedProfileHandle(null)}
        >
          <PerfilScreen
            session={session}
            gateway={gateway}
            content={content}
            catalog={catalog}
            availability={availability}
            drafts={drafts}
            sessionController={sessionController}
            log={log}
            targetHandle={selectedProfileHandle}
            onBack={() => setSelectedProfileHandle(null)}
          />
        </Modal>
      ) : null}
    </>
  );
}

interface ActividadConnectedProps {
  activity: NonNullable<ScreenDependencies["activity"]>;
  log: NonNullable<ScreenDependencies["log"]>;
}

function ActividadConnected({ activity, log }: ActividadConnectedProps) {
  const { status, groups, retry } = useActividad(activity, log);
  const online = useNetwork();
  const global = useGlobalServices();
  const sections = useMemo(() => toActividadSections(groups), [groups]);

  return (
    <ActividadView
      status={status}
      sections={sections}
      online={online}
      onOpenOpinion={(opinionId) => global.openOpinionDetail({ opinionId })}
      onRetry={retry}
      onCreate={() => global.goToTab({ name: "crear" })}
    />
  );
}
