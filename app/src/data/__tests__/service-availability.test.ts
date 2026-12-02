import type { HealthResponse } from "@melodify/contracts";

import type { HttpClient } from "../http-client";
import { createServiceAvailability } from "../service-availability";
import type { ApiResult } from "../types";

/**
 * Doble del transporte: la sonda solo debe hablar con `GET /health`, así que el
 * doble anota cada petición y devuelve lo que la prueba decida (TS-10). La firma
 * se declara genérica como la del puerto para que sustituirlo no pida un cast en
 * cada uso.
 */
function createHttpDouble(result: ApiResult<HealthResponse>) {
  const request = jest.fn(async () => result);
  return {
    request: request as unknown as HttpClient["request"],
    calls: request,
  };
}

const HEALTHY: ApiResult<HealthResponse> = {
  ok: true,
  status: 200,
  value: { status: "ok", version: "1.0.0", database: "up" },
};

const DATABASE_DOWN: ApiResult<HealthResponse> = {
  ok: false,
  kind: "server",
  status: 503,
  message: "El servicio ha fallado. Vuelve a intentarlo.",
};

const UNREACHABLE: ApiResult<HealthResponse> = {
  ok: false,
  kind: "unreachable",
  status: null,
  message: "El servicio no responde. Comprueba tu conexión y vuelve a intentarlo.",
};

describe("createServiceAvailability", () => {
  it("arranca en online y permite escribir", () => {
    const availability = createServiceAvailability({
      http: createHttpDouble(HEALTHY),
    });

    expect(availability.getStatus()).toBe("online");
    expect(availability.isWritable()).toBe(true);
  });

  it("una lectura correcta vuelve a online y habilita escribir", () => {
    const availability = createServiceAvailability({
      http: createHttpDouble(HEALTHY),
    });
    availability.noteRead({ ok: false, kind: "unreachable" });

    availability.noteRead({ ok: true });

    expect(availability.getStatus()).toBe("online");
    expect(availability.isWritable()).toBe(true);
  });

  it("una lectura sin respuesta pasa a offline, avisa y bloquea la escritura", () => {
    const availability = createServiceAvailability({
      http: createHttpDouble(HEALTHY),
    });
    const seen: string[] = [];
    availability.subscribe((status) => seen.push(status));

    availability.noteRead({ ok: false, kind: "unreachable" });

    expect(availability.getStatus()).toBe("offline");
    expect(availability.isWritable()).toBe(false);
    expect(seen).toEqual(["online", "offline"]);
  });

  it.each(["validation", "session", "conflict", "notFound", "rateLimit", "server"] as const)(
    "un fallo con respuesta (%s) no cambia el veredicto de red",
    (kind) => {
      const availability = createServiceAvailability({
        http: createHttpDouble(HEALTHY),
      });

      availability.noteRead({ ok: false, kind });

      expect(availability.getStatus()).toBe("online");
      expect(availability.isWritable()).toBe(true);
    },
  );

  it("solo consulta GET /health al reintentar y no en cada lectura", async () => {
    const http = createHttpDouble(HEALTHY);
    const availability = createServiceAvailability({ http });

    availability.noteRead({ ok: false, kind: "unreachable" });
    availability.noteRead({ ok: false, kind: "unreachable" });
    expect(http.calls).not.toHaveBeenCalled();

    await availability.retry();

    expect(http.calls).toHaveBeenCalledTimes(1);
    expect(http.calls).toHaveBeenCalledWith(
      expect.objectContaining({ method: "GET", path: "/health" }),
    );
  });

  it("un 200 con base arriba levanta el bloqueo", async () => {
    const availability = createServiceAvailability({
      http: createHttpDouble(HEALTHY),
    });
    availability.noteRead({ ok: false, kind: "unreachable" });
    const seen: string[] = [];
    availability.subscribe((status) => seen.push(status));

    await expect(availability.retry()).resolves.toBe(true);

    expect(availability.getStatus()).toBe("online");
    expect(availability.isWritable()).toBe(true);
    expect(seen).toEqual(["offline", "retrying", "online"]);
  });

  it("un 503 de la sonda mantiene el bloqueo y lo registra", async () => {
    const log = { warn: jest.fn() };
    const availability = createServiceAvailability({
      http: createHttpDouble(DATABASE_DOWN),
      log,
    });
    availability.noteRead({ ok: false, kind: "unreachable" });

    await expect(availability.retry()).resolves.toBe(false);

    expect(availability.getStatus()).toBe("offline");
    expect(availability.isWritable()).toBe(false);
    expect(log.warn).toHaveBeenCalledWith(
      "SERVICE_HEALTH_FAILED",
      expect.stringContaining("la sonda falló: server"),
    );
  });

  it("un 200 con la base caída mantiene el bloqueo", async () => {
    const log = { warn: jest.fn() };
    const availability = createServiceAvailability({
      http: createHttpDouble({
        ok: true,
        status: 200,
        value: { status: "degraded", version: "1.0.0", database: "down" },
      }),
      log,
    });

    await expect(availability.retry()).resolves.toBe(false);

    expect(availability.getStatus()).toBe("offline");
    expect(log.warn).toHaveBeenCalledWith(
      "SERVICE_HEALTH_FAILED",
      "la sonda de salud no confirma la base",
    );
  });

  it("una sonda sin respuesta también mantiene el bloqueo", async () => {
    const log = { warn: jest.fn() };
    const availability = createServiceAvailability({
      http: createHttpDouble(UNREACHABLE),
      log,
    });

    await expect(availability.retry()).resolves.toBe(false);

    expect(availability.getStatus()).toBe("offline");
    expect(log.warn).toHaveBeenCalledWith(
      "SERVICE_HEALTH_FAILED",
      expect.stringContaining("unreachable"),
    );
  });

  it("coalesce dos reintentos simultáneos en una sola sonda", async () => {
    const http = createHttpDouble(HEALTHY);
    const availability = createServiceAvailability({ http });

    const [first, second] = await Promise.all([
      availability.retry(),
      availability.retry(),
    ]);

    expect(first).toBe(true);
    expect(second).toBe(true);
    expect(http.calls).toHaveBeenCalledTimes(1);
  });

  it("reset vuelve a online sin sondear", () => {
    const http = createHttpDouble(HEALTHY);
    const availability = createServiceAvailability({ http });
    availability.noteRead({ ok: false, kind: "unreachable" });

    availability.reset();

    expect(availability.getStatus()).toBe("online");
    expect(availability.isWritable()).toBe(true);
    expect(http.calls).not.toHaveBeenCalled();
  });

  it("subscribe emite el valor vigente al establecerse y se puede dar de baja", () => {
    const availability = createServiceAvailability({
      http: createHttpDouble(HEALTHY),
    });
    const listener = jest.fn();

    const unsubscribe = availability.subscribe(listener);
    expect(listener).toHaveBeenCalledWith("online");

    unsubscribe();
    availability.noteRead({ ok: false, kind: "unreachable" });

    expect(listener).toHaveBeenCalledTimes(1);
  });
});
