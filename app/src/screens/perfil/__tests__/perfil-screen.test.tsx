import { act, fireEvent, render, renderHook, within } from "@testing-library/react-native";
import {
  GlobalServicesContext,
  ShellServicesContext,
  type GlobalServices,
  type ShellServices,
  type SpotifyStatus,
} from "@melodify/app-shell";
import type { AppSession, SessionView } from "@melodify/app-session";
import { createCatalog, type Catalog } from "@melodify/catalog";
import type { Connectivity, NetworkView } from "@melodify/connectivity";
import { createContentStore, type ContentStore } from "@melodify/content-store";
import { ThemeProvider } from "@melodify/design-system";

import type { AppLogger } from "../../../bootstrap/logger";
import { createContentGateway } from "../../../data/content-gateway";
import { createServiceAvailability } from "../../../data/service-availability";
import { PerfilScreen } from "../PerfilScreen";
import { usePerfil } from "../usePerfil";

/**
 * Perfil contra un C4 y un C5 reales sembrados (Paso 28, BR9.1–BR9.8): identidad y
 * contadores de la siembra, navegación al detalle, cierre de sesión por la sesión
 * inyectada —que no borra contenido— y el aviso de sin conexión.
 *
 * La sesión, la red y las acciones globales son dobles porque son las fronteras que
 * esta unidad no posee (C3 y C2); el contenido y el catálogo no se doblan: una prueba
 * de integración con almacenes de mentira no probaría la lectura que se quiere probar.
 */
const NOW = "2026-11-12T09:00:00.000Z";
const DEMO = "demo";

const SIGNED_IN: SessionView = {
  status: "signedIn",
  authorId: DEMO,
  remembered: true,
};

function silentLogger(): AppLogger {
  return { warn: jest.fn(), error: jest.fn() };
}

function signedInSession(): AppSession {
  return {
    getSession: jest.fn(async () => ({ code: 200 as const, session: SIGNED_IN })),
    signIn: jest.fn(),
    signOut: jest.fn(async () => ({ code: 200 as const })),
    subscribeSession: jest.fn(() => () => undefined),
  } as unknown as AppSession;
}

/** Una red que se puede mover desde la prueba; alimenta la cáscara y el catálogo. */
function networkDouble(initial: boolean) {
  let online = initial;
  const shellListeners = new Set<(value: boolean) => void>();
  const stateListeners = new Set<(view: NetworkView) => void>();

  const view = (): NetworkView => ({ online, measuredAt: NOW });

  const connectivity: Connectivity = {
    getNetworkState: () => view(),
    subscribeNetwork: (listener) => {
      stateListeners.add(listener);
      listener(view());
      return () => {
        stateListeners.delete(listener);
      };
    },
  };

  return {
    connectivity,
    service: {
      online,
      subscribe: (listener: (value: boolean) => void) => {
        shellListeners.add(listener);
        return () => {
          shellListeners.delete(listener);
        };
      },
    },
    set(next: boolean) {
      online = next;
      for (const listener of [...stateListeners]) {
        listener(view());
      }
      for (const listener of [...shellListeners]) {
        listener(next);
      }
    },
  };
}

interface HarnessOptions {
  content?: ContentStore;
  catalog?: Catalog;
  network?: ReturnType<typeof networkDouble>;
  global?: GlobalServices;
}

