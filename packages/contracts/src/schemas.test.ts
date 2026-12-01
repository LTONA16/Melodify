/**
 * Los esquemas del contrato son la única puerta de entrada del API y la fuente
 * de la documentación (BR2.2). Cada prueba afirma una regla de negocio con un
 * resultado observable: acepta lo que debe y rechaza lo que no.
 */
import {
  activityViewSchema,
  apiErrorBodySchema,
  authorViewSchema,
  canonicalHandleSchema,
  commentInputSchema,
  commentViewSchema,
  cursorPageSchema,
  handleSchema,
  healthResponseSchema,
  isoTimestampSchema,
  likeListSchema,
  likeViewSchema,
  opinionInputSchema,
  opinionViewSchema,
  paginationQuerySchema,
  passwordSchema,
  registerBodySchema,
  sessionViewSchema,
  toggleLikeResultSchema,
  toggleResultSchema,
  userViewSchema,
  workViewSchema,
} from "./schemas";

const NOW = "2026-01-01T00:00:00.000Z";

const author = {
  authorId: "u-1",
  displayName: "Lucía Ferrer",
  handle: "lucia",
  followedByMe: false,
};

const work = {
  type: "cancion" as const,
  externalId: "Spotify:TRACK:000123",
  title: "Blinding Lights",
  artist: "The Weeknd",
};

const registerBody = {
  handle: "Demo_User",
  displayName: "Demo",
  password: "contrasena-larga",
  consentAccepted: true as const,
};

describe("cuentas (BR1.1–BR1.3)", () => {
  it("acepta el handle de 3 a 30 y rechaza 2 o 31", () => {
    expect(handleSchema.safeParse("abc").success).toBe(true);
    expect(handleSchema.safeParse("a".repeat(30)).success).toBe(true);
    expect(handleSchema.safeParse("ab").success).toBe(false);
    expect(handleSchema.safeParse("a".repeat(31)).success).toBe(false);
  });

  it("acepta mayúsculas en la entrada pero solo minúsculas en la respuesta", () => {
    expect(handleSchema.safeParse("Demo_User").success).toBe(true);
    expect(canonicalHandleSchema.safeParse("demo_user").success).toBe(true);
    expect(canonicalHandleSchema.safeParse("Demo_User").success).toBe(false);
  });

  it("acepta un registro completo con el handle en mayúsculas", () => {
    expect(registerBodySchema.safeParse(registerBody).success).toBe(true);
  });

  it("exige consentimiento afirmativo: sin él o con false no hay registro", () => {
    const withoutConsent = {
      handle: registerBody.handle,
      displayName: registerBody.displayName,
      password: registerBody.password,
    };
    expect(registerBodySchema.safeParse(withoutConsent).success).toBe(false);
    expect(registerBodySchema.safeParse({ ...registerBody, consentAccepted: false }).success).toBe(
      false,
    );
  });

  it("rechaza la contraseña corta y la que es solo espacios", () => {
    expect(passwordSchema.safeParse("corta").success).toBe(false);
    expect(passwordSchema.safeParse("        ").success).toBe(false);
    expect(passwordSchema.safeParse("contrasena-larga").success).toBe(true);
  });

  it("rechaza un nombre visible en blanco", () => {
    expect(registerBodySchema.safeParse({ ...registerBody, displayName: "   " }).success).toBe(
      false,
    );
  });

  it("la sesión trae sus credenciales y una vida de token positiva (BR1.4)", () => {
    const user = {
      id: "u-1",
      handle: "demo_user",
      displayName: "Demo",
      createdAt: NOW,
    };
    const session = {
      user,
      accessToken: "aaa.bbb.ccc",
      refreshToken: "x".repeat(43),
      expiresIn: 900,
    };

    expect(sessionViewSchema.safeParse(session).success).toBe(true);
    expect(sessionViewSchema.safeParse({ ...session, expiresIn: 0 }).success).toBe(false);
  });
});

describe("errores (BR2.1)", () => {
  it("acepta el sobre con `field`, sin él y con `details` de compatibilidad", () => {
    expect(
      apiErrorBodySchema.safeParse({ error: { code: "validation_failed", message: "Revisa." } })
        .success,
    ).toBe(true);
    expect(
      apiErrorBodySchema.safeParse({
        error: { code: "validation_failed", message: "Revisa el handle.", field: "handle" },
      }).success,
    ).toBe(true);
    expect(
      apiErrorBodySchema.safeParse({
        error: {
          code: "validation_failed",
          message: "Revisa.",
          details: [{ path: "handle", message: "es obligatorio" }],
        },
      }).success,
    ).toBe(true);
  });

  it("rechaza un error sin mensaje", () => {
    expect(apiErrorBodySchema.safeParse({ error: { code: "not_found" } }).success).toBe(false);
  });
});

