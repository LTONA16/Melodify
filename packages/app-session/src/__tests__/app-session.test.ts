import {
  createAppSession,
  type SessionAuthPort,
  type SessionLogger,
  type SessionView,
} from "../app-session";
import type { SecureStorePort } from "../secure-store-adapter";
import { SESSION_STORAGE_KEY } from "../storage-keys";

/**
 * Doble del almacenamiento en memoria: las pruebas de la sesión nunca tocan el
 * módulo nativo (TS-10). Lleva las claves escritas a la vista para poder afirmar
 * que solo se toca la de la sesión.
 */
function createMemoryStore(seed: Record<string, string> = {}) {
  const values = new Map(Object.entries(seed));

  const store = {
    values,
    getItemAsync: jest.fn(async (key: string) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key: string) => {
      values.delete(key);
    }),
  } satisfies SecureStorePort & { values: Map<string, string> };

  return store;
}

function createLogger(): jest.Mocked<SessionLogger> {
  return { warn: jest.fn(), error: jest.fn() };
}

const VALID_RECORD = {
  authorId: "demo",
  startedAt: "2026-11-11T08:00:00.000Z",
};

const OTHER_KEY = "melodify.spotify.token";

function seedValidSession() {
  return createMemoryStore({
    [SESSION_STORAGE_KEY]: JSON.stringify(VALID_RECORD),
    [OTHER_KEY]: "token-de-otra-parte",
  });
}

describe("getSession", () => {
  it("devuelve 200 y la sesión iniciada cuando hay un registro válido", async () => {
    const session = createAppSession({ store: seedValidSession() });

    await expect(session.getSession()).resolves.toEqual({
      code: 200,
      session: { status: "signedIn", authorId: "demo", remembered: true },
    });
  });

  it("devuelve 200 y la sesión cerrada cuando no hay nada guardado", async () => {
    const session = createAppSession({ store: createMemoryStore() });

    await expect(session.getSession()).resolves.toEqual({
      code: 200,
      session: { status: "signedOut", authorId: "demo", remembered: false },
    });
  });

  it("trata la cadena vacía como «no hay sesión»", async () => {
    const session = createAppSession({
      store: createMemoryStore({ [SESSION_STORAGE_KEY]: "" }),
    });

    const result = await session.getSession();

    expect(result).toEqual({
      code: 200,
      session: { status: "signedOut", authorId: "demo", remembered: false },
    });
  });

  it("devuelve 200 y la sesión cerrada con un registro inválido, y lo registra", async () => {
    const store = createMemoryStore({
      [SESSION_STORAGE_KEY]: '{"authorId":"ana"}',
    });
    const logger = createLogger();
    const session = createAppSession({ store, logger });

    await expect(session.getSession()).resolves.toEqual({
      code: 200,
      session: { status: "signedOut", authorId: "demo", remembered: false },
    });
    expect(logger.warn).toHaveBeenCalledWith(
      "SESSION_RECORD_INVALID",
      expect.any(String),
    );
    expect(logger.error).not.toHaveBeenCalled();
  });

  it("borra el registro inválido para no volver a tropezar con él", async () => {
    const store = createMemoryStore({
      [SESSION_STORAGE_KEY]: "demo",
      [OTHER_KEY]: "token-de-otra-parte",
    });
    const session = createAppSession({ store });

    await session.getSession();

    expect(store.deleteItemAsync).toHaveBeenCalledTimes(1);
    expect(store.deleteItemAsync).toHaveBeenCalledWith(SESSION_STORAGE_KEY);
    expect(store.values.get(OTHER_KEY)).toBe("token-de-otra-parte");
  });

  it("registra el fallo de borrado del registro inválido y responde 200 igualmente", async () => {
    const store = createMemoryStore({ [SESSION_STORAGE_KEY]: "demo" });
    store.deleteItemAsync.mockRejectedValue(new Error("keystore bloqueado"));
    const logger = createLogger();
    const session = createAppSession({ store, logger });

    await expect(session.getSession()).resolves.toEqual({
      code: 200,
      session: { status: "signedOut", authorId: "demo", remembered: false },
    });
    expect(logger.warn).toHaveBeenCalledWith(
      "SESSION_DELETE_FAILED",
      expect.any(String),
    );
  });

  it("devuelve 503 y lo registra cuando la lectura del almacenamiento falla", async () => {
    const store = createMemoryStore();
    store.getItemAsync.mockRejectedValue(new Error("keystore bloqueado"));
    const logger = createLogger();
    const session = createAppSession({ store, logger });

    await expect(session.getSession()).resolves.toEqual({ code: 503 });
    expect(logger.warn).toHaveBeenCalledWith(
      "SESSION_READ_FAILED",
      expect.any(String),
    );
    expect(logger.error).not.toHaveBeenCalled();
  });
});

