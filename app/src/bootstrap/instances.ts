/**
 * Las **únicas** instancias de contenido, actividad, catálogo, conectividad y
 * adaptadores U5 de la app (TS-18, R-01).
 */
import { createActivity } from "@melodify/activity";
import { createCatalog } from "@melodify/catalog";
import { createConnectivity, expoNetworkAdapter } from "@melodify/connectivity";
import { createContentStore } from "@melodify/content-store";

import { createActivityGateway } from "../data/activity-gateway";
import { createContentGateway } from "../data/content-gateway";
import { createSessionController } from "../data/session-controller";
import { logger } from "./logger";
import { catalogPorts } from "./ports";
import {
  apiClient,
  appSession,
  draftStore,
  serviceAvailability,
} from "./session";

export const contentStore = createContentStore();

export const activityFeed = createActivity({
  content: contentStore,
  session: appSession,
});

export const connectivity = createConnectivity({
  network: expoNetworkAdapter,
  logger,
});

export const catalog = createCatalog({
  content: contentStore,
  connectivity,
  session: catalogPorts.session,
  search: catalogPorts.search,
  resolve: catalogPorts.resolve,
});

export const contentGateway = createContentGateway({
  api: apiClient,
  availability: serviceAvailability,
  backup: contentStore,
  drafts: draftStore,
});

export const activityGateway = createActivityGateway({
  api: apiClient,
  availability: serviceAvailability,
  backup: activityFeed,
});

export const sessionController = createSessionController({
  api: apiClient,
  session: appSession,
  drafts: draftStore,
  content: {
    reset() {
      contentGateway.reset();
      activityGateway.reset();
      serviceAvailability.reset();
    },
  },
  log: logger,
});

appSession.subscribeSession((view) => {
  if (view.status === "signedIn") {
    const userId = view.userId ?? view.authorId;
    contentGateway.setViewer({
      userId,
      handle: view.handle,
      displayName: view.displayName,
    });
    draftStore.activateUser(userId);
  } else if (view.status === "signedOut") {
    contentGateway.setViewer(null);
    draftStore.discardAll();
  }
});
