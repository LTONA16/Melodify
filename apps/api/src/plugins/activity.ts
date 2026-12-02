import type { FastifyInstance } from "fastify";

import { createActivityService, type ActivityService } from "../modules/activity/service";

/**
 * El servicio de actividad pública derivada como decorador (`app.activity`).
 */
declare module "fastify" {
  interface FastifyInstance {
    activity: ActivityService;
  }
}

export function registerActivity(app: FastifyInstance): void {
  app.decorate("activity", createActivityService({ prisma: app.prisma }));
}
