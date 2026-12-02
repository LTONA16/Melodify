import type { AuthenticatedSession, SessionView } from "@melodify/app-session";
import type { UserView } from "@melodify/contracts";

import type { ApiClient } from "../api-client";
import type { DraftStore } from "../draft-store";
import { createSessionController } from "../session-controller";
import type { ApiResult } from "../types";

/**
 * El controlador es el que une sesión, contenido y borradores, así que cada
 * prueba dobla las tres cosas y afirma la coordinación, no la red ni el
 * almacenamiento (TS-10). Ninguna prueba habla con el servicio real.
 */

const SIGNED_IN: SessionView = {
  status: "signedIn",
  authorId: "u1",
  remembered: true,
  userId: "u1",
  handle: "merce",
  displayName: "Merce",
};

const USER: UserView = {
  id: "u1",
  handle: "merce",
  displayName: "Merce",
  bio: null,
  avatarUrl: null,
  createdAt: "2026-11-01T09:00:00.000Z",
};

/**
 * El doble de la API devuelve las respuestas en el orden dado. Si alguien pide
 * más de las que se prepararon, falla en voz alta en vez de devolver `undefined`
 * y dejar que el fallo aparezca tres capas más abajo.
 */
function createApi(results: ApiResult<unknown>[] = []) {
  const queue = [...results];
  const request = jest.fn(async (_input: unknown) => {
    const next = queue.shift();
    if (next === undefined) {
      throw new Error("el doble de la API se quedó sin respuestas");
    }
    return next;
  });

  return {
    api: { request } as unknown as Pick<ApiClient, "request">,
    request,
  };
}

function createSession(
  overrides: {
    getSession?: jest.Mock;
    signIn?: jest.Mock;
    signOut?: jest.Mock;
  } = {},
) {
  const getSession =
    overrides.getSession ??
    jest.fn(async () => ({ code: 200 as const, session: SIGNED_IN }));
  const signIn =
    overrides.signIn ??
    jest.fn(async () => ({ code: 200 as const, session: SIGNED_IN }));
  const signOut =
    overrides.signOut ?? jest.fn(async () => ({ code: 204 as const }));
  const setOffline = jest.fn();
  const updateIdentity = jest.fn(async () => {});

  const session = {
    getSession,
    signIn,
    signOut,
    subscribeSession: jest.fn(() => () => {}),
    getAccessToken: jest.fn(() => "access-1"),
    refreshOnce: jest.fn(async () => ({
      kind: "refreshed" as const,
      accessToken: "access-2",
      refreshToken: "refresh-2",
    })),
    expire: jest.fn(async () => {}),
    setOffline,
    updateIdentity,
  } as unknown as AuthenticatedSession;

  return { session, getSession, signIn, signOut, setOffline, updateIdentity };
}

function createDrafts() {
  const activateUser = jest.fn();
  const discardAll = jest.fn();

  return {
    drafts: { activateUser, discardAll } as unknown as DraftStore,
    activateUser,
    discardAll,
  };
}

function createContent() {
  return { reset: jest.fn() };
}

