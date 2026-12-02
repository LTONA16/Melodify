/**
 * El único mapeo de opiniones (C4 y `AppOpinion` de U5) a `OpinionCardModel` (BR3.6).
 */
import type { CoverDecision } from "@melodify/catalog";
import type { OpinionView } from "@melodify/content-store";
import type { OpinionCardModel } from "@melodify/design-system";

import type { AppOpinion } from "../data/types";

export function toOpinionCardModel({
  opinion,
  cover,
}: {
  opinion: OpinionView;
  cover: CoverDecision;
}): OpinionCardModel {
  return {
    opinionId: opinion.opinionId,
    authorId: opinion.author.authorId,
    authorName: opinion.author.displayName,
    authorHandle: opinion.author.handle,
    followedByMe: opinion.author.followedByMe,
    workId: opinion.workId,
    workTitle: opinion.workTitle,
    workArtist: opinion.workArtist,
    coverUrl: cover.kind === "url" ? cover.value : null,
    text: opinion.text,
    rating: opinion.rating,
    createdAt: opinion.createdAt,
    updatedAt: opinion.updatedAt,
    likeCount: opinion.likeCount,
    commentCount: opinion.commentCount,
    likedByMe: opinion.likedByMe,
  };
}

export function appOpinionToCardModel({
  opinion,
  cover,
}: {
  opinion: AppOpinion;
  cover: CoverDecision;
}): OpinionCardModel {
  return {
    opinionId: opinion.opinionId,
    authorId: opinion.author.authorId,
    authorName: opinion.author.displayName,
    authorHandle: opinion.author.handle,
    followedByMe: opinion.author.followedByMe,
    workId: opinion.workId,
    workTitle: opinion.workTitle,
    workArtist: opinion.workArtist,
    coverUrl: cover.kind === "url" ? cover.value : null,
    text: opinion.text,
    rating: opinion.rating,
    createdAt: opinion.createdAt,
    updatedAt: opinion.updatedAt,
    likeCount: opinion.likeCount,
    commentCount: opinion.commentCount,
    likedByMe: opinion.likedByMe,
  };
}
