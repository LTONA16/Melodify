/**
 * La dirección del servicio local, resuelta una sola vez al importar (BR2.1).
 *
 * Por qué esta pieza es pura y devuelve `null` en vez de lanzar: el arranque de
 * Expo Go no puede caerse porque alguien dejó `EXPO_PUBLIC_API_URL` vacía o con
 * una barra de más. Sin URL válida la app sigue con el catálogo de ejemplo y la
 * cuenta de demostración, que es el modo de respaldo (BR5.1); con URL válida,
 * todas las peticiones van a `<base>/api/v1` sin que ninguna pantalla componga
 * rutas a mano.
 */

/** El prefijo que el contrato fija para todas las rutas (C4). */
export const API_PATH_PREFIX = "/api/v1";

/** La variable pública de la que sale la base; sin credenciales ni secretos. */
export const API_URL_ENV_KEY = "EXPO_PUBLIC_API_URL";

const HTTP_PROTOCOL = /^https?:\/\//i;

/**
 * Normaliza la URL base del servicio: exige `http`/`https`, descarta
 * credenciales, query y fragmento, recorta las barras finales y añade
 * `/api/v1` sin duplicarlo si ya venía.
 *
 * Devuelve `null` ante cualquier entrada que no sea una base utilizable. Nunca
 * lanza: la app no puede fallar al arrancar por una variable de entorno.
 */
export function resolveApiBaseUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== "string") {
    return null;
  }

  const trimmed = raw.trim();
  if (trimmed === "" || !HTTP_PROTOCOL.test(trimmed)) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return null;
  }
  if (parsed.hostname === "") {
    return null;
  }
  // Una base con credenciales, query o fragmento no es una base: es un error de
  // configuración que conviene no propagar a cada petición (NFR3.1).
  if (parsed.username !== "" || parsed.password !== "") {
    return null;
  }
  if (parsed.search !== "" || parsed.hash !== "") {
    return null;
  }

  const path = parsed.pathname.replace(/\/+$/, "");
  const withPrefix = path.endsWith(API_PATH_PREFIX)
    ? path
    : `${path}${API_PATH_PREFIX}`;

  return `${parsed.protocol}//${parsed.host}${withPrefix}`;
}

/**
 * Lee la base del entorno de Expo. En Jest no hay variable y devuelve `null`,
 * que es justo lo que mantiene el modo de demostración de las pruebas.
 */
export function resolveApiBaseUrlFromEnv(
  env: Record<string, string | undefined> = process.env,
): string | null {
  return resolveApiBaseUrl(env[API_URL_ENV_KEY]);
}
