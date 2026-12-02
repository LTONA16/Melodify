/**
 * La vista pura de Inicio (BR7.1–BR7.6, BR7.9, BR3.2–BR3.5, BR5.1–BR5.5):
 * soporta el estado `offline` con respaldo de solo lectura, aviso de servicio
 * degradado/reintentando y paginación «Cargar más» con conservación de la lista
 * ante cursor rechazado.
 */
import type { SpotifyStatus } from "@melodify/app-shell";
import {
  Banner,
  EmptyState,
  ErrorState,
  OpinionCard,
  SecondaryButton,
  Skeleton,
  useTheme,
  type OpinionCardModel,
} from "@melodify/design-system";
import { FlatList, StyleSheet, Text, View } from "react-native";

import { OfflineBanner } from "../../components/OfflineBanner";
import type { ResourceStatus } from "../../data/types";
import type { CardActions } from "../../state/useCardActions";
import type { ContentStatus } from "../../state/useContent";
import { InicioHeader } from "./InicioHeader";

export interface InicioCard {
  opinion: OpinionCardModel;
  isOwn: boolean;
  actions: CardActions;
}

export interface InicioViewProps {
  status: ContentStatus | ResourceStatus;
  cards: readonly InicioCard[];
  online: boolean;
  metadataError: boolean;
  spotifyStatus: SpotifyStatus | null;
  onSpotifyPress: () => void;
  onOpenOpinion: (opinionId: string) => void;
  onRetry: () => void;
  onRetryCovers: () => void;
  onCreate: () => void;
  serviceAvailable?: boolean;
  serviceRetrying?: boolean;
  onRetryService?: () => void;
  cursor?: string | null;
  loadMoreError?: string | null;
  onLoadMore?: () => void;
  emptyTitle?: string;
  emptyBody?: string;
  emptyActionLabel?: string;
}

export function InicioView({
  status,
  cards,
  online,
  metadataError,
  spotifyStatus,
  onSpotifyPress,
  onOpenOpinion,
  onRetry,
  onRetryCovers,
  onCreate,
  serviceAvailable,
  serviceRetrying = false,
  onRetryService,
  cursor = null,
  loadMoreError = null,
  onLoadMore,
  emptyTitle = "Aún no hay opiniones.",
  emptyBody = "Sé el primero.",
  emptyActionLabel = "Crear opinión",
}: InicioViewProps) {
  const theme = useTheme();
  const hasListData =
    status === "ready" || (status === "offline" && cards.length > 0);
  const showServiceOffline = serviceAvailable === false || serviceRetrying;

  const header = (
    <View style={{ gap: theme.space[3] }}>
      {metadataError ? (
        <Banner
          message="No pudimos actualizar las portadas."
          actionLabel="Reintentar"
          onAction={onRetryCovers}
        />
      ) : null}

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

      <Text style={[theme.type.title2, { color: theme.colors.text }]}>
        Para ti
      </Text>
    </View>
  );

  const empty =
    status === "loading" ? (
      <Skeleton shape="card" count={3} />
    ) : status === "error" || (status === "offline" && cards.length === 0) ? (
      <ErrorState
        message="No pudimos cargar las opiniones."
        retryLabel="Reintentar"
        onRetry={onRetryService ?? onRetry}
      />
    ) : (
      <EmptyState
        title={emptyTitle}
        body={emptyBody}
        actionLabel={emptyActionLabel}
        onAction={onCreate}
      />
    );

  const footer =
    hasListData && (cursor !== null || loadMoreError !== null) ? (
      <View style={{ paddingTop: theme.space[3], gap: theme.space[2] }}>
        {loadMoreError !== null ? (
          <Text
            testID="inicio-load-more-error"
            accessibilityRole="alert"
            style={[theme.type.caption, { color: theme.colors.error }]}
          >
            {loadMoreError}
          </Text>
        ) : null}
        {cursor !== null && onLoadMore !== undefined ? (
          <View testID="inicio-load-more">
            <SecondaryButton label="Cargar más" onPress={onLoadMore} />
          </View>
        ) : null}
      </View>
    ) : null;

  return (
    <View style={styles.fill}>
      <InicioHeader
        spotifyStatus={spotifyStatus}
        onPress={onSpotifyPress}
      />

      <FlatList
        testID="inicio-feed"
        data={hasListData ? cards : []}
        keyExtractor={(card) => card.opinion.opinionId}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        ListFooterComponent={footer ?? undefined}
        style={styles.fill}
        contentContainerStyle={{
          padding: theme.space[4],
          paddingBottom: theme.space[8],
          gap: theme.space[3],
        }}
        renderItem={({ item }) => (
          <OpinionCard
            opinion={item.opinion}
            variant="feed"
            isOwn={item.isOwn}
            onPress={() => onOpenOpinion(item.opinion.opinionId)}
            onLike={item.actions.onLike}
            onComment={item.actions.onComment}
            onFollow={item.actions.onFollow}
            onEdit={item.actions.onEdit}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
});
