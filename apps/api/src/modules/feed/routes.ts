import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";

import {
  apiErrorBodySchema,
  cursorPageSchema,
  opinionViewSchema,
  paginationQuerySchema,
} from "@melodify/contracts/schemas";

/**
 * Feed global paginado por cursor (`GET /feed`).
 */
export const feedRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/feed",
    {
      preHandler: app.authenticate,
      schema: {
        tags: ["feed"],
        summary: "Lee el feed global de opiniones",
        querystring: paginationQuerySchema,
        response: {
          200: cursorPageSchema(opinionViewSchema),
          401: apiErrorBodySchema,
          422: apiErrorBodySchema,
        },
      },
    },
    async (request) => app.opinions.listFeed(request.user.sub, request.query),
  );
};
