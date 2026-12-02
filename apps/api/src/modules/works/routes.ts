import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

import {
  apiErrorBodySchema,
  cursorPageSchema,
  opinionViewSchema,
  paginationQuerySchema,
  workTypeSchema,
} from "@melodify/contracts/schemas";

const workOpinionsParamsSchema = z.strictObject({
  type: workTypeSchema,
  externalId: z
    .string()
    .min(1, "es obligatorio")
    .max(100, "no puede tener más de 100 caracteres"),
});

/**
 * Rutas por obra (`GET /works/:type/:externalId/opinions`).
 */
export const workRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/works/:type/:externalId/opinions",
    {
      preHandler: app.authenticate,
      schema: {
        tags: ["opiniones"],
        summary: "Lista las opiniones de una obra",
        params: workOpinionsParamsSchema,
        querystring: paginationQuerySchema,
        response: {
          200: cursorPageSchema(opinionViewSchema),
          401: apiErrorBodySchema,
          422: apiErrorBodySchema,
        },
      },
    },
    async (request) =>
      app.opinions.listByWork(
        request.params.type,
        request.params.externalId,
        request.user.sub,
        request.query,
      ),
  );
};
