import type {
  ActivityView,
  AuthorDetailView,
  AuthorView,
  CommentView,
  OpinionView,
  UserView,
} from "@melodify/contracts";

import {
  groupActivityByDay,
  toAppActivityEvent,
  toAppActivityEvents,
  toAppAuthor,
  toAppAuthorDetail,
  toAppComment,
  toAppOpinion,
  toAppProfile,
  toApiWorkType,
} from "../view-mapper";

const AUTHOR: AuthorView = {
  authorId: "a1",
  displayName: "Merce",
  handle: "merce",
  followedByMe: false,
};

const OPINION: OpinionView = {
  opinionId: "op-1",
  work: {
    type: "cancion",
    externalId: "007AbC",
    title: "Canción",
    artist: "Artista",
  },
  author: AUTHOR,
  text: "Me gusta",
  rating: 4.5,
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  likeCount: 2,
  commentCount: 1,
  likedByMe: true,
  isOwn: false,
};

describe("toAppOpinion", () => {
  it("proyecta la opinión conservando el identificador, la obra opaca y el 0,5", () => {
    expect(toAppOpinion(OPINION)).toEqual({
      opinionId: "op-1",
      workId: "007AbC",
      workTitle: "Canción",
      workArtist: "Artista",
      workType: "cancion",
      author: {
        authorId: "a1",
        displayName: "Merce",
        handle: "merce",
        followedByMe: false,
      },
      text: "Me gusta",
      rating: 4.5,
      createdAt: "2026-12-01T10:00:00.000Z",
      updatedAt: "2026-12-01T10:00:00.000Z",
      likeCount: 2,
      commentCount: 1,
      likedByMe: true,
      isOwn: false,
    });
  });

  it("no normaliza el externalId: mayúsculas y ceros se conservan", () => {
    expect(toAppOpinion(OPINION).workId).toBe("007AbC");
  });

  it("usa los alias planos si una respuesta no trae work", () => {
    const legacy = {
      ...OPINION,
      work: undefined,
      workId: "legacy-id",
      workTitle: "Legacy",
      workArtist: "Autor",
    } as unknown as OpinionView;

    expect(toAppOpinion(legacy)).toMatchObject({
      workId: "legacy-id",
      workTitle: "Legacy",
      workArtist: "Autor",
      workType: "cancion",
    });
  });
});

describe("toAppAuthor / toAppAuthorDetail", () => {
  it("copia el autor sin recalcular followedByMe", () => {
    expect(toAppAuthor({ ...AUTHOR, followedByMe: true })).toEqual({
      authorId: "a1",
      displayName: "Merce",
      handle: "merce",
      followedByMe: true,
    });
  });

  it("añade los contadores del perfil consultado", () => {
    const detail: AuthorDetailView = {
      ...AUTHOR,
      opinionCount: 3,
      followingCount: 7,
    };

    expect(toAppAuthorDetail(detail)).toMatchObject({
      opinionCount: 3,
      followingCount: 7,
    });
  });
});

describe("toAppComment", () => {
  it("proyecta el comentario con su autor", () => {
    const comment: CommentView = {
      commentId: "c1",
      opinionId: "op-1",
      author: AUTHOR,
      text: "Buenísima",
      createdAt: "2026-12-01T11:00:00.000Z",
    };

    expect(toAppComment(comment)).toEqual({
      commentId: "c1",
      opinionId: "op-1",
      author: {
        authorId: "a1",
        displayName: "Merce",
        handle: "merce",
        followedByMe: false,
      },
      text: "Buenísima",
      createdAt: "2026-12-01T11:00:00.000Z",
    });
  });
});

describe("toAppProfile", () => {
  it("conserva id, handle, bio y avatar y descarta el alias userId", () => {
    const user: UserView = {
      id: "u1",
      userId: "alias-viejo",
      handle: "merce",
      displayName: "Merce",
      bio: null,
      avatarUrl: null,
      createdAt: "2026-11-01T09:00:00.000Z",
    };

    const profile = toAppProfile(user);

    expect(profile).toEqual({
      id: "u1",
      handle: "merce",
      displayName: "Merce",
      bio: null,
      avatarUrl: null,
      createdAt: "2026-11-01T09:00:00.000Z",
    });
    expect(profile).not.toHaveProperty("userId");
  });

  it("cae al alias userId si falta id", () => {
    const user = {
      userId: "u2",
      handle: "ana",
      displayName: "Ana",
      createdAt: "2026-11-01T09:00:00.000Z",
    } as unknown as UserView;

    expect(toAppProfile(user).id).toBe("u2");
  });
});

describe("toApiWorkType", () => {
  it("traduce los tipos del catálogo a los del contrato", () => {
    expect(toApiWorkType("track")).toBe("cancion");
    expect(toApiWorkType("artist")).toBe("artista");
    expect(toApiWorkType("album")).toBe("album");
    expect(toApiWorkType("cancion")).toBe("cancion");
  });
});

