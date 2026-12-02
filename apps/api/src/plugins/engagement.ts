import type { FastifyInstance } from "fastify";

import {
  createEngagementService,
  type EngagementService,
} from "../modules/engagement/service";

/**
 * El servicio de reacciones y comentarios como decorador (`app.engagement`).
 */
declare module "fastify" {
  interface FastifyInstance {
    engagement: EngagementService;
  }
}

export function registerEngagement(app: FastifyInstance): void {
  app.decorate("engagement", createEngagementService({ prisma: app.prisma }));
}
