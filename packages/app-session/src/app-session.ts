/**
 * La sesión de la app (C3 v1.2.0): leer, entrar y salir, más la suscripción a sus
 * cambios. Las operaciones responden con códigos en vez de lanzar, porque la
 * interfaz decide con ellos qué pinta.
 *
 * Dos modos, una sola máquina de estados:
 * - **Demostración** (sin `transport`): la cuenta `demo`/`demo` y el registro
 *   ligero de siempre. Es lo que corre en las pruebas y sin servicio, y su
 *   comportamiento es idéntico al de la versión anterior (BR5.1).
 * - **Real** (con `transport`): `POST /auth/login`, el par de tokens en el
 *   almacenamiento seguro, `refreshOnce()` con coalescencia y los cuatro estados
 *   `checking | signedIn | signedOut | expired` que monta `AuthGate` (BR1.1,
 *   BR1.2, BR1.5).
 *
 * El fallo del almacenamiento se traduce aquí a códigos y a eventos de
 * diagnóstico; el paquete nunca llama a `console` ni importa el logger de la app:
 * recibe el puerto `SessionLogger` y la app le pasa el suyo (NFR9.1).
 */
import {
  createSessionStorage,
  type SecureStorePort,
  type SessionStorage,
} from "./secure-store-adapter";
import {
  DEMO_AUTHOR_ID,
  createSessionRecord,
  parseStoredSession,
  serializeSessionRecord,
  serializeTokenRecord,
  type TokenSessionRecord,
} from "./session-record";

export type SessionLogCode =
  | "SESSION_READ_FAILED"
  | "SESSION_RECORD_INVALID"
  | "SESSION_SAVE_FAILED"
  | "SESSION_DELETE_FAILED"
  | "SESSION_REFRESH_FAILED"
  | "SESSION_LOGOUT_FAILED";

/**
 * Firma cerrada a dos cadenas: sin sobrecarga que acepte un objeto no se puede
 * «pasar el registro por si acaso» y arrastrar la contraseña a un mensaje (NFR3.4).
 */
export interface SessionLogger {
  warn(code: SessionLogCode, message: string): void;
  error(code: SessionLogCode, message: string): void;
}

export type SessionStatus = "checking" | "signedIn" | "signedOut" | "expired";

/**
 * La vista que cruza el contrato. No lleva `startedAt` ni el nombre tecleado, y
 * los campos de identidad real son opcionales para que el modo de demostración
 * siga publicando exactamente la misma forma que antes.
 */
export interface SessionView {
  status: SessionStatus;
  authorId: string;
  remembered: boolean;
  userId?: string;
  handle?: string;
  displayName?: string;
  /** Cierto cuando el arranque confirmó la sesión sin poder hablar con el servicio. */
  offline?: boolean;
}

export type GetSessionResult =
  | { code: 200; session: SessionView }
  | { code: 503 };

export type SignInResult =
  | { code: 200; session: SessionView }
  | { code: 401 }
  | { code: 503 }
  /** Un campo concreto no valida: la pantalla lo pinta bajo su control (BR2.3). */
  | { code: 422; message: string; field?: string };

export type SignOutResult = { code: 204 };

/** Lo que devuelve una renovación; `unreachable` conserva la sesión (BR1.4). */
export type RefreshOutcome =
  | { kind: "refreshed"; accessToken: string; refreshToken: string }
  | { kind: "expired" }
  | { kind: "unreachable" };

/** La cuenta tal como la publica el servicio. */
export interface SessionUser {
  id: string;
  handle: string;
  displayName: string;
}

export interface SessionTokens {
  accessToken: string;
  refreshToken: string;
}

export type LoginOutcome =
  | { ok: true; user: SessionUser; tokens: SessionTokens }
  | { ok: false; kind: "invalid" }
  | { ok: false; kind: "unreachable" }
  | { ok: false; kind: "failure"; message: string; field?: string };

