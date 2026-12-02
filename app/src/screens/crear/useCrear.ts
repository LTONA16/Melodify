/**
 * El estado del formulario de Crear y Editar (BR11.1–BR11.7, BR12.1–BR12.7,
 * WF-U5-07, BR3.7, BR4.1–BR4.8): soporta el camino remoto (`ContentGateway` +
 * `DraftStore` con paso `0.5`, `PATCH /opinions/:id` sin `work`, manejo `409` y
 * preservación de borradores ante expiración de sesión) y el almacén local.
 */
import type { CreateEntry } from "@melodify/app-shell";
import type { Catalog, WorkView } from "@melodify/catalog";
import type { ContentStore, OpinionView } from "@melodify/content-store";
import { MAX_OPINION_LENGTH } from "@melodify/content-store";
import { useCallback, useEffect, useState } from "react";

import type { ContentGateway } from "../../data/content-gateway";
import type { DraftStore } from "../../data/draft-store";
import type { ServiceAvailability } from "../../data/service-availability";
import type { AppOpinion, WorkRef, WorkTypeName } from "../../data/types";
import {
  MAX_OPINION_CHARS,
  validateOpinionDraft as validateContractOpinionDraft,
  validateWork as validateContractWork,
} from "../../data/validators";
import {
  isValidRating,
  validateOpinionDraft,
  type OpinionDraft,
  type SelectedWork,
} from "./validateOpinionDraft";

export type CrearMode = "create" | "edit";

export type CrearScreenStatus = "loading" | "ready" | "loadError";

export type CrearSubmitError = "publish" | "save" | null;

export interface CrearFieldError {
  field: string;
  message: string;
}

export type CrearOutcome =
  | { kind: "published"; opinion: OpinionView | AppOpinion }
  | { kind: "saved"; opinion: OpinionView | AppOpinion }
  | { kind: "unchanged" };

export interface CrearState {
  status: CrearScreenStatus;
  mode: CrearMode;
  work: SelectedWork | null;
  text: string;
  rating: number;
  alreadyOpined: boolean;
  ownOpinionId: string | null;
  submitError: CrearSubmitError;
  submitErrorMessage?: string | null;
  fieldError?: CrearFieldError | null;
  submitting?: boolean;
  canSubmit: boolean;
  baseline: { text: string; rating: number } | null;
}

export interface CrearActions {
  chooseWork: (work: SelectedWork) => void;
  changeText: (text: string) => void;
  rate: (value: number) => void;
  clearRating: () => void;
  publish: () => void;
  save: () => void;
  editExisting: () => void;
  retryLoad: () => void;
}

export type CrearContentPort = Pick<
  ContentStore,
  "listOpinions" | "getOpinion" | "createOpinion" | "updateOpinion"
>;

export type CrearCatalogPort = Pick<Catalog, "getWork">;

export interface UseCrearDeps {
  entry: CreateEntry;
  viewerId: string | null;
  content: CrearContentPort;
  catalog: CrearCatalogPort;
  onDone: (outcome: CrearOutcome) => void;
  onEditExisting: (opinionId: string) => void;
}

export interface UseGatewayCrearDeps {
  entry: CreateEntry;
  viewerId: string | null;
  gateway: ContentGateway;
  catalog: CrearCatalogPort;
  drafts?: DraftStore;
  availability?: Pick<ServiceAvailability, "isWritable">;
  onDone: (outcome: CrearOutcome) => void;
  onEditExisting: (opinionId: string) => void;
}

export interface CrearController {
  state: CrearState;
  actions: CrearActions;
}

function emptyState(mode: CrearMode): CrearState {
  return {
    status: "loading",
    mode,
    work: null,
    text: "",
    rating: 0,
    alreadyOpined: false,
    ownOpinionId: null,
    submitError: null,
    submitErrorMessage: null,
    fieldError: null,
    submitting: false,
    canSubmit: false,
    baseline: null,
  };
}

function toWorkType(work: Pick<SelectedWork, "workKind">): WorkTypeName {
  return work.workKind === "album" ? "album" : "cancion";
}

function toWorkRef(work: SelectedWork): WorkRef {
  return {
    type: toWorkType(work),
    externalId: work.workId,
    title: work.title,
    artist: work.artist,
  };
}

function withGatewayValidity(state: CrearState): CrearState {
  if (state.work === null) {
    return { ...state, canSubmit: false };
  }
  const workIssue = validateContractWork(toWorkRef(state.work));
  const draftIssue = validateContractOpinionDraft({
    rating: state.rating,
    text: state.text,
  });
  return {
    ...state,
    canSubmit: workIssue === null && draftIssue === null && !state.submitting,
  };
}

