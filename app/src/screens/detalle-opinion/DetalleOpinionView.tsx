/**
 * La vista del detalle de opinión (F8, AC2.3.3, WF-U5-06).
 */
import type { OpinionCardModel } from "@melodify/design-system";
import {
  ErrorState,
  OpinionCard,
  Skeleton,
  useTheme,
} from "@melodify/design-system";
import { ScrollView, StyleSheet, View } from "react-native";

import { OfflineBanner } from "../../components/OfflineBanner";
import { WorkHeader } from "../../components/WorkHeader";
import type { ResourceStatus } from "../../data/types";
import type { CardActions } from "../../state/useCardActions";
import type { ContentStatus } from "../../state/useContent";

export interface DetalleOpinionViewProps {
  status: ContentStatus | ResourceStatus;
  card: OpinionCardModel | null;
  isOwn: boolean;
  actions: CardActions;
  workTitle: string;
  workArtist: string;
  coverUrl: string | null;
  average: number;
  opinionCount: number;
  online: boolean;
  onRetry: () => void;
  onRetryCovers: () => void;
  serviceAvailable?: boolean;
  serviceRetrying?: boolean;
  onRetryService?: () => void;
}

export function DetalleOpinionView({
  status,
  card,
  isOwn,
  actions,
  workTitle,
  workArtist,
  coverUrl,
  average,
  opinionCount,
  online,
  onRetry,
  onRetryCovers,
  serviceAvailable,
  serviceRetrying = false,
  onRetryService,
}: DetalleOpinionViewProps) {
  const theme = useTheme();
  const showServiceOffline = serviceAvailable === false || serviceRetrying;

  return (
    <ScrollView
      testID="detalle-opinion"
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
        <View testID="detalle-opinion-loading" style={{ gap: theme.space[3] }}>
          <Skeleton shape="header" count={1} />
          <Skeleton shape="card" count={1} />
        </View>
      ) : status === "error" || (status === "offline" && card === null) ? (
        <ErrorState
          message="No pudimos cargar esta opinión."
          retryLabel="Reintentar"
          onRetry={onRetryService ?? onRetry}
        />
      ) : card === null ? (
        <ErrorState
          message="No pudimos cargar esta opinión."
          retryLabel="Reintentar"
          onRetry={onRetry}
        />
      ) : (
        <>
          <WorkHeader
            title={workTitle}
            artist={workArtist}
            coverUrl={coverUrl}
            average={average}
            opinionCount={opinionCount}
          />
          <OpinionCard
            opinion={card}
            variant="detail"
            isOwn={isOwn}
            {...actions}
          />
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingBottom: 24,
  },
});
