import type { SessionView as ApiSessionView } from "@melodify/contracts";
import type { RefreshOutcome } from "@melodify/app-session";

import { createApiClient, type SessionPort } from "../api-client";
import type { HttpClient } from "../http-client";
import type { ApiResult } from "../types";

function createHttp(results: ApiResult<unknown>[]) {
  const queue = [...results];
  const request = jest.fn(async () => {
    const next = queue.shift();
    if (next === undefined) {
      throw new Error("el doble de fetch se quedó sin respuestas");
    }
    return next;
  });

  return {
    baseUrl: "http://192.168.1.20:3000/api/v1",
    request: request as unknown as HttpClient["request"],
    calls: request,
  } satisfies HttpClient & { calls: jest.Mock };
}

function createSession(
  options: { accessToken?: string | null; refresh?: RefreshOutcome } = {},
) {
  const getAccessToken = jest.fn(() => options.accessToken ?? "access-1");
  const refreshOnce = jest.fn(
    async () =>
      options.refresh ??
      ({
        kind: "refreshed",
        accessToken: "access-2",
        refreshToken: "refresh-2",
      } as RefreshOutcome),
  );
  const expire = jest.fn(async () => {});

  return {
    getAccessToken,
    refreshOnce,
    expire,
  } as unknown as SessionPort & {
    getAccessToken: jest.Mock;
    refreshOnce: jest.Mock;
    expire: jest.Mock;
  };
}

const SESSION_VIEW: ApiSessionView = {
  user: {
    id: "u1",
    handle: "merce",
    displayName: "Merce",
    createdAt: "2026-11-01T09:00:00.000Z",
  },
  accessToken: "access-1",
  refreshToken: "refresh-1",
  expiresIn: 900,
};

function ok<T>(value: T): ApiResult<T> {
  return { ok: true, status: 200, value };
}

function failure(
  kind: ApiResult<never> extends never ? never : "session" | "unreachable" | "server",
  status: number | null,
): ApiResult<never> {
  return {
    ok: false,
    kind,
    status,
    message: "mensaje",
  };
}

describe("createApiClient: peticiones autenticadas", () => {
  it("envía el Bearer de la sesión y devuelve el valor", async () => {
    const http = createHttp([ok({ items: [] })]);
    const client = createApiClient({ http });
    client.attachSession(createSession());

    const result = await client.request({ method: "GET", path: "/feed" });

    expect(result).toEqual({ ok: true, status: 200, value: { items: [] } });
    expect(http.calls).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "GET",
        path: "/feed",
        accessToken: "access-1",
      }),
    );
  });

  it("responde fallo de sesión si no hay sesión enganchada", async () => {
    const http = createHttp([]);
    const client = createApiClient({ http });

    await expect(
      client.request({ method: "GET", path: "/feed" }),
    ).resolves.toMatchObject({ ok: false, kind: "session", status: null });
    expect(http.calls).not.toHaveBeenCalled();
  });

  it("no reintenta ni renueva ante un fallo que no es 401", async () => {
    const session = createSession();
    const http = createHttp([failure("server", 500)]);
    const client = createApiClient({ http });
    client.attachSession(session);

    await expect(
      client.request({ method: "GET", path: "/feed" }),
    ).resolves.toMatchObject({ ok: false, kind: "server" });
    expect(session.refreshOnce).not.toHaveBeenCalled();
  });

  it("ante un 401 renueva una vez y reintenta con el token nuevo", async () => {
    const session = createSession();
    const http = createHttp([failure("session", 401), ok({ ok: true })]);
    const client = createApiClient({ http });
    client.attachSession(session);

    await expect(
      client.request({ method: "GET", path: "/me" }),
    ).resolves.toEqual({ ok: true, status: 200, value: { ok: true } });

    expect(session.refreshOnce).toHaveBeenCalledTimes(1);
    expect(http.calls).toHaveBeenLastCalledWith(
      expect.objectContaining({ accessToken: "access-2" }),
    );
    expect(session.expire).not.toHaveBeenCalled();
  });

  it("ante un segundo 401 caduca la sesión y no reintenta otra vez", async () => {
    const session = createSession();
    const http = createHttp([
      failure("session", 401),
      failure("session", 401),
    ]);
    const client = createApiClient({ http });
    client.attachSession(session);

    await expect(
      client.request({ method: "GET", path: "/me" }),
    ).resolves.toMatchObject({ ok: false, kind: "session" });

    expect(http.calls).toHaveBeenCalledTimes(2);
    expect(session.expire).toHaveBeenCalledTimes(1);
  });

  it("si la renovación caduca, no reintenta y cierra la sesión", async () => {
    const session = createSession({ refresh: { kind: "expired" } });
    const http = createHttp([failure("session", 401)]);
    const client = createApiClient({ http });
    client.attachSession(session);

    await expect(
      client.request({ method: "GET", path: "/me" }),
    ).resolves.toMatchObject({ ok: false, kind: "session" });

    expect(http.calls).toHaveBeenCalledTimes(1);
    expect(session.expire).toHaveBeenCalledTimes(1);
  });

  it("si la renovación no llega, conserva la sesión y avisa sin conexión", async () => {
    const session = createSession({ refresh: { kind: "unreachable" } });
    const http = createHttp([failure("session", 401)]);
    const client = createApiClient({ http });
    client.attachSession(session);

    await expect(
      client.request({ method: "GET", path: "/me" }),
    ).resolves.toMatchObject({ ok: false, kind: "unreachable", status: null });

    expect(session.expire).not.toHaveBeenCalled();
  });

  it("publicRequest no envía token", async () => {
    const http = createHttp([ok({ status: "ok" })]);
    const client = createApiClient({ http });
    client.attachSession(createSession());

    await client.publicRequest({ method: "GET", path: "/health" });

    expect(http.calls).toHaveBeenCalledWith(
      expect.not.objectContaining({ accessToken: expect.anything() }),
    );
  });
});