export type RefreshCallOutcome =
  | { ok: true; tokens: SessionTokens }
  | { ok: false; kind: "expired" }
  | { ok: false; kind: "unreachable" }
  | { ok: false; kind: "failure"; message: string; field?: string };

/**
 * El puerto HTTP de la sesión. Lo implementa `app/src/data/api-client.ts` y el
 * paquete no conoce `fetch`: así la sesión se prueba con un doble y el límite de
 * 10 s y el sobre de error viven en un solo sitio (BR2.1, BR2.4).
 */
export interface SessionAuthPort {
  login(input: { handle: string; password: string }): Promise<LoginOutcome>;
  refresh(input: { refreshToken: string }): Promise<RefreshCallOutcome>;
  /** Revocación en el servidor; el paquete no espera éxito para limpiar. */
  logout(input: { refreshToken: string }): Promise<void>;
}

/**
 * El contrato C3 v1.1.0, sin cambios: leer, entrar, salir y escuchar. Un
 * consumidor que solo necesita esto —una pantalla, un doble de prueba— sigue
 * compilando aunque la sesión haya crecido por debajo.
 */
export interface AppSession {
  getSession(): Promise<GetSessionResult>;
  signIn(input: { handle: string; password: string }): Promise<SignInResult>;
  signOut(): Promise<SignOutResult>;
  subscribeSession(listener: (session: SessionView) => void): () => void;
}

/**
 * La sesión completa (C3 v1.2.0): el contrato anterior más lo que necesitan el
 * cliente autenticado y el arranque real.
 */
export interface AuthenticatedSession extends AppSession {
  /** El access token vigente, o `null` sin sesión real. Nunca se registra. */
  getAccessToken(): string | null;
  /** Renueva una sola vez para N peticiones simultáneas (BR1.4). */
  refreshOnce(): Promise<RefreshOutcome>;
  /** Marca la sesión como caducada conservando la identidad para el aviso. */
  expire(): Promise<void>;
  /** El arranque confirmó la sesión sin red: la app sigue dentro y avisa. */
  setOffline(offline: boolean): void;
  /** Tras `PATCH /users/me`: el nombre nuevo se publica y se persiste. */
  updateIdentity(patch: {
    displayName?: string;
    handle?: string;
  }): Promise<void>;
}

export interface AppSessionOptions {
  store?: SecureStorePort;
  logger?: SessionLogger;
  /** Sin este puerto, la sesión funciona en modo de demostración. */
  transport?: SessionAuthPort;
}

const LOG_MESSAGES = {
  read: "no se pudo leer la sesión recordada",
  invalid: "se descartó un registro de sesión inválido",
  save: "no se pudo guardar la sesión",
  remove: "no se pudo borrar el recuerdo de sesión",
  refresh: "no se pudo renovar la sesión; se conserva la actual",
  expired: "la sesión caducó y se cerró",
  logout: "no se pudo revocar la sesión en el servicio",
} as const;

const SILENT_LOGGER: SessionLogger = {
  warn() {},
  error() {},
};

function signedOutView(): SessionView {
  return { status: "signedOut", authorId: DEMO_AUTHOR_ID, remembered: false };
}

function demoSignedInView(): SessionView {
  return { status: "signedIn", authorId: DEMO_AUTHOR_ID, remembered: true };
}

function checkingView(): SessionView {
  return { status: "checking", authorId: DEMO_AUTHOR_ID, remembered: false };
}

function tokenSignedInView(record: TokenSessionRecord): SessionView {
  return {
    status: "signedIn",
    authorId: record.userId,
    remembered: true,
    userId: record.userId,
    handle: record.handle,
    displayName: record.displayName,
  };
}

/**
 * Construir la sesión con `store`, `logger` y `transport` inyectados es lo que
 * permite probarla sin dispositivo y sin red; sin argumentos usa el
 * almacenamiento real y un logger silencioso, así que `createAppSession()`
 * siempre es válido.
 */
