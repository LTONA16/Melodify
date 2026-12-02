/**
 * La validación que la app hace antes de enviar (BR4.7).
 *
 * Por qué vive aparte del formulario y no importa Zod: el móvil no arrastra los
 * esquemas del contrato al bundle (`@melodify/contracts` es solo tipos aquí), y
 * las pantallas necesitan una respuesta síncrona —«este campo está mal»— sin
 * esperar al servicio. Los topes se copian de `packages/contracts` y de
 * `apps/api/src/lib/text.ts`; son los del contrato, no los del catálogo de
 * ejemplo, que no rigen contra la API.
 *
 * Los mensajes son los de la tabla de `frontend-components.md`: en español, con
 * el campo nombrado y sin códigos técnicos (BR2.5).
 */
import type { WorkRef } from "./types";

export const MIN_RATING = 0.5;
export const MAX_RATING = 5;
export const RATING_STEP = 0.5;

export const MAX_OPINION_CHARS = 2000;
export const MAX_COMMENT_CHARS = 1000;
export const MAX_DISPLAY_NAME_CHARS = 40;
export const MAX_BIO_CHARS = 300;
export const MAX_AVATAR_URL_CHARS = 512;
export const MAX_IDEMPOTENCY_KEY_CHARS = 128;

/** Un fallo de validación local: el campo y el texto que se pinta debajo. */
export interface ValidationIssue {
  field: string;
  message: string;
}

const SEGMENTER =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

/**
 * Cuenta caracteres visibles, no unidades UTF-16: un emoji compuesto o una
 * marca combinante son un carácter para quien escribe (NFR5.5).
 */
export function countGraphemes(text: string): number {
  if (SEGMENTER === null) {
    // Sin `Intl.Segmenter` (un motor muy antiguo) se cae al conteo por puntos
    // de código, que nunca cuenta de menos para el tope superior.
    return Array.from(text).length;
  }

  let count = 0;
  for (const segment of SEGMENTER.segment(text)) {
    if (segment.segment.length > 0) {
      count += 1;
    }
  }
  return count;
}

/** La valoración cae en 0,5–5 y en un paso de 0,5 (BR3.7). */
export function isValidRating(value: number): boolean {
  return (
    Number.isFinite(value) &&
    value >= MIN_RATING &&
    value <= MAX_RATING &&
    Number.isInteger(value * 2)
  );
}

/**
 * La reseña: 1 a 2000 caracteres visibles, sin contar solo espacios. La
 * valoración se valida en la misma pasada porque el editor las envía juntas.
 */
export function validateOpinionDraft({
  rating,
  text,
}: {
  rating: number;
  text: string;
}): ValidationIssue | null {
  if (!isValidRating(rating)) {
    return {
      field: "rating",
      message: "Elige una valoración entre 0,5 y 5 estrellas.",
    };
  }

  if (text.trim() === "" || countGraphemes(text) > MAX_OPINION_CHARS) {
    return {
      field: "text",
      message: "La reseña debe tener entre 1 y 2000 caracteres.",
    };
  }

  return null;
}

/**
 * El comentario: 1 a 1000 caracteres visibles y, además, no más de 1000
 * unidades UTF-16, que es el segundo tope del servicio (`text.length`).
 */
export function validateCommentText(text: string): ValidationIssue | null {
  if (
    text.trim() === "" ||
    countGraphemes(text) > MAX_COMMENT_CHARS ||
    text.length > MAX_COMMENT_CHARS
  ) {
    return {
      field: "text",
      message: "El comentario debe tener entre 1 y 1000 caracteres.",
    };
  }

  return null;
}

/** La obra que se envía al publicar: tipo reconocido e identificador no vacío. */
export function validateWork(work: WorkRef): ValidationIssue | null {
  if (
    work.type !== "cancion" &&
    work.type !== "album" &&
    work.type !== "artista"
  ) {
    return { field: "work.type", message: "Elige una obra válida." };
  }
  if (work.externalId.trim() === "") {
    return { field: "work.externalId", message: "Elige una obra válida." };
  }
  if (work.title.trim() === "" || work.artist.trim() === "") {
    return { field: "work.title", message: "Elige una obra válida." };
  }
  return null;
}

/** Lo que acepta `PATCH /users/me`: al menos un campo y cada uno con su tope. */
export interface ProfilePatch {
  displayName?: string;
  bio?: string | null;
  avatarUrl?: string | null;
}

const HTTP_URL = /^https?:\/\//i;

export function validateProfilePatch(
  patch: ProfilePatch,
): ValidationIssue | null {
  const hasDisplayName = patch.displayName !== undefined;
  const hasBio = patch.bio !== undefined;
  const hasAvatar = patch.avatarUrl !== undefined;

  if (!hasDisplayName && !hasBio && !hasAvatar) {
    return {
      field: "cuerpo",
      message: "Escribe al menos un dato para actualizar tu perfil.",
    };
  }

  if (hasDisplayName) {
    const name = patch.displayName ?? "";
    if (
      name.trim() === "" ||
      countGraphemes(name) > MAX_DISPLAY_NAME_CHARS
    ) {
      return {
        field: "displayName",
        message: "Escribe un nombre visible de hasta 40 caracteres.",
      };
    }
  }

  if (hasBio && patch.bio !== null) {
    const bio = patch.bio ?? "";
    if (bio.trim() === "" || countGraphemes(bio) > MAX_BIO_CHARS) {
      return {
        field: "bio",
        message: "La biografía debe tener entre 1 y 300 caracteres.",
      };
    }
  }

  if (hasAvatar && patch.avatarUrl !== null) {
    const avatar = patch.avatarUrl ?? "";
    if (
      avatar.length > MAX_AVATAR_URL_CHARS ||
      !HTTP_URL.test(avatar) ||
      !isParseableUrl(avatar)
    ) {
      return {
        field: "avatarUrl",
        message: "La dirección de la imagen no es válida.",
      };
    }
  }

  return null;
}

function isParseableUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}
