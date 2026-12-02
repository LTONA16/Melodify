/**
 * El contenedor de Perfil (F10, WF-U5-04, BR6.2, NFR10.1): conecta
 * `ContentGateway` + `SessionController` + `ProfileEditorModal` +
 * `ConfirmDeleteDialog` para el perfil propio y lectura de perfil ajeno,
 * manteniendo `ContentStore` para el modo local.
 */
import type { AppSession } from "@melodify/app-session";
import { useGlobalServices, useShellServices } from "@melodify/app-shell";
import type { Catalog } from "@melodify/catalog";
import type { ContentStore } from "@melodify/content-store";
import { useEffect, useMemo, useState } from "react";

import { logger, type AppLogger } from "../../bootstrap/logger";
import {
  OFFLINE_WRITE_BLOCKED_MESSAGE,
  type ContentGateway,
} from "../../data/content-gateway";
import type { ServiceAvailability } from "../../data/service-availability";
import type { SessionController } from "../../data/session-controller";
import type { ProfilePatch } from "../../data/validators";
import { toOpinionCardModel } from "../../state/opinionCardModel";
import { useCardActions } from "../../state/useCardActions";
import { useCatalog } from "../../state/useCatalog";
import { useNetwork } from "../../state/useNetwork";
import { useServiceAvailability } from "../../state/useServiceAvailability";
import { useSpotifyConnection } from "../../state/useSpotifyConnection";
import { useViewerId } from "../../state/useViewerId";
import type { ScreenDependencies } from "../dependencies";
import { ConfirmDeleteDialog } from "./ConfirmDeleteDialog";
import { PerfilView, type PerfilAuthorView } from "./PerfilView";
import { ProfileEditorModal } from "./ProfileEditorModal";
import { useGatewayPerfil, usePerfil } from "./usePerfil";

export interface PerfilScreenProps extends ScreenDependencies {
  targetHandle?: string;
  onBack?: () => void;
}

const NO_ACTION = () => undefined;

export function PerfilScreen({
  session,
  content,
  catalog,
  gateway,
  availability,
  sessionController,
  targetHandle,
  onBack,
  log = logger,
}: PerfilScreenProps) {
  if (
    session === undefined ||
    (gateway === undefined && (content === undefined || catalog === undefined))
  ) {
    return (
      <PerfilView
        status="loading"
        author={null}
        cards={[]}
        online
        spotifyStatus="disconnected"
        onConnectSpotify={NO_ACTION}
        onDisconnectSpotify={NO_ACTION}
        onRetrySpotify={NO_ACTION}
        onOpenOpinion={NO_ACTION}
        onRetry={NO_ACTION}
        onRetryCovers={NO_ACTION}
        onCreate={NO_ACTION}
        onSignOut={NO_ACTION}
      />
    );
  }

  if (gateway !== undefined) {
    return (
      <PerfilGatewayConnected
        session={session}
        gateway={gateway}
        catalog={catalog}
        availability={availability}
        sessionController={sessionController}
        targetHandle={targetHandle}
        onBack={onBack}
      />
    );
  }

  return (
    <PerfilConnected
      session={session}
      content={content!}
      catalog={catalog!}
      log={log}
    />
  );
}

interface PerfilGatewayConnectedProps {
  session: AppSession;
  gateway: ContentGateway;
  catalog?: Catalog;
  availability?: ServiceAvailability;
  sessionController?: SessionController;
  targetHandle?: string;
  onBack?: () => void;
}

