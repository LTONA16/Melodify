import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";

import type { HealthResponse } from "@melodify/contracts";
import { apiErrorBodySchema, healthResponseSchema } from "@melodify/contracts/schemas";

import { errorBody } from "../../plugins/errors";
import { API_VERSION } from "../../version";

export interface HealthRoutesOptions {
  timeoutMs?: number;
}

const DEFAULT_HEALTH_TIMEOUT_MS = 2_000;
const DATABASE_UNAVAILABLE_MESSAGE =
  "La base de datos no está disponible en este momento. Inténtalo de nuevo.";

async function probeDatabaseWithTimeout(
  probe: () => Promise<unknown>,
  timeoutMs: number,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      probe(),
      new Promise<never>((_resolve, reject) => {
        timer = setTimeout(() => {
          reject(new Error(`Sonda de base de datos superó ${timeoutMs} ms`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) {
      clearTimeout(timer);
    }
  }
}

/**
 * `GET /health`: ¿está vivo el servicio y alcanza su base de datos?
 *
 * El `503` usa el sobre canónico de error (`database_unavailable`) en español
 * para que quien lo consuma trate cualquier caída de base de forma uniforme.
 */
export const healthRoutes: FastifyPluginAsyncZod<HealthRoutesOptions> = async (
  app,
  options,
) => {
  const timeoutMs = options.timeoutMs ?? DEFAULT_HEALTH_TIMEOUT_MS;

  app.get(
    "/health",
    {
      schema: {
        tags: ["salud"],
        summary: "Sonda de vida y de base de datos",
        response: { 200: healthResponseSchema, 503: apiErrorBodySchema },
      },
    },
    async (request, reply) => {
      try {
        await probeDatabaseWithTimeout(
          () => app.prisma.$queryRawUnsafe("SELECT 1"),
          timeoutMs,
        );
        const payload: HealthResponse = {
          status: "ok",
          version: API_VERSION,
          database: "up",
        };
        return payload;
      } catch (error) {
        // Sin base de datos el servicio responde 503 sin exponer detalles técnicos.
        request.log.error({ err: error }, "la base de datos no responde");
        return reply
          .code(503)
          .send(errorBody("database_unavailable", DATABASE_UNAVAILABLE_MESSAGE));
      }
    },
  );
};