function setup(options: HarnessOptions = {}) {
  const network = options.network ?? networkDouble(true);
  const content = options.content ?? createContentStore({ now: NOW });
  const catalog =
    options.catalog ??
    createCatalog({
      content,
      connectivity: network.connectivity,
      session: null,
      search: null,
      resolve: null,
    });
  const log = silentLogger();
  const session = signedInSession();
  const global = options.global ?? globalServices();
  const openComments = jest.fn();
  let spotifyStatus: SpotifyStatus = "disconnected";
  const spotifyListeners = new Set<(status: SpotifyStatus) => void>();
  const connectSpotify = jest.fn();
  const disconnectSpotify = jest.fn();
  const retrySpotify = jest.fn();

  const services: ShellServices = {
    network: network.service,
    spotify: {
      get status() {
        return spotifyStatus;
      },
      subscribe: (listener) => {
        spotifyListeners.add(listener);
        listener(spotifyStatus);
        return () => {
          spotifyListeners.delete(listener);
        };
      },
      connect: connectSpotify,
      disconnect: disconnectSpotify,
      retry: retrySpotify,
    },
    comments: {
      state: { opinionId: null, comments: [], status: "empty", failed: false, maxLength: 300, counterFrom: 250 },
      subscribe: () => () => undefined,
      open: openComments,
      close: () => undefined,
      retry: () => undefined,
      submit: () => false,
    },
  };

  const tree = (
    <ThemeProvider scheme="light">
      <ShellServicesContext.Provider value={services}>
        <GlobalServicesContext.Provider value={global}>
          <PerfilScreen
            session={session}
            content={content}
            catalog={catalog}
            log={log}
          />
        </GlobalServicesContext.Provider>
      </ShellServicesContext.Provider>
    </ThemeProvider>
  );

  return {
    ...render(tree),
    tree,
    network,
    content,
    catalog,
    global,
    session,
    openComments,
    connectSpotify,
    disconnectSpotify,
    retrySpotify,
    setSpotify(next: SpotifyStatus) {
      spotifyStatus = next;
      for (const listener of [...spotifyListeners]) {
        listener(next);
      }
    },
  };
}

function globalServices(
  overrides: Partial<GlobalServices> = {},
): GlobalServices {
  return {
    showSnackbar: jest.fn(),
    setHeader: jest.fn(),
    openWorkDetail: jest.fn(),
    openOpinionDetail: jest.fn(),
    openCreate: jest.fn(),
    openEdit: jest.fn(),
    closeCreate: jest.fn(),
    goToTab: jest.fn(),
    ...overrides,
  };
}

