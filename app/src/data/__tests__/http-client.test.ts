import {
  DEFAULT_FAILURE_MESSAGES,
  REQUEST_TIMEOUT_MS,
  createHttpClient,
} from "../http-client";
import { resolveApiBaseUrl, resolveApiBaseUrlFromEnv } from "../env";

function jsonResponse(status: number, body: unknown): Response {
  return {
    status,
    text: async () => JSON.stringify(body),
  } as unknown as Response;
}

function emptyResponse(status: number): Response {
  return { status, text: async () => "" } as unknown as Response;
}

const BASE = "http://192.168.1.20:3000/api/v1";

describe("resolveApiBaseUrl", () => {
  it("añade /api/v1 a una base sin prefijo", () => {
    expect(resolveApiBaseUrl("http://192.168.1.20:3000")).toBe(BASE);
  });

  it("recorta las barras finales", () => {
    expect(resolveApiBaseUrl("http://192.168.1.20:3000///")).toBe(BASE);
  });

  it("no duplica /api/v1 si ya venía", () => {
    expect(resolveApiBaseUrl(`${BASE}/`)).toBe(BASE);
  });

  it("acepta https", () => {
    expect(resolveApiBaseUrl("https://melodify.local")).toBe(
      "https://melodify.local/api/v1",
    );
  });

  it.each([
    "",
    "   ",
    "localhost:3000",
    "ftp://192.168.1.20",
    "http://",
    "http://usuario:clave@192.168.1.20:3000",
    "http://192.168.1.20:3000?x=1",
    "http://192.168.1.20:3000#frag",
  ])("devuelve null con una base inválida: %s", (raw) => {
    expect(resolveApiBaseUrl(raw)).toBeNull();
  });

  it("devuelve null sin valor", () => {
    expect(resolveApiBaseUrl(null)).toBeNull();
    expect(resolveApiBaseUrl(undefined)).toBeNull();
  });

  it("lee la variable pública del entorno", () => {
    expect(
      resolveApiBaseUrlFromEnv({ EXPO_PUBLIC_API_URL: "http://10.0.0.2:3000" }),
    ).toBe("http://10.0.0.2:3000/api/v1");
    expect(resolveApiBaseUrlFromEnv({})).toBeNull();
  });
});

