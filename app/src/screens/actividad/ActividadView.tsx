/**
 * Vista pura de Actividad (BR22.4, BR23.1–BR23.4, BR24.1, WF-U5-11, BR6.4):
 * pinta los cinco tipos de actividad pública con agrupación por día,
 * paginación «Cargar más», aviso `OfflineBanner` y navegación hacia
 * `DetalleOpinion` (eventos de opinión) o perfil ajeno (`followed`).
 */
import {
  ActivityRow,
  AppHeader,
  DayHeader,
  EmptyState,
  ErrorState,
  SecondaryButton,
  Skeleton,
  formatRelativeTime,
  useTheme,
  type ActivityEventSummary,
} from "@melodify/design-system";
import { Pressable, SectionList, StyleSheet, Text, View } from "react-native";

import { OfflineBanner } from "../../components/OfflineBanner";
import type { AppActivityKind, ResourceStatus } from "../../data/types";
import type { ActividadStatus } from "../../state/useActividad";
import type { ActividadEvent, ActividadSection } from "./activityModel";

export interface ActividadViewProps {
  status: ActividadStatus | ResourceStatus;
  sections: readonly ActividadSection[];
  online: boolean;
  onOpenOpinion: (opinionId: string) => void;
  onOpenProfile?: (handle: string) => void;
  onRetry: () => void;
  onCreate: () => void;
  serviceAvailable?: boolean;
  serviceRetrying?: boolean;
  onRetryService?: () => void;
  cursor?: string | null;
  loadMoreError?: string | null;
  onLoadMore?: () => void;
  emptyTitle?: string;
}

interface FeedSection extends ActividadSection {
  title: string;
  data: ActividadSection["events"];
}

const APP_ICONS: Record<AppActivityKind, string> = {
  opinionCreated: "★",
  opinionEdited: "✎",
  opinionLiked: "♥",
  opinionCommented: "💬",
  followed: "👤",
};

function isLegacyEvent(
  event: ActividadEvent,
): event is ActividadEvent & {
  kind: ActivityEventSummary["kind"];
  opinionId: string;
  workTitle: string;
} {
  return (
    event.kind === "ownOpinion" ||
    event.kind === "likeReceived" ||
    event.kind === "commentReceived"
  );
}

function appEventDescription(event: ActividadEvent): string {
  switch (event.kind) {
    case "opinionCreated":
      return `Publicaste una opinión de «${event.workTitle ?? ""}»`;
    case "opinionEdited":
      return `Editaste tu opinión de «${event.workTitle ?? ""}»`;
    case "opinionLiked":
      return `Te gustó una opinión de «${event.workTitle ?? ""}»`;
    case "opinionCommented":
      return `Comentaste una opinión de «${event.workTitle ?? ""}»`;
    case "followed":
      return `Empezaste a seguir a @${event.subjectHandle ?? ""}`;
    default:
      return "";
  }
}

