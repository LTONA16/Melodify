/**
 * El controlador de la sesión de la app (BR1.2, BR1.5, BR6.1, BR6.5).
 *
 * Por qué existe además de `AppSession`: el paquete sabe leer, entrar, salir y
 * renovar, pero no conoce el contenido ni los borradores. Este módulo es el que
 * coordina las tres cosas que tienen que pasar juntas:
 * - **Arranque**: `GET /me` confirma la identidad. `200` sincroniza el perfil,
 *   un `401` deja la sesión caducada (el cliente ya la renovó una vez) y un
 *   fallo de red entra en modo sin conexión **sin borrar los tokens** (BR1.4).
 * - **Cambio de cuenta**: al entrar, salir o borrar la cuenta se descartan los
 *   borradores y se reinicia el contenido, para que nada de una cuenta se vea en
 *   la otra (BR6.5).
 * - **Perfil**: `PATCH /users/me` valida antes de salir y publica el nombre
 *   nuevo en la sesión en cuanto el servicio lo acepta (BR6.2).
 */
import type {
  AuthenticatedSession,
  SignInResult,
} from "@melodify/app-session";
import type { UserView } from "@melodify/contracts";

import type { ApiClient } from "./api-client";
import type { DraftStore } from "./draft-store";
import type { ApiResult, AppProfile, DataLogCode } from "./types";
import { toAppProfile } from "./view-mapper";
import { validateProfilePatch, type ProfilePatch } from "./validators";

export interface SessionControllerLogPort {
  warn(code: DataLogCode, message: string): void;
}

/** Lo que el controlador necesita del contenido: reiniciarse al cambiar de cuenta. */
export interface ContentResetPort {
  reset(): void;
}

export interface SessionControllerOptions {
  api: Pick<ApiClient, "request">;
  session: AuthenticatedSession;
  drafts: DraftStore;
  content?: ContentResetPort;
  log?: SessionControllerLogPort;
}

export interface SessionController {
  /** Confirma la sesión recordada al arrancar; nunca lanza. */
  start(): Promise<void>;
  signIn(input: { handle: string; password: string }): Promise<SignInResult>;
  signOut(): Promise<void>;
  updateProfile(patch: ProfilePatch): Promise<ApiResult<AppProfile>>;
  deleteAccount(): Promise<ApiResult<void>>;
}

const SILENT_LOG: SessionControllerLogPort = { warn() {} };

export function createSessionController(
  options: SessionControllerOptions,
): SessionController {
  const { api, session, drafts } = options;
  const log = options.log ?? SILENT_LOG;

  function resetForNewAccount(): void {
    drafts.discardAll();
    options.content?.reset();
  }

  return {
    async start() {
      const read = await session.getSession();

      if (read.code !== 200 || read.session.status !== "signedIn") {
        return;
      }

      const result = await api.request<UserView>({
        method: "GET",
        path: "/me",
        fallbackMessage: "No pudimos comprobar tu sesión.",
      });

      if (result.ok) {
        const profile = toAppProfile(result.value);
        session.setOffline(false);
        drafts.activateUser(profile.id);
        await session.updateIdentity({
          handle: profile.handle,
          displayName: profile.displayName,
        });
        return;
      }

      if (result.kind === "session") {
        // El cliente ya intentó renovar y marcó la sesión como caducada.
        resetForNewAccount();
        return;
      }

      if (result.kind === "unreachable") {
        // Sin red se sigue dentro con lo recordado; los tokens no se tocan.
        session.setOffline(true);
        log.warn(
          "SESSION_CONFIRM_FAILED",
          "no se pudo confirmar la sesión; se conserva la recordada",
        );
        return;
      }

      // Un 5xx con respuesta tampoco cierra la sesión: se avisa y se sigue.
      log.warn(
        "SESSION_CONFIRM_FAILED",
        `no se pudo confirmar la sesión: ${result.kind}`,
      );
      session.setOffline(true);
    },

    async signIn(input) {
      const result = await session.signIn(input);

      if (result.code === 200) {
        const userId = result.session.userId;
        if (userId !== undefined) {
          drafts.activateUser(userId);
        }
        // El contenido que hubiera de la cuenta anterior no vale para esta.
        options.content?.reset();
      }

      return result;
    },

    async signOut() {
      await session.signOut();
      resetForNewAccount();
    },

    async updateProfile(patch) {
      const issue = validateProfilePatch(patch);
      if (issue !== null) {
        return {
          ok: false,
          kind: "validation",
          status: null,
          message: issue.message,
          field: issue.field,
        };
      }

      const result = await api.request<UserView>({
        method: "PATCH",
        path: "/users/me",
        body: patch,
        fallbackMessage: "No pudimos guardar tu perfil. Vuelve a intentarlo.",
      });

      if (!result.ok) {
        return result;
      }

      const profile = toAppProfile(result.value);
      await session.updateIdentity({
        handle: profile.handle,
        displayName: profile.displayName,
      });

      return { ok: true, status: result.status, value: profile };
    },

    async deleteAccount() {
      const result = await api.request<undefined>({
        method: "DELETE",
        path: "/users/me",
        fallbackMessage: "No pudimos borrar tu cuenta. Vuelve a intentarlo.",
      });

      if (!result.ok) {
        return result;
      }

      // La cuenta ya no existe: se limpia la sesión y todo lo de esa cuenta.
      await session.signOut();
      resetForNewAccount();

      return { ok: true, status: result.status, value: undefined };
    },
  };
}