function withValidity(state: CrearState): CrearState {
  const draft: OpinionDraft = {
    work: state.work,
    text: state.text,
    rating: state.rating,
  };

  return { ...state, canSubmit: validateOpinionDraft(draft).valid };
}

function findOwnGatewayOpinion(
  gateway: ContentGateway,
  work: SelectedWork,
): AppOpinion | null {
  const fromFeed = gateway
    .getFeedSnapshot()
    .items.find(
      (item) => item.isOwn && item.workId === work.workId,
    );
  if (fromFeed !== undefined) {
    return fromFeed;
  }
  const fromWork = gateway
    .getWorkSnapshot({ type: toWorkType(work), externalId: work.workId })
    .items.find((item) => item.isOwn);
  return fromWork ?? null;
}

export function useGatewayCrear({
  entry,
  viewerId,
  gateway,
  catalog,
  drafts,
  availability,
  onDone,
  onEditExisting,
}: UseGatewayCrearDeps): CrearController {
  const {
    formKey,
    mode,
    preselectedWork,
    preselectedWorkId,
    editingOpinionId,
  } = entry;

  const [state, setState] = useState<CrearState>(() => emptyState(mode));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (viewerId === null) {
      return undefined;
    }

    if (mode === "edit") {
      if (editingOpinionId === null) {
        return undefined;
      }

      // eslint-disable-next-line react-hooks/set-state-in-effect
      setState(emptyState("edit"));
      let active = true;

      const unsubscribe = gateway.subscribeOpinion(editingOpinionId, (snap) => {
        if (!active) {
          return;
        }
        if (snap.status === "loading") {
          setState(emptyState("edit"));
          return;
        }
        if (snap.item === null || !snap.item.isOwn) {
          setState({ ...emptyState("edit"), status: "loadError" });
          return;
        }
        const opinion = snap.item;
        setState(
          withGatewayValidity({
            ...emptyState("edit"),
            status: "ready",
            work: {
              workId: opinion.workId,
              title: opinion.workTitle,
              artist: opinion.workArtist,
              coverUrl: null,
              workKind: opinion.workType === "album" ? "album" : "track",
            },
            text: opinion.text,
            rating: opinion.rating,
            ownOpinionId: opinion.opinionId,
            baseline: { text: opinion.text, rating: opinion.rating },
          }),
        );
      });

      void gateway.loadOpinion(editingOpinionId);

      return () => {
        active = false;
        unsubscribe();
      };
    }

    let work: SelectedWork | null = null;
    if (
      preselectedWork !== null &&
      preselectedWork.workId === preselectedWorkId
    ) {
      work = {
        workId: preselectedWork.workId,
        title: preselectedWork.title,
        artist: preselectedWork.artist,
        coverUrl: preselectedWork.coverUrl,
        workKind: preselectedWork.workKind,
      };
    } else if (preselectedWorkId !== null) {
      const found = catalog.getWork(preselectedWorkId);
      if (found.ok) {
        work = {
          workId: found.value.workId,
          title: found.value.title,
          artist: found.value.artist,
          coverUrl: found.value.coverUrl,
          workKind: found.value.workKind,
        };
      }
    }

    const restored =
      work !== null && drafts !== undefined
        ? drafts.readOpinion(viewerId, {
            type: toWorkType(work),
            externalId: work.workId,
          })
        : null;
    const own = work === null ? null : findOwnGatewayOpinion(gateway, work);

    setState(
      withGatewayValidity({
        ...emptyState("create"),
        status: "ready",
        work,
        text: restored?.text ?? "",
        rating: restored?.rating ?? 0,
        alreadyOpined: own !== null,
        ownOpinionId: own?.opinionId ?? null,
      }),
    );

    return undefined;
  }, [
    formKey,
    mode,
    preselectedWork,
    preselectedWorkId,
    editingOpinionId,
    viewerId,
    attempt,
    gateway,
    catalog,
    drafts,
  ]);

  const persistDraft = useCallback(
    (nextWork: SelectedWork | null, nextText: string, nextRating: number) => {
      if (
        mode !== "create" ||
        viewerId === null ||
        drafts === undefined ||
        nextWork === null
      ) {
        return;
      }
      if (nextText.trim() === "" && nextRating === 0) {
        drafts.clearOpinion(viewerId, toWorkRef(nextWork));
        return;
      }
      drafts.saveOpinion({
        userId: viewerId,
        work: toWorkRef(nextWork),
        text: nextText,
        rating: nextRating,
        returnRoute: "crear",
      });
    },
    [mode, viewerId, drafts],
  );

  const chooseWork = useCallback(
    (work: SelectedWork): void => {
      const own = findOwnGatewayOpinion(gateway, work);
      const restored =
        viewerId !== null && drafts !== undefined
          ? drafts.readOpinion(viewerId, toWorkRef(work))
          : null;

      setState((previous) =>
        withGatewayValidity({
          ...previous,
          work,
          text: restored?.text ?? previous.text,
          rating: restored?.rating ?? previous.rating,
          alreadyOpined: own !== null,
          ownOpinionId: own?.opinionId ?? null,
          submitError: null,
          submitErrorMessage: null,
          fieldError: null,
        }),
      );
    },
    [gateway, viewerId, drafts],
  );

  const changeText = useCallback(
    (text: string): void => {
      const clipped = text.slice(0, MAX_OPINION_CHARS);
      setState((previous) => {
        persistDraft(previous.work, clipped, previous.rating);
        return withGatewayValidity({
          ...previous,
          text: clipped,
          submitError: null,
          submitErrorMessage: null,
          fieldError: null,
        });
      });
    },
    [persistDraft],
  );

  const rate = useCallback(
    (value: number): void => {
      if (
        !Number.isFinite(value) ||
        value < 0.5 ||
        value > 5 ||
        !Number.isInteger(value * 2)
      ) {
        return;
      }
      setState((previous) => {
        persistDraft(previous.work, previous.text, value);
        return withGatewayValidity({
          ...previous,
          rating: value,
          submitError: null,
          submitErrorMessage: null,
          fieldError: null,
        });
      });
    },
    [persistDraft],
  );

  const clearRating = useCallback((): void => {
    setState((previous) => {
      persistDraft(previous.work, previous.text, 0);
      return withGatewayValidity({
        ...previous,
        rating: 0,
        submitError: null,
        submitErrorMessage: null,
        fieldError: null,
      });
    });
  }, [persistDraft]);

  const publish = useCallback((): void => {
    if (
      state.status !== "ready" ||
      state.mode !== "create" ||
      !state.canSubmit ||
      state.work === null ||
      state.alreadyOpined ||
      state.submitting ||
      viewerId === null
    ) {
      return;
    }

    if (availability !== undefined && !availability.isWritable()) {
      setState((previous) => ({
        ...previous,
        submitError: "publish",
        submitErrorMessage:
          "El servicio no responde. No puedes publicar ahora mismo.",
      }));
      return;
    }

    const work = state.work;
    const workRef = toWorkRef(work);
    const text = state.text;
    const rating = state.rating;

    persistDraft(work, text, rating);
    setState((previous) =>
      withGatewayValidity({
        ...previous,
        submitting: true,
        submitError: null,
        submitErrorMessage: null,
        fieldError: null,
      }),
    );

    void gateway.publishOpinion({ work: workRef, rating, text }).then((res) => {
      if (res.ok) {
        drafts?.clearOpinion(viewerId, workRef);
        setState((previous) =>
          withGatewayValidity({ ...previous, submitting: false }),
        );
        onDone({ kind: "published", opinion: res.value });
        return;
      }

      if (res.kind === "conflict") {
        void gateway.loadWorkOpinions(workRef).then(() => {
          const own = findOwnGatewayOpinion(gateway, work);
          setState((previous) =>
            withGatewayValidity({
              ...previous,
              submitting: false,
              alreadyOpined: true,
              ownOpinionId: own?.opinionId ?? previous.ownOpinionId,
              submitError: null,
              submitErrorMessage: res.message,
            }),
          );
        });
        return;
      }

      if (res.kind === "validation") {
        setState((previous) =>
          withGatewayValidity({
            ...previous,
            submitting: false,
            submitError: res.field ? null : "publish",
            submitErrorMessage: res.field ? null : res.message,
            fieldError: res.field
              ? { field: res.field, message: res.message }
              : null,
          }),
        );
        return;
      }

      setState((previous) =>
        withGatewayValidity({
          ...previous,
          submitting: false,
          submitError: "publish",
          submitErrorMessage: res.message,
        }),
      );
    });
  }, [state, viewerId, availability, persistDraft, gateway, drafts, onDone]);

  const save = useCallback((): void => {
    if (
      state.status !== "ready" ||
      state.mode !== "edit" ||
      !state.canSubmit ||
      state.ownOpinionId === null ||
      state.submitting ||
      viewerId === null
    ) {
      return;
    }

    const baseline = state.baseline;
    if (
      baseline !== null &&
      state.text.trim() === baseline.text.trim() &&
      state.rating === baseline.rating
    ) {
      onDone({ kind: "unchanged" });
      return;
    }

    if (availability !== undefined && !availability.isWritable()) {
      setState((previous) => ({
        ...previous,
        submitError: "save",
        submitErrorMessage:
          "El servicio no responde. No puedes guardar los cambios ahora mismo.",
      }));
      return;
    }

    const opinionId = state.ownOpinionId;
    setState((previous) =>
      withGatewayValidity({
        ...previous,
        submitting: true,
        submitError: null,
        submitErrorMessage: null,
        fieldError: null,
      }),
    );

    void gateway
      .editOpinion(opinionId, { rating: state.rating, text: state.text })
      .then((res) => {
        if (res.ok) {
          setState((previous) =>
            withGatewayValidity({ ...previous, submitting: false }),
          );
          onDone({ kind: "saved", opinion: res.value });
          return;
        }

        if (res.kind === "notFound") {
          setState((previous) => ({
            ...previous,
            submitting: false,
            status: "loadError",
            submitError: null,
          }));
          return;
        }

        if (res.kind === "validation") {
          setState((previous) =>
            withGatewayValidity({
              ...previous,
              submitting: false,
              submitError: res.field ? null : "save",
              submitErrorMessage: res.field ? null : res.message,
              fieldError: res.field
                ? { field: res.field, message: res.message }
                : null,
            }),
          );
          return;
        }

        setState((previous) =>
          withGatewayValidity({
            ...previous,
            submitting: false,
            submitError: "save",
            submitErrorMessage: res.message,
          }),
        );
      });
  }, [state, viewerId, availability, gateway, onDone]);

  const editExisting = useCallback((): void => {
    if (state.ownOpinionId === null) {
      return;
    }
    onEditExisting(state.ownOpinionId);
  }, [state.ownOpinionId, onEditExisting]);

  const retryLoad = useCallback((): void => {
    setAttempt((previous) => previous + 1);
  }, []);

  const resolvedState =
    viewerId === null
      ? emptyState(mode)
      : mode === "edit" && editingOpinionId === null
        ? { ...emptyState("edit"), status: "loadError" as const }
        : state;

  return {
    state: resolvedState,
    actions: {
      chooseWork,
      changeText,
      rate,
      clearRating,
      publish,
      save,
      editExisting,
      retryLoad,
    },
  };
}

