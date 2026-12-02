/**
 * El cliente autenticado de la capa de datos (BR1.4, BR1.7, BR2.4).
 *
 * Por qué vive aquí y no en cada gateway: toda ruta autenticada necesita el
 * mismo ritual —Bearer, un `refreshOnce()` ante el primer `401` y un solo
 * reintento—, y repetirlo en seis sitios garantiza que alguno se olvide. Aquí
 * también se implementa el puerto `SessionAuthPort` que la sesión recibe
 * inyectado: el paquete de sesión no conoce `fetch` y esta capa sí.
 *
 * Reglas del reintento (BR1.4):
 * - Primer `401`: se renueva una vez y se repite la petición.
 * - Segundo `401` o renovación rechazada: la sesión pasa a `expired` y se
 *   conserva la identidad para el aviso.
 * - Renovación sin respuesta o con `5xx`: la sesión queda intacta y el fallo se
 *   presenta como «sin conexión», nunca como cierre de sesión.
 */
import type {
  SessionView as ApiSessionView,
  UserView,
} from "@melodify/contracts";
import type {
  AuthenticatedSession,
  LoginOutcome,
  RefreshCallOutcome,
  SessionAuthPort,
  SessionTokens,
  SessionUser,
} from "@melodify/app-session";

import {
  DEFAULT_FAILURE_MESSAGES,
  type HttpClient,
  type HttpRequest,
} from "./http-client";
import type { ApiFailure, ApiResult, DataLogCode } from "./types";

/** Lo único que el cliente necesita de la sesión; se inyecta al construirla. */
export type SessionPort = Pick<
  AuthenticatedSession,
  "getAccessToken" | "refreshOnce" | "expire"
>;

export interface ApiClientLogPort {
  warn(code: DataLogCode, message: string): void;
}

export interface ApiRequestInput {
  method: HttpRequest["method"];
  path: string;
  query?: HttpRequest["query"];
  body?: unknown;
  fallbackMessage?: string;
}

export interface ApiClient extends SessionAuthPort {
  /** La sesión se engancha después de construirla: cada una necesita la otra. */
  attachSession(session: SessionPort): void;
  /** Petición autenticada con renovación y un solo reintento (BR1.4). */
  request<T>(input: ApiRequestInput): Promise<ApiResult<T>>;
  /** Petición sin token: salud, acceso y registro. */
  publicRequest<T>(input: ApiRequestInput): Promise<ApiResult<T>>;
}

const SILENT_LOG: ApiClientLogPort = { warn() {} };

function sessionFailure(status: number | null): ApiFailure {
  return {
    ok: false,
    kind: "session",
    status,
    message: DEFAULT_FAILURE_MESSAGES.session,
  };
}

function toSessionUser(user: UserView): SessionUser {
  // `id` es la forma canónica; `userId` sobrevive como alias de respuestas viejas.
  return {
    id: user.id !== "" ? user.id : (user.userId ?? ""),
    handle: user.handle,
    displayName: user.displayName,
  };
}

function toTokens(view: ApiSessionView): SessionTokens {
  return {
    accessToken: view.accessToken,
    refreshToken: view.refreshToken,
  };
}

export interface ApiClientOptions {
  http: HttpClient;
  log?: ApiClientLogPort;
}

export function createApiClient(options: ApiClientOptions): ApiClient {
  const { http } = options;
  const log = options.log ?? SILENT_LOG;
  let session: SessionPort | null = null;

  async function authenticatedRequest<T>(
    input: ApiRequestInput,
  ): Promise<ApiResult<T>> {
    if (session === null) {
      // Sin sesión enganchada no hay token que enviar: es un fallo de sesión,
      // no de red, y la pantalla ofrece volver a entrar.
      return sessionFailure(null);
    }

    const first = await http.request<T>({
      ...input,
      accessToken: session.getAccessToken(),
    });

    if (first.ok || first.kind !== "session") {
      return first;
    }

    const refresh = await session.refreshOnce();

    if (refresh.kind === "refreshed") {
      const retry = await http.request<T>({
        ...input,
        accessToken: refresh.accessToken,
      });

      if (retry.ok || retry.kind !== "session") {
        return retry;
      }

      await session.expire();
      return sessionFailure(retry.status);
    }

    if (refresh.kind === "expired") {
      await session.expire();
      return sessionFailure(first.status);
    }

    // La renovación no llegó: se conserva la sesión y se pinta «sin conexión».
    return {
      ok: false,
      kind: "unreachable",
      status: null,
      message: input.fallbackMessage ?? DEFAULT_FAILURE_MESSAGES.unreachable,
    };
  }

  return {
    attachSession(port) {
      session = port;
    },

    request: authenticatedRequest,

    publicRequest<T>(input: ApiRequestInput): Promise<ApiResult<T>> {
      return http.request<T>(input);
    },

    async login({ handle, password }): Promise<LoginOutcome> {
      const result = await http.request<ApiSessionView>({
        method: "POST",
        path: "/auth/login",
        body: { handle, password },
        fallbackMessage: "No pudimos entrar. Vuelve a intentarlo.",
      });

      if (result.ok) {
        return {
          ok: true,
          user: toSessionUser(result.value.user),
          tokens: toTokens(result.value),
        };
      }

      if (result.kind === "session") {
        return { ok: false, kind: "invalid" };
      }
      if (result.kind === "unreachable") {
        return { ok: false, kind: "unreachable" };
      }

      return {
        ok: false,
        kind: "failure",
        message: result.message,
        field: result.field,
      };
    },

    async refresh({ refreshToken }): Promise<RefreshCallOutcome> {
      const result = await http.request<ApiSessionView>({
        method: "POST",
        path: "/auth/refresh",
        body: { refreshToken },
        fallbackMessage: DEFAULT_FAILURE_MESSAGES.session,
      });

      if (result.ok) {
        return { ok: true, tokens: toTokens(result.value) };
      }

      // Un refresh rechazado o mal formado cierra la sesión; un 5xx o un corte
      // de red la conservan (BR1.4).
      if (result.kind === "session" || result.kind === "validation") {
        return { ok: false, kind: "expired" };
      }
      if (result.kind === "unreachable" || result.kind === "server") {
        return { ok: false, kind: "unreachable" };
      }

      return {
        ok: false,
        kind: "failure",
        message: result.message,
        field: result.field,
      };
    },

    async logout({ refreshToken }): Promise<void> {
      const result = await http.request<undefined>({
        method: "POST",
        path: "/auth/logout",
        body: { refreshToken },
      });

      if (!result.ok && result.kind !== "session") {
        // La salida local no depende de esto; se deja rastro para diagnóstico.
        log.warn(
          "SESSION_LOGOUT_FAILED",
          `no se pudo revocar la sesión: ${result.kind}`,
        );
      }
    },
  };
}