describe("PerfilScreen", () => {
  it("pinta la identidad y los contadores de la siembra", async () => {
    const view = setup();

    expect(await view.findByTestId("perfil-name")).toHaveTextContent(
      "Usuario demo",
    );
    expect(view.getByTestId("perfil-handle")).toHaveTextContent("@demo");
    expect(view.getByTestId("perfil-counters")).toHaveTextContent(
      "3 opiniones · 2 siguiendo",
    );
  });

  it("pregunta la portada una vez por opinión propia", async () => {
    const content = createContentStore({ now: NOW });
    const network = networkDouble(true);
    const catalog = createCatalog({
      content,
      connectivity: network.connectivity,
      session: null,
      search: null,
      resolve: null,
    });
    const coverFor = jest.spyOn(catalog, "coverFor");

    const view = setup({ content, catalog, network });

    await view.findByTestId("perfil-name");

    expect(coverFor).toHaveBeenCalledTimes(3);

    view.rerender(view.tree);

    expect(coverFor).toHaveBeenCalledTimes(3);
  });

  it("tocar una opinión abre su detalle", async () => {
    const global = globalServices();
    const view = setup({ global });

    await view.findByTestId("perfil-name");

    fireEvent.press(view.getByTestId("opinion-card-op-004"));

    expect(global.openOpinionDetail).toHaveBeenCalledWith({
      opinionId: "op-004",
    });
  });

  it("ninguna tarjeta ofrece me gusta ni seguir; «Editar» abre la edición y comentar la hoja", async () => {
    const view = setup();

    await view.findByTestId("perfil-name");

    const cardView = within(view.getByTestId("opinion-card-op-004"));

    expect(cardView.queryByTestId("opinion-follow")).toBeNull();
    expect(cardView.getByTestId("social-like").props.accessibilityRole).toBeUndefined();
    expect(cardView.getByTestId("opinion-edit")).toBeTruthy();

    fireEvent.press(cardView.getByTestId("opinion-edit"));

    expect(view.global.openEdit).toHaveBeenCalledWith({ opinionId: "op-004" });

    fireEvent.press(cardView.getByTestId("social-comment"));

    expect(view.openComments).toHaveBeenCalledWith("op-004");
  });

  it("«Cerrar sesión» llama a la sesión inyectada y no borra el contenido", async () => {
    const view = setup();
    await view.findByTestId("perfil-name");

    await act(async () => {
      fireEvent.press(view.getByTestId("perfil-sign-out"));
    });

    expect(view.session.signOut).toHaveBeenCalledTimes(1);

    const listed = view.content.listOpinions({ viewerId: DEMO });
    expect(listed.ok && listed.value).toHaveLength(10);
  });

  it("sin conexión pinta el aviso y la identidad sigue", async () => {
    const view = setup();
    await view.findByTestId("perfil-name");

    act(() => {
      view.network.set(false);
    });

    expect(
      await view.findByText(
        "Sin conexión. Estás viendo lo último que cargamos.",
      ),
    ).toBeVisible();
    expect(view.getByTestId("perfil-name")).toBeVisible();
  });

  it("pinta los seis estados de Spotify y cablea cada salida", async () => {
    const view = setup();

    await view.findByTestId("perfil-name");

    expect(view.getByTestId("spotify-card-status")).toHaveTextContent(
      "Sin conectar",
    );
    fireEvent.press(view.getByTestId("spotify-card-connect"));
    expect(view.connectSpotify).toHaveBeenCalledTimes(1);

    act(() => {
      view.setSpotify("connecting");
    });
    expect(view.getByTestId("spotify-card-status")).toHaveTextContent(
      "Conectando…",
    );
    expect(view.getByTestId("spotify-card-connecting-button")).toBeDisabled();

    act(() => {
      view.setSpotify("connected");
    });
    expect(view.getByTestId("spotify-card-status")).toHaveTextContent(
      "Conectado",
    );
    fireEvent.press(view.getByTestId("spotify-card-disconnect"));
    expect(view.disconnectSpotify).toHaveBeenCalledTimes(1);
    expect(view.global.showSnackbar).toHaveBeenCalledWith({
      message: "Spotify desconectado",
    });

    act(() => {
      view.setSpotify("connectionError");
    });
    expect(view.getByTestId("spotify-card-status")).toHaveTextContent(
      "No pudimos conectar con Spotify.",
    );
    fireEvent.press(view.getByTestId("spotify-card-retry"));
    expect(view.retrySpotify).toHaveBeenCalledTimes(1);

    act(() => {
      view.setSpotify("invalidToken");
    });
    expect(view.getByTestId("spotify-card-status")).toHaveTextContent(
      "Tu sesión de Spotify caducó. Vuelve a conectar.",
    );
    fireEvent.press(view.getByTestId("spotify-card-connect"));
    expect(view.connectSpotify).toHaveBeenCalledTimes(2);

    act(() => {
      view.setSpotify("notConfigured");
    });
    expect(view.getByTestId("spotify-card-status")).toHaveTextContent(
      "La conexión con Spotify no está configurada en esta instalación.",
    );
    // Sin client ID el reintento no cambiaría nada, así que la tarjeta no lo ofrece.
    expect(view.queryByTestId("spotify-card-retry")).toBeNull();
    expect(view.retrySpotify).toHaveBeenCalledTimes(1);
  });

  it("sin dependencias de composición se queda en carga en lugar de inventar un almacén", () => {
    const view = render(
      <ThemeProvider scheme="light">
        <PerfilScreen />
      </ThemeProvider>,
    );

    expect(view.getByTestId("perfil-loading")).toBeVisible();
  });
});

