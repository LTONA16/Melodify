/**
 * El aviso de disponibilidad del servicio / sin conexión (BR5.1, BR5.4, BR10.5).
 *
 * Refleja la disponibilidad del servicio cuando recibe `available` (`false` =
 * `offline`, `retrying = true` = comprobando `GET /health`), o la red del
 * dispositivo cuando se usa con `message`/`onRetry` heredados. Nunca roba el foco.
 */
import { Banner } from "@melodify/design-system";

export const OFFLINE_MESSAGE =
  "Sin conexión. Estás viendo lo último que cargamos.";

export const SERVICE_OFFLINE_MESSAGE =
  "El servicio no responde. Estás viendo contenido de ejemplo.";

export const SERVICE_RETRYING_MESSAGE = "Comprobando el servicio…";

export interface OfflineBannerProps {
  /** Disponibilidad del servicio (`online`). Con `true` el aviso se oculta. */
  available?: boolean;
  /** Sonda `GET /health` en curso tras pulsar «Reintentar». */
  retrying?: boolean;
  /** Bloquea las escrituras mientras falla el servicio. */
  readOnly?: boolean;
  /** Reintenta la comprobación de salud o la resolución de portadas. */
  onRetry?: () => void;
  /** Texto del aviso; por defecto depende de si es modo servicio o red. */
  message?: string;
}

export function OfflineBanner({
  available,
  retrying = false,
  onRetry,
  message,
}: OfflineBannerProps) {
  if (available === true) {
    return null;
  }

  if (retrying) {
    return <Banner message={SERVICE_RETRYING_MESSAGE} />;
  }

  const resolvedMessage =
    message ??
    (available === false ? SERVICE_OFFLINE_MESSAGE : OFFLINE_MESSAGE);

  return (
    <Banner
      message={resolvedMessage}
      actionLabel={onRetry === undefined ? undefined : "Reintentar"}
      onAction={onRetry}
    />
  );
}
