import { describe, expect, it } from "vitest";

import { decodeActivityCursor, decodeCursor, encodeCursor } from "../src/lib/cursor";
import { ApiError } from "../src/lib/errors";

describe("cursor de paginación (C3)", () => {
  it("codifica y decodifica en ida y vuelta conservando instante e id", () => {
    const createdAt = new Date("2026-11-25T18:45:12.345Z");
    const id = "f47ac10b-58cc-4372-a567-0e02b2c3d479";

    const raw = encodeCursor({ createdAt, id });
    expect(raw).toMatch(/^[A-Za-z0-9_-]+$/);

    const decoded = decodeCursor(raw);
    expect(decoded.createdAt.toISOString()).toBe(createdAt.toISOString());
    expect(decoded.id).toBe(id);
  });

  it("rechaza cursores malformados, truncados o manipulados con 422 y field cursor", () => {
    const valid = encodeCursor({
      createdAt: new Date("2026-11-25T18:45:12.345Z"),
      id: "opinion-1",
    });

    const invalidCases = [
      "",
      "no-es-base64-valido!",
      valid.slice(0, -3),
      Buffer.from("no es json", "utf8").toString("base64url"),
      Buffer.from(JSON.stringify({ c: "fecha-mala", i: "opinion-1" }), "utf8").toString(
        "base64url",
      ),
      Buffer.from(JSON.stringify({ c: "2026-11-25T18:45:12.345Z" }), "utf8").toString(
        "base64url",
      ),
      Buffer.from(JSON.stringify({ c: "2026-11-25T18:45:12.345Z", i: "" }), "utf8").toString(
        "base64url",
      ),
      Buffer.from(
        JSON.stringify({ c: "2026-11-25T18:45:12.345Z", i: "op-1", extra: true }),
        "utf8",
      ).toString("base64url"),
    ];

    for (const badCursor of invalidCases) {
      let caught: unknown;
      try {
        decodeCursor(badCursor);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(ApiError);
      const apiError = caught as ApiError;
      expect(apiError.statusCode).toBe(422);
      expect(apiError.code).toBe("validation_failed");
      expect(apiError.field).toBe("cursor");
    }
  });
});

describe("cursor de actividad (decodeActivityCursor)", () => {
  it("acepta los cinco prefijos válidos (oc:, oe:, lk:, cm:, fl:) con payload no vacío", () => {
    const createdAt = new Date("2026-11-26T10:00:00.123Z");

    for (const id of [
      "oc:op-1",
      "oe:op-1",
      "lk:op-1:user-1",
      "cm:comment-1",
      "fl:user-1:user-2",
    ]) {
      const raw = encodeCursor({ createdAt, id });
      const decoded = decodeActivityCursor(raw);
      expect(decoded.createdAt.toISOString()).toBe(createdAt.toISOString());
      expect(decoded.id).toBe(id);
    }
  });

  it("rechaza prefijos desconocidos, payload vacío o cursores corruptos con 422 y field cursor", () => {
    const createdAt = new Date("2026-11-26T10:00:00.123Z");
    const invalidCases = [
      encodeCursor({ createdAt, id: "xx:op-1" }),
      encodeCursor({ createdAt, id: "opinion-1" }),
      encodeCursor({ createdAt, id: "oc:" }),
      encodeCursor({ createdAt, id: "oe:" }),
      encodeCursor({ createdAt, id: "lk:" }),
      encodeCursor({ createdAt, id: "cm:" }),
      encodeCursor({ createdAt, id: "fl:" }),
      "cursor-corrupto!",
    ];

    for (const badCursor of invalidCases) {
      let caught: unknown;
      try {
        decodeActivityCursor(badCursor);
      } catch (error) {
        caught = error;
      }

      expect(caught).toBeInstanceOf(ApiError);
      const apiError = caught as ApiError;
      expect(apiError.statusCode).toBe(422);
      expect(apiError.code).toBe("validation_failed");
      expect(apiError.field).toBe("cursor");
    }
  });
});
