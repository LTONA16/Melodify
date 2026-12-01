import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

import {
  apiErrorBodySchema,
  opinionInputSchema,
  opinionViewSchema,
} from "@melodify/contracts/schemas";

const opinionParamsSchema = z.strictObject({
  id: z.string().min(1, "es obligatorio"),
});

/**
 * Rutas de opiniones (`POST /opinions` y `GET /opinions/:id`).
 */
export const opinionRoutes: FastifyPluginAsyncZod = async (app) => {
  app.post(
    "/opinions",
    {
      preHandler: app.authenticate,
      schema: {
        tags: ["opiniones"],
        summary: "Publica una opinión sobre una obra",
        body: opinionInputSchema,
        response: {
          201: opinionViewSchema,
          401: apiErrorBodySchema,
          409: apiErrorBodySchema,
          422: apiErrorBodySchema,
        },
      },
    },
    async (request, reply) => {
      const opinion = await app.opinions.publish(request.user.sub, request.body);
      return reply.code(201).send(opinion);
    },
  );

  app.get(
    "/opinions/:id",
    {
      preHandler: app.authenticate,
      schema: {
        tags: ["opiniones"],
        summary: "Lee una opinión por su identificador",
        params: opinionParamsSchema,
        response: {
          200: opinionViewSchema,
          401: apiErrorBodySchema,
          404: apiErrorBodySchema,
        },
      },
    },
    async (request) => app.opinions.getOpinionView(request.params.id, request.user.sub),
  );
};
