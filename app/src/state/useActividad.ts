/**
 * Puente entre actividad (C8 o `ActivityGateway`) y la vista de Actividad
 * (NFR8.16, BR6.4).
 */
import type {
  ActivityFeed,
  ActivityGroupView,
  ActivityStatus,
  ActivityView,
} from "@melodify/activity";
import { useCallback, useEffect, useRef, useState } from "react";

import { logger, type AppLogger } from "../bootstrap/logger";
import type {
  ActivityGateway,
  ActivitySnapshot,
} from "../data/activity-gateway";
import type {
  AppActivityGroup,
  ResourceError,
  ResourceStatus,
} from "../data/types";

export type ActividadStatus = ActivityStatus;

export interface ActividadState {
  status: ActividadStatus;
  groups: ActivityGroupView[];
  retry: () => void;
}

export interface GatewayActividadState {
  status: ResourceStatus;
  groups: AppActivityGroup[];
  cursor: string | null;
  error: ResourceError | null;
  fromBackup: boolean;
  retry: () => void;
  loadMore: () => void;
}

interface Snapshot {
  status: ActividadStatus;
  groups: ActivityGroupView[];
}

const LOADING: Snapshot = { status: "loading", groups: [] };

const GATEWAY_LOADING: ActivitySnapshot = {
  status: "loading",
  events: [],
  groups: [],
  cursor: null,
  error: null,
  fromBackup: false,
};

export function useGatewayActividad(
  handle: string | null,
  gateway: ActivityGateway,
  log: AppLogger = logger,
): GatewayActividadState {
  const [snapshot, setSnapshot] = useState<ActivitySnapshot>(() =>
    handle === null ? GATEWAY_LOADING : gateway.getSnapshot(handle),
  );
  const lastStatus = useRef<ResourceStatus>("loading");

  useEffect(() => {
    if (handle === null) {
      return undefined;
    }

    lastStatus.current = "loading";
    const unsubscribe = gateway.subscribe(handle, (next) => {
      if (next.status === "error" && lastStatus.current !== "error") {
        log.error("ACTIVITY_LOAD_FAILED", "No se pudo cargar la actividad");
      }
      lastStatus.current = next.status;
      setSnapshot(next);
    });

    void gateway.load(handle);
    return unsubscribe;
  }, [handle, gateway, log]);

  const retry = useCallback(() => {
    if (handle !== null) {
      void gateway.retry(handle);
    }
  }, [handle, gateway]);

  const loadMore = useCallback(() => {
    if (handle !== null) {
      void gateway.loadMore(handle);
    }
  }, [handle, gateway]);

  const effective = handle === null ? GATEWAY_LOADING : snapshot;

  return {
    status: effective.status,
    groups: effective.groups,
    cursor: effective.cursor,
    error: effective.error,
    fromBackup: effective.fromBackup,
    retry,
    loadMore,
  };
}

export function useActividad(
  activity: ActivityFeed,
  log: AppLogger = logger,
): ActividadState {
  const [snapshot, setSnapshot] = useState<Snapshot>(LOADING);
  const lastStatus = useRef<ActividadStatus>("loading");

  useEffect(() => {
    let active = true;
    lastStatus.current = "loading";
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSnapshot(LOADING);

    const apply = (view: ActivityView): void => {
      if (!active) {
        return;
      }

      if (view.status === "error" && lastStatus.current !== "error") {
        log.error("ACTIVITY_LOAD_FAILED", "No se pudo derivar la actividad");
      }
      lastStatus.current = view.status;
      setSnapshot({ status: view.status, groups: view.groups ?? [] });
    };

    const unsubscribe = activity.subscribeActivity(apply);

    return () => {
      active = false;
      unsubscribe();
    };
  }, [activity, log]);

  const retry = useCallback(() => {
    activity.retryActivity();
  }, [activity]);

  return { ...snapshot, retry };
}
