import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

import {
  apiErrorBodySchema,
  commentInputSchema,
  commentViewSchema,
  cursorPageSchema,
  paginationQuerySchema,
  toggleLikeResultSchema,
} from "@melodify/contracts/schemas";

const LIKE_RATE_LIMIT = { max: 60, timeWindow: "1 minute" } as const;
const COMMENT_RATE_LIMIT = { max: 30, timeWindow: "1 minute" } as const;

const opinionParamsSchema = z.strictObject({
  id: z.string().min(1, "es obligatorio"),
});

/**
 * Rutas de interacción social sobre opiniones (`like` y `comments`).
 */
export const engagementRoutes: FastifyPluginAsyncZod = async (app) => {
  app.put(
    "/opinions/:id/like",
    {
      preHandler: app.authenticate,
      config: { rateLimit: LIKE_RATE_LIMIT },
      schema: {
        tags: ["interacciones"],
        summary: "Da me gusta a una opinión (idempotente)",
        params: opinionParamsSchema,
        response: {
          200: toggleLikeResultSchema,
          401: apiErrorBodySchema,
          404: apiErrorBodySchema,
          422: apiErrorBodySchema,
        },
      },
    },
    async (request) => app.engagement.like(request.params.id, request.user.sub),
  );

  app.delete(
    "/opinions/:id/like",
    {
      preHandler: app.authenticate,
      config: { rateLimit: LIKE_RATE_LIMIT },
      schema: {
        tags: ["interacciones"],
        summary: "Quita el me gusta de una opinión (idempotente)",
        params: opinionParamsSchema,
        response: {
          200: toggleLikeResultSchema,
          401: apiErrorBodySchema,
          404: apiErrorBodySchema,
          422: apiErrorBodySchema,
        },
      },
    },
    async (request) => app.engagement.unlike(request.params.id, request.user.sub),
  );

  app.post(
    "/opinions/:id/comments",
    {
      preHandler: app.authenticate,
      config: { rateLimit: COMMENT_RATE_LIMIT },
      schema: {
        tags: ["interacciones"],
        summary: "Comenta una opinión (con soporte de clave de idempotencia)",
        params: opinionParamsSchema,
        body: commentInputSchema,
        response: {
          201: commentViewSchema,
          401: apiErrorBodySchema,
          404: apiErrorBodySchema,
          422: apiErrorBodySchema,
        },
      },
    },
    async (request, reply) => {
      const comment = await app.engagement.createComment(
        request.params.id,
        request.user.sub,
        request.body,
      );
      return reply.code(201).send(comment);
    },
  );

  app.get(
    "/opinions/:id/comments",
    {
      preHandler: app.authenticate,
      schema: {
        tags: ["interacciones"],
        summary: "Lista los comentarios de una opinión (paginado por cursor)",
        params: opinionParamsSchema,
        querystring: paginationQuerySchema,
        response: {
          200: cursorPageSchema(commentViewSchema),
          401: apiErrorBodySchema,
          404: apiErrorBodySchema,
          422: apiErrorBodySchema,
        },
      },
    },
    async (request) =>
      app.engagement.listComments(request.params.id, request.user.sub, request.query),
  );
};
