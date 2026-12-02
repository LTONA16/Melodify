import type { FastifyInstance } from "fastify";
import { ZodError } from "zod";

import type { ApiErrorBody, ApiErrorDetail } from "@melodify/contracts";

import { ApiError, type ApiErrorCodeValue } from "../lib/errors";

/**
 * Un solo envoltorio de error para todo el API y un solo sitio que decide el
 * código HTTP.
 *
 * Qué garantiza:
 * - **Nada se filtra.** Un fallo inesperado responde 500 con un mensaje llano;
 *   el detalle (y la traza) se queda en el registro del servidor.
 * - **La validación es 422**, no 400: el cuerpo llegó bien formado pero trae
 *   datos que no cumplen la regla, y eso es lo que la app necesita distinguir.
 * - **El 400 de JSON malformado y el 413 por tamaño** se traducen también al
 *   sobre único en español.
 * - **El 429 del límite de peticiones** también habla el mismo idioma.
 *
 * El mensaje siempre va en español y dice qué puede hacer la persona; el `code`
 * es lo que programa la app.
 */
export interface ErrorResponse {
  statusCode: number;
  body: ApiErrorBody;
}

const VALIDATION_MESSAGE = "Revisa los datos: hay campos que no son válidos.";
const MALFORMED_JSON_MESSAGE = "El cuerpo de la petición no es JSON válido.";
const PAYLOAD_TOO_LARGE_MESSAGE =
  "La petición supera el tamaño máximo permitido (64 KiB).";
const RATE_LIMITED_MESSAGE =
  "Has hecho demasiadas peticiones seguidas. Espera un momento y vuelve a intentarlo.";
const INTERNAL_MESSAGE = "Algo falló en el servidor. Inténtalo de nuevo.";
const NOT_FOUND_MESSAGE = "No encontramos lo que buscas.";

export function errorBody(
  code: ApiErrorCodeValue,
  message: string,
  details?: ApiErrorDetail[],
  field?: string,
): ApiErrorBody {
  const resolvedField =
    field ?? (details !== undefined && details.length > 0 ? details[0]?.path : undefined);

  return {
    error: {
      code,
      message,
      ...(resolvedField !== undefined ? { field: resolvedField } : {}),
      ...(details !== undefined && details.length > 0 ? { details } : {}),
    },
  };
}

interface FastifyLikeError {
  statusCode?: number;
  code?: string;
  validation?: unknown;
}

function isFastifyLikeError(value: unknown): value is FastifyLikeError {
  return typeof value === "object" && value !== null;
}

/** `/author/handle` → `author.handle`, que es como lo lee una persona. */
function fieldPath(instancePath: string): string {
  const trimmed = instancePath.replace(/^\//, "").replace(/\//g, ".");
  return trimmed.length > 0 ? trimmed : "cuerpo";
}

function detailsFromValidation(validation: unknown): ApiErrorDetail[] {
  if (!Array.isArray(validation)) {
    return [];
  }

  return validation.map((item: unknown) => {
    const entry = (item ?? {}) as { instancePath?: unknown; message?: unknown };
    return {
      path:
        typeof entry.instancePath === "string" ? fieldPath(entry.instancePath) : "cuerpo",
      message: typeof entry.message === "string" ? entry.message : "no es válido",
    };
  });
}

function detailsFromZod(error: ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    path: issue.path.join(".") || "cuerpo",
    message: issue.message,
  }));
}

/**
 * La traducción de cualquier fallo a la respuesta HTTP. Es una función pura para
 * poder probarla sin levantar el servidor.
 */
export function toErrorResponse(error: unknown): ErrorResponse {
  if (error instanceof ApiError) {
    return {
      statusCode: error.statusCode,
      body: errorBody(error.code, error.message, error.details, error.field),
    };
  }

  if (error instanceof ZodError) {
    const details = detailsFromZod(error);
    return {
      statusCode: 422,
      body: errorBody("validation_failed", VALIDATION_MESSAGE, details, details[0]?.path),
    };
  }

  if (isFastifyLikeError(error)) {
    if (error.validation !== undefined) {
      const details = detailsFromValidation(error.validation);
      return {
        statusCode: 422,
        body: errorBody(
          "validation_failed",
          VALIDATION_MESSAGE,
          details,
          details[0]?.path,
        ),
      };
    }

    if (error.statusCode === 413 || error.code === "FST_ERR_CTP_BODY_TOO_LARGE") {
      return {
        statusCode: 413,
        body: errorBody("payload_too_large", PAYLOAD_TOO_LARGE_MESSAGE),
      };
    }

    if (error.statusCode === 400) {
      return {
        statusCode: 400,
        body: errorBody("validation_failed", MALFORMED_JSON_MESSAGE),
      };
    }

    if (error.statusCode === 429) {
      return { statusCode: 429, body: errorBody("rate_limited", RATE_LIMITED_MESSAGE) };
    }
  }

  return { statusCode: 500, body: errorBody("internal_error", INTERNAL_MESSAGE) };
}

export function registerErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler((error, request, reply) => {
    const response = toErrorResponse(error);

    // El detalle se queda en el servidor: es lo único que permite diagnosticar
    // sin enseñar la traza a quien hizo la petición.
    if (response.statusCode >= 500) {
      request.log.error({ err: error }, "error no controlado");
    }

    return reply.code(response.statusCode).send(response.body);
  });

  app.setNotFoundHandler((_request, reply) => {
    return reply.code(404).send(errorBody("not_found", NOT_FOUND_MESSAGE));
  });
}