function findOwnOpinion(
  content: CrearContentPort,
  workId: string,
  viewerId: string,
): OpinionView | null {
  const result = content.listOpinions({ workId, viewerId });

  if (!result.ok) {
    return null;
  }

  return result.value.find((opinion) => opinion.isOwn) ?? null;
}

interface EntryFields {
  mode: CrearMode;
  preselectedWork: WorkView | null;
  preselectedWorkId: string | null;
  editingOpinionId: string | null;
}

function deriveState(
  entry: EntryFields,
  viewerId: string | null,
  content: CrearContentPort,
  catalog: CrearCatalogPort,
): CrearState {
  const base = emptyState(entry.mode);

  if (viewerId === null) {
    return base;
  }

  if (entry.mode === "edit") {
    if (entry.editingOpinionId === null) {
      return { ...base, status: "loadError" };
    }

    const result = content.getOpinion({
      opinionId: entry.editingOpinionId,
      viewerId,
    });

    if (!result.ok || !result.value.isOwn) {
      return { ...base, status: "loadError" };
    }

    const opinion = result.value;

    return withValidity({
      ...base,
      status: "ready",
      work: {
        workId: opinion.workId,
        title: opinion.workTitle,
        artist: opinion.workArtist,
        coverUrl: null,
      },
      text: opinion.text,
      rating: opinion.rating,
      ownOpinionId: opinion.opinionId,
      baseline: { text: opinion.text, rating: opinion.rating },
    });
  }

  let work: SelectedWork | null = null;

  if (
    entry.preselectedWork !== null &&
    entry.preselectedWork.workId === entry.preselectedWorkId
  ) {
    work = {
      workId: entry.preselectedWork.workId,
      title: entry.preselectedWork.title,
      artist: entry.preselectedWork.artist,
      coverUrl: entry.preselectedWork.coverUrl,
      workKind: entry.preselectedWork.workKind,
    };
  } else if (entry.preselectedWorkId !== null) {
    const found = catalog.getWork(entry.preselectedWorkId);

    if (found.ok) {
      work = {
        workId: found.value.workId,
        title: found.value.title,
        artist: found.value.artist,
        coverUrl: found.value.coverUrl,
        workKind: found.value.workKind,
      };
    }
  }

  const own =
    work === null ? null : findOwnOpinion(content, work.workId, viewerId);

  return withValidity({
    ...base,
    status: "ready",
    work,
    alreadyOpined: own !== null,
    ownOpinionId: own?.opinionId ?? null,
  });
}