describe("signIn", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-11-11T08:00:00.000Z"));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("entra con las credenciales demo y responde 200", async () => {
    const store = createMemoryStore();
    const session = createAppSession({ store });

    await expect(
      session.signIn({ handle: "demo", password: "demo" }),
    ).resolves.toEqual({
      code: 200,
      session: { status: "signedIn", authorId: "demo", remembered: true },
    });
  });

  it("guarda el registro con la fecha del momento en la clave de la sesión", async () => {
    const store = createMemoryStore();
    const session = createAppSession({ store });

    await session.signIn({ handle: "demo", password: "demo" });

    expect(store.setItemAsync).toHaveBeenCalledTimes(1);
    expect(store.setItemAsync).toHaveBeenCalledWith(
      SESSION_STORAGE_KEY,
      JSON.stringify(VALID_RECORD),
    );
  });

  it("no guarda la contraseña en el registro", async () => {
    const store = createMemoryStore();
    const session = createAppSession({ store });

    await session.signIn({ handle: "demo", password: "demo" });

    const call = store.setItemAsync.mock.calls[0];
    expect(call).toBeDefined();
    const written = call?.[1] ?? "";
    expect(Object.keys(JSON.parse(written))).toEqual([
      "authorId",
      "startedAt",
    ]);
    expect(written).not.toContain("password");
  });

  it("recorta los espacios de las credenciales antes de compararlas", async () => {
    const session = createAppSession({ store: createMemoryStore() });

    await expect(
      session.signIn({ handle: "  demo  ", password: " demo " }),
    ).resolves.toMatchObject({ code: 200 });
  });

  it("responde 401 y no escribe nada con credenciales distintas", async () => {
    const store = createMemoryStore();
    const session = createAppSession({ store });

    await expect(
      session.signIn({ handle: "ana", password: "demo" }),
    ).resolves.toEqual({ code: 401 });
    await expect(
      session.signIn({ handle: "demo", password: "otra" }),
    ).resolves.toEqual({ code: 401 });
    expect(store.setItemAsync).not.toHaveBeenCalled();
  });

  it("devuelve 503, no entra y lo registra si el guardado falla", async () => {
    const store = createMemoryStore();
    store.setItemAsync.mockRejectedValue(new Error("sin espacio"));
    const logger = createLogger();
    const session = createAppSession({ store, logger });

    await expect(
      session.signIn({ handle: "demo", password: "demo" }),
    ).resolves.toEqual({ code: 503 });
    expect(logger.error).toHaveBeenCalledWith(
      "SESSION_SAVE_FAILED",
      expect.any(String),
    );
    await expect(session.getSession()).resolves.toEqual({
      code: 200,
      session: { status: "signedOut", authorId: "demo", remembered: false },
    });
  });
});

