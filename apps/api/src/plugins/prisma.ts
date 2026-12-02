import { PrismaClient } from "@prisma/client";
import type { FastifyInstance } from "fastify";

/**
 * El cliente de base de datos como decorador del servidor: `app.prisma`.
 *
 * Una sola instancia por proceso, cerrada en `onClose` para que las pruebas no
 * dejen conexiones abiertas (Vitest se queda esperando si las hay). El cliente
 * puede inyectarse: las pruebas de la sonda de salud no necesitan una base real,
 * y las que sí la necesitan apuntan a `melodify_test`.
 */
declare module "fastify" {
  interface FastifyInstance {
    prisma: PrismaClient;
  }
}

export interface RegisterPrismaOptions {
  /** Cliente ya construido (pruebas). Si falta, se construye con la configuración del entorno. */
  client?: PrismaClient;
  /** URL de PostgreSQL para asegurar timeouts de conexión y sentencia. */
  databaseUrl?: string;
}

const DEFAULT_CONNECT_TIMEOUT_SEC = "5";
const DEFAULT_STATEMENT_TIMEOUT_MS = "5000";

/**
 * Asegura `connect_timeout=5` y `options=-c statement_timeout=5000` en la URL
 * de PostgreSQL cuando no fueron definidos explícitamente (NFR3.1).
 */
export function withDatabaseTimeouts(databaseUrl: string): string {
  const url = new URL(databaseUrl);

  if (!url.searchParams.has("connect_timeout")) {
    url.searchParams.set("connect_timeout", DEFAULT_CONNECT_TIMEOUT_SEC);
  }

  const existingOptions = url.searchParams.get("options");
  if (existingOptions === null || !existingOptions.includes("statement_timeout")) {
    const timeoutOption = `-c statement_timeout=${DEFAULT_STATEMENT_TIMEOUT_MS}`;
    url.searchParams.set(
      "options",
      existingOptions !== null && existingOptions.trim().length > 0
        ? `${existingOptions} ${timeoutOption}`
        : timeoutOption,
    );
  }

  return url.toString();
}

export function registerPrisma(
  app: FastifyInstance,
  options: RegisterPrismaOptions = {},
): PrismaClient {
  const sourceUrl = options.databaseUrl ?? process.env.DATABASE_URL;
  const client =
    options.client ??
    new PrismaClient(
      sourceUrl !== undefined ? { datasourceUrl: withDatabaseTimeouts(sourceUrl) } : undefined,
    );

  app.decorate("prisma", client);
  app.addHook("onClose", async () => {
    await client.$disconnect();
  });

  return client;
}
