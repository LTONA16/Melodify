/**
 * Suscripción compartida a `ServiceAvailability` para reflejar el estado del
 * servicio (`online | offline | retrying`) y el permiso de escritura (BR5.3, BR5.7).
 */
import { useCallback, useEffect, useState } from "react";

import type { ServiceAvailability } from "../data/service-availability";
import type { ServiceStatus } from "../data/types";

export interface ServiceAvailabilityState {
  serviceStatus: ServiceStatus;
  available: boolean;
  retrying: boolean;
  writable: boolean;
  retryService: () => void;
}

export function useServiceAvailability(
  availability?: ServiceAvailability,
): ServiceAvailabilityState {
  const [status, setStatus] = useState<ServiceStatus>(
    () => availability?.getStatus() ?? "online",
  );

  useEffect(() => {
    if (availability === undefined) {
      return undefined;
    }
    return availability.subscribe(setStatus);
  }, [availability]);

  const retryService = useCallback(() => {
    if (availability !== undefined) {
      void availability.retry();
    }
  }, [availability]);

  return {
    serviceStatus: status,
    available: status === "online",
    retrying: status === "retrying",
    writable: status === "online",
    retryService,
  };
}
