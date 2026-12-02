import type { ShellServices } from "@melodify/app-shell";

import { commentsController } from "./comments";
import { connectivity } from "./instances";
import { spotifyAuth } from "./ports";
import { hasRemoteApi, serviceAvailability } from "./session";

/**
 * Los servicios por defecto de la cáscara (C2).
 */
export const defaultShellServices: ShellServices = {
  network: {
    get online() {
      return (
        connectivity.getNetworkState().online &&
        (!hasRemoteApi || serviceAvailability.isWritable())
      );
    },
    subscribe: (listener) => {
      const emit = () => {
        listener(
          connectivity.getNetworkState().online &&
            (!hasRemoteApi || serviceAvailability.isWritable()),
        );
      };
      const unsubNet = connectivity.subscribeNetwork(() => emit());
      const unsubService = hasRemoteApi
        ? serviceAvailability.subscribe(() => emit())
        : () => undefined;
      return () => {
        unsubNet();
        unsubService();
      };
    },
  },
  spotify: {
    get status() {
      return spotifyAuth.getState().status;
    },
    subscribe: (listener) =>
      spotifyAuth.subscribe((view) => listener(view.status)),
    connect: () => spotifyAuth.connect(),
    disconnect: () => spotifyAuth.disconnect(),
    retry: () => spotifyAuth.retry(),
  },
  comments: commentsController,
};