describe("signOut", () => {
  it("responde 204 y borra la clave de la sesión", async () => {
    const store = seedValidSession();
    const session = createAppSession({ store });

    await expect(session.signOut()).resolves.toEqual({ code: 204 });

    expect(store.deleteItemAsync).toHaveBeenCalledWith(SESSION_STORAGE_KEY);
    expect(store.values.has(SESSION_STORAGE_KEY)).toBe(false);
  });

  it("no toca ninguna otra clave del almacenamiento", async () => {
    const store = seedValidSession();
    const session = createAppSession({ store });

    await session.signOut();

    expect(store.deleteItemAsync).toHaveBeenCalledTimes(1);
    expect(store.values.get(OTHER_KEY)).toBe("token-de-otra-parte");
  });

  it("responde 204 y lo registra cuando el borrado falla", async () => {
    const store = seedValidSession();
    store.deleteItemAsync.mockRejectedValue(new Error("keystore bloqueado"));
    const logger = createLogger();
    const session = createAppSession({ store, logger });

    await expect(session.signOut()).resolves.toEqual({ code: 204 });
    expect(logger.error).toHaveBeenCalledWith(
      "SESSION_DELETE_FAILED",
      expect.any(String),
    );
  });
});

describe("subscribeSession", () => {
  it("emite el valor actual al suscribirse", async () => {
    const session = createAppSession({ store: seedValidSession() });
    await session.getSession();

    const listener = jest.fn();
    session.subscribeSession(listener);

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({
      status: "signedIn",
      authorId: "demo",
      remembered: true,
    } satisfies SessionView);
  });

  it("emite tras cada cambio de sesión", async () => {
    const session = createAppSession({ store: createMemoryStore() });
    await session.getSession();

    const listener = jest.fn();
    session.subscribeSession(listener);
    listener.mockClear();

    await session.signIn({ handle: "demo", password: "demo" });
    await session.signOut();

    expect(listener).toHaveBeenCalledTimes(2);
    expect(listener.mock.calls[0][0]).toMatchObject({ status: "signedIn" });
    expect(listener.mock.calls[1][0]).toMatchObject({ status: "signedOut" });
  });

  it("deja de emitir cuando se da de baja la suscripción", async () => {
    const session = createAppSession({ store: createMemoryStore() });
    await session.getSession();

    const listener = jest.fn();
    const unsubscribe = session.subscribeSession(listener);
    listener.mockClear();

    unsubscribe();
    await session.signIn({ handle: "demo", password: "demo" });

    expect(listener).not.toHaveBeenCalled();
  });

  it("emite en cuanto la primera lectura resuelve, si se suscribe antes", async () => {
    const session = createAppSession({ store: createMemoryStore() });
    const listener = jest.fn();

    session.subscribeSession(listener);

    // La lectura arranca al suscribirse; una vuelta del bucle de eventos deja que
    // resuelva y publique.
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ status: "signedOut" }),
    );
  });
});

/**
 * El modo real: con un puerto de transporte inyectado, la sesión guarda el par
 * de tokens, entra contra el servicio y renueva con coalescencia (BR1.1–BR1.4).
 * Ninguna prueba toca la red: el puerto es un doble (TS-10).
 */
const TOKEN_RECORD = {
  userId: "u1",
  handle: "merce",
  displayName: "Merce",
  accessToken: "access-1",
  refreshToken: "refresh-1",
  startedAt: "2026-12-01T09:00:00.000Z",
};

const REAL_USER = { id: "u1", handle: "merce", displayName: "Merce" };

function createTransport(overrides: {
  login?: jest.Mock;
  refresh?: jest.Mock;
  logout?: jest.Mock;
} = {}) {
  return {
    login:
      overrides.login ??
      jest.fn(async () => ({
        ok: true as const,
        user: REAL_USER,
        tokens: { accessToken: "access-1", refreshToken: "refresh-1" },
      })),
    refresh:
      overrides.refresh ??
      jest.fn(async () => ({
        ok: true as const,
        tokens: { accessToken: "access-2", refreshToken: "refresh-2" },
      })),
    logout: overrides.logout ?? jest.fn(async () => {}),
  } satisfies SessionAuthPort;
}

function seedTokenSession() {
  return createMemoryStore({
    [SESSION_STORAGE_KEY]: JSON.stringify(TOKEN_RECORD),
  });
}

