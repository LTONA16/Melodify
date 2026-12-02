import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";

import {
  apiErrorBodySchema,
  displayNameSchema,
  userViewSchema,
} from "@melodify/contracts/schemas";

import { countVisibleChars, MAX_BIO_CHARS } from "../../lib/text";

const UPDATE_PROFILE_RATE_LIMIT = { max: 20, timeWindow: "1 minute" } as const;
const DELETE_ACCOUNT_RATE_LIMIT = { max: 5, timeWindow: "1 minute" } as const;

const updateProfileBodySchema = z
  .strictObject({
    displayName: displayNameSchema.optional(),
    bio: z.string().nullable().optional(),
    avatarUrl: z
      .string()
      .max(512, "no puede tener más de 512 caracteres")
      .nullable()
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (
      value.displayName === undefined &&
      value.bio === undefined &&
      value.avatarUrl === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["cuerpo"],
        message: "debes enviar al menos un campo para actualizar",
      });
      return;
    }

    if (value.bio !== undefined && value.bio !== null) {
      if (value.bio.trim().length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["bio"],
          message: "no puede estar vacía ni contener solo espacios",
        });
      } else if (countVisibleChars(value.bio) > MAX_BIO_CHARS) {
        ctx.addIssue({
          code: "custom",
          path: ["bio"],
          message: `no puede tener más de ${MAX_BIO_CHARS} caracteres visibles`,
        });
      }
    }

    if (value.avatarUrl !== undefined && value.avatarUrl !== null) {
      let validHttpUrl = false;
      try {
        const parsed = new URL(value.avatarUrl);
        validHttpUrl = parsed.protocol === "http:" || parsed.protocol === "https:";
      } catch {
        validHttpUrl = false;
      }

      if (!validHttpUrl) {
        ctx.addIssue({
          code: "custom",
          path: ["avatarUrl"],
          message: "debe ser una URL http:// o https:// válida",
        });
      }
    }
  });

/**
 * Rutas sobre la cuenta dueña de la sesión (`/me`, `PATCH /users/me`, `DELETE /users/me`).
 */
export const meRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    "/me",
    {
      preHandler: app.authenticate,
      schema: {
        tags: ["cuentas"],
        summary: "La cuenta de la sesión actual",
        response: { 200: userViewSchema, 401: apiErrorBodySchema },
      },
    },
    async (request) => app.auth.me(request.user.sub),
  );

  app.patch(
    "/users/me",
    {
      preHandler: app.authenticate,
      config: { rateLimit: UPDATE_PROFILE_RATE_LIMIT },
      schema: {
        tags: ["cuentas"],
        summary: "Actualiza el perfil público de la cuenta actual",
        body: updateProfileBodySchema,
        response: {
          200: userViewSchema,
          401: apiErrorBodySchema,
          422: apiErrorBodySchema,
        },
      },
    },
    async (request) => app.users.updateProfile(request.user.sub, request.body),
  );

  app.delete(
    "/users/me",
    {
      preHandler: app.authenticate,
      config: { rateLimit: DELETE_ACCOUNT_RATE_LIMIT },
      schema: {
        tags: ["cuentas"],
        summary: "Elimina y anonimiza de inmediato la cuenta actual",
        response: {
          204: z.null(),
          401: apiErrorBodySchema,
        },
      },
    },
    async (request, reply) => {
      await app.users.deleteAccount(request.user.sub);
      return reply.code(204).send(null);
    },
  );
};