export function createAppSession(
  options: AppSessionOptions = {},
): AuthenticatedSession {
  const storage: SessionStorage = createSessionStorage(options.store);
  const logger: SessionLogger = options.logger ?? SILENT_LOGGER;
  const transport = options.transport;

  let current: SessionView | null = null;
  let tokens: TokenSessionRecord | null = null;
  let inFlightRefresh: Promise<RefreshOutcome> | null = null;
  const listeners = new Set<(session: SessionView) => void>();

  function publish(view: SessionView): SessionView {
    current = view;
    listeners.forEach((listener) => listener(view));
    return view;
  }

  async function clearStorage(level: "warn" | "error"): Promise<void> {
    const cleared = await storage.clear();
    if (!cleared.ok) {
      // El nivel lo decide quien limpia: un registro inválido es un aviso; una
      // salida que no puede borrar el recuerdo sí es un error (NFR9.1).
      logger[level]("SESSION_DELETE_FAILED", LOG_MESSAGES.remove);
    }
  }

  async function expireWith(previous: TokenSessionRecord | null): Promise<void> {
    tokens = null;
    await clearStorage("error");
    publish({
      status: "expired",
      authorId: previous?.userId ?? DEMO_AUTHOR_ID,
      remembered: false,
      userId: previous?.userId,
      handle: previous?.handle,
      displayName: previous?.displayName,
    });
  }

  async function refreshWith(
    port: SessionAuthPort,
    record: TokenSessionRecord,
  ): Promise<RefreshOutcome> {
    const outcome = await port.refresh({ refreshToken: record.refreshToken });

    if (outcome.ok) {
      const next: TokenSessionRecord = {
        ...record,
        accessToken: outcome.tokens.accessToken,
        refreshToken: outcome.tokens.refreshToken,
      };
      tokens = next;
      const written = await storage.write(serializeTokenRecord(next));
      if (!written.ok) {
        // La sesión nueva vive en memoria aunque no se pueda recordar: bloquear
        // la petición por el almacenamiento sería peor (BR1.2).
        logger.error("SESSION_SAVE_FAILED", LOG_MESSAGES.save);
      }
      publish(tokenSignedInView(next));
      return {
        kind: "refreshed",
        accessToken: next.accessToken,
        refreshToken: next.refreshToken,
      };
    }

    if (outcome.kind === "unreachable" || outcome.kind === "failure") {
      // Un 5xx o un corte de red no invalida la sesión: se conserva tal cual.
      logger.warn("SESSION_REFRESH_FAILED", LOG_MESSAGES.refresh);
      return { kind: "unreachable" };
    }

    logger.warn("SESSION_REFRESH_FAILED", LOG_MESSAGES.expired);
    await expireWith(record);
    return { kind: "expired" };
  }

  async function readSession(): Promise<GetSessionResult> {
    if (transport !== undefined && current === null) {
      // `AuthGate` pinta el arranque con este estado, no con una pantalla propia.
      publish(checkingView());
    }

    const read = await storage.read();

    if (!read.ok) {
      // El 503 no se pinta: desemboca en Login, que es la acción (enmienda a C3).
      logger.warn("SESSION_READ_FAILED", LOG_MESSAGES.read);
      return { code: 503 };
    }

    if (read.value === null || read.value === "") {
      tokens = null;
      return { code: 200, session: publish(signedOutView()) };
    }

    const stored = parseStoredSession(read.value);
    if (stored === null) {
      logger.warn("SESSION_RECORD_INVALID", LOG_MESSAGES.invalid);
      // Un valor inválido se intenta borrar para no volver a tropezar con él.
      tokens = null;
      await clearStorage("warn");
      return { code: 200, session: publish(signedOutView()) };
    }

    if (stored.kind === "legacy") {
      tokens = null;
      return { code: 200, session: publish(demoSignedInView()) };
    }

    tokens = stored.record;
    return { code: 200, session: publish(tokenSignedInView(stored.record)) };
  }

  return {
    getSession: readSession,

    async signIn(input) {
      if (transport === undefined) {
        const handle = input.handle.trim();
        const password = input.password.trim();

        if (handle !== DEMO_AUTHOR_ID || password !== DEMO_AUTHOR_ID) {
          // La contraseña no se guarda, no se registra y no se devuelve (NFR3.4).
          return { code: 401 };
        }

        const record = createSessionRecord(new Date().toISOString());
        const written = await storage.write(serializeSessionRecord(record));

        if (!written.ok) {
          // Sin escritura no se entra: una sesión que el arranque siguiente no
          // recordaría rompería la promesa de FR1.4 (BR1.2).
          logger.error("SESSION_SAVE_FAILED", LOG_MESSAGES.save);
          return { code: 503 };
        }

        tokens = null;
        return { code: 200, session: publish(demoSignedInView()) };
      }

      // El handle es identidad y se recorta; la contraseña se envía tal cual la
      // escribió la persona, porque un espacio puede ser parte de ella (BR1.1).
      const outcome = await transport.login({
        handle: input.handle.trim(),
        password: input.password,
      });

      if (!outcome.ok) {
        if (outcome.kind === "invalid") {
          return { code: 401 };
        }
        if (outcome.kind === "unreachable") {
          return { code: 503 };
        }
        return { code: 422, message: outcome.message, field: outcome.field };
      }

      const record: TokenSessionRecord = {
        userId: outcome.user.id,
        handle: outcome.user.handle,
        displayName: outcome.user.displayName,
        accessToken: outcome.tokens.accessToken,
        refreshToken: outcome.tokens.refreshToken,
        startedAt: new Date().toISOString(),
      };
      const written = await storage.write(serializeTokenRecord(record));

      if (!written.ok) {
        logger.error("SESSION_SAVE_FAILED", LOG_MESSAGES.save);
        return { code: 503 };
      }

      tokens = record;
      return { code: 200, session: publish(tokenSignedInView(record)) };
    },

    async signOut() {
      const record = tokens;

      if (transport !== undefined && record !== null) {
        // La revocación es un extra: si falla, la salida local sigue adelante.
        try {
          await transport.logout({ refreshToken: record.refreshToken });
        } catch {
          logger.warn("SESSION_LOGOUT_FAILED", LOG_MESSAGES.logout);
        }
      }

      tokens = null;
      await clearStorage("error");
      publish(signedOutView());
      return { code: 204 };
    },

    subscribeSession(listener) {
      listeners.add(listener);

      if (current !== null) {
        listener(current);
      } else {
        // La primera lectura resuelve la vista y publica; quien se suscribió antes
        // recibe el valor en cuanto existe.
        void readSession();
      }

      return () => {
        listeners.delete(listener);
      };
    },

    getAccessToken() {
      return tokens?.accessToken ?? null;
    },

    refreshOnce() {
      if (inFlightRefresh !== null) {
        return inFlightRefresh;
      }

      const record = tokens;
      if (transport === undefined || record === null) {
        return Promise.resolve<RefreshOutcome>({ kind: "expired" });
      }

      const pending = refreshWith(transport, record).finally(() => {
        inFlightRefresh = null;
      });
      inFlightRefresh = pending;
      return pending;
    },

    async expire() {
      await expireWith(tokens);
    },

    setOffline(offline) {
      // Solo tiene sentido sobre una sesión dentro: fuera, el aviso es el Login.
      if (current === null || current.status !== "signedIn") {
        return;
      }
      publish({ ...current, offline });
    },

    async updateIdentity(patch) {
      if (tokens === null) {
        return;
      }

      const next: TokenSessionRecord = {
        ...tokens,
        handle: patch.handle ?? tokens.handle,
        displayName: patch.displayName ?? tokens.displayName,
      };
      tokens = next;

      const written = await storage.write(serializeTokenRecord(next));
      if (!written.ok) {
        logger.error("SESSION_SAVE_FAILED", LOG_MESSAGES.save);
      }

      publish(tokenSignedInView(next));
    },
  };
}