describe("modo real: entrar", () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-01T09:00:00.000Z"));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it("entra contra el servicio y guarda el par de tokens", async () => {
    const store = createMemoryStore();
    const transport = createTransport();
    const session = createAppSession({ store, transport });

    const result = await session.signIn({
      handle: "merce",
      password: "secreto ",
    });

    expect(result).toMatchObject({
      code: 200,
      session: {
        status: "signedIn",
        userId: "u1",
        handle: "merce",
        displayName: "Merce",
      },
    });
    expect(transport.login).toHaveBeenCalledWith({
      handle: "merce",
      // La contraseña no se recorta: un espacio puede ser parte de ella.
      password: "secreto ",
    });
    expect(store.values.get(SESSION_STORAGE_KEY)).toBe(
      JSON.stringify(TOKEN_RECORD),
    );
    expect(session.getAccessToken()).toBe("access-1");
  });

  it("responde 401 sin escribir nada cuando las credenciales no valen", async () => {
    const store = createMemoryStore();
    const transport = createTransport({
      login: jest.fn(async () => ({ ok: false as const, kind: "invalid" as const })),
    });
    const session = createAppSession({ store, transport });

    await expect(
      session.signIn({ handle: "merce", password: "mala" }),
    ).resolves.toEqual({ code: 401 });
    expect(store.setItemAsync).not.toHaveBeenCalled();
  });

  it("responde 503 cuando el servicio no responde", async () => {
    const transport = createTransport({
      login: jest.fn(async () => ({
        ok: false as const,
        kind: "unreachable" as const,
      })),
    });
    const session = createAppSession({
      store: createMemoryStore(),
      transport,
    });

    await expect(
      session.signIn({ handle: "merce", password: "secreto" }),
    ).resolves.toEqual({ code: 503 });
  });

  it("responde 422 con el campo cuando el servicio rechaza un dato", async () => {
    const transport = createTransport({
      login: jest.fn(async () => ({
        ok: false as const,
        kind: "failure" as const,
        message: "El handle no es válido.",
        field: "handle",
      })),
    });
    const session = createAppSession({
      store: createMemoryStore(),
      transport,
    });

    await expect(
      session.signIn({ handle: "m", password: "secreto" }),
    ).resolves.toEqual({
      code: 422,
      message: "El handle no es válido.",
      field: "handle",
    });
  });
});

describe("modo real: arranque", () => {
  it("lee el registro con tokens sin llamar al servicio", async () => {
    const transport = createTransport();
    const session = createAppSession({
      store: seedTokenSession(),
      transport,
    });

    await expect(session.getSession()).resolves.toEqual({
      code: 200,
      session: {
        status: "signedIn",
        authorId: "u1",
        remembered: true,
        userId: "u1",
        handle: "merce",
        displayName: "Merce",
      },
    });
    expect(transport.login).not.toHaveBeenCalled();
    expect(transport.refresh).not.toHaveBeenCalled();
  });

  it("publica checking antes del estado resuelto", async () => {
    const session = createAppSession({
      store: seedTokenSession(),
      transport: createTransport(),
    });
    const seen: string[] = [];

    session.subscribeSession((view) => seen.push(view.status));
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(seen).toEqual(["checking", "signedIn"]);
  });

  it("sigue leyendo el registro de demostración de una instalación anterior", async () => {
    const session = createAppSession({
      store: createMemoryStore({
        [SESSION_STORAGE_KEY]: JSON.stringify(VALID_RECORD),
      }),
      transport: createTransport(),
    });

    await expect(session.getSession()).resolves.toMatchObject({
      code: 200,
      session: { status: "signedIn", authorId: "demo" },
    });
  });

  it("setOffline marca la sesión sin borrar los tokens", async () => {
    const session = createAppSession({
      store: seedTokenSession(),
      transport: createTransport(),
    });
    await session.getSession();

    session.setOffline(true);

    expect(session.getAccessToken()).toBe("access-1");
    const listener = jest.fn();
    session.subscribeSession(listener);
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ status: "signedIn", offline: true }),
    );
  });
});

