/**
 * El transporte de la capa de datos (BR2.1, BR2.2, BR2.4, BR2.7).
 *
 * Por qué este archivo es el único que habla `fetch`: las pantallas y los
 * gateways no deben saber de HTTP, y una sola implementación garantiza que el
 * límite de 10 s, la clasificación de errores y la lectura del sobre
 * `@melodify/contracts` sean iguales en todas las rutas. No conoce tokens ni
 * sesión: recibe el `accessToken` ya resuelto y no lo registra jamás.
 *
 * Los errores son valores, no excepciones: la interfaz decide con `kind` qué
 * pintar y `message` ya viene en español, llano y accionable (BR2.5).
 */
import type { ApiErrorBody } from "@melodify/contracts";

import { API_PATH_PREFIX, resolveApiBaseUrlFromEnv } from "./env";
import type { ApiFailure, ApiResult, DataLogCode, FailureKind } from "./types";

/** El límite duro de toda petición (BR2.1). */
export const REQUEST_TIMEOUT_MS = 10_000;

/** Los textos de reserva por clase de fallo, cuando el servicio no manda uno. */
export const DEFAULT_FAILURE_MESSAGES: Record<FailureKind, string> = {
  validation: "Revisa los datos e inténtalo de nuevo.",
  session: "Tu sesión ya no es válida. Vuelve a entrar.",
  conflict: "Esa acción ya no está disponible.",
  notFound: "No encontramos lo que buscas.",
  rateLimit: "Demasiadas solicitudes. Espera un momento y vuelve a intentarlo.",
  server: "El servicio ha fallado. Vuelve a intentarlo.",
  client: "No pudimos completar la operación. Vuelve a intentarlo.",
  unreachable:
    "El servicio no responde. Comprueba tu conexión y vuelve a intentarlo.",
};

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface HttpRequest {
  method: HttpMethod;
  /** Ruta relativa a `/api/v1`, con barra inicial (`/feed`). */
  path: string;
  query?: Record<string, string | number | null | undefined>;
  body?: unknown;
  /** El access token de Melodify, nunca el de Spotify (BR1.7). */
  accessToken?: string | null;
  /** Texto de reserva si el servicio no devuelve sobre de error. */
  fallbackMessage?: string;
}

/** El puerto mínimo de diagnóstico; nunca recibe cuerpos ni tokens (BR2.7). */
export interface HttpLogPort {
  warn(code: DataLogCode, message: string): void;
}

export interface HttpClientOptions {
  /** Sin URL, toda petición responde `unreachable` y la app usa el respaldo. */
  baseUrl?: string | null;
  /** Se resuelve en cada llamada para que una prueba pueda sustituirlo. */
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
  timeoutMs?: number;
  now?: () => number;
  log?: HttpLogPort;
}

export interface HttpClient {
  readonly baseUrl: string | null;
  request<T>(request: HttpRequest): Promise<ApiResult<T>>;
}

const DEFAULT_LOG: HttpLogPort = {
  warn() {},
};

function classifyStatus(status: number): FailureKind | null {
  if (status >= 200 && status < 300) {
    return null;
  }
  if (status === 401) {
    return "session";
  }
  if (status === 404) {
    return "notFound";
  }
  if (status === 409) {
    return "conflict";
  }
  if (status === 422) {
    return "validation";
  }
  if (status === 429) {
    return "rateLimit";
  }
  if (status >= 500) {
    return "server";
  }
  if (status >= 400) {
    return "client";
  }
  // Una redirección no seguida o un estado no contemplado no es una respuesta
  // válida para la app: se trata como fallo del servicio (BR2.4).
  return "server";
}

function isErrorEnvelope(value: unknown): value is ApiErrorBody {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const error = (value as { error?: unknown }).error;
  return (
    typeof error === "object" &&
    error !== null &&
    typeof (error as { message?: unknown }).message === "string"
  );
}

