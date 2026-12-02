import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

import {
  apiErrorBodySchema,
  opinionInputSchema,
  opinionViewSchema,
  ratingSchema,
} from "@melodify/contracts/schemas";

const opinionParamsSchema = z.strictObject({
  id: z.string().min(1, "es obligatorio"),
});

const EDIT_OPINION_RATE_LIMIT = { max: 30, timeWindow: "1 minute" } as const;

const editOpinionBodySchema = z.strictObject({
  rating: ratingSchema,
  text: z
    .string()
    .min(1, "debe tener al menos 1 carácter")
    .max(2000, "no puede tener más de 2000 caracteres")
    .refine((value) => value.trim().length > 0, "no puede estar en blanco"),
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

  app.patch(
    "/opinions/:id",
    {
      preHandler: app.authenticate,
      config: { rateLimit: EDIT_OPINION_RATE_LIMIT },
      schema: {
        tags: ["opiniones"],
        summary: "Edita la valoración y el texto de una opinión propia",
        params: opinionParamsSchema,
        body: editOpinionBodySchema,
        response: {
          200: opinionViewSchema,
          401: apiErrorBodySchema,
          403: apiErrorBodySchema,
          404: apiErrorBodySchema,
          422: apiErrorBodySchema,
        },
      },
    },
    async (request) =>
      app.opinions.edit(request.params.id, request.user.sub, request.body),
  );
};