describe("modo real: renovación", () => {
  it("coalesce tres peticiones simultáneas en un solo refresh", async () => {
    const transport = createTransport();
    const store = seedTokenSession();
    const session = createAppSession({ store, transport });
    await session.getSession();

    const [a, b, c] = await Promise.all([
      session.refreshOnce(),
      session.refreshOnce(),
      session.refreshOnce(),
    ]);

    expect(transport.refresh).toHaveBeenCalledTimes(1);
    expect(transport.refresh).toHaveBeenCalledWith({
      refreshToken: "refresh-1",
    });
    expect(a).toEqual({
      kind: "refreshed",
      accessToken: "access-2",
      refreshToken: "refresh-2",
    });
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    expect(session.getAccessToken()).toBe("access-2");
    expect(store.values.get(SESSION_STORAGE_KEY)).toContain("refresh-2");
  });

  it("un refresh rechazado caduca la sesión y limpia el almacenamiento", async () => {
    const transport = createTransport({
      refresh: jest.fn(async () => ({
        ok: false as const,
        kind: "expired" as const,
      })),
    });
    const store = seedTokenSession();
    const session = createAppSession({ store, transport });
    await session.getSession();

    await expect(session.refreshOnce()).resolves.toEqual({ kind: "expired" });

    expect(store.values.has(SESSION_STORAGE_KEY)).toBe(false);
    expect(session.getAccessToken()).toBeNull();
    const listener = jest.fn();
    session.subscribeSession(listener);
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "expired",
        handle: "merce",
      }),
    );
  });

  it("un refresh sin respuesta conserva los tokens y la sesión", async () => {
    const transport = createTransport({
      refresh: jest.fn(async () => ({
        ok: false as const,
        kind: "unreachable" as const,
      })),
    });
    const store = seedTokenSession();
    const session = createAppSession({ store, transport });
    await session.getSession();

    await expect(session.refreshOnce()).resolves.toEqual({
      kind: "unreachable",
    });

    expect(session.getAccessToken()).toBe("access-1");
    expect(store.values.has(SESSION_STORAGE_KEY)).toBe(true);
  });

  it("sin sesión real no hay nada que renovar", async () => {
    const session = createAppSession({ store: createMemoryStore() });

    await expect(session.refreshOnce()).resolves.toEqual({ kind: "expired" });
  });
});

describe("modo real: salir e identidad", () => {
  it("revoca el refresh token y borra la sesión", async () => {
    const transport = createTransport();
    const store = seedTokenSession();
    const session = createAppSession({ store, transport });
    await session.getSession();

    await expect(session.signOut()).resolves.toEqual({ code: 204 });

    expect(transport.logout).toHaveBeenCalledWith({
      refreshToken: "refresh-1",
    });
    expect(store.values.has(SESSION_STORAGE_KEY)).toBe(false);
    expect(session.getAccessToken()).toBeNull();
  });

  it("cierra la sesión local aunque la revocación falle", async () => {
    const transport = createTransport({
      logout: jest.fn(async () => {
        throw new Error("sin red");
      }),
    });
    const logger = createLogger();
    const store = seedTokenSession();
    const session = createAppSession({ store, transport, logger });
    await session.getSession();

    await expect(session.signOut()).resolves.toEqual({ code: 204 });

    expect(store.values.has(SESSION_STORAGE_KEY)).toBe(false);
    expect(logger.warn).toHaveBeenCalledWith(
      "SESSION_LOGOUT_FAILED",
      expect.any(String),
    );
  });

  it("updateIdentity publica y persiste el nombre nuevo", async () => {
    const store = seedTokenSession();
    const session = createAppSession({
      store,
      transport: createTransport(),
    });
    await session.getSession();

    await session.updateIdentity({ displayName: "Merce G." });

    expect(store.values.get(SESSION_STORAGE_KEY)).toContain("Merce G.");
    const listener = jest.fn();
    session.subscribeSession(listener);
    expect(listener).toHaveBeenCalledWith(
      expect.objectContaining({ displayName: "Merce G." }),
    );
  });
});