function readErrorEnvelope(raw: string): ApiErrorBody["error"] | null {
  if (raw.trim() === "") {
    return null;
  }

  try {
    const parsed: unknown = JSON.parse(raw);
    return isErrorEnvelope(parsed) ? parsed.error : null;
  } catch {
    return null;
  }
}

function readJson(raw: string): unknown {
  if (raw.trim() === "") {
    return undefined;
  }

  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function buildUrl(
  baseUrl: string,
  path: string,
  query: HttpRequest["query"],
): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const entries = Object.entries(query ?? {}).filter(
    (entry): entry is [string, string | number] =>
      entry[1] !== null && entry[1] !== undefined,
  );

  if (entries.length === 0) {
    return `${baseUrl}${normalizedPath}`;
  }

  const params = entries
    .map(
      ([key, value]) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`,
    )
    .join("&");

  return `${baseUrl}${normalizedPath}?${params}`;
}

/**
 * Construye el cliente. Sin `baseUrl` inyectada se lee la variable pública de
 * Expo; sin ella, el cliente sigue existiendo y responde `unreachable`, que es
 * el camino al respaldo local (BR5.1).
 */
export function createHttpClient(options: HttpClientOptions = {}): HttpClient {
  const baseUrl =
    options.baseUrl === undefined
      ? resolveApiBaseUrlFromEnv()
      : options.baseUrl;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const now = options.now ?? (() => Date.now());
  const log = options.log ?? DEFAULT_LOG;
  const fetchImpl =
    options.fetch ??
    ((input: string, init?: RequestInit) => globalThis.fetch(input, init));

  async function request<T>({
    method,
    path,
    query,
    body,
    accessToken,
    fallbackMessage,
  }: HttpRequest): Promise<ApiResult<T>> {
    if (baseUrl === null) {
      // Sin dirección configurada no hay red que intentar: se nombra como tal y
      // no como un error de campo (BR2.2).
      return {
        ok: false,
        kind: "unreachable",
        status: null,
        message: DEFAULT_FAILURE_MESSAGES.unreachable,
      };
    }

    const url = buildUrl(baseUrl, path, query);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const startedAt = now();
    const headers: Record<string, string> = { Accept: "application/json" };

    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    if (accessToken !== undefined && accessToken !== null && accessToken !== "") {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    try {
      const response = await fetchImpl(url, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      const raw = await response.text();
      const elapsed = now() - startedAt;
      // Operación, ruta, código y duración: nada del cuerpo ni del token (BR2.7).
      log.warn(
        "DATA_REQUEST",
        `${method} ${API_PATH_PREFIX}${path} ${response.status} ${elapsed}ms`,
      );

      const kind = classifyStatus(response.status);

      if (kind === null) {
        return {
          ok: true,
          status: response.status,
          value: readJson(raw) as T,
        };
      }

      const error = readErrorEnvelope(raw);
      const failure: ApiFailure = {
        ok: false,
        kind,
        status: response.status,
        message: error?.message ?? fallbackMessage ?? DEFAULT_FAILURE_MESSAGES[kind],
      };

      const field = error?.field ?? error?.details?.[0]?.path;
      if (field !== undefined) {
        failure.field = field;
      }
      if (error?.code !== undefined) {
        failure.code = error.code;
      }

      return failure;
    } catch {
      // Tiempo agotado, conexión rechazada o cuerpo ilegible: todas son «sin
      // respuesta» y ninguna se disfraza de lista vacía (BR2.2).
      const elapsed = now() - startedAt;
      log.warn(
        "DATA_REQUEST_FAILED",
        `${method} ${API_PATH_PREFIX}${path} unreachable ${elapsed}ms`,
      );
      return {
        ok: false,
        kind: "unreachable",
        status: null,
        message: fallbackMessage ?? DEFAULT_FAILURE_MESSAGES.unreachable,
      };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    baseUrl,
    request,
  };
}
