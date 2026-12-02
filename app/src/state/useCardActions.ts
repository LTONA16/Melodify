/**
 * Las cuatro acciones de una tarjeta (BR14.1–BR14.3, BR4.1, BR4.5, BR5.3):
 * me gusta, comentar, seguir y editar, tanto para `ContentStore` como para
 * `ContentGateway`.
 */
import {
  useGlobalServices,
  useShellServices,
} from "@melodify/app-shell";
import type { ContentStore, OpinionView } from "@melodify/content-store";
import { useCallback } from "react";

import {
  OFFLINE_WRITE_BLOCKED_MESSAGE,
  type ContentGateway,
} from "../data/content-gateway";
import type { ServiceAvailability } from "../data/service-availability";
import type { AppOpinion } from "../data/types";

export const LIKE_FAILED_MESSAGE = "No pudimos guardar tu me gusta";
export const FOLLOW_FAILED_MESSAGE = "No pudimos guardar tu seguimiento";

export interface CardActions {
  onLike?: () => void;
  onComment?: () => void;
  onFollow?: () => void;
  onEdit?: () => void;
}

export type CardActionsFor = (opinion: OpinionView) => CardActions;
export type GatewayCardActionsFor = (opinion: AppOpinion) => CardActions;

export type CardActionsContentPort = Pick<
  ContentStore,
  "toggleLike" | "toggleFollow"
>;

export type CardActionsGatewayPort = Pick<
  ContentGateway,
  "toggleLike" | "toggleFollow"
>;

export function useGatewayCardActions(
  gateway: CardActionsGatewayPort,
  viewerId: string | null,
  availability?: Pick<ServiceAvailability, "isWritable">,
): GatewayCardActionsFor {
  const { comments } = useShellServices();
  const { showSnackbar, openEdit } = useGlobalServices();

  return useCallback(
    (opinion: AppOpinion): CardActions => {
      if (viewerId === null) {
        return {};
      }

      const onComment = (): void => {
        comments.open(opinion.opinionId);
      };

      if (opinion.isOwn) {
        return {
          onComment,
          onEdit: () => openEdit({ opinionId: opinion.opinionId }),
        };
      }

      const onLike = (): void => {
        if (availability !== undefined && !availability.isWritable()) {
          showSnackbar({ message: OFFLINE_WRITE_BLOCKED_MESSAGE });
          return;
        }
        void gateway
          .toggleLike(opinion.opinionId, !opinion.likedByMe)
          .then((result) => {
            if (!result.ok) {
              showSnackbar({ message: result.message });
            }
          });
      };

      const onFollow = (): void => {
        if (availability !== undefined && !availability.isWritable()) {
          showSnackbar({ message: OFFLINE_WRITE_BLOCKED_MESSAGE });
          return;
        }
        void gateway
          .toggleFollow(opinion.author.handle, !opinion.author.followedByMe)
          .then((result) => {
            if (!result.ok) {
              showSnackbar({ message: result.message });
              return;
            }
            showSnackbar({
              message: result.value.followedByMe
                ? `Ahora sigues a @${opinion.author.handle}`
                : `Ya no sigues a @${opinion.author.handle}`,
            });
          });
      };

      return { onLike, onComment, onFollow };
    },
    [gateway, viewerId, availability, comments, showSnackbar, openEdit],
  );
}

export function useCardActions(
  content: CardActionsContentPort,
  viewerId: string | null,
): CardActionsFor {
  const { comments } = useShellServices();
  const { showSnackbar, openEdit } = useGlobalServices();

  return useCallback(
    (opinion: OpinionView): CardActions => {
      if (viewerId === null) {
        return {};
      }

      const onComment = (): void => {
        comments.open(opinion.opinionId);
      };

      if (opinion.isOwn) {
        return {
          onComment,
          onEdit: () => openEdit({ opinionId: opinion.opinionId }),
        };
      }

      const onLike = (): void => {
        const result = content.toggleLike({
          opinionId: opinion.opinionId,
          authorId: viewerId,
        });

        if (!result.ok) {
          showSnackbar({ message: LIKE_FAILED_MESSAGE });
        }
      };

      const onFollow = (): void => {
        const result = content.toggleFollow({
          authorId: opinion.author.authorId,
          followerId: viewerId,
        });

        if (!result.ok) {
          showSnackbar({ message: FOLLOW_FAILED_MESSAGE });
          return;
        }

        showSnackbar({
          message: result.value.followedByMe
            ? `Ahora sigues a @${opinion.author.handle}`
            : `Ya no sigues a @${opinion.author.handle}`,
        });
      };

      return { onLike, onComment, onFollow };
    },
    [content, viewerId, comments, showSnackbar, openEdit],
  );
}
