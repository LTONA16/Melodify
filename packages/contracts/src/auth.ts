/**
 * Cuentas y sesiones del API.
 *
 * La app recibe dos credenciales en cada inicio de sesión: un access token de
 * vida corta (el que viaja en `Authorization: Bearer …`) y un refresh token de
 * vida larga que solo sirve para pedir un par nuevo. El refresh rota en cada
 * uso y se guarda hasheado en el servidor: quien lea la base de datos no puede
 * suplantar a nadie.
 */

/**
 * La cuenta tal como la ve la app. Nunca incluye el hash de la contraseña.
 *
 * La forma canónica usa `id`; `userId` sobrevive como alias aditivo y opcional
 * para no romper a los consumidores que ya lo leían (BR6.3, NFR9.2). El código
 * nuevo escribe `id`.
 */
export interface UserView {
  id: string;
  /** @deprecated alias aditivo de `id`; se retira cuando migren los consumidores. */
  userId?: string;
  handle: string;
  displayName: string;
  /** Biografía pública; `null` cuando la cuenta no ha escrito ninguna. */
  bio?: string | null;
  /** Referencia de texto a la imagen de perfil; nunca un archivo binario. */
  avatarUrl?: string | null;
  /** ISO 8601 con zona. */
  createdAt: string;
}

/** Una sesión abierta: quién es y con qué credenciales seguir hablando. */
export interface SessionView {
  user: UserView;
  accessToken: string;
  refreshToken: string;
  /** Segundos que le quedan de vida al access token. */
  expiresIn: number;
}

export interface RegisterInput {
  handle: string;
  displayName: string;
  password: string;
  /**
   * El consentimiento es afirmativo y explícito: el literal `true`, no un
   * booleano libre. Sin él la petición no es válida (BR1.2, NFR10.1).
   */
  consentAccepted: true;
}

export interface LoginInput {
  handle: string;
  password: string;
}

export interface RefreshInput {
  refreshToken: string;
}
