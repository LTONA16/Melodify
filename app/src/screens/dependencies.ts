/**
 * Lo que un contenedor de pantalla necesita de la composición (NFR8.5, R-01).
 */
import type { ActivityFeed } from "@melodify/activity";
import type { AppSession, AuthenticatedSession } from "@melodify/app-session";
import type { Catalog } from "@melodify/catalog";
import type { ContentStore } from "@melodify/content-store";

import type { AppLogger } from "../bootstrap/logger";
import type { ActivityGateway } from "../data/activity-gateway";
import type { ContentGateway } from "../data/content-gateway";
import type { DraftStore } from "../data/draft-store";
import type { ServiceAvailability } from "../data/service-availability";
import type { SessionController } from "../data/session-controller";

export interface ScreenDependencies {
  /** La instancia única de sesión (`app/src/bootstrap/session.ts`). */
  session?: AppSession | AuthenticatedSession;
  /** La instancia única de contenido local (respaldo de solo lectura en U5). */
  content?: ContentStore;
  /** La instancia única de catálogo (C5). */
  catalog?: Catalog;
  /** El logger del proyecto; sin él se usa el de la app. */
  log?: AppLogger;
  /** La máquina de actividad (C8) para respaldo en modo offline. */
  activity?: ActivityFeed;
  /** Puerta de contenido remoto suscrito (U5). */
  gateway?: ContentGateway;
  /** Puerta de actividad pública remota (U5). */
  activityGateway?: ActivityGateway;
  /** Disponibilidad del servicio y permiso de escritura (U5). */
  availability?: ServiceAvailability;
  /** Dueño de borradores por encima de la cáscara (U5). */
  drafts?: DraftStore;
  /** Controlador de sesión real (U5). */
  sessionController?: SessionController;
}
