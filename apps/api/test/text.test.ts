import { describe, expect, it } from "vitest";

import { ApiError } from "../src/lib/errors";
import { assertValidOpinionText, countVisibleChars } from "../src/lib/text";

describe("countVisibleChars y validación de reseña", () => {
  it("cuenta emojis compuestos, marcas combinantes y saltos como 1 carácter visible", () => {
    expect(countVisibleChars("Hola")).toBe(4);
    expect(countVisibleChars("👨‍👩‍👧‍👦")).toBe(1);
    expect(countVisibleChars("e\u0301")).toBe(1);
    expect(countVisibleChars("a\nb")).toBe(3);
    expect(countVisibleChars("👍🏽🎵e\u0301")).toBe(3);
  });

  it("acepta el límite exacto de 2000 caracteres visibles", () => {
    const exactMax = "a".repeat(2000);
    expect(() => assertValidOpinionText(exactMax)).not.toThrow();

    const withEmoji = `${"a".repeat(1999)}👨‍👩‍👧‍👦`;
    expect(countVisibleChars(withEmoji)).toBe(2000);
    expect(() => assertValidOpinionText(withEmoji)).not.toThrow();
  });

  it("rechaza reseñas vacías, de solo espacios/saltos o de 2001 caracteres con field text", () => {
    for (const invalid of ["", "   ", "\n\t\n", "a".repeat(2001)]) {
      let caught: unknown;
      try {
        assertValidOpinionText(invalid);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(ApiError);
      const apiError = caught as ApiError;
      expect(apiError.statusCode).toBe(422);
      expect(apiError.code).toBe("validation_failed");
      expect(apiError.field).toBe("text");
    }
  });
});
