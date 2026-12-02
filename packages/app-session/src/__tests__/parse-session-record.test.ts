import {
  createSessionRecord,
  parseSessionRecord,
  parseStoredSession,
  serializeSessionRecord,
  serializeTokenRecord,
} from "../session-record";

describe("parseSessionRecord", () => {
  it("devuelve null cuando no hay ningún valor guardado", () => {
    expect(parseSessionRecord(null)).toBeNull();
  });

  it("devuelve null cuando el valor guardado es una cadena vacía", () => {
    expect(parseSessionRecord("")).toBeNull();
  });

  it("devuelve null cuando el texto no es JSON legible", () => {
    expect(parseSessionRecord("demo")).toBeNull();
    expect(parseSessionRecord('{"authorId":"demo",')).toBeNull();
  });

  it.each(["[]", "null", "42", '"demo"', "true"])(
    "devuelve null cuando el JSON no es un objeto: %s",
    (raw) => {
      expect(parseSessionRecord(raw)).toBeNull();
    },
  );

  it("devuelve null cuando falta authorId", () => {
    expect(
      parseSessionRecord('{"startedAt":"2026-11-11T08:00:00.000Z"}'),
    ).toBeNull();
  });

  it("devuelve null cuando authorId no es la cuenta demo", () => {
    expect(
      parseSessionRecord(
        '{"authorId":"ana","startedAt":"2026-11-11T08:00:00.000Z"}',
      ),
    ).toBeNull();
  });

  it.each([
    "ayer",
    "2026-11-11",
    "2026-11-11T08:00:00",
    "2026-13-45T99:00:00.000Z",
    "11/11/2026 08:00",
  ])(
    "devuelve null cuando startedAt no es un instante ISO 8601 con zona: %s",
    (startedAt) => {
      expect(
        parseSessionRecord(JSON.stringify({ authorId: "demo", startedAt })),
      ).toBeNull();
    },
  );

  it("devuelve un registro nuevo cuando el valor guardado es válido", () => {
    const record = parseSessionRecord(
      '{"authorId":"demo","startedAt":"2026-11-11T08:00:00.000Z"}',
    );

    expect(record).toEqual({
      authorId: "demo",
      startedAt: "2026-11-11T08:00:00.000Z",
    });
  });

  it("descarta los campos extra del valor guardado", () => {
    const record = parseSessionRecord(
      '{"authorId":"demo","startedAt":"2026-11-11T08:00:00.000Z","password":"demo","extra":1}',
    );

    expect(record).toEqual({
      authorId: "demo",
      startedAt: "2026-11-11T08:00:00.000Z",
    });
    expect(record).not.toHaveProperty("password");
    expect(record).not.toHaveProperty("extra");
  });
});

describe("serialización del registro", () => {
  it("construye el registro con el autor demo y la fecha recibida", () => {
    expect(createSessionRecord("2026-11-11T08:00:00.000Z")).toEqual({
      authorId: "demo",
      startedAt: "2026-11-11T08:00:00.000Z",
    });
  });

  it("serializa el registro en el JSON que la guarda acepta", () => {
    const record = createSessionRecord("2026-11-11T08:00:00.000Z");

    expect(parseSessionRecord(serializeSessionRecord(record))).toEqual(record);
  });
});

describe("parseStoredSession", () => {
  const TOKEN_RECORD = {
    userId: "u1",
    handle: "merce",
    displayName: "Merce",
    accessToken: "access-1",
    refreshToken: "refresh-1",
    startedAt: "2026-12-01T09:00:00.000Z",
  };

  it("reconoce el registro de demostración de una instalación anterior", () => {
    const raw = JSON.stringify({
      authorId: "demo",
      startedAt: "2026-11-11T08:00:00.000Z",
    });

    expect(parseStoredSession(raw)).toEqual({
      kind: "legacy",
      record: { authorId: "demo", startedAt: "2026-11-11T08:00:00.000Z" },
    });
  });

  it("reconoce el registro con tokens", () => {
    expect(parseStoredSession(serializeTokenRecord(TOKEN_RECORD))).toEqual({
      kind: "tokens",
      record: TOKEN_RECORD,
    });
  });

  it("devuelve null sin valor", () => {
    expect(parseStoredSession(null)).toBeNull();
    expect(parseStoredSession("")).toBeNull();
  });

  it.each([
    ["[]", "un JSON que no es objeto"],
    ["null", "el literal null"],
    ['{"userId":"u1"}', "un registro incompleto"],
    [JSON.stringify({ ...TOKEN_RECORD, userId: "" }), "un userId vacío"],
    [JSON.stringify({ ...TOKEN_RECORD, handle: "" }), "un handle vacío"],
    [
      JSON.stringify({ ...TOKEN_RECORD, displayName: "" }),
      "un nombre vacío",
    ],
    [
      JSON.stringify({ ...TOKEN_RECORD, accessToken: "" }),
      "un access token vacío",
    ],
    [
      JSON.stringify({ ...TOKEN_RECORD, refreshToken: "" }),
      "un refresh token vacío",
    ],
    [
      JSON.stringify({ ...TOKEN_RECORD, startedAt: "2026-12-01" }),
      "una fecha sin zona",
    ],
    [
      JSON.stringify({ ...TOKEN_RECORD, handle: "a".repeat(31) }),
      "un handle demasiado largo",
    ],
  ])("devuelve null con %s (%s)", (raw) => {
    expect(parseStoredSession(raw)).toBeNull();
  });

  it("descarta los campos extra del registro con tokens", () => {
    const raw = JSON.stringify({ ...TOKEN_RECORD, password: "demo" });

    const parsed = parseStoredSession(raw);

    expect(parsed).toEqual({ kind: "tokens", record: TOKEN_RECORD });
    expect(parsed?.record).not.toHaveProperty("password");
  });

  it("serializa el registro con tokens sin perder ningún campo", () => {
    expect(parseStoredSession(serializeTokenRecord(TOKEN_RECORD))).toEqual({
      kind: "tokens",
      record: TOKEN_RECORD,
    });
  });
});