describe("arranque de la sesión", () => {
  it("no llama al servicio cuando no hay sesión recordada", async () => {
    const { api, request } = createApi();
    const { session } = createSession({
      getSession: jest.fn(async () => ({
        code: 200 as const,
        session: {
          status: "signedOut" as const,
          authorId: "demo",
          remembered: false,
        },
      })),
    });
    const controller = createSessionController({
      api,
      session,
      drafts: createDrafts().drafts,
    });

    await controller.start();

    expect(request).not.toHaveBeenCalled();
  });

  it("un fallo de lectura de la sesión tampoco llama al servicio", async () => {
    const { api, request } = createApi();
    const { session } = createSession({
      getSession: jest.fn(async () => ({ code: 503 as const })),
    });
    const controller = createSessionController({
      api,
      session,
      drafts: createDrafts().drafts,
    });

    await controller.start();

    expect(request).not.toHaveBeenCalled();
  });

  it("confirma la identidad con GET /me y sincroniza el perfil", async () => {
    const { api, request } = createApi([
      { ok: true, status: 200, value: USER },
    ]);
    const { session, setOffline, updateIdentity } = createSession();
    const { drafts, activateUser, discardAll } = createDrafts();
    const content = createContent();
    const controller = createSessionController({
      api,
      session,
      drafts,
      content,
    });

    await controller.start();

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({ method: "GET", path: "/me" }),
    );
    expect(setOffline).toHaveBeenCalledWith(false);
    expect(activateUser).toHaveBeenCalledWith("u1");
    expect(updateIdentity).toHaveBeenCalledWith({
      handle: "merce",
      displayName: "Merce",
    });
    expect(discardAll).not.toHaveBeenCalled();
    expect(content.reset).not.toHaveBeenCalled();
  });

  it("un 401 de sesión descarta los borradores y el contenido", async () => {
    const { api } = createApi([
      { ok: false, kind: "session", status: 401, message: "Sesión caducada." },
    ]);
    const { session, setOffline } = createSession();
    const { drafts, discardAll } = createDrafts();
    const content = createContent();
    const controller = createSessionController({
      api,
      session,
      drafts,
      content,
    });

    await controller.start();

    expect(discardAll).toHaveBeenCalledTimes(1);
    expect(content.reset).toHaveBeenCalledTimes(1);
    expect(setOffline).not.toHaveBeenCalled();
  });

  it("sin conexión conserva la sesión recordada y avisa", async () => {
    const { api } = createApi([
      { ok: false, kind: "unreachable", status: null, message: "Sin red." },
    ]);
    const { session, setOffline } = createSession();
    const { drafts, discardAll } = createDrafts();
    const log = { warn: jest.fn() };
    const controller = createSessionController({
      api,
      session,
      drafts,
      log,
    });

    await controller.start();

    expect(setOffline).toHaveBeenCalledWith(true);
    expect(log.warn).toHaveBeenCalledWith(
      "SESSION_CONFIRM_FAILED",
      expect.stringContaining("se conserva"),
    );
    expect(discardAll).not.toHaveBeenCalled();
  });

  it("un 5xx con respuesta tampoco cierra la sesión", async () => {
    const { api } = createApi([
      { ok: false, kind: "server", status: 500, message: "Fallo." },
    ]);
    const { session, setOffline } = createSession();
    const { drafts, discardAll } = createDrafts();
    const log = { warn: jest.fn() };
    const controller = createSessionController({
      api,
      session,
      drafts,
      log,
    });

    await controller.start();

    expect(setOffline).toHaveBeenCalledWith(true);
    expect(log.warn).toHaveBeenCalledWith(
      "SESSION_CONFIRM_FAILED",
      expect.stringContaining("server"),
    );
    expect(discardAll).not.toHaveBeenCalled();
  });
});

describe("entrar y salir", () => {
  it("entrar activa la cuenta y reinicia el contenido", async () => {
    const { api } = createApi();
    const { session } = createSession();
    const { drafts, activateUser } = createDrafts();
    const content = createContent();
    const controller = createSessionController({
      api,
      session,
      drafts,
      content,
    });

    await expect(
      controller.signIn({ handle: "merce", password: "secreto" }),
    ).resolves.toMatchObject({ code: 200 });

    expect(activateUser).toHaveBeenCalledWith("u1");
    expect(content.reset).toHaveBeenCalledTimes(1);
  });

  it("un 401 no toca borradores ni contenido", async () => {
    const { api } = createApi();
    const { session } = createSession({
      signIn: jest.fn(async () => ({ code: 401 as const })),
    });
    const { drafts, activateUser } = createDrafts();
    const content = createContent();
    const controller = createSessionController({
      api,
      session,
      drafts,
      content,
    });

    await expect(
      controller.signIn({ handle: "merce", password: "mala" }),
    ).resolves.toEqual({ code: 401 });

    expect(activateUser).not.toHaveBeenCalled();
    expect(content.reset).not.toHaveBeenCalled();
  });

  it("salir cierra la sesión y limpia lo de esa cuenta", async () => {
    const { api } = createApi();
    const { session, signOut } = createSession();
    const { drafts, discardAll } = createDrafts();
    const content = createContent();
    const controller = createSessionController({
      api,
      session,
      drafts,
      content,
    });

    await controller.signOut();

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(discardAll).toHaveBeenCalledTimes(1);
    expect(content.reset).toHaveBeenCalledTimes(1);
  });
});

