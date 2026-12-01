import type { FastifyInstance } from "fastify";

import {
  createOpinionsService,
  type OpinionsService,
} from "../modules/opinions/service";

/**
 * El servicio de opiniones y feed como decorador (`app.opinions`).
 *
 * Se registra junto al cliente de base de datos, antes que las rutas, para que
 * `opinions`, `works` y `feed` compartan la misma instancia y U4 reutilice C3.
 */
declare module "fastify" {
  interface FastifyInstance {
    opinions: OpinionsService;
  }
}

export function registerOpinions(app: FastifyInstance): void {
  app.decorate("opinions", createOpinionsService({ prisma: app.prisma }));
}