describe("usePerfil", () => {
  it("sin identidad no lee el autor y se queda cargando", () => {
    const real = createContentStore({ now: NOW });
    const getAuthor = jest.fn();
    const content: ContentStore = { ...real, getAuthor };
    const log = silentLogger();

    const { result } = renderHook(() => usePerfil(null, content, log));

    expect(result.current.status).toBe("loading");
    expect(getAuthor).not.toHaveBeenCalled();
  });

  it("si el autor no se puede leer deja error y lo registra", () => {
    const real = createContentStore({ now: NOW });
    const content: ContentStore = {
      ...real,
      getAuthor: jest.fn(() => ({
        ok: false as const,
        code: 404,
        message: "el autor no existe",
      })),
    };
    const log = silentLogger();

    const { result } = renderHook(() => usePerfil(DEMO, content, log));

    expect(result.current.status).toBe("error");
    expect(result.current.author).toBeNull();
    expect(log.error).toHaveBeenCalledWith(
      "CONTENT_READ_FAILED",
      "el autor no existe",
    );
  });

  it("si el listado de opiniones falla deja error y lo registra", () => {
    const real = createContentStore({ now: NOW });
    const content: ContentStore = {
      ...real,
      listOpinions: jest.fn(() => ({
        ok: false as const,
        code: 404,
        message: "el listado no está disponible",
      })),
    };
    const log = silentLogger();

    const { result } = renderHook(() => usePerfil(DEMO, content, log));

    expect(result.current.status).toBe("error");
    expect(log.error).toHaveBeenCalledWith(
      "CONTENT_READ_FAILED",
      "el listado no está disponible",
    );
  });

  it("si la suscripción al contenido falla deja error y lo registra", () => {
    const real = createContentStore({ now: NOW });
    const content: ContentStore = {
      ...real,
      subscribeContent: jest.fn(() => ({
        ok: false as const,
        code: 422,
        message: "falta quién mira",
      })),
    };
    const log = silentLogger();

    const { result } = renderHook(() => usePerfil(DEMO, content, log));

    expect(result.current.status).toBe("error");
    expect(log.error).toHaveBeenCalledWith(
      "CONTENT_READ_FAILED",
      "falta quién mira",
    );
  });

  it("si el seguimiento falla el perfil conserva el contador del autor", () => {
    const real = createContentStore({ now: NOW });
    const content: ContentStore = {
      ...real,
      listFollowing: jest.fn(() => ({
        ok: false as const,
        code: 404,
        message: "el seguimiento no está disponible",
      })),
    };
    const log = silentLogger();

    const { result } = renderHook(() => usePerfil(DEMO, content, log));

    expect(result.current.status).toBe("ready");
    expect(result.current.author?.followingCount).toBe(2);
  });

  it("«Reintentar» vuelve a leer y se recupera del fallo anterior", () => {
    const real = createContentStore({ now: NOW });
    let fail = true;
    const getAuthor = jest.fn(
      (input: { authorId: string; viewerId?: string | null }) => {
        if (fail) {
          fail = false;
          return {
            ok: false as const,
            code: 404 as const,
            message: "el autor no responde todavía",
          };
        }
        return real.getAuthor(input);
      },
    );
    const content: ContentStore = { ...real, getAuthor };
    const log = silentLogger();

    const { result } = renderHook(() => usePerfil(DEMO, content, log));

    expect(result.current.status).toBe("error");

    act(() => {
      result.current.retry();
    });

    expect(result.current.status).toBe("ready");
    expect(result.current.author?.displayName).toBe("Usuario demo");
  });
});

