import { ApiError } from "./errors";

/**
 * Conteo y validación de caracteres visibles en reseñas (NFR5.5, BR3.2).
 *
 * Usa `Intl.Segmenter` con granularidad `"grapheme"` para que emojis
 * compuestos, marcas combinantes y saltos de línea cuenten como un único
 * carácter visible para quien escribe.
 */
export const MIN_OPINION_TEXT_CHARS = 1;
export const MAX_OPINION_TEXT_CHARS = 2000;

const GRAPHEME_SEGMENTER = new Intl.Segmenter(undefined, { granularity: "grapheme" });

export function countVisibleChars(text: string): number {
  let count = 0;
  for (const segment of GRAPHEME_SEGMENTER.segment(text)) {
    if (segment.segment.length > 0) {
      count += 1;
    }
  }
  return count;
}

export function assertValidOpinionText(text: string): void {
  if (text.trim().length === 0) {
    throw new ApiError(
      422,
      "validation_failed",
      "La reseña no puede estar vacía ni contener solo espacios.",
      undefined,
      "text",
    );
  }

  const visibleCount = countVisibleChars(text);
  if (visibleCount < MIN_OPINION_TEXT_CHARS || visibleCount > MAX_OPINION_TEXT_CHARS) {
    throw new ApiError(
      422,
      "validation_failed",
      `La reseña debe tener entre ${MIN_OPINION_TEXT_CHARS} y ${MAX_OPINION_TEXT_CHARS} caracteres visibles.`,
      undefined,
      "text",
    );
  }
}
