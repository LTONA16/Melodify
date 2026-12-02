/**
 * La **única** instancia de sesión de la app (C3 v1.2.0) y sus adaptadores HTTP
 * compartidos (`HttpClient`, `ApiClient`, `ServiceAvailability` y `DraftStore`).
 *
 * Cuando `EXPO_PUBLIC_API_URL` está configurada, `appSession` recibe
 * `apiClient` como transporte real (`POST /auth/login`, `POST /auth/refresh`,
 * `POST /auth/logout` y `GET /me`). Cuando falta la variable (p. ej. en pruebas
 * sin servicio o Expo Go sin backend), conserva el modo de respaldo.
 */
import {
  createAppSession,
  type AuthenticatedSession,
} from "@melodify/app-session";

import { createApiClient } from "../data/api-client";
import { createDraftStore } from "../data/draft-store";
import { createHttpClient } from "../data/http-client";
import { createServiceAvailability } from "../data/service-availability";
import { logger } from "./logger";

export const httpClient = createHttpClient({ log: logger });

export const apiClient = createApiClient({
  http: httpClient,
  log: logger,
});

export const serviceAvailability = createServiceAvailability({
  http: httpClient,
  log: logger,
});

export const draftStore = createDraftStore();

export const hasRemoteApi = httpClient.baseUrl !== null;

export const appSession: AuthenticatedSession = createAppSession({
  logger,
  ...(hasRemoteApi ? { transport: apiClient } : {}),
});

apiClient.attachSession(appSession);
