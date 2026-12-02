/**
 * El registro que se guarda en el almacenamiento seguro y su guarda.
 *
 * El registro es lo único que el arranque lee y lo único que entra como dato no
 * confiable en esta unidad: cualquiera puede escribir en esa clave, así que todo
 * lo que llega se valida antes de usarse (NFR3.5).
 */

/** Autor único de esta versión: la cuenta de demostración. */
export const DEMO_AUTHOR_ID = "demo";

export interface SessionRecord {
  authorId: typeof DEMO_AUTHOR_ID;
  /** Momento de la entrada, ISO 8601 con zona. */
  startedAt: string;
}

const ISO_8601_WITH_ZONE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * La fecha se valida como ISO con zona y no con `Date.parse` suelto: `Date.parse`
 * acepta «demo» y convertiría la comprobación en un trámite.
 */
function isIsoTimestampWithZone(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_8601_WITH_ZONE.test(value)) {
    return false;
  }

  return !Number.isNaN(Date.parse(value));
}

/**
 * Devuelve el registro válido o `null`, sin lanzar: para el arranque, «no hay
 * sesión» y «hay una sesión rota» significan lo mismo y ninguna merece una
 * pantalla propia (BR1.3).
 *
 * Construye un objeto nuevo a propósito: si el JSON trae campos extra, no se
 * propagan al resto de la app.
 */
export function parseSessionRecord(raw: string | null): SessionRecord | null {
  if (raw === null || raw === "") {
    return null;
  }

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isPlainObject(value)) {
    return null;
  }
  if (value.authorId !== DEMO_AUTHOR_ID) {
    return null;
  }
  if (!isIsoTimestampWithZone(value.startedAt)) {
    return null;
  }

  return { authorId: DEMO_AUTHOR_ID, startedAt: value.startedAt };
}

export function createSessionRecord(startedAt: string): SessionRecord {
  return { authorId: DEMO_AUTHOR_ID, startedAt };
}

export function serializeSessionRecord(record: SessionRecord): string {
  return JSON.stringify(record);
}

/**
 * El registro real de sesión: la cuenta y su par de tokens, guardado en el
 * almacenamiento seguro (BR1.1, NFR3.2).
 *
 * Por qué conviven dos registros: la versión anterior guardaba solo la cuenta de
 * demostración, y una app instalada no puede quedarse fuera al actualizarse. El
 * registro antiguo se sigue leyendo y el nuevo se escribe solo cuando hay
 * servicio con el que hablar.
 */
export interface TokenSessionRecord {
  userId: string;
  handle: string;
  displayName: string;
  accessToken: string;
  refreshToken: string;
  /** Momento de la entrada, ISO 8601 con zona. */
  startedAt: string;
}

/** Lo que puede haber en la clave: el registro viejo o el nuevo. */
export type StoredSession =
  | { kind: "legacy"; record: SessionRecord }
  | { kind: "tokens"; record: TokenSessionRecord };

const MAX_USER_ID = 128;
const MAX_HANDLE = 30;
const MAX_DISPLAY_NAME = 40;
/** Un JWT ronda el kilobyte; el tope evita que un valor enorme entre al estado. */
const MAX_TOKEN = 4096;

function isBoundedString(value: unknown, max: number): value is string {
  return typeof value === "string" && value !== "" && value.length <= max;
}

/**
 * Lee la clave de sesión y devuelve la forma que corresponda, o `null` si no es
 * un registro válido. Se valida todo antes de usarlo: cualquiera puede escribir
 * en esa clave (NFR3.5), y un token con forma rara no debe llegar a la cabecera
 * `Authorization`.
 */
export function parseStoredSession(raw: string | null): StoredSession | null {
  if (raw === null || raw === "") {
    return null;
  }

  const legacy = parseSessionRecord(raw);
  if (legacy !== null) {
    return { kind: "legacy", record: legacy };
  }

  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return null;
  }

  if (!isPlainObject(value)) {
    return null;
  }
  if (
    !isBoundedString(value.userId, MAX_USER_ID) ||
    !isBoundedString(value.handle, MAX_HANDLE) ||
    !isBoundedString(value.displayName, MAX_DISPLAY_NAME) ||
    !isBoundedString(value.accessToken, MAX_TOKEN) ||
    !isBoundedString(value.refreshToken, MAX_TOKEN) ||
    !isIsoTimestampWithZone(value.startedAt)
  ) {
    return null;
  }

  // Objeto nuevo a propósito: los campos extra del JSON no se propagan.
  return {
    kind: "tokens",
    record: {
      userId: value.userId,
      handle: value.handle,
      displayName: value.displayName,
      accessToken: value.accessToken,
      refreshToken: value.refreshToken,
      startedAt: value.startedAt,
    },
  };
}

export function serializeTokenRecord(record: TokenSessionRecord): string {
  return JSON.stringify({
    userId: record.userId,
    handle: record.handle,
    displayName: record.displayName,
    accessToken: record.accessToken,
    refreshToken: record.refreshToken,
    startedAt: record.startedAt,
  });
}