export function useCrear({
  entry,
  viewerId,
  content,
  catalog,
  onDone,
  onEditExisting,
}: UseCrearDeps): CrearController {
  const {
    formKey,
    mode,
    preselectedWork,
    preselectedWorkId,
    editingOpinionId,
  } = entry;
  const [state, setState] = useState<CrearState>(() => emptyState(mode));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(
      deriveState(
        { mode, preselectedWork, preselectedWorkId, editingOpinionId },
        viewerId,
        content,
        catalog,
      ),
    );
  }, [
    formKey,
    mode,
    preselectedWork,
    preselectedWorkId,
    editingOpinionId,
    viewerId,
    attempt,
    content,
    catalog,
  ]);

  const chooseWork = useCallback(
    (work: SelectedWork): void => {
      const own =
        viewerId === null
          ? null
          : findOwnOpinion(content, work.workId, viewerId);

      setState((previous) =>
        withValidity({
          ...previous,
          work,
          alreadyOpined: own !== null,
          ownOpinionId: own?.opinionId ?? null,
          submitError: null,
        }),
      );
    },
    [content, viewerId],
  );

  const changeText = useCallback((text: string): void => {
    setState((previous) =>
      withValidity({
        ...previous,
        text: text.slice(0, MAX_OPINION_LENGTH),
        submitError: null,
      }),
    );
  }, []);

  const rate = useCallback((value: number): void => {
    if (!isValidRating(value)) {
      return;
    }

    setState((previous) =>
      withValidity({ ...previous, rating: value, submitError: null }),
    );
  }, []);

  const clearRating = useCallback((): void => {
    setState((previous) =>
      withValidity({ ...previous, rating: 0, submitError: null }),
    );
  }, []);

  const publish = useCallback((): void => {
    if (
      state.status !== "ready" ||
      state.mode !== "create" ||
      !state.canSubmit ||
      state.work === null ||
      state.alreadyOpined ||
      viewerId === null
    ) {
      return;
    }

    const work = state.work;
    const result = content.createOpinion({
      authorId: viewerId,
      workId: work.workId,
      workTitle: work.title,
      workArtist: work.artist,
      text: state.text.trim(),
      rating: state.rating,
    });

    if (result.ok) {
      onDone({ kind: "published", opinion: result.value });
      return;
    }

    if (result.code === 409) {
      const own = findOwnOpinion(content, work.workId, viewerId);

      setState((previous) =>
        withValidity({
          ...previous,
          alreadyOpined: true,
          ownOpinionId: own?.opinionId ?? previous.ownOpinionId,
          submitError: null,
        }),
      );
      return;
    }

    setState((previous) => ({ ...previous, submitError: "publish" }));
  }, [state, viewerId, content, onDone]);

  const save = useCallback((): void => {
    if (
      state.status !== "ready" ||
      state.mode !== "edit" ||
      !state.canSubmit ||
      state.ownOpinionId === null ||
      viewerId === null
    ) {
      return;
    }

    const text = state.text.trim();
    const baseline = state.baseline;

    if (
      baseline !== null &&
      text === baseline.text.trim() &&
      state.rating === baseline.rating
    ) {
      onDone({ kind: "unchanged" });
      return;
    }

    const result = content.updateOpinion({
      opinionId: state.ownOpinionId,
      authorId: viewerId,
      viewerId,
      text,
      rating: state.rating,
    });

    if (result.ok) {
      onDone({ kind: "saved", opinion: result.value });
      return;
    }

    if (result.code === 404) {
      setState((previous) => ({
        ...previous,
        status: "loadError",
        submitError: null,
      }));
      return;
    }

    setState((previous) => ({ ...previous, submitError: "save" }));
  }, [state, viewerId, content, onDone]);

  const editExisting = useCallback((): void => {
    if (state.ownOpinionId === null) {
      return;
    }

    onEditExisting(state.ownOpinionId);
  }, [state.ownOpinionId, onEditExisting]);

  const retryLoad = useCallback((): void => {
    setAttempt((previous) => previous + 1);
  }, []);

  const resolvedState =
    viewerId === null
      ? emptyState(mode)
      : mode === "edit" && editingOpinionId === null
        ? { ...emptyState("edit"), status: "loadError" as const }
        : state;

  return {
    state: resolvedState,
    actions: {
      chooseWork,
      changeText,
      rate,
      clearRating,
      publish,
      save,
      editExisting,
      retryLoad,
    },
  };
}