describe("paginación (BR3.1–BR3.2)", () => {
  it("aplica el límite por defecto, convierte texto y acota 1–50", () => {
    expect(paginationQuerySchema.parse({})).toEqual({ limit: 20 });
    expect(paginationQuerySchema.parse({ limit: "12" }).limit).toBe(12);
    expect(paginationQuerySchema.safeParse({ limit: "0" }).success).toBe(false);
    expect(paginationQuerySchema.safeParse({ limit: "51" }).success).toBe(false);
  });

  it("acepta un cursor opaco y rechaza un campo desconocido en la consulta", () => {
    expect(paginationQuerySchema.parse({ cursor: "b3BhY28=" }).cursor).toBe("b3BhY28=");
    expect(paginationQuerySchema.safeParse({ limit: "10", sobra: "x" }).success).toBe(false);
  });

  it("una página con `nextCursor: null` es válida y valida sus elementos", () => {
    const pageSchema = cursorPageSchema(workViewSchema);
    expect(pageSchema.safeParse({ items: [work], nextCursor: null }).success).toBe(true);
    expect(pageSchema.safeParse({ items: [], nextCursor: "abc" }).success).toBe(true);
    expect(
      pageSchema.safeParse({ items: [{ ...work, type: "podcast" }], nextCursor: null }).success,
    ).toBe(false);
  });
});

describe("obra y opinión (BR4.1–BR4.2)", () => {
  it("rechaza un tipo de obra inválido y conserva el ID externo tal cual", () => {
    expect(workViewSchema.safeParse(work).success).toBe(true);
    expect(workViewSchema.safeParse({ ...work, type: "podcast" }).success).toBe(false);
    const parsed = workViewSchema.parse(work);
    expect(parsed.externalId).toBe("Spotify:TRACK:000123");
  });

  it("acepta la valoración 0.5 y 5 y rechaza fuera de rango o fuera de paso", () => {
    expect(opinionInputSchema.safeParse({ work, rating: 0.5, text: "Bien" }).success).toBe(true);
    expect(opinionInputSchema.safeParse({ work, rating: 5, text: "Bien" }).success).toBe(true);
    expect(opinionInputSchema.safeParse({ work, rating: 0.49, text: "Bien" }).success).toBe(false);
    expect(opinionInputSchema.safeParse({ work, rating: 5.1, text: "Bien" }).success).toBe(false);
    expect(opinionInputSchema.safeParse({ work, rating: 0.75, text: "Bien" }).success).toBe(false);
  });

  it("rechaza el texto vacío, solo espacios o de más de 2000 caracteres", () => {
    expect(opinionInputSchema.safeParse({ work, rating: 4, text: "" }).success).toBe(false);
    expect(opinionInputSchema.safeParse({ work, rating: 4, text: "   " }).success).toBe(false);
    expect(
      opinionInputSchema.safeParse({ work, rating: 4, text: "a".repeat(2001) }).success,
    ).toBe(false);
    expect(opinionInputSchema.safeParse({ work, rating: 4, text: "a".repeat(2000) }).success).toBe(
      true,
    );
  });

  it("es estricto: rechaza campos desconocidos en la opinión y dentro de la obra", () => {
    expect(
      opinionInputSchema.safeParse({ work, rating: 4, text: "Bien", sobra: true }).success,
    ).toBe(false);
    expect(
      opinionInputSchema.safeParse({ work: { ...work, sobra: true }, rating: 4, text: "Bien" })
        .success,
    ).toBe(false);
  });
});

describe("comentarios (BR5.1)", () => {
  it("acepta el comentario de 1 a 1000 y rechaza 0 o 1001", () => {
    expect(commentInputSchema.safeParse({ text: "Buen tema" }).success).toBe(true);
    expect(commentInputSchema.safeParse({ text: "a".repeat(1000) }).success).toBe(true);
    expect(commentInputSchema.safeParse({ text: "" }).success).toBe(false);
    expect(commentInputSchema.safeParse({ text: "a".repeat(1001) }).success).toBe(false);
  });

  it("la clave de idempotencia es opcional y el texto en blanco se rechaza", () => {
    expect(commentInputSchema.safeParse({ text: "   " }).success).toBe(false);
    expect(
      commentInputSchema.safeParse({ text: "Buen tema", idempotencyKey: "envio-1" }).success,
    ).toBe(true);
  });
});