describe("perfil", () => {
  it("valida antes de salir: un nombre vacío no llega al servicio", async () => {
    const { api, request } = createApi();
    const { session } = createSession();
    const controller = createSessionController({
      api,
      session,
      drafts: createDrafts().drafts,
    });

    const result = await controller.updateProfile({ displayName: "   " });

    expect(result).toMatchObject({
      ok: false,
      kind: "validation",
      field: "displayName",
    });
    expect(request).not.toHaveBeenCalled();
  });

  it("un parche vacío se rechaza sin salir a la red", async () => {
    const { api, request } = createApi();
    const { session } = createSession();
    const controller = createSessionController({
      api,
      session,
      drafts: createDrafts().drafts,
    });

    await expect(controller.updateProfile({})).resolves.toMatchObject({
      ok: false,
      kind: "validation",
      field: "cuerpo",
    });
    expect(request).not.toHaveBeenCalled();
  });

  it("un 200 publica el nombre nuevo en la sesión", async () => {
    const { api, request } = createApi([
      {
        ok: true,
        status: 200,
        value: { ...USER, displayName: "Merce G." },
      },
    ]);
    const { session, updateIdentity } = createSession();
    const controller = createSessionController({
      api,
      session,
      drafts: createDrafts().drafts,
    });

    const result = await controller.updateProfile({ displayName: "Merce G." });

    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "PATCH",
        path: "/users/me",
        body: { displayName: "Merce G." },
      }),
    );
    expect(updateIdentity).toHaveBeenCalledWith({
      handle: "merce",
      displayName: "Merce G.",
    });
    expect(result).toMatchObject({
      ok: true,
      value: { id: "u1", displayName: "Merce G." },
    });
  });

  it("un fallo del servicio se devuelve tal cual y no toca la sesión", async () => {
    const { api } = createApi([
      { ok: false, kind: "server", status: 500, message: "Fallo." },
    ]);
    const { session, updateIdentity } = createSession();
    const controller = createSessionController({
      api,
      session,
      drafts: createDrafts().drafts,
    });

    await expect(
      controller.updateProfile({ bio: "Una bio nueva" }),
    ).resolves.toMatchObject({ ok: false, kind: "server" });

    expect(updateIdentity).not.toHaveBeenCalled();
  });
});

describe("borrar la cuenta", () => {
  it("cierra la sesión y limpia todo lo de esa cuenta", async () => {
    const { api } = createApi([
      { ok: true, status: 204, value: undefined },
    ]);
    const { session, signOut } = createSession();
    const { drafts, discardAll } = createDrafts();
    const content = createContent();
    const controller = createSessionController({
      api,
      session,
      drafts,
      content,
    });

    await expect(controller.deleteAccount()).resolves.toEqual({
      ok: true,
      status: 204,
      value: undefined,
    });

    expect(signOut).toHaveBeenCalledTimes(1);
    expect(discardAll).toHaveBeenCalledTimes(1);
    expect(content.reset).toHaveBeenCalledTimes(1);
  });

  it("si el borrado falla no se cierra la sesión", async () => {
    const { api } = createApi([
      { ok: false, kind: "unreachable", status: null, message: "Sin red." },
    ]);
    const { session, signOut } = createSession();
    const { drafts, discardAll } = createDrafts();
    const controller = createSessionController({
      api,
      session,
      drafts,
    });

    await expect(controller.deleteAccount()).resolves.toMatchObject({
      ok: false,
      kind: "unreachable",
    });

    expect(signOut).not.toHaveBeenCalled();
    expect(discardAll).not.toHaveBeenCalled();
  });
});