export function ActividadView({
  status,
  sections,
  online,
  onOpenOpinion,
  onOpenProfile,
  onRetry,
  onCreate,
  serviceAvailable,
  serviceRetrying = false,
  onRetryService,
  cursor = null,
  loadMoreError = null,
  onLoadMore,
  emptyTitle = "Todavía no hay actividad.",
}: ActividadViewProps) {
  const theme = useTheme();
  const hasSections =
    status === "ready" || (status === "offline" && sections.length > 0);
  const showServiceOffline = serviceAvailable === false || serviceRetrying;

  const placeholder =
    status === "loading" ? (
      <View testID="actividad-loading" style={{ gap: theme.space[2] }}>
        <Skeleton shape="header" count={1} />
        <Skeleton shape="row" count={3} />
      </View>
    ) : status === "error" || (status === "offline" && sections.length === 0) ? (
      <ErrorState
        message="No pudimos cargar tu actividad."
        retryLabel="Reintentar"
        onRetry={onRetryService ?? onRetry}
      />
    ) : (
      <EmptyState
        title={emptyTitle}
        actionLabel="Crear opinión"
        onAction={onCreate}
      />
    );

  const feedSections: FeedSection[] = sections.map((section) => ({
    ...section,
    title: section.label,
    data: section.events,
  }));

  const footer =
    hasSections && (cursor !== null || loadMoreError !== null) ? (
      <View style={{ paddingTop: theme.space[3], gap: theme.space[2] }}>
        {loadMoreError !== null ? (
          <Text
            testID="actividad-load-more-error"
            accessibilityRole="alert"
            style={[theme.type.caption, { color: theme.colors.error }]}
          >
            {loadMoreError}
          </Text>
        ) : null}
        {cursor !== null && onLoadMore !== undefined ? (
          <View testID="actividad-load-more">
            <SecondaryButton label="Cargar más" onPress={onLoadMore} />
          </View>
        ) : null}
      </View>
    ) : null;

  return (
    <View style={styles.fill}>
      <AppHeader title="Actividad" />

      <View style={styles.content}>
        {showServiceOffline ? (
          <OfflineBanner
            available={false}
            retrying={serviceRetrying}
            readOnly
            onRetry={onRetryService ?? onRetry}
          />
        ) : online ? null : (
          <OfflineBanner onRetry={onRetry} />
        )}

        {hasSections ? (
          <SectionList
            testID="actividad-feed"
            sections={feedSections}
            keyExtractor={(item) => item.eventId}
            initialNumToRender={20}
            stickySectionHeadersEnabled
            renderSectionHeader={({ section }) => (
              <View testID="actividad-section-header">
                <DayHeader label={section.label} />
              </View>
            )}
            renderItem={({ item }) => {
              if (isLegacyEvent(item)) {
                return (
                  <ActivityRow
                    event={item}
                    onPress={() => onOpenOpinion(item.opinionId)}
                  />
                );
              }

              const label = appEventDescription(item);
              const handlePress = () => {
                if (item.kind === "followed") {
                  if (item.subjectHandle !== undefined) {
                    onOpenProfile?.(item.subjectHandle);
                  }
                  return;
                }
                if (item.opinionId !== undefined) {
                  onOpenOpinion(item.opinionId);
                }
              };

              return (
                <Pressable
                  testID={`activity-row-${item.eventId}`}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  onPress={handlePress}
                  style={({ pressed }) => [
                    styles.row,
                    {
                      minHeight: theme.size.touch,
                      paddingHorizontal: theme.space[4],
                      paddingVertical: theme.space[3],
                      gap: theme.space[3],
                      borderBottomWidth: StyleSheet.hairlineWidth,
                      borderBottomColor: theme.colors.border,
                      backgroundColor: pressed
                        ? theme.colors.surfaceSunken
                        : theme.colors.surface,
                    },
                  ]}
                >
                  <Text
                    testID={`activity-row-icon-${item.eventId}`}
                    accessible={false}
                    style={[
                      theme.type.title2,
                      { color: theme.colors.primary, width: 28 },
                    ]}
                  >
                    {APP_ICONS[item.kind as AppActivityKind]}
                  </Text>
                  <View style={styles.copy}>
                    <Text
                      testID={`activity-row-text-${item.eventId}`}
                      numberOfLines={2}
                      style={[theme.type.bodySmall, { color: theme.colors.text }]}
                    >
                      {label}
                    </Text>
                    {item.excerpt !== undefined ? (
                      <Text
                        testID={`activity-row-excerpt-${item.eventId}`}
                        numberOfLines={1}
                        style={[
                          theme.type.caption,
                          { color: theme.colors.textSecondary },
                        ]}
                      >
                        {item.excerpt}
                      </Text>
                    ) : null}
                    <Text
                      testID={`activity-row-time-${item.eventId}`}
                      style={[theme.type.caption, { color: theme.colors.textMuted }]}
                    >
                      {formatRelativeTime(item.createdAt)}
                    </Text>
                  </View>
                  <Text
                    accessible={false}
                    style={[theme.type.body, { color: theme.colors.textMuted }]}
                  >
                    ›
                  </Text>
                </Pressable>
              );
            }}
            ListEmptyComponent={placeholder}
            ListFooterComponent={footer ?? undefined}
            style={styles.fill}
            contentContainerStyle={{
              padding: theme.space[4],
              paddingBottom: theme.space[8],
              gap: theme.space[1],
            }}
          />
        ) : (
          <View testID="actividad-placeholder" style={styles.fill}>
            {placeholder}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    flex: 1,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
  },
  copy: {
    flex: 1,
    gap: 2,
  },
});
