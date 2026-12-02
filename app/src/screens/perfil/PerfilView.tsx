/**
 * La vista de Perfil (F10, BR9.1–BR9.9, BR6.2): soporta tanto el perfil propio
 * (identidad editable, borrado de cuenta con LFPDPPP, tarjeta de Spotify y
 * cierre de sesión) como el perfil ajeno (solo seguir, sin controles de edición).
 */
import type { SpotifyStatus } from "@melodify/app-shell";
import type { OpinionCardModel } from "@melodify/design-system";
import {
  AppHeader,
  Avatar,
  EmptyState,
  ErrorState,
  OpinionCard,
  PrimaryButton,
  SecondaryButton,
  Skeleton,
  SpotifyCard,
  TextButton,
  useTheme,
} from "@melodify/design-system";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { OfflineBanner } from "../../components/OfflineBanner";
import { formatOpinionCount } from "../../components/WorkHeader";
import type { ResourceStatus } from "../../data/types";
import type { CardActions } from "../../state/useCardActions";
import type { ContentStatus } from "../../state/useContent";

export interface PerfilAuthorView {
  displayName: string;
  handle: string;
  opinionCount: number;
  followingCount: number;
}

export interface PerfilCard {
  opinion: OpinionCardModel;
  actions: CardActions;
}

export interface PerfilViewProps {
  status: ContentStatus | ResourceStatus;
  author: PerfilAuthorView | null;
  cards: readonly PerfilCard[];
  online: boolean;
  spotifyStatus: SpotifyStatus | null;
  onConnectSpotify: () => void;
  onDisconnectSpotify: () => void;
  onRetrySpotify: () => void;
  onOpenOpinion: (opinionId: string) => void;
  onRetry: () => void;
  onRetryCovers: () => void;
  onCreate: () => void;
  onSignOut: () => void;
  isOwnProfile?: boolean;
  showOpinionsSection?: boolean;
  bio?: string | null;
  followedByMe?: boolean;
  onToggleFollow?: () => void;
  onEditProfile?: () => void;
  onDeleteAccount?: () => void;
  onBack?: () => void;
  serviceAvailable?: boolean;
  serviceRetrying?: boolean;
  onRetryService?: () => void;
}

function formatFollowingCount(count: number): string {
  return count === 1 ? "1 siguiendo" : `${count} siguiendo`;
}

export function PerfilView({
  status,
  author,
  cards,
  online,
  spotifyStatus,
  onConnectSpotify,
  onDisconnectSpotify,
  onRetrySpotify,
  onOpenOpinion,
  onRetry,
  onRetryCovers,
  onCreate,
  onSignOut,
  isOwnProfile = true,
  showOpinionsSection = true,
  bio = null,
  followedByMe = false,
  onToggleFollow,
  onEditProfile,
  onDeleteAccount,
  onBack,
  serviceAvailable,
  serviceRetrying = false,
  onRetryService,
}: PerfilViewProps) {
  const theme = useTheme();
  const showServiceOffline = serviceAvailable === false || serviceRetrying;

  return (
    <View style={styles.fill}>
      <AppHeader
        title={isOwnProfile ? "Perfil" : `@${author?.handle ?? "Perfil"}`}
        leftSlot={
          onBack === undefined ? undefined : (
            <TextButton
              testID="perfil-back"
              label="‹ Volver"
              onPress={onBack}
            />
          )
        }
      />

      <ScrollView
        testID="perfil-scroll"
        contentContainerStyle={[
          styles.content,
          { padding: theme.space[4], gap: theme.space[4] },
        ]}
      >
        {showServiceOffline ? (
          <OfflineBanner
            available={false}
            retrying={serviceRetrying}
            readOnly
            onRetry={onRetryService ?? onRetry}
          />
        ) : online ? null : (
          <OfflineBanner onRetry={onRetryCovers} />
        )}

        {status === "loading" ? (
          <View testID="perfil-loading" style={{ gap: theme.space[3] }}>
            <Skeleton shape="header" count={1} />
            <Skeleton shape="row" count={2} />
            {showOpinionsSection ? <Skeleton shape="card" count={3} /> : null}
          </View>
        ) : status === "error" || author === null ? (
          <ErrorState
            message="No pudimos cargar tu perfil."
            retryLabel="Reintentar"
            onRetry={onRetryService ?? onRetry}
          />
        ) : (
          <>
            <View style={[styles.identity, { gap: theme.space[3] }]}>
              <Avatar author={author} size="large" />
              <View style={{ gap: theme.space[1], flex: 1 }}>
                <Text
                  testID="perfil-name"
                  style={[theme.type.title2, { color: theme.colors.text }]}
                >
                  {author.displayName}
                </Text>
                <Text
                  testID="perfil-handle"
                  style={[theme.type.bodySmall, { color: theme.colors.textSecondary }]}
                >
                  {`@${author.handle}`}
                </Text>
              </View>
            </View>

            {bio !== null && bio !== "" ? (
              <Text
                testID="perfil-bio"
                style={[theme.type.bodySmall, { color: theme.colors.text }]}
              >
                {bio}
              </Text>
            ) : null}

            <Text
              testID="perfil-counters"
              style={[theme.type.bodySmall, { color: theme.colors.textSecondary }]}
            >
              {`${formatOpinionCount(author.opinionCount)} · ${formatFollowingCount(author.followingCount)}`}
            </Text>

            {!isOwnProfile && onToggleFollow !== undefined ? (
              <PrimaryButton
                testID="perfil-follow-toggle"
                label={followedByMe ? "Siguiendo" : "Seguir"}
                disabled={serviceAvailable === false}
                onPress={onToggleFollow}
              />
            ) : null}

            {isOwnProfile && spotifyStatus !== null ? (
              <SpotifyCard
                status={spotifyStatus}
                onConnect={onConnectSpotify}
                onDisconnect={onDisconnectSpotify}
                onRetry={onRetrySpotify}
              />
            ) : null}

            {isOwnProfile && onEditProfile !== undefined ? (
              <View testID="perfil-edit-button">
                <SecondaryButton
                  label="Editar perfil"
                  disabled={serviceAvailable === false}
                  onPress={onEditProfile}
                />
              </View>
            ) : null}

            {showOpinionsSection ? (
              <>
                <Text style={[theme.type.title2, { color: theme.colors.text }]}>
                  Mis opiniones
                </Text>

                {cards.length === 0 ? (
                  <EmptyState
                    title="Todavía no has publicado opiniones."
                    actionLabel="Crear opinión"
                    onAction={onCreate}
                  />
                ) : (
                  <View style={{ gap: theme.space[3] }}>
                    {cards.map((card) => (
                      <OpinionCard
                        key={card.opinion.opinionId}
                        opinion={card.opinion}
                        variant="compact"
                        isOwn
                        onPress={() => onOpenOpinion(card.opinion.opinionId)}
                        onComment={card.actions.onComment}
                        onEdit={card.actions.onEdit}
                      />
                    ))}
                  </View>
                )}
              </>
            ) : null}

            {isOwnProfile ? (
              <View style={{ gap: theme.space[2] }}>
                <TextButton
                  label="Cerrar sesión"
                  tone="danger"
                  onPress={onSignOut}
                  testID="perfil-sign-out"
                />

                {onDeleteAccount !== undefined ? (
                  <TextButton
                    label="Eliminar cuenta"
                    tone="danger"
                    disabled={serviceAvailable === false}
                    onPress={onDeleteAccount}
                    testID="perfil-delete-account"
                  />
                ) : null}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    paddingBottom: 24,
  },
  identity: {
    flexDirection: "row",
    alignItems: "center",
  },
});
