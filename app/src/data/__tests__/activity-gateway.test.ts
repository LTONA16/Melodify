import { createActivity } from "@melodify/activity";
import { createAppSession } from "@melodify/app-session";
import { createContentStore } from "@melodify/content-store";
import type { ActivityView, CursorPage, HealthResponse } from "@melodify/contracts";

import { createActivityGateway } from "../activity-gateway";
import type { ApiClient, ApiRequestInput } from "../api-client";
import type { HttpClient } from "../http-client";
import { createServiceAvailability } from "../service-availability";
import type { ApiResult } from "../types";

function createSetup() {
  const apiCalls: ApiRequestInput[] = [];
  let apiResponder: (input: ApiRequestInput) => Promise<ApiResult<unknown>> =
    async () => ({
      ok: true,
      status: 200,
      value: { items: [], nextCursor: null },
    });
  let healthOk = true;

  const api: Pick<ApiClient, "request"> = {
    async request<T>(input: ApiRequestInput): Promise<ApiResult<T>> {
      apiCalls.push(input);
      return (await apiResponder(input)) as ApiResult<T>;
    },
  };

  const http: Pick<HttpClient, "request"> = {
    async request<T>(): Promise<ApiResult<T>> {
      const value: HealthResponse = {
        status: healthOk ? "ok" : "degraded",
        version: "1.0.0",
        database: healthOk ? "up" : "down",
      };
      return (healthOk
        ? { ok: true, status: 200, value }
        : {
            ok: false,
            kind: "server",
            status: 503,
            message: "Base caída.",
          }) as ApiResult<T>;
    },
  };

  const availability = createServiceAvailability({ http });
  const content = createContentStore();
  const session = createAppSession({
    store: {
      async getItemAsync() {
        return JSON.stringify({
          authorId: "demo",
          startedAt: "2026-12-01T00:00:00.000Z",
        });
      },
      async setItemAsync() {},
      async deleteItemAsync() {},
    },
  });
  const backup = createActivity({ content, session });
  const nowMs = Date.parse("2026-12-02T15:00:00.000Z");

  const gateway = createActivityGateway({
    api,
    availability,
    backup,
    now: () => nowMs,
  });

  return {
    apiCalls,
    availability,
    session,
    gateway,
    setApiResponder(fn: typeof apiResponder) {
      apiResponder = fn;
    },
    setHealthOk(value: boolean) {
      healthOk = value;
    },
  };
}

describe("ActivityGateway", () => {
  it("traduce los cinco kind, descarta sujetos inválidos y agrupa por día", async () => {
    const env = createSetup();
    const page: CursorPage<ActivityView> = {
      items: [
        {
          kind: "opinion_created",
          createdAt: "2026-12-02T10:00:00.000Z",
          subject: { opinionId: "op-1", work: { title: "Obra A" } },
        },
        {
          kind: "followed",
          createdAt: "2026-12-01T12:00:00.000Z",
          subject: { authorId: "u-2", handle: "clara", displayName: "Clara" },
        },
        {
          // Sin sujeto válido -> se descarta en silencio.
          kind: "liked",
          createdAt: "2026-12-01T09:00:00.000Z",
          subject: null,
        },
      ],
      nextCursor: "next-1",
    };

    env.setApiResponder(async () => ({ ok: true, status: 200, value: page }));

    await env.gateway.load("demo");
    const snap = env.gateway.getSnapshot("demo");

    expect(snap.status).toBe("ready");
    expect(snap.fromBackup).toBe(false);
    expect(snap.cursor).toBe("next-1");
    expect(snap.events).toHaveLength(2);
    expect(snap.groups.map((g) => g.day)).toEqual(["today", "yesterday"]);
    expect(snap.groups[1]?.events[0]?.subjectHandle).toBe("clara");
  });

  it("paginar con «Cargar más» deduplica y conserva la lista ante 422", async () => {
    const env = createSetup();
    const ev1: ActivityView = {
      kind: "opinion_edited",
      createdAt: "2026-12-02T10:00:00.000Z",
      subject: { opinionId: "op-1", work: { title: "Obra A" } },
    };
    const ev2: ActivityView = {
      kind: "commented",
      createdAt: "2026-12-02T09:00:00.000Z",
      subject: {
        commentId: "cm-1",
        opinionId: "op-1",
        work: { title: "Obra A" },
        text: "Buena",
      },
    };

    env.setApiResponder(async (req) => {
      if (req.query?.cursor === undefined) {
        return {
          ok: true,
          status: 200,
          value: { items: [ev1], nextCursor: "c1" },
        };
      }
      if (req.query.cursor === "c1") {
        return {
          ok: true,
          status: 200,
          value: { items: [ev1, ev2], nextCursor: "c2" },
        };
      }
      return {
        ok: false,
        kind: "validation",
        status: 422,
        field: "cursor",
        message: "Cursor expirado.",
      };
    });

    await env.gateway.load("demo");
    await env.gateway.loadMore("demo");

    expect(env.gateway.getSnapshot("demo").events).toHaveLength(2);
    expect(env.gateway.getSnapshot("demo").cursor).toBe("c2");

    await env.gateway.loadMore("demo");
    const snap = env.gateway.getSnapshot("demo");
    expect(snap.events).toHaveLength(2);
    expect(snap.cursor).toBe("c2");
    expect(snap.error?.message).toBe("Cursor expirado.");
  });

  it("usa respaldo @melodify/activity en offline y reemplaza al volver online", async () => {
    const env = createSetup();
    await env.session.getSession();

    const unsub = env.gateway.subscribe("demo", () => {});

    env.setApiResponder(async () => ({
      ok: false,
      kind: "unreachable",
      status: null,
      message: "Sin red.",
    }));

    await env.gateway.load("demo");
    const offlineSnap = env.gateway.getSnapshot("demo");
    expect(offlineSnap.status).toBe("offline");
    expect(offlineSnap.fromBackup).toBe(true);
    expect(offlineSnap.events.length).toBeGreaterThan(0);

    // Al recuperarse el servicio, sustituye por datos frescos automáticamente.
    env.setApiResponder(async () => ({
      ok: true,
      status: 200,
      value: { items: [], nextCursor: null },
    }));

    await env.availability.retry();
    await Promise.resolve();
    await Promise.resolve();

    const fresh = env.gateway.getSnapshot("demo");
    expect(fresh.status).toBe("empty");
    expect(fresh.fromBackup).toBe(false);
    expect(fresh.events).toEqual([]);
    unsub();
  });
});
