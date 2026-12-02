/**
 * La disponibilidad del servicio (BR5.1–BR5.7).
 *
 * Por qué separa «frescura» de «permiso de escritura»: una lectura que responde
 * prueba que el servicio y su base están arriba, así que vuelve a `online` y
 * habilita escribir (BR5.5); pero solo una prueba real de `GET /health` levanta
 * el bloqueo cuando el aviso ya está puesto y nadie ha leído todavía (BR5.7).
 * Por eso la sonda se consulta **solo** al pulsar «Reintentar» y nunca en cada
 * lectura: un servicio caído no debe multiplicar peticiones.
 */
import type { HealthResponse } from "@melodify/contracts";

import type { HttpClient } from "./http-client";
import type { DataLogCode, FailureKind, ServiceStatus } from "./types";

export interface ServiceLogPort {
  warn(code: DataLogCode, message: string): void;
}

export interface ServiceAvailabilityOptions {
  http: Pick<HttpClient, "request">;
  log?: ServiceLogPort;
}

export interface ServiceAvailability {
  getStatus(): ServiceStatus;
  /** Escribir exige `online`: en `offline` y `retrying` queda bloqueado. */
  isWritable(): boolean;
  subscribe(listener: (status: ServiceStatus) => void): () => void;
  /** Lo que cada lectura confirma: un `2xx` vuelve a `online` (BR5.5). */
  noteRead(outcome: { ok: true } | { ok: false; kind: FailureKind }): void;
  /** «Reintentar»: consulta `GET /health` y devuelve si ya se puede escribir. */
  retry(): Promise<boolean>;
  /** Al cambiar de cuenta se olvida el veredicto anterior. */
  reset(): void;
}

const SILENT_LOG: ServiceLogPort = { warn() {} };

export function createServiceAvailability(
  options: ServiceAvailabilityOptions,
): ServiceAvailability {
  const log = options.log ?? SILENT_LOG;
  const listeners = new Set<(status: ServiceStatus) => void>();
  let status: ServiceStatus = "online";
  let inFlight: Promise<boolean> | null = null;

  function publish(next: ServiceStatus): void {
    if (next === status) {
      return;
    }
    status = next;
    for (const listener of [...listeners]) {
      listener(status);
    }
  }

  async function probe(): Promise<boolean> {
    publish("retrying");

    const result = await options.http.request<HealthResponse>({
      method: "GET",
      path: "/health",
      fallbackMessage: "El servicio no responde. Vuelve a intentarlo.",
    });

    if (result.ok && result.value.database === "up" && result.value.status === "ok") {
      publish("online");
      return true;
    }

    // Un 503 es la única señal de base caída que publica el contrato; un fallo
    // de red también mantiene el bloqueo (BR5.7).
    log.warn(
      "SERVICE_HEALTH_FAILED",
      result.ok ? "la sonda de salud no confirma la base" : `la sonda falló: ${result.kind}`,
    );
    publish("offline");
    return false;
  }

  return {
    getStatus() {
      return status;
    },

    isWritable() {
      return status === "online";
    },

    subscribe(listener) {
      listeners.add(listener);
      listener(status);
      return () => {
        listeners.delete(listener);
      };
    },

    noteRead(outcome) {
      if (outcome.ok) {
        publish("online");
        return;
      }
      if (outcome.kind === "unreachable") {
        publish("offline");
      }
      // Un 4xx o un 5xx con respuesta no es un corte de red: no se cambia el
      // veredicto por una operación concreta que falló (BR2.4).
    },

    retry() {
      // Una sola sonda a la vez: dos toques seguidos no duplican `/health`.
      if (inFlight !== null) {
        return inFlight;
      }

      inFlight = probe().finally(() => {
        inFlight = null;
      });
      return inFlight;
    },

    reset() {
      publish("online");
    },
  };
}
