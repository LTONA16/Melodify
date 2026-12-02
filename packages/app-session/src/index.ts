/**
 * Superficie pública de `@melodify/app-session` (C3 v1.2.0).
 *
 * Las cuatro operaciones del contrato se exportan sobre una instancia compartida
 * con el almacenamiento real. **Esa no es la instancia de la app**: la app tiene
 * exactamente una, con el logger del proyecto inyectado, y vive en
 * `app/src/bootstrap/session.ts`. U2 (US1.3) cierra sesión con ella, porque
 * desconectar por otra instancia no devolvería la app a Login. Los tipos
 * acompañan a sus valores.
 *
 * Los valores exportados no cambian en la 1.2.0: lo nuevo —el puerto
 * `SessionAuthPort`, los estados reales y la renovación— viaja como tipo o como
 * método de la instancia, para no romper a quien ya importaba esta superficie.
 */
import { createAppSession } from "./app-session";

export { createAppSession } from "./app-session";
export type {
  AppSession,
  AppSessionOptions,
  AuthenticatedSession,
  GetSessionResult,
  LoginOutcome,
  RefreshCallOutcome,
  RefreshOutcome,
  SessionAuthPort,
  SessionLogger,
  SessionLogCode,
  SessionStatus,
  SessionTokens,
  SessionUser,
  SessionView,
  SignInResult,
  SignOutResult,
} from "./app-session";
export { parseSessionRecord } from "./session-record";
export type {
  SessionRecord,
  StoredSession,
  TokenSessionRecord,
} from "./session-record";
export type { SecureStorePort } from "./secure-store-adapter";
export { SESSION_STORAGE_KEY } from "./storage-keys";

const defaultSession = createAppSession();

export const getSession = defaultSession.getSession;
export const signIn = defaultSession.signIn;
export const signOut = defaultSession.signOut;
export const subscribeSession = defaultSession.subscribeSession;
