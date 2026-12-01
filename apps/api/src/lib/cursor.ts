import { ApiError } from "./errors";

/**
 * Cursor opaco de paginación por keyset (C3, NFR5.4).
 *
 * Codifica `(createdAt, id)` en `base64url` sin relleno para desempatar
 * elementos en el mismo milisegundo y evitar exponer detalles internos.
 * Cualquier cursor corrupto o manipulado falla en `422` con `field: "cursor"`,
 * nunca devuelve una página vacía silenciosa (BR5.3).
 */
export interface CursorPosition {
  createdAt: Date;
  id: string;
}

const STRICT_BASE64URL = /^[A-Za-z0-9_-]{1,512}$/;
const ISO_8601_WITH_ZONE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/;

const INVALID_CURSOR_MESSAGE = "El cursor de paginación no es válido.";

function invalidCursorError(): ApiError {
  return new ApiError(422, "validation_failed", INVALID_CURSOR_MESSAGE, undefined, "cursor");
}

export function encodeCursor(position: CursorPosition): string {
  const payload = JSON.stringify({
    c: position.createdAt.toISOString(),
    i: position.id,
  });
  return Buffer.from(payload, "utf8").toString("base64url");
}

export function decodeCursor(raw: string): CursorPosition {
  if (!STRICT_BASE64URL.test(raw)) {
    throw invalidCursorError();
  }

  const decodedBuffer = Buffer.from(raw, "base64url");
  // Rechaza bits sobrantes o formas no canónicas que Buffer.from ignora en silencio.
  if (decodedBuffer.toString("base64url") !== raw) {
    throw invalidCursorError();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decodedBuffer.toString("utf8"));
  } catch {
    throw invalidCursorError();
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw invalidCursorError();
  }

  const keys = Object.keys(parsed);
  if (keys.length !== 2 || !("c" in parsed) || !("i" in parsed)) {
    throw invalidCursorError();
  }

  const record = parsed as { c: unknown; i: unknown };
  if (
    typeof record.c !== "string" ||
    typeof record.i !== "string" ||
    record.i.length === 0 ||
    !ISO_8601_WITH_ZONE.test(record.c)
  ) {
    throw invalidCursorError();
  }

  const createdAt = new Date(record.c);
  if (Number.isNaN(createdAt.getTime())) {
    throw invalidCursorError();
  }

  return { createdAt, id: record.i };
}