describe("createHttpClient", () => {
  it("construye la URL con base, ruta y query, y envía el Bearer y el cuerpo", async () => {
    const fetchMock = jest.fn(async () => jsonResponse(200, { ok: true }));
    const client = createHttpClient({ baseUrl: BASE, fetch: fetchMock });

    const result = await client.request<{ ok: boolean }>({
      method: "POST",
      path: "/opinions",
      query: { cursor: "abc", limit: 20, skip: undefined },
      body: { text: "hola" },
      accessToken: "token-de-melodify",
    });

    expect(result).toEqual({ ok: true, status: 200, value: { ok: true } });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(`${BASE}/opinions?cursor=abc&limit=20`);
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ text: "hola" }));
    expect(init.headers).toMatchObject({
      "Content-Type": "application/json",
      Authorization: "Bearer token-de-melodify",
    });
  });

  it("responde unreachable sin dirección configurada y no llama a fetch", async () => {
    const fetchMock = jest.fn();
    const client = createHttpClient({ baseUrl: null, fetch: fetchMock });

    const result = await client.request({ method: "GET", path: "/feed" });

    expect(result).toEqual({
      ok: false,
      kind: "unreachable",
      status: null,
      message: DEFAULT_FAILURE_MESSAGES.unreachable,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("aborta a los 10 s y clasifica como unreachable", async () => {
    jest.useFakeTimers();
    const fetchMock = jest.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new Error("abortado"));
          });
        }),
    );
    const client = createHttpClient({ baseUrl: BASE, fetch: fetchMock });

    const pending = client.request({ method: "GET", path: "/feed" });
    jest.advanceTimersByTime(REQUEST_TIMEOUT_MS);

    await expect(pending).resolves.toMatchObject({
      ok: false,
      kind: "unreachable",
      status: null,
    });
    jest.useRealTimers();
  });

  it("clasifica un 422 con field y conserva el mensaje del servicio", async () => {
    const fetchMock = jest.fn(async () =>
      jsonResponse(422, {
        error: {
          code: "validation_failed",
          message: "La reseña debe tener entre 1 y 2000 caracteres.",
          field: "text",
        },
      }),
    );
    const client = createHttpClient({ baseUrl: BASE, fetch: fetchMock });

    const result = await client.request({ method: "POST", path: "/opinions" });

    expect(result).toEqual({
      ok: false,
      kind: "validation",
      status: 422,
      message: "La reseña debe tener entre 1 y 2000 caracteres.",
      field: "text",
      code: "validation_failed",
    });
  });

  it("usa details[0].path como field cuando falta el campo canónico", async () => {
    const fetchMock = jest.fn(async () =>
      jsonResponse(422, {
        error: {
          code: "validation_failed",
          message: "El campo no es válido.",
          details: [{ path: "work.type", message: "tipo inválido" }],
        },
      }),
    );
    const client = createHttpClient({ baseUrl: BASE, fetch: fetchMock });

    await expect(
      client.request({ method: "POST", path: "/opinions" }),
    ).resolves.toMatchObject({ field: "work.type" });
  });

  it.each([
    [401, "session"],
    [403, "client"],
    [404, "notFound"],
    [409, "conflict"],
    [429, "rateLimit"],
    [500, "server"],
    [503, "server"],
  ])("clasifica el %s como %s", async (status, kind) => {
    const fetchMock = jest.fn(async () => emptyResponse(status));
    const client = createHttpClient({ baseUrl: BASE, fetch: fetchMock });

    await expect(
      client.request({ method: "GET", path: "/feed" }),
    ).resolves.toMatchObject({ ok: false, kind });
  });

  it("usa el texto de reserva de la operación si no hay sobre", async () => {
    const fetchMock = jest.fn(async () => emptyResponse(500));
    const client = createHttpClient({ baseUrl: BASE, fetch: fetchMock });

    await expect(
      client.request({
        method: "GET",
        path: "/feed",
        fallbackMessage: "No pudimos cargar las opiniones. Reintenta.",
      }),
    ).resolves.toMatchObject({
      message: "No pudimos cargar las opiniones. Reintenta.",
    });
  });

  it("trata un cuerpo ilegible como unreachable", async () => {
    const fetchMock = jest.fn(
      async () =>
        ({
          status: 200,
          text: async () => {
            throw new Error("cuerpo cortado");
          },
        }) as unknown as Response,
    );
    const client = createHttpClient({ baseUrl: BASE, fetch: fetchMock });

    await expect(
      client.request({ method: "GET", path: "/feed" }),
    ).resolves.toMatchObject({ ok: false, kind: "unreachable" });
  });

  it("trata un fallo de red como unreachable", async () => {
    const fetchMock = jest.fn(async () => {
      throw new TypeError("Network request failed");
    });
    const client = createHttpClient({ baseUrl: BASE, fetch: fetchMock });

    await expect(
      client.request({ method: "GET", path: "/feed" }),
    ).resolves.toMatchObject({
      ok: false,
      kind: "unreachable",
      status: null,
    });
  });

  it("acepta un 204 sin cuerpo", async () => {
    const fetchMock = jest.fn(async () => emptyResponse(204));
    const client = createHttpClient({ baseUrl: BASE, fetch: fetchMock });

    await expect(
      client.request({ method: "DELETE", path: "/users/me" }),
    ).resolves.toEqual({ ok: true, status: 204, value: undefined });
  });

  it("registra operación, ruta, código y duración sin cuerpo ni token", async () => {
    const fetchMock = jest.fn(async () => jsonResponse(200, { ok: true }));
    const log = { warn: jest.fn() };
    const client = createHttpClient({
      baseUrl: BASE,
      fetch: fetchMock,
      now: () => 1000,
      log,
    });

    await client.request({
      method: "POST",
      path: "/opinions",
      body: { text: "secreto escrito" },
      accessToken: "token-secreto",
    });

    expect(log.warn).toHaveBeenCalledWith(
      "DATA_REQUEST",
      "POST /api/v1/opinions 200 0ms",
    );
    const logged = JSON.stringify(log.warn.mock.calls);
    expect(logged).not.toContain("secreto escrito");
    expect(logged).not.toContain("token-secreto");
  });
});
