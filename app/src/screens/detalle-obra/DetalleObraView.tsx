/**
 * La vista pura del detalle de obra (BR8.1–BR8.8, BR6.3, BR6.6).
 */
import {
  ErrorState,
  OpinionCard,
  PrimaryButton,
  SecondaryButton,
  Skeleton,
  useTheme,
  type OpinionCardModel,
} from "@melodify/design-system";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { OfflineBanner } from "../../components/OfflineBanner";
import { WorkHeader } from "../../components/WorkHeader";
import type { ResourceStatus } from "../../data/types";
import type { CardActions } from "../../state/useCardActions";
import type { ContentStatus } from "../../state/useContent";
import type { DetalleObraWork } from "./useDetalleObra";

export interface DetalleObraViewProps {
  status: ContentStatus | ResourceStatus;
  work: DetalleObraWork | null;
  coverUrl: string | null;
  average: number;
  opinionCount: number;
  own: OpinionCardModel | null;
  others: readonly OpinionCardModel[];
  actionsFor: (opinionId: string) => CardActions;
  online: boolean;
  onRetry: () => void;
  onRetryCovers: () => void;
  onCreateOpinion: () => void;
  serviceAvailable?: boolean;
  serviceRetrying?: boolean;
  onRetryService?: () => void;
  cursor?: string | null;
  loadMoreError?: string | null;
  onLoadMore?: () => void;
  emptyText?: string;
  createLabel?: string;
}

export function DetalleObraView({
  status,
  work,
  coverUrl,
  average,
  opinionCount,
  own,
  others,
  actionsFor,
  online,
  onRetry,
  onRetryCovers,
  onCreateOpinion,
  serviceAvailable,
  serviceRetrying = false,
  onRetryService,
  cursor = null,
  loadMoreError = null,
  onLoadMore,
  emptyText = "Todavía nadie ha opinado sobre esta obra.",
  createLabel = "Opinar sobre esta obra",
}: DetalleObraViewProps) {
  const theme = useTheme();
  const hasOwn = own !== null;
  const hasOthers = others.length > 0;
  const hasAny = hasOwn || hasOthers;
  const showContent =
    status === "ready" ||
    status === "empty" ||
    (status === "offline" && (hasAny || work !== null));
  const showCreate = (status === "ready" || status === "empty") && !hasOwn;
  const showServiceOffline = serviceAvailable === false || serviceRetrying;

  return (
    <ScrollView
      testID="detalle-obra"
      style={styles.fill}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: theme.space[8], gap: theme.space[4] },
      ]}
    >
      {showServiceOffline ? (
        <View
          style={{
            paddingHorizontal: theme.space[4],
            paddingTop: theme.space[4],
          }}
        >
          <OfflineBanner
            available={false}
            retrying={serviceRetrying}
            readOnly
            onRetry={onRetryService ?? onRetry}
          />
        </View>
      ) : online ? null : (
        <View
          style={{
            paddingHorizontal: theme.space[4],
            paddingTop: theme.space[4],
          }}
        >
          <OfflineBanner onRetry={onRetryCovers} />
        </View>
      )}

      {work === null ? null : (
        <View>
          <WorkHeader
            title={work.title}
            artist={work.artist}
            coverUrl={coverUrl}
            average={average}
            opinionCount={opinionCount}
          />
          {hasAny && cursor !== null ? (
            <Text
              testID="detalle-obra-loaded-average-label"
              style={[
                theme.type.caption,
                {
                  color: theme.colors.textMuted,
                  paddingHorizontal: theme.space[4],
                },
              ]}
            >
              {`Media de las opiniones cargadas (${opinionCount})`}
            </Text>
          ) : null}
        </View>
      )}

      <View
        style={{
          paddingHorizontal: theme.space[4],
          gap: theme.space[4],
        }}
      >
        {status === "loading" ? (
          <>
            <Skeleton shape="header" count={1} />
            <Skeleton shape="card" count={2} />
          </>
        ) : status === "error" || (status === "offline" && !hasAny && work === null) ? (
          <ErrorState
            message="No pudimos cargar esta obra."
            retryLabel="Reintentar"
            onRetry={onRetryService ?? onRetry}
          />
        ) : showContent ? (
          <>
            {own === null ? null : (
              <OpinionCard
                opinion={own}
                variant="detail"
                isOwn
                {...actionsFor(own.opinionId)}
              />
            )}

            {hasOthers ? (
              <View style={{ gap: theme.space[3] }}>
                <Text style={[theme.type.title2, { color: theme.colors.text }]}>
                  Otras opiniones
                </Text>
                {others.map((card) => (
                  <OpinionCard
                    key={card.opinionId}
                    opinion={card}
                    variant="detail"
                    isOwn={false}
                    {...actionsFor(card.opinionId)}
                  />
                ))}
              </View>
            ) : hasOwn ? (
              <Text
                style={[theme.type.body, { color: theme.colors.textSecondary }]}
              >
                Nadie más ha opinado todavía.
              </Text>
            ) : (
              <Text
                style={[theme.type.body, { color: theme.colors.textSecondary }]}
              >
                {emptyText}
              </Text>
            )}

            {loadMoreError !== null ? (
              <Text
                testID="detalle-obra-load-more-error"
                accessibilityRole="alert"
                style={[theme.type.caption, { color: theme.colors.error }]}
              >
                {loadMoreError}
              </Text>
            ) : null}

            {cursor !== null && onLoadMore !== undefined ? (
              <View testID="detalle-obra-load-more">
                <SecondaryButton label="Cargar más" onPress={onLoadMore} />
              </View>
            ) : null}

            {showCreate ? (
              <PrimaryButton
                label={createLabel}
                testID="detalle-obra-create"
                onPress={onCreateOpinion}
              />
            ) : null}
          </>
        ) : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
});
