import {
  countGraphemes,
  isValidRating,
  validateCommentText,
  validateOpinionDraft,
  validateProfilePatch,
  validateWork,
} from "../validators";
import type { WorkRef } from "../types";

const WORK: WorkRef = {
  type: "cancion",
  externalId: "4uLU6hMCjMI75M1A2tKUQC",
  title: "Never Gonna Give You Up",
  artist: "Rick Astley",
};

describe("countGraphemes", () => {
  it("cuenta letras visibles", () => {
    expect(countGraphemes("hola")).toBe(4);
  });

  it("cuenta un emoji compuesto como un carácter", () => {
    expect(countGraphemes("👨‍👩‍👧‍👦")).toBe(1);
  });

  it("cuenta una marca combinante como un carácter", () => {
    expect(countGraphemes("e\u0301")).toBe(1);
  });

  it("cuenta la cadena vacía como cero", () => {
    expect(countGraphemes("")).toBe(0);
  });
});

describe("isValidRating", () => {
  it.each([0.5, 1, 2.5, 4.5, 5])("acepta %s", (value) => {
    expect(isValidRating(value)).toBe(true);
  });

  it.each([0, 0.25, 5.5, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "rechaza %s",
    (value) => {
      expect(isValidRating(value)).toBe(false);
    },
  );
});

describe("validateOpinionDraft", () => {
  it("acepta una reseña válida con medio paso", () => {
    expect(validateOpinionDraft({ rating: 4.5, text: "Muy buena" })).toBeNull();
  });

  it("rechaza una valoración fuera del rango con el mensaje del campo", () => {
    expect(validateOpinionDraft({ rating: 0, text: "Muy buena" })).toEqual({
      field: "rating",
      message: "Elige una valoración entre 0,5 y 5 estrellas.",
    });
  });

  it("rechaza una valoración que no cae en un paso de 0,5", () => {
    expect(validateOpinionDraft({ rating: 1.3, text: "Muy buena" })).toMatchObject({
      field: "rating",
    });
  });

  it("rechaza una reseña vacía o de solo espacios", () => {
    expect(validateOpinionDraft({ rating: 3, text: "   " })).toEqual({
      field: "text",
      message: "La reseña debe tener entre 1 y 2000 caracteres.",
    });
  });

  it("acepta 2000 caracteres visibles y rechaza 2001", () => {
    expect(validateOpinionDraft({ rating: 3, text: "a".repeat(2000) })).toBeNull();
    expect(validateOpinionDraft({ rating: 3, text: "a".repeat(2001) })).toMatchObject({
      field: "text",
    });
  });
});

describe("validateCommentText", () => {
  it("acepta un comentario válido", () => {
    expect(validateCommentText("Me encanta")).toBeNull();
  });

  it("rechaza un comentario vacío", () => {
    expect(validateCommentText("")).toEqual({
      field: "text",
      message: "El comentario debe tener entre 1 y 1000 caracteres.",
    });
  });

  it("rechaza más de 1000 caracteres visibles", () => {
    expect(validateCommentText("a".repeat(1001))).toMatchObject({ field: "text" });
  });

  it("rechaza más de 1000 unidades UTF-16 aunque los grafemas no lleguen", () => {
    // 600 emojis son 600 grafemas pero 1200 unidades UTF-16.
    expect(validateCommentText("😀".repeat(600))).toMatchObject({
      field: "text",
    });
  });

  it("acepta 1000 caracteres visibles", () => {
    expect(validateCommentText("a".repeat(1000))).toBeNull();
  });
});

describe("validateWork", () => {
  it("acepta una obra completa", () => {
    expect(validateWork(WORK)).toBeNull();
  });

  it("rechaza un tipo que el contrato no reconoce", () => {
    expect(
      validateWork({ ...WORK, type: "podcast" as WorkRef["type"] }),
    ).toMatchObject({ field: "work.type" });
  });

  it("rechaza un identificador externo vacío", () => {
    expect(validateWork({ ...WORK, externalId: "  " })).toMatchObject({
      field: "work.externalId",
    });
  });

  it("rechaza una obra sin título", () => {
    expect(validateWork({ ...WORK, title: "" })).toMatchObject({
      field: "work.title",
    });
  });
});

describe("validateProfilePatch", () => {
  it("rechaza un cuerpo vacío", () => {
    expect(validateProfilePatch({})).toEqual({
      field: "cuerpo",
      message: "Escribe al menos un dato para actualizar tu perfil.",
    });
  });

  it("acepta un nombre visible válido", () => {
    expect(validateProfilePatch({ displayName: "Merce" })).toBeNull();
  });

  it("rechaza un nombre visible vacío o de más de 40 caracteres", () => {
    expect(validateProfilePatch({ displayName: "  " })).toMatchObject({
      field: "displayName",
    });
    expect(
      validateProfilePatch({ displayName: "a".repeat(41) }),
    ).toMatchObject({ field: "displayName" });
  });

  it("acepta borrar la biografía con null", () => {
    expect(validateProfilePatch({ bio: null })).toBeNull();
  });

  it("rechaza una biografía vacía o de más de 300 caracteres", () => {
    expect(validateProfilePatch({ bio: "  " })).toMatchObject({ field: "bio" });
    expect(validateProfilePatch({ bio: "a".repeat(301) })).toMatchObject({
      field: "bio",
    });
  });

  it("acepta borrar el avatar con null", () => {
    expect(validateProfilePatch({ avatarUrl: null })).toBeNull();
  });

  it.each([
    "ftp://melodify.local/avatar.png",
    "no es una url",
    `https://melodify.local/${"a".repeat(520)}.png`,
  ])("rechaza una dirección de avatar inválida: %s", (avatarUrl) => {
    expect(validateProfilePatch({ avatarUrl })).toMatchObject({
      field: "avatarUrl",
    });
  });

  it("acepta una dirección http/https", () => {
    expect(
      validateProfilePatch({ avatarUrl: "https://melodify.local/avatar.png" }),
    ).toBeNull();
  });
});