describe("fechas (BR6.1)", () => {
  it("acepta ISO 8601 con zona y rechaza sin zona o con basura", () => {
    expect(isoTimestampSchema.safeParse("2026-11-25T10:00:00.000Z").success).toBe(true);
    expect(isoTimestampSchema.safeParse("2026-11-25T10:00:00+02:00").success).toBe(true);
    expect(isoTimestampSchema.safeParse("2026-11-25T10:00:00").success).toBe(false);
    expect(isoTimestampSchema.safeParse("ayer").success).toBe(false);
  });
});

describe("vistas sociales (BR4.3)", () => {
  it("`followedByMe` es booleano", () => {
    expect(authorViewSchema.safeParse(author).success).toBe(true);
    expect(authorViewSchema.safeParse({ ...author, followedByMe: "sí" }).success).toBe(false);
  });

  it("la opinión deriva `likedByMe`/`isOwn` y no admite contadores negativos", () => {
    const opinion = {
      opinionId: "op-1",
      work,
      author,
      text: "Una opinión con sentido.",
      rating: 4.5,
      createdAt: NOW,
      updatedAt: NOW,
      likeCount: 0,
      commentCount: 2,
      likedByMe: true,
      isOwn: false,
    };

    expect(opinionViewSchema.safeParse(opinion).success).toBe(true);
    expect(opinionViewSchema.safeParse({ ...opinion, likeCount: -1 }).success).toBe(false);
    expect(opinionViewSchema.safeParse({ ...opinion, likedByMe: "sí" }).success).toBe(false);
  });

  it("comentario y me gusta se validan con su autor y fecha", () => {
    expect(
      commentViewSchema.safeParse({
        commentId: "c-1",
        opinionId: "op-1",
        author,
        text: "Buen tema",
        createdAt: NOW,
      }).success,
    ).toBe(true);
    expect(
      likeViewSchema.safeParse({ opinionId: "op-1", author, createdAt: NOW }).success,
    ).toBe(true);
    expect(
      likeListSchema.safeParse({ opinionId: "op-1", likeCount: 1, likes: [] }).success,
    ).toBe(true);
    expect(
      likeListSchema.safeParse({ opinionId: "op-1", likeCount: -1, likes: [] }).success,
    ).toBe(false);
  });

  it("los resultados de alternar traen el estado final", () => {
    expect(
      toggleLikeResultSchema.safeParse({ opinionId: "op-1", likeCount: 1, likedByMe: true })
        .success,
    ).toBe(true);
    expect(toggleResultSchema.safeParse({ opinionId: "op-1", likedByMe: true }).success).toBe(true);
    expect(
      toggleResultSchema.safeParse({
        authorId: "u-1",
        followedByMe: true,
        followerCount: 3,
        viewerFollowingCount: 5,
      }).success,
    ).toBe(true);
  });

  it("la actividad usa un tipo permitido y un subject opcional", () => {
    expect(
      activityViewSchema.safeParse({
        kind: "liked",
        createdAt: NOW,
        subject: { opinionId: "op-1" },
      }).success,
    ).toBe(true);
    expect(activityViewSchema.safeParse({ kind: "unliked", createdAt: NOW }).success).toBe(false);
    expect(activityViewSchema.safeParse({ kind: "followed", createdAt: NOW }).success).toBe(true);
  });
});

describe("cuenta y salud (BR7.1)", () => {
  it("la cuenta usa `id` canónico, admite el alias y un handle normalizado", () => {
    const user = {
      id: "u-1",
      userId: "u-1",
      handle: "demo_user",
      displayName: "Demo",
      bio: null,
      avatarUrl: null,
      createdAt: NOW,
    };

    expect(userViewSchema.safeParse(user).success).toBe(true);
    expect(userViewSchema.safeParse({ ...user, userId: undefined }).success).toBe(true);
    expect(userViewSchema.safeParse({ ...user, handle: "Demo_User" }).success).toBe(false);
  });

  it("acepta salud sana y degradada y rechaza un estado inexistente", () => {
    expect(
      healthResponseSchema.safeParse({ status: "ok", version: "0.1.0", database: "up" }).success,
    ).toBe(true);
    expect(
      healthResponseSchema.safeParse({ status: "degraded", version: "0.1.0", database: "down" })
        .success,
    ).toBe(true);
    expect(
      healthResponseSchema.safeParse({ status: "vivo", version: "0.1.0", database: "up" }).success,
    ).toBe(false);
  });
});
