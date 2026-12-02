/**
 * La **única** instancia del controlador de comentarios de la app (TS-18, R-01).
 */
import { createCommentsController } from "../comments";
import { contentGateway, contentStore } from "./instances";
import { appSession, draftStore, hasRemoteApi } from "./session";

export const commentsController = hasRemoteApi
  ? createCommentsController({
      gateway: contentGateway,
      session: appSession,
      drafts: draftStore,
    })
  : createCommentsController({
      content: contentStore,
      session: appSession,
    });
