import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";

import {
  apiErrorBodySchema,
  authorDetailViewSchema,
  authorViewSchema,
  cursorPageSchema,
  followingListSchema,
  handleParamsSchema,
  paginationQuerySchema,
  toggleFollowResultSchema,
} from "@melodify/contracts/schemas";

/**
 * Perfiles y seguimientos.
 *
 * Todas las rutas exigen sesión: hasta el `followedByMe` más inocente se
 * calcula contra quien mira, así que sin saber quién mira la respuesta no
 * existe. El perfil se identifica por `handle` —la identidad pública— y no por
 * el id interno.
 *
 * Seguir es `PUT` y dejar de seguir es `DELETE`, ambos idempotentes: reintentar
 * por mala cobertura deja el mismo estado en vez de alternarlo.
 */
const FOLLOW_RATE_LIMIT = { max: 60, timeWindow: "1 minute" } as const;

export const userRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/users/:handle",
    {
      preHandler: app.authenticate,
      schema: {
        tags: ["perfiles"],
        summary: "El perfil de una cuenta, con sus contadores",
        params: handleParamsSchema,
        response: { 200: authorDetailViewSchema, 401: apiErrorBodySchema, 404: apiErrorBodySchema },
      },
    },
    async (request) => app.users.getProfile(request.params.handle, request.user.sub),
  );

  app.get(
    "/users/:handle/followers",
    {
      preHandler: app.authenticate,
      schema: {
        tags: ["perfiles"],
        summary: "Quién sigue a esa cuenta (paginado por cursor)",
        params: handleParamsSchema,
        querystring: paginationQuerySchema,
        response: {
          200: cursorPageSchema(authorViewSchema),
          401: apiErrorBodySchema,
          404: apiErrorBodySchema,
          422: apiErrorBodySchema,
        },
      },
    },
    async (request) =>
      app.users.listFollowers(request.params.handle, request.user.sub, request.query),
  );

  app.get(
    "/users/:handle/following",
    {
      preHandler: app.authenticate,
      schema: {
        tags: ["perfiles"],
        summary: "A quién sigue esa cuenta",
        params: handleParamsSchema,
        response: { 200: followingListSchema, 401: apiErrorBodySchema, 404: apiErrorBodySchema },
      },
    },
    async (request) => app.users.listFollowing(request.params.handle, request.user.sub),
  );

  app.put(
    "/users/:handle/follow",
    {
      preHandler: app.authenticate,
      config: { rateLimit: FOLLOW_RATE_LIMIT },
      schema: {
        tags: ["perfiles"],
        summary: "Sigue a esa cuenta (idempotente)",
        params: handleParamsSchema,
        response: {
          200: toggleFollowResultSchema,
          401: apiErrorBodySchema,
          404: apiErrorBodySchema,
          409: apiErrorBodySchema,
        },
      },
    },
    async (request) => app.users.follow(request.params.handle, request.user.sub),
  );

  app.delete(
    "/users/:handle/follow",
    {
      preHandler: app.authenticate,
      config: { rateLimit: FOLLOW_RATE_LIMIT },
      schema: {
        tags: ["perfiles"],
        summary: "Deja de seguir a esa cuenta (idempotente)",
        params: handleParamsSchema,
        response: {
          200: toggleFollowResultSchema,
          401: apiErrorBodySchema,
          404: apiErrorBodySchema,
          409: apiErrorBodySchema,
        },
      },
    },
    async (request) => app.users.unfollow(request.params.handle, request.user.sub),
  );
};
