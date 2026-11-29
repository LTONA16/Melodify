import type { FastifyInstance } from "fastify";

import { createUsersService, type UsersService } from "../modules/users/service";

/**
 * El servicio de perfiles como decorador (`app.users`).
 *
 * Se registra junto al cliente de base de datos, antes que las rutas, y la
 * declaración del decorador vive aquí para que `app.users` esté tipado en toda
 * la aplicación.
 */
declare module "fastify" {
  interface FastifyInstance {
    users: UsersService;
  }
}

export function registerUsers(app: FastifyInstance): void {
  app.decorate("users", createUsersService({ prisma: app.prisma }));
}
