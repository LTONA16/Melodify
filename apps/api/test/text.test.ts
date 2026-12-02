import { describe, expect, it } from "vitest";

import { ApiError } from "../src/lib/errors";
import {
  assertValidBio,
  assertValidCommentText,
  assertValidOpinionText,
  countVisibleChars,
} from "../src/lib/text";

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

describe("assertValidBio", () => {
  it("acepta biografías de 1 a 300 grafemas incluso si superan 300 unidades UTF-16", () => {
    expect(() => assertValidBio("Melómano 🎧")).not.toThrow();

    const maxWithEmoji = `${"a".repeat(299)}👨‍👩‍👧‍👦`;
    expect(countVisibleChars(maxWithEmoji)).toBe(300);
    expect(maxWithEmoji.length).toBeGreaterThan(300);
    expect(() => assertValidBio(maxWithEmoji)).not.toThrow();
  });

  it("rechaza biografías vacías, solo espacios o mayores a 300 grafemas con field bio", () => {
    for (const invalid of ["", "   ", "\n\t ", "a".repeat(301), `${"a".repeat(300)}👨‍👩‍👧‍👦`]) {
      let caught: unknown;
      try {
        assertValidBio(invalid);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(ApiError);
      const apiError = caught as ApiError;
      expect(apiError.statusCode).toBe(422);
      expect(apiError.code).toBe("validation_failed");
      expect(apiError.field).toBe("bio");
    }
  });
});

describe("assertValidCommentText", () => {
  it("acepta comentarios válidos de 1 a 1000 grafemas dentro del límite UTF-16", () => {
    expect(() => assertValidCommentText("Gran reseña 🎵")).not.toThrow();
    expect(() => assertValidCommentText("a".repeat(1000))).not.toThrow();
    expect(() => assertValidCommentText(`${"a".repeat(998)}🎵`)).not.toThrow();
  });

  it("rechaza comentarios vacíos, solo espacios, >1000 grafemas o >1000 UTF-16 con field text", () => {
    const overUtf16 = `${"a".repeat(999)}👨‍👩‍👧‍👦`;
    expect(countVisibleChars(overUtf16)).toBe(1000);
    expect(overUtf16.length).toBeGreaterThan(1000);

    for (const invalid of ["", "   ", "\t\n ", "a".repeat(1001), overUtf16]) {
      let caught: unknown;
      try {
        assertValidCommentText(invalid);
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
