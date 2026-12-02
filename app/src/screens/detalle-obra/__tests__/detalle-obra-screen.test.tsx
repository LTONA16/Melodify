import {
  act,
  fireEvent,
  render,
  within,
} from "@testing-library/react-native";
import {
  GlobalServicesContext,
  ShellServicesContext,
  type GlobalServices,
  type ShellServices,
} from "@melodify/app-shell";
import type { AppSession, SessionView } from "@melodify/app-session";
import {
  createCatalog,
  type Catalog,
  type WorkView,
} from "@melodify/catalog";
import type { Connectivity, NetworkView } from "@melodify/connectivity";
import { createContentStore, type ContentStore } from "@melodify/content-store";
import { ThemeProvider } from "@melodify/design-system";

import type { AppLogger } from "../../../bootstrap/logger";
import { createContentGateway } from "../../../data/content-gateway";
import { createServiceAvailability } from "../../../data/service-availability";
import { DetalleObraScreen } from "../DetalleObraScreen";

/**
 * El detalle de obra contra un C4 y un C5 reales sembrados (AC4.1.1, AC4.1.6,
 * AC4.2.1, AC4.3.2, AC4.3.3, NFR8.5): se comprueba la integración —las opiniones y
 * la media de la siembra, el botón que abre Crear con su obra, el aviso de sin
 * conexión y una sola decisión de portada por lectura— no la pintura, que ya cubre
 * `detalle-obra-view.test.tsx`.
 *
 * La sesión, la red y las acciones globales son dobles porque son las fronteras que
 * esta unidad no posee (C3 y C2); el contenido y el catálogo no se doblan: una prueba
 * de integración con almacenes de mentira no probaría la lectura que se quiere probar.
 */