function PerfilGatewayConnected({
  session,
  gateway,
  catalog,
  availability,
  sessionController,
  targetHandle,
  onBack,
}: PerfilGatewayConnectedProps) {
  const viewerId = useViewerId(session);
  const [ownHandle, setOwnHandle] = useState<string | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  useEffect(() => {
    const unsub = session.subscribeSession((view) => {
      setOwnHandle(
        view.status === "signedIn" ? (view.handle ?? null) : null,
      );
    });
    return unsub;
  }, [session]);

  const { status, isOwnProfile, profile, detail, retry } = useGatewayPerfil(
    viewerId,
    ownHandle,
    targetHandle,
    gateway,
  );
  const online = useNetwork();
  const { available, retrying, retryService } =
    useServiceAvailability(availability);
  const { spotify } = useShellServices();
  const { status: spotifyStatus } = useSpotifyConnection();
  const global = useGlobalServices();

  const author: PerfilAuthorView | null = useMemo(() => {
    if (isOwnProfile) {
      if (profile === null && detail === null) {
        return null;
      }
      return {
        displayName: profile?.displayName ?? detail?.displayName ?? "",
        handle: profile?.handle ?? detail?.handle ?? ownHandle ?? "",
        opinionCount: detail?.opinionCount ?? 0,
        followingCount: detail?.followingCount ?? 0,
      };
    }

    if (detail === null) {
      return null;
    }
    return {
      displayName: detail.displayName,
      handle: detail.handle,
      opinionCount: detail.opinionCount,
      followingCount: detail.followingCount,
    };
  }, [isOwnProfile, profile, detail, ownHandle]);

  async function handleSaveProfile(patch: ProfilePatch) {
    if (availability !== undefined && !availability.isWritable()) {
      return {
        ok: false as const,
        kind: "unreachable" as const,
        status: null,
        message: OFFLINE_WRITE_BLOCKED_MESSAGE,
      };
    }

    const res = await gateway.updateProfile(patch);
    if (res.ok) {
      if ("updateIdentity" in session && typeof session.updateIdentity === "function") {
        await session.updateIdentity({
          handle: res.value.handle,
          displayName: res.value.displayName,
        });
      }
      global.showSnackbar({ message: "Perfil actualizado" });
    }
    return res;
  }

  async function handleDeleteAccount() {
    if (availability !== undefined && !availability.isWritable()) {
      return {
        ok: false as const,
        kind: "unreachable" as const,
        status: null,
        message: OFFLINE_WRITE_BLOCKED_MESSAGE,
      };
    }

    if (sessionController !== undefined) {
      return sessionController.deleteAccount();
    }

    const res = await gateway.deleteAccount();
    if (res.ok) {
      await session.signOut();
    }
    return res;
  }

  function handleToggleFollow() {
    if (detail === null) {
      return;
    }
    if (availability !== undefined && !availability.isWritable()) {
      global.showSnackbar({ message: OFFLINE_WRITE_BLOCKED_MESSAGE });
      return;
    }
    void gateway
      .toggleFollow(detail.handle, !detail.followedByMe)
      .then((res) => {
        if (!res.ok) {
          global.showSnackbar({ message: res.message });
          return;
        }
        global.showSnackbar({
          message: res.value.followedByMe
            ? `Ahora sigues a @${detail.handle}`
            : `Ya no sigues a @${detail.handle}`,
        });
      });
  }

  return (
    <>
      <PerfilView
        status={status}
        author={author}
        cards={[]}
        online={online}
        spotifyStatus={spotifyStatus}
        onConnectSpotify={() => spotify.connect()}
        onDisconnectSpotify={() => {
          spotify.disconnect();
          global.showSnackbar({ message: "Spotify desconectado" });
        }}
        onRetrySpotify={() => spotify.retry()}
        onOpenOpinion={(opinionId) => global.openOpinionDetail({ opinionId })}
        onRetry={retry}
        onRetryCovers={() => catalog?.retryCovers()}
        onCreate={() => global.goToTab({ name: "crear" })}
        onSignOut={() => {
          if (sessionController !== undefined) {
            void sessionController.signOut();
          } else {
            void session.signOut();
          }
        }}
        isOwnProfile={isOwnProfile}
        showOpinionsSection={false}
        bio={profile?.bio ?? null}
        followedByMe={detail?.followedByMe ?? false}
        onToggleFollow={isOwnProfile ? undefined : handleToggleFollow}
        onEditProfile={
          isOwnProfile && profile !== null ? () => setEditorOpen(true) : undefined
        }
        onDeleteAccount={isOwnProfile ? () => setDeleteOpen(true) : undefined}
        onBack={onBack}
        serviceAvailable={available}
        serviceRetrying={retrying}
        onRetryService={retryService}
      />

      {isOwnProfile && profile !== null ? (
        <ProfileEditorModal
          visible={editorOpen}
          profile={profile}
          onSave={handleSaveProfile}
          onClose={() => setEditorOpen(false)}
        />
      ) : null}

      {isOwnProfile ? (
        <ConfirmDeleteDialog
          visible={deleteOpen}
          onConfirm={handleDeleteAccount}
          onCancel={() => setDeleteOpen(false)}
        />
      ) : null}
    </>
  );
}

interface PerfilConnectedProps {
  session: AppSession;
  content: ContentStore;
  catalog: Catalog;
  log: AppLogger;
}

function PerfilConnected({
  session,
  content,
  catalog,
  log,
}: PerfilConnectedProps) {
  const viewerId = useViewerId(session);
  const { status, author, opinions, retry } = usePerfil(viewerId, content, log);
  const catalogVersion = useCatalog(catalog);
  const online = useNetwork();
  const { spotify } = useShellServices();
  const { status: spotifyStatus } = useSpotifyConnection();
  const global = useGlobalServices();
  const actionsFor = useCardActions(content, viewerId);

  const cards = useMemo(
    () =>
      opinions.map((opinion) => ({
        opinion: toOpinionCardModel({
          opinion,
          cover: catalog.coverFor(opinion.workId),
        }),
        actions: actionsFor(opinion),
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [opinions, catalogVersion, online, catalog, actionsFor],
  );

  return (
    <PerfilView
      status={status}
      author={author}
      cards={cards}
      online={online}
      spotifyStatus={spotifyStatus}
      onConnectSpotify={() => {
        spotify.connect();
      }}
      onDisconnectSpotify={() => {
        spotify.disconnect();
        global.showSnackbar({ message: "Spotify desconectado" });
      }}
      onRetrySpotify={() => {
        spotify.retry();
      }}
      onOpenOpinion={(opinionId) => global.openOpinionDetail({ opinionId })}
      onRetry={retry}
      onRetryCovers={() => catalog.retryCovers()}
      onCreate={() => global.goToTab({ name: "crear" })}
      onSignOut={() => {
        void session.signOut();
      }}
    />
  );
}
