import { createDraftStore } from "../draft-store";

const WORK = {
  type: "cancion" as const,
  externalId: "007AbC",
  title: "Canción",
  artist: "Artista",
};

function createStore() {
  return createDraftStore({ now: () => 1_700_000_000_000, random: () => "abc" });
}

describe("borradores de comentario", () => {
  it("guarda y lee el borrador de la cuenta", () => {
    const store = createStore();

    store.saveComment({
      userId: "u1",
      opinionId: "op-1",
      text: "A medias",
      idempotencyKey: "k1",
      returnRoute: "detalle-opinion",
    });

    expect(store.readComment("u1", "op-1")).toEqual({
      userId: "u1",
      opinionId: "op-1",
      text: "A medias",
      idempotencyKey: "k1",
      returnRoute: "detalle-opinion",
    });
    expect(store.size).toBe(1);
  });

  it("no devuelve el borrador de otra cuenta", () => {
    const store = createStore();
    store.saveComment({
      userId: "u1",
      opinionId: "op-1",
      text: "A medias",
      idempotencyKey: "k1",
    });

    expect(store.readComment("u2", "op-1")).toBeNull();
  });

  it("descarta el borrador al limpiarlo", () => {
    const store = createStore();
    store.saveComment({
      userId: "u1",
      opinionId: "op-1",
      text: "A medias",
      idempotencyKey: "k1",
    });

    store.clearComment("u1", "op-1");

    expect(store.readComment("u1", "op-1")).toBeNull();
    expect(store.size).toBe(0);
  });
});

describe("clave de idempotencia", () => {
  it("se conserva mientras el texto no cambie", () => {
    const store = createStore();

    const first = store.idempotencyKeyFor("u1", "op-1", "Hola");
    const second = store.idempotencyKeyFor("u1", "op-1", "Hola");

    expect(first).toBe(second);
    expect(first.length).toBeGreaterThan(0);
    expect(first.length).toBeLessThanOrEqual(128);
  });

  it("cambia si cambia el texto", () => {
    const store = createStore();

    const first = store.idempotencyKeyFor("u1", "op-1", "Hola");
    const second = store.idempotencyKeyFor("u1", "op-1", "Hola!");

    expect(first).not.toBe(second);
  });

  it("se reinicia con otra opinión o con otra cuenta", () => {
    const store = createStore();

    const first = store.idempotencyKeyFor("u1", "op-1", "Hola");
    const otherOpinion = store.idempotencyKeyFor("u1", "op-2", "Hola");
    const otherUser = store.idempotencyKeyFor("u2", "op-1", "Hola");

    expect(otherOpinion).not.toBe(first);
    expect(otherUser).not.toBe(first);
  });

  it("solo admite caracteres seguros y el tope de 128", () => {
    const store = createStore();
    const key = store.idempotencyKeyFor("u1", "op-1", "Hola");

    expect(key).toMatch(/^[a-z0-9]+$/i);
    expect(key.length).toBeLessThanOrEqual(128);
  });
});

describe("borradores de opinión", () => {
  it("guarda y lee por obra, conservando el externalId opaco", () => {
    const store = createStore();

    store.saveOpinion({
      userId: "u1",
      work: WORK,
      text: "Mi reseña",
      rating: 0.5,
    });

    expect(store.readOpinion("u1", WORK)).toMatchObject({
      text: "Mi reseña",
      rating: 0.5,
      work: { externalId: "007AbC" },
    });
  });

  it("distingue obras por tipo e identificador", () => {
    const store = createStore();
    store.saveOpinion({ userId: "u1", work: WORK, text: "A", rating: 1 });

    expect(
      store.readOpinion("u1", { type: "album", externalId: "007AbC" }),
    ).toBeNull();
    expect(
      store.readOpinion("u1", { type: "cancion", externalId: "007abc" }),
    ).toBeNull();
  });

  it("descarta el borrador al limpiarlo", () => {
    const store = createStore();
    store.saveOpinion({ userId: "u1", work: WORK, text: "A", rating: 1 });

    store.clearOpinion("u1", WORK);

    expect(store.readOpinion("u1", WORK)).toBeNull();
  });
});

describe("cambio de cuenta", () => {
  it("descarta los borradores de la cuenta anterior al activar otra", () => {
    const store = createStore();
    store.saveComment({
      userId: "u1",
      opinionId: "op-1",
      text: "A",
      idempotencyKey: "k1",
    });
    store.saveOpinion({ userId: "u1", work: WORK, text: "B", rating: 2 });

    store.activateUser("u2");

    expect(store.size).toBe(0);
    expect(store.readComment("u1", "op-1")).toBeNull();
  });

  it("descarta lo de la cuenta anterior al guardar con otra cuenta", () => {
    const store = createStore();
    store.saveComment({
      userId: "u1",
      opinionId: "op-1",
      text: "A",
      idempotencyKey: "k1",
    });

    store.saveComment({
      userId: "u2",
      opinionId: "op-1",
      text: "B",
      idempotencyKey: "k2",
    });

    // BR6.5: cambiar de cuenta descarta lo de la anterior, no lo mezcla.
    expect(store.readComment("u1", "op-1")).toBeNull();
    expect(store.readComment("u2", "op-1")).not.toBeNull();
  });

  it("discardForUser limpia los borradores de la cuenta vigente", () => {
    const store = createStore();
    store.saveComment({
      userId: "u2",
      opinionId: "op-1",
      text: "B",
      idempotencyKey: "k2",
    });
    store.saveOpinion({ userId: "u2", work: WORK, text: "C", rating: 3 });

    store.discardForUser("u2");

    expect(store.readComment("u2", "op-1")).toBeNull();
    expect(store.readOpinion("u2", WORK)).toBeNull();
    expect(store.size).toBe(0);
  });

  it("vacía todo con discardAll", () => {
    const store = createStore();
    store.saveOpinion({ userId: "u1", work: WORK, text: "A", rating: 1 });

    store.discardAll();

    expect(store.size).toBe(0);
  });
});
