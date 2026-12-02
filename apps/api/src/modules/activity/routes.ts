import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";

import {
  activityViewSchema,
  apiErrorBodySchema,
  cursorPageSchema,
  handleParamsSchema,
  paginationQuerySchema,
} from "@melodify/contracts/schemas";

/**
 * Ruta de actividad pública derivada (`GET /users/:handle/activity`).
 */
export const activityRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/users/:handle/activity",
    {
      preHandler: app.authenticate,
      schema: {
        tags: ["actividad"],
        summary: "Lista la actividad pública vigente de una cuenta",
        params: handleParamsSchema,
        querystring: paginationQuerySchema,
        response: {
          200: cursorPageSchema(activityViewSchema),
          401: apiErrorBodySchema,
          404: apiErrorBodySchema,
          422: apiErrorBodySchema,
        },
      },
    },
    async (request) =>
      app.activity.listActivity(request.params.handle, request.user.sub, request.query),
  );
};