describe("toAppActivityEvent", () => {
  const base = "2026-12-01T10:00:00.000Z";

  it.each([
    [
      "opinion_created",
      "opinionCreated",
      { opinionId: "op-1", work: { title: "Canción" } },
    ],
    [
      "opinion_edited",
      "opinionEdited",
      { opinionId: "op-1", work: { title: "Canción" } },
    ],
    [
      "liked",
      "opinionLiked",
      { opinionId: "op-2", work: { title: "Otra" } },
    ],
    [
      "commented",
      "opinionCommented",
      {
        commentId: "c1",
        opinionId: "op-3",
        work: { title: "Tercera" },
        text: "Qué buena",
      },
    ],
  ] as const)("traduce %s a %s", (kind, expected, subject) => {
    const view: ActivityView = { kind, createdAt: base, subject };

    expect(toAppActivityEvent(view)).toMatchObject({
      kind: expected,
      createdAt: base,
      workTitle: subject.work.title,
    });
  });

  it("traduce followed con handle y nombre", () => {
    const view: ActivityView = {
      kind: "followed",
      createdAt: base,
      subject: { authorId: "a9", handle: "ana", displayName: "Ana" },
    };

    expect(toAppActivityEvent(view)).toEqual({
      eventId: `followed:${base}:a9`,
      kind: "followed",
      createdAt: base,
      subjectHandle: "ana",
      subjectName: "Ana",
    });
  });

  it("copia el extracto del comentario", () => {
    const view: ActivityView = {
      kind: "commented",
      createdAt: base,
      subject: {
        commentId: "c1",
        opinionId: "op-3",
        work: { title: "Tercera" },
        text: "Qué buena",
      },
    };

    expect(toAppActivityEvent(view)).toMatchObject({ excerpt: "Qué buena" });
  });

  it("deriva un eventId estable entre páginas", () => {
    const view: ActivityView = {
      kind: "liked",
      createdAt: base,
      subject: { opinionId: "op-2", work: { title: "Otra" } },
    };

    expect(toAppActivityEvent(view)?.eventId).toBe(`opinionLiked:${base}:op-2`);
  });

  it("descarta un kind desconocido", () => {
    expect(
      toAppActivityEvent({
        kind: "desconocido" as ActivityView["kind"],
        createdAt: base,
        subject: { opinionId: "op-1" },
      }),
    ).toBeNull();
  });

  it("descarta un evento sin subject", () => {
    expect(
      toAppActivityEvent({ kind: "liked", createdAt: base, subject: null }),
    ).toBeNull();
  });

  it("descarta una opinión sin título de obra", () => {
    expect(
      toAppActivityEvent({
        kind: "liked",
        createdAt: base,
        subject: { opinionId: "op-1" },
      }),
    ).toBeNull();
  });

  it("descarta un followed sin handle", () => {
    expect(
      toAppActivityEvent({
        kind: "followed",
        createdAt: base,
        subject: { authorId: "a9" },
      }),
    ).toBeNull();
  });

  it("descarta un evento sin instante", () => {
    expect(
      toAppActivityEvent({
        kind: "liked",
        createdAt: "",
        subject: { opinionId: "op-1", work: { title: "Otra" } },
      }),
    ).toBeNull();
  });

  it("filtra los eventos inválidos de una página", () => {
    const events = toAppActivityEvents([
      {
        kind: "liked",
        createdAt: base,
        subject: { opinionId: "op-1", work: { title: "Otra" } },
      },
      { kind: "liked", createdAt: base, subject: null },
    ]);

    expect(events).toHaveLength(1);
  });
});

describe("groupActivityByDay", () => {
  const NOW = Date.parse("2026-12-02T12:00:00.000Z");

  function event(id: string, createdAt: string) {
    return {
      eventId: id,
      kind: "opinionLiked" as const,
      opinionId: "op-1",
      workTitle: "Obra",
      createdAt,
    };
  }

  it("agrupa hoy, ayer y fecha conservando el orden recibido", () => {
    const groups = groupActivityByDay(
      [
        event("hoy-2", "2026-12-02T11:00:00.000Z"),
        event("hoy-1", "2026-12-02T09:00:00.000Z"),
        event("ayer", "2026-12-01T10:00:00.000Z"),
        event("viejo", "2026-11-20T10:00:00.000Z"),
      ],
      NOW,
    );

    expect(groups.map((group) => group.label)).toEqual(["Hoy", "Ayer", "20 nov 2026"]);
    expect(groups[0]?.events.map((item) => item.eventId)).toEqual([
      "hoy-2",
      "hoy-1",
    ]);
    expect(groups[2]?.day).toBe("date");
  });

  it("descarta un instante ilegible sin romper la lista", () => {
    const groups = groupActivityByDay(
      [event("malo", "no-es-fecha"), event("bueno", "2026-12-02T11:00:00.000Z")],
      NOW,
    );

    expect(groups).toHaveLength(1);
    expect(groups[0]?.events.map((item) => item.eventId)).toEqual(["bueno"]);
  });
});