describe("createApiClient: puerto de sesión", () => {
  it("login traduce el 200 a usuario y tokens", async () => {
    const http = createHttp([ok(SESSION_VIEW)]);
    const client = createApiClient({ http });

    await expect(
      client.login({ handle: "merce", password: "secreto" }),
    ).resolves.toEqual({
      ok: true,
      user: { id: "u1", handle: "merce", displayName: "Merce" },
      tokens: { accessToken: "access-1", refreshToken: "refresh-1" },
    });
  });

  it("login usa el alias userId si falta id", async () => {
    const http = createHttp([
      ok({
        ...SESSION_VIEW,
        user: { ...SESSION_VIEW.user, id: "", userId: "alias" },
      }),
    ]);
    const client = createApiClient({ http });

    await expect(
      client.login({ handle: "merce", password: "secreto" }),
    ).resolves.toMatchObject({ ok: true, user: { id: "alias" } });
  });

  it.each([
    [401, "invalid"],
    [500, "failure"],
  ] as const)("login traduce el %s a %s", async (status, kind) => {
    const http = createHttp([
      {
        ok: false,
        kind: status === 401 ? "session" : "server",
        status,
        message: "No pudimos entrar.",
        ...(status === 500 ? {} : {}),
      } as ApiResult<never>,
    ]);
    const client = createApiClient({ http });

    await expect(
      client.login({ handle: "merce", password: "secreto" }),
    ).resolves.toMatchObject({ ok: false, kind });
  });

  it("login traduce un fallo de red a unreachable", async () => {
    const http = createHttp([failure("unreachable", null)]);
    const client = createApiClient({ http });

    await expect(
      client.login({ handle: "merce", password: "secreto" }),
    ).resolves.toEqual({ ok: false, kind: "unreachable" });
  });

  it("login conserva el campo de un 422", async () => {
    const http = createHttp([
      {
        ok: false,
        kind: "validation",
        status: 422,
        message: "El handle no es válido.",
        field: "handle",
      },
    ]);
    const client = createApiClient({ http });

    await expect(
      client.login({ handle: "m", password: "secreto" }),
    ).resolves.toEqual({
      ok: false,
      kind: "failure",
      message: "El handle no es válido.",
      field: "handle",
    });
  });

  it("refresh traduce el 200 a tokens nuevos", async () => {
    const http = createHttp([ok(SESSION_VIEW)]);
    const client = createApiClient({ http });

    await expect(
      client.refresh({ refreshToken: "refresh-1" }),
    ).resolves.toEqual({
      ok: true,
      tokens: { accessToken: "access-1", refreshToken: "refresh-1" },
    });
  });

  it.each([
    ["session", 401, "expired"],
    ["validation", 422, "expired"],
    ["server", 503, "unreachable"],
    ["unreachable", null, "unreachable"],
    ["rateLimit", 429, "failure"],
  ] as const)(
    "refresh traduce %s/%s a %s",
    async (kind, status, expected) => {
      const http = createHttp([
        { ok: false, kind, status, message: "no" } as ApiResult<never>,
      ]);
      const client = createApiClient({ http });

      await expect(
        client.refresh({ refreshToken: "refresh-1" }),
      ).resolves.toMatchObject({ ok: false, kind: expected });
    },
  );

  it("logout avisa cuando el servicio no confirma la revocación", async () => {
    const log = { warn: jest.fn() };
    const http = createHttp([failure("unreachable", null)]);
    const client = createApiClient({ http, log });

    await client.logout({ refreshToken: "refresh-1" });

    expect(log.warn).toHaveBeenCalledWith(
      "SESSION_LOGOUT_FAILED",
      expect.stringContaining("unreachable"),
    );
  });

  it("logout no avisa si el token ya no era válido", async () => {
    const log = { warn: jest.fn() };
    const http = createHttp([failure("session", 401)]);
    const client = createApiClient({ http, log });

    await client.logout({ refreshToken: "refresh-1" });

    expect(log.warn).not.toHaveBeenCalled();
  });
});