const NOW = "2026-11-12T09:00:00.000Z";
const DEMO = "demo";
const BOHEMIAN = "7tFiyTwD0nx5a1eklYtX2J";
const BAD_GUY = "2Fxmhks0bxGSBdJ92vM42m";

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
    signOut: jest.fn(),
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
  workId?: string;
  data?: WorkView;
  content?: ContentStore;
  catalog?: Catalog;
  network?: ReturnType<typeof networkDouble>;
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
  const workId = options.workId ?? BOHEMIAN;
  const openComments = jest.fn();

  const services: ShellServices = {
    network: network.service,
    spotify: {
      status: "disconnected",
      subscribe: () => () => undefined,
      connect: () => undefined,
      disconnect: () => undefined,
      retry: () => undefined,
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

  const tree = (
    <ThemeProvider scheme="light">
      <ShellServicesContext.Provider value={services}>
        <GlobalServicesContext.Provider value={global}>
          <DetalleObraScreen
            work={{ workId, ...(options.data === undefined ? {} : { data: options.data }) }}
            session={session}
            content={content}
            catalog={catalog}
            log={log}
          />
        </GlobalServicesContext.Provider>
      </ShellServicesContext.Provider>
    </ThemeProvider>
  );

  const result = render(tree);

  return {
    ...result,
    tree,
    network,
    content,
    catalog,
    global,
    session,
    log,
    openComments,
  };
}

describe("DetalleObraScreen", () => {
  it("fija el título de su detalle en la cabecera de la cáscara una sola vez", async () => {
    const view = setup();

    await view.findByTestId("opinion-card-op-001");

    expect(view.global.setHeader).toHaveBeenCalledTimes(1);
    expect(view.global.setHeader).toHaveBeenCalledWith({
      title: "Detalle de obra",
    });

    view.rerender(view.tree);

    expect(view.global.setHeader).toHaveBeenCalledTimes(1);
  });

  it("pinta la opinión propia y la ajena de la siembra con la media y el recuento de la obra", async () => {
    const view = setup();

    await view.findByTestId("opinion-card-op-001");

    const cards = view.getAllByTestId(/^opinion-card-/);

    expect(cards).toHaveLength(2);
    expect(cards[0]!.props.testID).toBe("opinion-card-op-001");
    expect(view.getByTestId("opinion-own-label")).toHaveTextContent(
      "Tu opinión",
    );
    expect(view.getByTestId("work-header-title")).toHaveTextContent(
      "Bohemian Rhapsody",
    );
    expect(
      within(view.getByTestId("work-header")).getByTestId("rating-value"),
    ).toHaveTextContent("4.5 de 5");
    expect(view.getByTestId("work-header-count")).toHaveTextContent(
      "2 opiniones",
    );
    expect(view.queryByTestId("detalle-obra-create")).toBeNull();
  });

  it("«Editar» abre Crear en modo edición con la opinión propia (U3)", async () => {
    const view = setup();

    await view.findByTestId("opinion-card-op-001");

    fireEvent.press(view.getByTestId("opinion-edit"));

    expect(view.global.openEdit).toHaveBeenCalledWith({ opinionId: "op-001" });
    expect(view.global.openCreate).not.toHaveBeenCalled();
    expect(view.global.openOpinionDetail).not.toHaveBeenCalled();
    expect(view.global.openWorkDetail).not.toHaveBeenCalled();
  });

  it("la tarjeta propia no ofrece me gusta ni seguir y la ajena sí; comentar abre la hoja", async () => {
    const view = setup();

    await view.findByTestId("opinion-card-op-002");

    const own = within(view.getByTestId("opinion-card-op-001"));
    const other = within(view.getByTestId("opinion-card-op-002"));

    expect(own.getByTestId("social-like").props.accessibilityRole).toBeUndefined();
    expect(own.queryByTestId("opinion-follow")).toBeNull();
    expect(other.getByTestId("social-like").props.accessibilityRole).toBe(
      "button",
    );
    expect(other.getByTestId("opinion-follow")).toBeTruthy();

    fireEvent.press(other.getByTestId("social-comment"));

    expect(view.openComments).toHaveBeenCalledWith("op-002");
  });

  it("«Opinar sobre esta obra» abre Crear con la obra preseleccionada", async () => {
    const view = setup({ workId: BAD_GUY });

    await view.findByTestId("opinion-card-op-005");

    expect(view.queryByTestId("opinion-own-label")).toBeNull();

    fireEvent.press(view.getByTestId("detalle-obra-create"));

    expect(view.global.openCreate).toHaveBeenCalledWith({
      workId: BAD_GUY,
      data: expect.objectContaining({ workId: BAD_GUY, title: "bad guy" }),
    });
  });

  it("prioriza la obra del catálogo sobre los datos de la ruta", async () => {
    const view = setup({
      workId: BAD_GUY,
      data: {
        workId: BAD_GUY,
        title: "Título de la ruta",
        artist: "Artista de la ruta",
        coverUrl: null,
        origin: "spotify",
        workKind: "album",
      },
    });

    await view.findByTestId("opinion-card-op-005");

    expect(view.getByTestId("work-header-title")).toHaveTextContent("bad guy");
    expect(view.getByTestId("work-header-artist")).toHaveTextContent(
      "Billie Eilish",
    );
  });

  it("si el catálogo no conoce la obra usa los datos de la ruta y los lleva a Crear", async () => {
    const unknown = "0RutaSinCatalogo";
    const data: WorkView = {
      workId: unknown,
      title: "Obra desde la ruta",
      artist: "Artista de la ruta",
      coverUrl: null,
      origin: "spotify",
      workKind: "album",
    };
    const view = setup({ workId: unknown, data });

    await view.findByText("Obra desde la ruta");

    expect(view.getByTestId("work-header-artist")).toHaveTextContent(
      "Artista de la ruta",
    );

    fireEvent.press(view.getByTestId("detalle-obra-create"));

    expect(view.global.openCreate).toHaveBeenCalledWith({
      workId: unknown,
      data,
    });
  });

  it("si no hay catálogo ni datos de ruta pinta el error de la obra", async () => {
    const view = setup({ workId: "0ObraQueNoExiste" });

    expect(await view.findByText("No pudimos cargar esta obra.")).toBeVisible();
    expect(view.queryByTestId("work-header")).toBeNull();
  });

  it("sin conexión pinta el aviso, conserva la identidad y reintenta las portadas", async () => {
    const network = networkDouble(false);
    const content = createContentStore({ now: NOW });
    const catalog = createCatalog({
      content,
      connectivity: network.connectivity,
      session: null,
      search: null,
      resolve: null,
    });
    const retryCovers = jest.spyOn(catalog, "retryCovers");

    const view = setup({ content, catalog, network });

    await view.findByTestId("opinion-card-op-001");

    expect(
      view.getByText("Sin conexión. Estás viendo lo último que cargamos."),
    ).toBeVisible();
    expect(view.getByTestId("work-header-title")).toHaveTextContent(
      "Bohemian Rhapsody",
    );

    fireEvent.press(view.getByTestId("banner-action"));

    expect(retryCovers).toHaveBeenCalledTimes(1);
  });

  it("pregunta la portada una vez por lectura y no la vuelve a preguntar al repintar", async () => {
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

    await view.findByTestId("opinion-card-op-001");

    expect(coverFor).toHaveBeenCalledTimes(1);

    act(() => {
      network.set(false);
    });

    // La decisión depende de la red: al cambiar hay que volver a preguntar (BR5.3).
    expect(coverFor).toHaveBeenCalledTimes(2);

    view.rerender(view.tree);

    expect(coverFor).toHaveBeenCalledTimes(2);
  });

  it("si la obra no está en el catálogo pinta el error, lo registra y «Reintentar» relee", async () => {
    const view = setup({ workId: "obra-que-no-existe" });

    await view.findByText("No pudimos cargar esta obra.");

    expect(view.queryByTestId("work-header")).toBeNull();
    expect(view.log.error).toHaveBeenCalledWith(
      "CONTENT_READ_FAILED",
      "La obra no está en el catálogo.",
    );

    fireEvent.press(view.getByTestId("error-state-retry"));

    expect(view.getByText("No pudimos cargar esta obra.")).toBeVisible();
  });
});

describe("DetalleObraScreen — u5-app-adapter (ContentGateway y cursor)", () => {
  it("envía externalId opaco, conserva 0.5, distingue vacío y etiqueta media con cursor", async () => {

    const paths: string[] = [];
    const api = {
      async request<T>(req: {
        path: string;
        query?: Record<string, string | number | null | undefined>;
      }) {
        paths.push(req.path);
        if (req.path.includes("EMPTY_01")) {
          return {
            ok: true as const,
            status: 200,
            value: { items: [], nextCursor: null } as T,
          };
        }
        return {
          ok: true as const,
          status: 200,
          value: {
            items: [
              {
                opinionId: "op-g-1",
                work: {
                  type: "album" as const,
                  externalId: "OpAqUe_09",
                  title: "Discovery",
                  artist: "Daft Punk",
                },
                author: {
                  authorId: "u-2",
                  displayName: "Clara",
                  handle: "clara",
                  followedByMe: false,
                },
                text: "Clásico.",
                rating: 4.5,
                createdAt: NOW,
                updatedAt: NOW,
                likeCount: 0,
                commentCount: 0,
                likedByMe: false,
                isOwn: false,
              },
            ],
            nextCursor: "cur-next",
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
    const backup = createContentStore({ now: NOW });
    const gateway = createContentGateway({ api, availability, backup });
    const net = networkDouble(true);
    const catalog = createCatalog({
      content: backup,
      connectivity: net.connectivity,
      session: null,
      search: null,
      resolve: null,
    });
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

    const view = render(
      <ThemeProvider scheme="light">
        <ShellServicesContext.Provider value={shell}>
          <GlobalServicesContext.Provider value={global}>
            <DetalleObraScreen
              work={{
                workId: "OpAqUe_09",
                data: {
                  workId: "OpAqUe_09",
                  title: "Discovery",
                  artist: "Daft Punk",
                  coverUrl: null,
                  origin: "spotify",
                  workKind: "album",
                },
              }}
              session={signedInSession()}
              catalog={catalog}
              gateway={gateway}
              availability={availability}
            />
          </GlobalServicesContext.Provider>
        </ShellServicesContext.Provider>
      </ThemeProvider>,
    );

    await view.findByTestId("opinion-card-op-g-1");
    expect(paths[0]).toBe("/works/album/OpAqUe_09/opinions");
    expect(view.getByTestId("detalle-obra-loaded-average-label")).toHaveTextContent(
      "Media de las opiniones cargadas (1)",
    );
    expect(view.getByTestId("detalle-obra-load-more")).toBeTruthy();

    view.rerender(
      <ThemeProvider scheme="light">
        <ShellServicesContext.Provider value={shell}>
          <GlobalServicesContext.Provider value={global}>
            <DetalleObraScreen
              work={{
                workId: "EMPTY_01",
                data: {
                  workId: "EMPTY_01",
                  title: "Vacía",
                  artist: "Nadie",
                  coverUrl: null,
                  origin: "sample",
                  workKind: "track",
                },
              }}
              session={signedInSession()}
              catalog={catalog}
              gateway={gateway}
              availability={availability}
            />
          </GlobalServicesContext.Provider>
        </ShellServicesContext.Provider>
      </ThemeProvider>,
    );

    await view.findByText("Todavía no hay opiniones de esta obra.");
    expect(view.getByText("Publicar la primera opinión")).toBeVisible();
  });
});
