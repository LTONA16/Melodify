/**
 * Las formas canónicas del contrato y sus alias de compatibilidad (paso 4).
 *
 * Aquí no hay lógica: la aserción de estas pruebas es la compilación con
 * `tsc -b`. Si una forma deja de exigir `id`, deja de aceptar `work` o pierde un
 * alias, la comprobación de tipos falla. Las comprobaciones de tipo condicional
 * dejan constancia explícita de que `id` es obligatorio y `userId` no lo
 * sustituye (NFR9.2).
 */
import type { UserView } from "./auth";
import type {
  ActivityView,
  ApiRequest,
  AuthorView,
  OpinionView,
  ToggleResult,
  WorkView,
} from "./views";

const NOW = "2026-01-01T00:00:00.000Z";

const author: AuthorView = {
  authorId: "u-1",
  displayName: "Lucía Ferrer",
  handle: "lucia",
  followedByMe: false,
};

const work: WorkView = {
  type: "cancion",
  // Mayúsculas y ceros a la izquierda se conservan tal cual (BR4.1).
  externalId: "Spotify:TRACK:000123",
  title: "Blinding Lights",
  artist: "The Weeknd",
};

/** Un perfil con la forma canónica `id`. */
const userViewCanonical: UserView = {
  id: "u-1",
  handle: "demo_user",
  displayName: "Demo",
  createdAt: NOW,
};

/** El mismo perfil con `id` y el alias aditivo `userId` (BR6.3). */
const userViewWithAlias: UserView = {
  id: "u-1",
  userId: "u-1",
  handle: "demo_user",
  displayName: "Demo",
  bio: null,
  avatarUrl: "https://cdn.example/avatar.png",
  createdAt: NOW,
};

// `UserView` exige `id`: un objeto que solo trae el alias no es asignable.
type UserIdOnlyIsNotUserView = {
  userId: string;
  handle: string;
  displayName: string;
  createdAt: string;
} extends UserView
  ? true
  : false;

// Y con `id` presente sí es asignable, aunque `userId` falte o sobre.
type CanonicalUserViewIsAssignable = {
  id: string;
  handle: string;
  displayName: string;
  createdAt: string;
} extends UserView
  ? true
  : false;

const userIdOnlyRejected: UserIdOnlyIsNotUserView = false;
const canonicalAccepted: CanonicalUserViewIsAssignable = true;

describe("UserView canónico y su alias", () => {
  it("usa `id` y admite `userId` como alias opcional", () => {
    expect(userViewCanonical.id).toBe("u-1");
    expect(userViewCanonical.userId).toBeUndefined();
    expect(userViewWithAlias.id).toBe("u-1");
    expect(userViewWithAlias.userId).toBe("u-1");
  });

  it("rechaza en tipos un UserView que solo trae `userId` (NFR9.2)", () => {
    // Las dos constantes son la aserción: si `id` dejara de ser obligatorio,
    // `userIdOnlyRejected` dejaría de compilar.
    expect(userIdOnlyRejected).toBe(false);
    expect(canonicalAccepted).toBe(true);
  });
});

describe("OpinionView con `work` canónico", () => {
  const opinion: OpinionView = {
    opinionId: "op-1",
    work,
    author,
    text: "Una opinión con sentido.",
    rating: 4.5,
    createdAt: NOW,
    updatedAt: NOW,
    likeCount: 0,
    commentCount: 0,
    likedByMe: false,
    isOwn: true,
  };

  const opinionWithAliases: OpinionView = {
    ...opinion,
    workId: work.externalId,
    workTitle: work.title,
    workArtist: work.artist,
  };

  it("lleva la obra en `work` y conserva el ID externo tal cual", () => {
    expect(opinion.work).toEqual(work);
    expect(opinion.work.externalId).toBe("Spotify:TRACK:000123");
  });

  it("tolera los alias planos sin que sustituyan a `work` (BR6.3)", () => {
    expect(opinionWithAliases.workTitle).toBe("Blinding Lights");
    expect(opinionWithAliases.work.externalId).toBe("Spotify:TRACK:000123");
  });
});

describe("ToggleResult y ActivityView", () => {
  it("un ToggleResult de me gusta confirma el estado final", () => {
    const toggled: ToggleResult = {
      opinionId: "op-1",
      likeCount: 1,
      likedByMe: true,
    };

    expect(toggled.likedByMe).toBe(true);
    expect(toggled.likeCount).toBe(1);
  });

  it("un ToggleResult de seguimiento trae sus contadores derivados", () => {
    const toggled: ToggleResult = {
      authorId: "u-1",
      followedByMe: true,
      followerCount: 3,
      viewerFollowingCount: 5,
    };

    expect(toggled.followedByMe).toBe(true);
    expect(toggled.viewerFollowingCount).toBe(5);
  });

  it("la actividad vigente lleva su tipo, fecha y un subject público", () => {
    const activity: ActivityView = {
      kind: "liked",
      createdAt: NOW,
      subject: { opinionId: "op-1" },
    };
    const withoutSubject: ActivityView = { kind: "followed", createdAt: NOW, subject: null };

    expect(activity.kind).toBe("liked");
    expect(activity.subject).toEqual({ opinionId: "op-1" });
    expect(withoutSubject.subject).toBeNull();
  });
});

describe("ApiRequest", () => {
  it("describe una petición ya validada antes de llegar a dominio", () => {
    const request: ApiRequest<{ text: string }, { limit: number }> = {
      method: "POST",
      path: "/api/v1/opinions",
      body: { text: "Hola" },
      query: { limit: 20 },
    };

    expect(request.method).toBe("POST");
    expect(request.path.startsWith("/api/v1")).toBe(true);
    expect(request.body?.text).toBe("Hola");
  });
});