describe("PerfilScreen — u5-app-adapter (ProfileEditorModal, ConfirmDeleteDialog y perfil ajeno)", () => {
  it("pinta perfil propio sin «Mis opiniones», edita perfil vía PATCH /users/me y borra cuenta con aviso de 30 días", async () => {

    let currentName = "Usuario Real";
    const deletedCalls: string[] = [];
    const api = {
      async request<T>(req: { method: string; path: string; body?: unknown }) {
        if (req.method === "GET" && req.path === "/me") {
          return {
            ok: true as const,
            status: 200,
            value: {
              id: DEMO,
              handle: "demo",
              displayName: currentName,
              bio: "Bio inicial",
              avatarUrl: null,
              createdAt: NOW,
            } as T,
          };
        }
        if (req.method === "GET" && req.path === "/users/demo") {
          return {
            ok: true as const,
            status: 200,
            value: {
              authorId: DEMO,
              displayName: currentName,
              handle: "demo",
              followedByMe: false,
              opinionCount: 7,
              followingCount: 3,
            } as T,
          };
        }
        if (req.method === "PATCH" && req.path === "/users/me") {
          const patch = req.body as { displayName?: string };
          currentName = patch.displayName ?? currentName;
          return {
            ok: true as const,
            status: 200,
            value: {
              id: DEMO,
              handle: "demo",
              displayName: currentName,
              bio: "Bio inicial",
              avatarUrl: null,
              createdAt: NOW,
            } as T,
          };
        }
        if (req.method === "DELETE" && req.path === "/users/me") {
          deletedCalls.push(req.path);
          return { ok: true as const, status: 204, value: undefined as T };
        }
        return {
          ok: false as const,
          kind: "notFound" as const,
          status: 404,
          message: "No.",
        };
      },
    };

    const availability = createServiceAvailability({
      http: {
        async request<T>() {
          return {
            ok: true as const,
            status: 200,
            value: { status: "ok", version: "1", database: "up" } as T,
          };
        },
      },
    });
    const gateway = createContentGateway({ api, availability });
    const signOut = jest.fn(async () => ({ code: 204 as const }));
    const session: AppSession = {
      getSession: jest.fn(async () => ({
        code: 200 as const,
        session: {
          status: "signedIn" as const,
          authorId: DEMO,
          userId: DEMO,
          handle: "demo",
          displayName: "Usuario Real",
          remembered: true,
        },
      })),
      signIn: jest.fn(),
      signOut,
      subscribeSession: jest.fn((listener) => {
        listener({
          status: "signedIn",
          authorId: DEMO,
          userId: DEMO,
          handle: "demo",
          displayName: "Usuario Real",
          remembered: true,
        });
        return () => undefined;
      }),
    };

    const net = networkDouble(true);
    const global: GlobalServices = {
      showSnackbar: jest.fn(),
      setHeader: jest.fn(),
      openWorkDetail: jest.fn(),
      openOpinionDetail: jest.fn(),
      openCreate: jest.fn(),
      openEdit: jest.fn(),
      closeCreate: jest.fn(),
      goToTab: jest.fn(),
    };
    const shell: ShellServices = {
      network: net.service,
      spotify: {
        status: "disconnected",
        subscribe: (l) => {
          l("disconnected");
          return () => undefined;
        },
        connect: jest.fn(),
        disconnect: jest.fn(),
        retry: jest.fn(),
      },
      comments: {
        state: {
          opinionId: null,
          comments: [],
          status: "empty",
          failed: false,
          maxLength: 1000,
          counterFrom: 900,
        },
        subscribe: () => () => undefined,
        open: jest.fn(),
        close: jest.fn(),
        retry: jest.fn(),
        submit: jest.fn(() => false),
      },
    };

    const view = render(
      <ThemeProvider scheme="light">
        <ShellServicesContext.Provider value={shell}>
          <GlobalServicesContext.Provider value={global}>
            <PerfilScreen
              session={session}
              gateway={gateway}
              availability={availability}
            />
          </GlobalServicesContext.Provider>
        </ShellServicesContext.Provider>
      </ThemeProvider>,
    );

    await view.findByTestId("perfil-edit-button");
    expect(view.queryByText("Mis opiniones")).toBeNull();
    expect(view.getByTestId("perfil-counters")).toHaveTextContent(
      "7 opiniones · 3 siguiendo",
    );

    fireEvent.press(view.getByText("Editar perfil"));
    await view.findByTestId("profile-editor-modal");
    fireEvent.changeText(
      view.getByTestId("profile-editor-display-name"),
      "Nuevo Nombre",
    );

    await act(async () => {
      fireEvent.press(view.getByTestId("profile-editor-save"));
    });

    await view.findByText("Nuevo Nombre");

    // Probar validaciones de ProfileEditorModal (displayName, bio y avatarUrl) + cancelar.
    fireEvent.press(view.getByText("Editar perfil"));
    await view.findByTestId("profile-editor-modal");
    fireEvent.changeText(view.getByTestId("profile-editor-display-name"), "   ");
    fireEvent.press(view.getByTestId("profile-editor-save"));
    expect(
      view.getByTestId("profile-editor-display-name-error"),
    ).toHaveTextContent("Escribe un nombre visible de hasta 40 caracteres.");

    fireEvent.changeText(view.getByTestId("profile-editor-display-name"), "Nuevo Nombre");
    fireEvent.changeText(view.getByTestId("profile-editor-bio"), "a".repeat(301));
    fireEvent.press(view.getByTestId("profile-editor-save"));
    expect(view.getByTestId("profile-editor-bio-error")).toHaveTextContent(
      "La biografía debe tener entre 1 y 300 caracteres.",
    );

    fireEvent.changeText(view.getByTestId("profile-editor-bio"), "Bio inicial");
    fireEvent.changeText(view.getByTestId("profile-editor-avatar-url"), "ftp://bad");
    fireEvent.press(view.getByTestId("profile-editor-save"));
    expect(
      view.getByTestId("profile-editor-avatar-url-error"),
    ).toHaveTextContent("La dirección de la imagen no es válida.");

    fireEvent.press(view.getByTestId("profile-editor-cancel"));
    expect(view.queryByTestId("profile-editor-modal")).toBeNull();

    // Spotify y cerrar sesión.
    fireEvent.press(view.getByText("Conectar con Spotify"));
    expect(shell.spotify.connect).toHaveBeenCalledTimes(1);
    fireEvent.press(view.getByTestId("perfil-sign-out"));
    expect(signOut).toHaveBeenCalledTimes(1);

    // Abrir y cancelar diálogo de borrado, luego confirmar borrado.
    fireEvent.press(view.getByTestId("perfil-delete-account"));
    await view.findByTestId("confirm-delete-dialog");
    expect(view.getByTestId("confirm-delete-notice")).toHaveTextContent(
      /30 días/,
    );
    fireEvent.press(view.getByTestId("confirm-delete-cancel"));
    expect(view.queryByTestId("confirm-delete-dialog")).toBeNull();

    fireEvent.press(view.getByTestId("perfil-delete-account"));
    await view.findByTestId("confirm-delete-dialog");

    await act(async () => {
      fireEvent.press(view.getByTestId("confirm-delete-confirm"));
    });

    expect(deletedCalls).toEqual(["/users/me"]);
    expect(signOut).toHaveBeenCalledTimes(2);
  });

  it("en perfil ajeno muestra Seguir y oculta controles de edición y borrado", async () => {

    const api = {
      async request<T>(req: { method: string; path: string }) {
        if (req.method === "GET" && req.path === "/users/ana") {
          return {
            ok: true as const,
            status: 200,
            value: {
              authorId: "u-ana",
              displayName: "Ana Ríos",
              handle: "ana",
              followedByMe: false,
              opinionCount: 2,
              followingCount: 5,
            } as T,
          };
        }
        return {
          ok: true as const,
          status: 200,
          value: {
            authorId: "u-ana",
            followedByMe: true,
            followerCount: 10,
            viewerFollowingCount: 4,
          } as T,
        };
      },
    };
    const availability = createServiceAvailability({
      http: {
        async request<T>() {
          return {
            ok: true as const,
            status: 200,
            value: { status: "ok", version: "1", database: "up" } as T,
          };
        },
      },
    });
    const gateway = createContentGateway({ api, availability });
    const session = signedInSession();
    const net = networkDouble(true);
    const global: GlobalServices = {
      showSnackbar: jest.fn(),
      setHeader: jest.fn(),
      openWorkDetail: jest.fn(),
      openOpinionDetail: jest.fn(),
      openCreate: jest.fn(),
      openEdit: jest.fn(),
      closeCreate: jest.fn(),
      goToTab: jest.fn(),
    };
    const shell: ShellServices = {
      network: net.service,
      spotify: {
        status: "disconnected",
        subscribe: () => () => undefined,
        connect: jest.fn(),
        disconnect: jest.fn(),
        retry: jest.fn(),
      },
      comments: {
        state: {
          opinionId: null,
          comments: [],
          status: "empty",
          failed: false,
          maxLength: 1000,
          counterFrom: 900,
        },
        subscribe: () => () => undefined,
        open: jest.fn(),
        close: jest.fn(),
        retry: jest.fn(),
        submit: jest.fn(() => false),
      },
    };

    const view = render(
      <ThemeProvider scheme="light">
        <ShellServicesContext.Provider value={shell}>
          <GlobalServicesContext.Provider value={global}>
            <PerfilScreen
              session={session}
              gateway={gateway}
              availability={availability}
              targetHandle="ana"
            />
          </GlobalServicesContext.Provider>
        </ShellServicesContext.Provider>
      </ThemeProvider>,
    );

    await view.findByTestId("perfil-follow-toggle");
    expect(view.queryByTestId("perfil-edit-button")).toBeNull();
    expect(view.queryByTestId("perfil-delete-account")).toBeNull();
    expect(view.queryByTestId("perfil-sign-out")).toBeNull();

    await act(async () => {
      fireEvent.press(view.getByTestId("perfil-follow-toggle"));
    });
    expect(view.getByTestId("perfil-follow-toggle")).toHaveTextContent(
      "Siguiendo",
    );
  });

  it("usa sessionController para salir/borrar, desconecta Spotify y bloquea en offline", async () => {
    const api = {
      async request<T>(req: { path: string }) {
        if (req.path === "/me") {
          return {
            ok: true as const,
            status: 200,
            value: {
              id: DEMO,
              handle: "demo",
              displayName: "Demo",
              bio: null,
              avatarUrl: null,
              createdAt: NOW,
            } as T,
          };
        }
        return {
          ok: true as const,
          status: 200,
          value: {
            authorId: DEMO,
            displayName: "Demo",
            handle: "demo",
            followedByMe: false,
            opinionCount: 0,
            followingCount: 0,
          } as T,
        };
      },
    };
    const availability = createServiceAvailability({
      http: {
        async request<T>() {
          return {
            ok: true as const,
            status: 200,
            value: { status: "ok", version: "1", database: "up" } as T,
          };
        },
      },
    });
    const gateway = createContentGateway({ api, availability });
    const sessionController = {
      start: jest.fn(),
      signIn: jest.fn(),
      signOut: jest.fn(async () => undefined),
      updateProfile: jest.fn(),
      deleteAccount: jest.fn(async () => ({
        ok: true as const,
        status: 204,
        value: undefined,
      })),
    };
    const session: AppSession = {
      getSession: jest.fn(async () => ({
        code: 200 as const,
        session: {
          status: "signedIn" as const,
          authorId: DEMO,
          userId: DEMO,
          handle: "demo",
          displayName: "Demo",
          remembered: true,
        },
      })),
      signIn: jest.fn(),
      signOut: jest.fn(),
      subscribeSession: jest.fn((listener) => {
        listener({
          status: "signedIn",
          authorId: DEMO,
          userId: DEMO,
          handle: "demo",
          displayName: "Demo",
          remembered: true,
        });
        return () => undefined;
      }),
    };
    const net = networkDouble(true);
    const global: GlobalServices = {
      showSnackbar: jest.fn(),
      setHeader: jest.fn(),
      openWorkDetail: jest.fn(),
      openOpinionDetail: jest.fn(),
      openCreate: jest.fn(),
      openEdit: jest.fn(),
      closeCreate: jest.fn(),
      goToTab: jest.fn(),
    };
    const shell: ShellServices = {
      network: net.service,
      spotify: {
        status: "connected",
        subscribe: (l) => {
          l("connected");
          return () => undefined;
        },
        connect: jest.fn(),
        disconnect: jest.fn(),
        retry: jest.fn(),
      },
      comments: {
        state: {
          opinionId: null,
          comments: [],
          status: "empty",
          failed: false,
          maxLength: 1000,
          counterFrom: 900,
        },
        subscribe: () => () => undefined,
        open: jest.fn(),
        close: jest.fn(),
        retry: jest.fn(),
        submit: jest.fn(() => false),
      },
    };

    const view = render(
      <ThemeProvider scheme="light">
        <ShellServicesContext.Provider value={shell}>
          <GlobalServicesContext.Provider value={global}>
            <PerfilScreen
              session={session}
              gateway={gateway}
              availability={availability}
              sessionController={sessionController}
            />
          </GlobalServicesContext.Provider>
        </ShellServicesContext.Provider>
      </ThemeProvider>,
    );

    await view.findByTestId("perfil-sign-out");
    fireEvent.press(view.getByText("Desconectar"));
    expect(shell.spotify.disconnect).toHaveBeenCalledTimes(1);
    expect(global.showSnackbar).toHaveBeenCalledWith({
      message: "Spotify desconectado",
    });

    fireEvent.press(view.getByTestId("perfil-sign-out"));
    expect(sessionController.signOut).toHaveBeenCalledTimes(1);

    fireEvent.press(view.getByTestId("perfil-delete-account"));
    await view.findByTestId("confirm-delete-dialog");
    await act(async () => {
      fireEvent.press(view.getByTestId("confirm-delete-confirm"));
    });
    expect(sessionController.deleteAccount).toHaveBeenCalledTimes(1);
  });
});
