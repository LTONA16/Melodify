/**
 * La vista pura de Crear y Editar (BR11.1–BR11.11, BR12.1–BR12.7, BR13.1–BR13.5,
 * WF-U5-07): soporta errores `422` por campo, tope de contrato (2000), bloqueo
 * del botón mientras dura el envío y banner de servicio degradado.
 */
import type { SpotifyStatus } from "@melodify/app-shell";
import type { WorkSummary } from "@melodify/design-system";
import {
  ConnectionCard,
  ErrorState,
  MultilineField,
  PrimaryButton,
  RatingInput,
  SearchField,
  Skeleton,
  TextButton,
  WorkResultRow,
  useTheme,
} from "@melodify/design-system";
import { MAX_OPINION_LENGTH } from "@melodify/content-store";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { OfflineBanner } from "../../components/OfflineBanner";
import type { WorkSearchStatus } from "../../state/useWorkSearch";
import type {
  CrearFieldError,
  CrearMode,
  CrearScreenStatus,
  CrearSubmitError,
} from "./useCrear";
import type { SelectedWork } from "./validateOpinionDraft";
import { CrearHeader } from "./CrearHeader";

export const CREAR_OFFLINE_MESSAGE =
  "Sin conexión. Puedes opinar sobre las obras de ejemplo.";

export const CREAR_SEARCH_OFFLINE_MESSAGE =
  "Sin conexión. No podemos buscar en Spotify ahora mismo.";

export const CREAR_SEARCH_RATE_LIMITED_MESSAGE =
  "Spotify está limitando las búsquedas por ahora. Espera un momento y vuelve a intentarlo.";

export const CREAR_CONNECT_BODY =
  "Conecta Spotify para buscar en el catálogo completo. Mientras tanto, estas obras de ejemplo también se pueden opinar.";

export const CREAR_NOT_CONFIGURED_BODY =
  "Falta el client ID de Spotify en esta instalación. Las obras de ejemplo se pueden opinar igual.";

export const CREAR_COUNTER_FROM = MAX_OPINION_LENGTH - 100;

export interface CrearSampleWork {
  work: WorkSummary;
  opinionCount: number;
}

export interface CrearSearchWork extends WorkSummary {
  workKind?: "track" | "album";
}

export interface CrearViewProps {
  mode: CrearMode;
  screenStatus: CrearScreenStatus;
  online: boolean;
  spotifyStatus: SpotifyStatus | null;
  onConnectSpotify: () => void;
  onRetrySpotify: () => void;

  work: SelectedWork | null;
  text: string;
  rating: number;
  canSubmit: boolean;
  alreadyOpined: boolean;
  submitError: CrearSubmitError;
  submitErrorMessage?: string | null;
  fieldError?: CrearFieldError | null;
  submitting?: boolean;
  maxOpinionLength?: number;
  serviceAvailable?: boolean;
  serviceRetrying?: boolean;
  onRetryService?: () => void;

  searchVisible: boolean;
  query: string;
  searchStatus: WorkSearchStatus;
  results: readonly CrearSearchWork[];
  onChangeQuery: (text: string) => void;
  onClearQuery: () => void;
  onToggleSearch: () => void;
  onChooseWork: (work: SelectedWork) => void;
  onSearchRetry: () => void;

  sampleWorks: readonly CrearSampleWork[];

  onPublish: () => void;
  onSave: () => void;
  onCancel: () => void;
  onEditExisting: () => void;
  onClearRating: () => void;
  onRate: (value: number) => void;
  onChangeText: (text: string) => void;
  onRetryLoad: () => void;
}

const NO_ACTION = () => undefined;

function sectionTitle(theme: ReturnType<typeof useTheme>, label: string) {
  return (
    <Text style={[theme.type.title2, { color: theme.colors.text }]}>{label}</Text>
  );
}

interface SelectedWorkRowProps {
  work: SelectedWork;
  opinionCount: number;
  canChange: boolean;
  onChange: () => void;
}

function SelectedWorkRow({
  work,
  opinionCount,
  canChange,
  onChange,
}: SelectedWorkRowProps) {
  const theme = useTheme();

  return (
    <View style={{ gap: theme.space[2] }}>
      <WorkResultRow
        work={work}
        kind={work.workKind}
        opinionCount={opinionCount}
        onPress={canChange ? onChange : NO_ACTION}
      />
      {canChange ? (
        <TextButton
          label="Cambiar"
          testID="crear-change-work"
          onPress={onChange}
        />
      ) : null}
    </View>
  );
}

interface SearchBranchProps {
  query: string;
  searchStatus: WorkSearchStatus;
  results: readonly CrearSearchWork[];
  onChangeQuery: (text: string) => void;
  onClearQuery: () => void;
  onSearchRetry: () => void;
  onChooseWork: (work: SelectedWork) => void;
}

function SearchBranch({
  query,
  searchStatus,
  results,
  onChangeQuery,
  onClearQuery,
  onSearchRetry,
  onChooseWork,
}: SearchBranchProps) {
  const theme = useTheme();

  return (
    <View style={{ gap: theme.space[3] }}>
      <SearchField
        value={query}
        onChangeText={onChangeQuery}
        onClear={onClearQuery}
        loading={searchStatus === "searching"}
      />

      {searchStatus === "short" ? (
        <Text style={[theme.type.bodySmall, { color: theme.colors.textSecondary }]}>
          Escribe al menos 2 caracteres.
        </Text>
      ) : null}

      {searchStatus === "searching" ? <Skeleton shape="row" count={3} /> : null}

      {searchStatus === "results"
        ? results
            .slice(0, 5)
            .map((work) => (
              <WorkResultRow
                key={work.workId}
                work={work}
                kind={work.workKind}
                opinionCount={0}
                onPress={() => onChooseWork(work)}
              />
            ))
        : null}

      {searchStatus === "empty" ? (
        <Text style={[theme.type.bodySmall, { color: theme.colors.textSecondary }]}>
          No encontramos esa obra. Prueba con otro nombre.
        </Text>
      ) : null}

      {searchStatus === "error" ? (
        <View style={{ gap: theme.space[2] }}>
          <Text style={[theme.type.bodySmall, { color: theme.colors.text }]}>
            No pudimos buscar en Spotify.
          </Text>
          <TextButton
            label="Reintentar"
            testID="crear-search-retry"
            onPress={onSearchRetry}
          />
        </View>
      ) : null}

      {searchStatus === "rateLimited" ? (
        <View style={{ gap: theme.space[2] }}>
          <Text
            testID="crear-search-rate-limited"
            style={[theme.type.bodySmall, { color: theme.colors.text }]}
          >
            {CREAR_SEARCH_RATE_LIMITED_MESSAGE}
          </Text>
          <TextButton
            label="Reintentar"
            testID="crear-search-rate-limited-retry"
            onPress={onSearchRetry}
          />
        </View>
      ) : null}

      {searchStatus === "offline" ? (
        <View style={{ gap: theme.space[2] }}>
          <Text
            testID="crear-search-offline"
            style={[theme.type.bodySmall, { color: theme.colors.text }]}
          >
            {CREAR_SEARCH_OFFLINE_MESSAGE}
          </Text>
          <TextButton
            label="Reintentar"
            testID="crear-search-offline-retry"
            onPress={onSearchRetry}
          />
        </View>
      ) : null}
    </View>
  );
}

interface SampleBranchProps {
  sampleWorks: readonly CrearSampleWork[];
  spotifyStatus: SpotifyStatus | null;
  onConnect: () => void;
  onRetry: () => void;
  onChooseWork: (work: SelectedWork) => void;
}

function connectionCardFor(
  spotifyStatus: SpotifyStatus | null,
  onConnect: () => void,
  onRetry: () => void,
) {
  if (spotifyStatus === null) {
    return <Skeleton shape="card" count={1} />;
  }

  if (spotifyStatus === "notConfigured") {
    return (
      <ConnectionCard
        title="La conexión con Spotify no está configurada en esta instalación."
        body={CREAR_NOT_CONFIGURED_BODY}
      />
    );
  }

  if (spotifyStatus === "connecting") {
    return (
      <ConnectionCard
        title="Conectando…"
        body="Termina la autorización en Spotify; volverás aquí solo."
        actionLabel="Conectando…"
        actionDisabled
      />
    );
  }

  if (spotifyStatus === "invalidToken") {
    return (
      <ConnectionCard
        title="Tu sesión de Spotify caducó. Vuelve a conectar."
        body={CREAR_CONNECT_BODY}
        actionLabel="Conectar con Spotify"
        onAction={onConnect}
      />
    );
  }

  if (spotifyStatus === "connectionError") {
    return (
      <ConnectionCard
        title="No pudimos conectar con Spotify."
        body={CREAR_CONNECT_BODY}
        actionLabel="Reintentar"
        onAction={onRetry}
      />
    );
  }

  return (
    <ConnectionCard
      title="Busca en todo Spotify"
      body={CREAR_CONNECT_BODY}
      actionLabel="Conectar con Spotify"
      onAction={onConnect}
    />
  );
}

function SampleBranch({
  sampleWorks,
  spotifyStatus,
  onConnect,
  onRetry,
  onChooseWork,
}: SampleBranchProps) {
  const theme = useTheme();

  return (
    <View style={{ gap: theme.space[3] }}>
      {connectionCardFor(spotifyStatus, onConnect, onRetry)}

      {sampleWorks.map(({ work, opinionCount }) => (
        <WorkResultRow
          key={work.workId}
          work={work}
          opinionCount={opinionCount}
          onPress={() => onChooseWork(work)}
        />
      ))}
    </View>
  );
}

export function CrearView({
  mode,
  screenStatus,
  online,
  spotifyStatus,
  onConnectSpotify,
  onRetrySpotify,
  work,
  text,
  rating,
  canSubmit,
  alreadyOpined,
  submitError,
  submitErrorMessage = null,
  fieldError = null,
  submitting = false,
  maxOpinionLength = MAX_OPINION_LENGTH,
  serviceAvailable,
  serviceRetrying = false,
  onRetryService,
  searchVisible,
  query,
  searchStatus,
  results,
  onChangeQuery,
  onClearQuery,
  onToggleSearch,
  onChooseWork,
  onSearchRetry,
  sampleWorks,
  onPublish,
  onSave,
  onCancel,
  onEditExisting,
  onClearRating,
  onRate,
  onChangeText,
  onRetryLoad,
}: CrearViewProps) {
  const theme = useTheme();
  const isEdit = mode === "edit";
  const showPicker = !isEdit && (work === null || searchVisible);
  const selectedOpinionCount =
    work === null
      ? 0
      : (sampleWorks.find((sample) => sample.work.workId === work.workId)
          ?.opinionCount ?? 0);
  const submitLabel = submitting
    ? "Enviando…"
    : isEdit
      ? "Guardar"
      : "Publicar";
  const submit = isEdit ? onSave : onPublish;
  const counterFrom = maxOpinionLength - 100;
  const showServiceOffline = serviceAvailable === false || serviceRetrying;

  return (
    <View testID="crear-view" style={styles.fill}>
      <CrearHeader title={isEdit ? "Editar opinión" : "Crear"} onCancel={onCancel} />

      <ScrollView
        testID="crear-scroll"
        style={styles.fill}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { padding: theme.space[4], paddingBottom: theme.space[8], gap: theme.space[4] },
        ]}
      >
        {showServiceOffline ? (
          <OfflineBanner
            available={false}
            retrying={serviceRetrying}
            readOnly
            onRetry={onRetryService}
          />
        ) : online ? null : (
          <OfflineBanner message={isEdit ? undefined : CREAR_OFFLINE_MESSAGE} />
        )}

        {screenStatus === "loading" ? (
          <View testID="crear-loading" style={{ gap: theme.space[3] }}>
            <Skeleton shape="header" count={1} />
            <Skeleton shape="card" count={2} />
          </View>
        ) : screenStatus === "loadError" ? (
          <ErrorState
            message="No pudimos cargar tu opinión."
            retryLabel="Reintentar"
            onRetry={onRetryLoad}
          />
        ) : (
          <>
            <View style={{ gap: theme.space[3] }}>
              {sectionTitle(theme, "Obra")}

              {showPicker ? (
                spotifyStatus === "connected" ? (
                  <SearchBranch
                    query={query}
                    searchStatus={searchStatus}
                    results={results}
                    onChangeQuery={onChangeQuery}
                    onClearQuery={onClearQuery}
                    onSearchRetry={onSearchRetry}
                    onChooseWork={onChooseWork}
                  />
                ) : (
                  <SampleBranch
                    sampleWorks={sampleWorks}
                    spotifyStatus={spotifyStatus}
                    onConnect={onConnectSpotify}
                    onRetry={onRetrySpotify}
                    onChooseWork={onChooseWork}
                  />
                )
              ) : work === null ? null : (
                <SelectedWorkRow
                  work={work}
                  opinionCount={selectedOpinionCount}
                  canChange={!isEdit}
                  onChange={onToggleSearch}
                />
              )}

              {fieldError?.field.startsWith("work") ? (
                <Text
                  testID="crear-work-error"
                  accessibilityRole="alert"
                  style={[theme.type.caption, { color: theme.colors.error }]}
                >
                  {fieldError.message}
                </Text>
              ) : null}
            </View>

            <View style={{ gap: theme.space[2] }}>
              {sectionTitle(theme, "Tu opinión")}
              <MultilineField
                label=""
                testID="crear-text"
                value={text}
                onChangeText={onChangeText}
                placeholder="Escribe lo que piensas…"
                maxLength={maxOpinionLength}
                counterFrom={counterFrom}
                error={fieldError?.field === "text" ? fieldError.message : undefined}
              />
            </View>

            <View style={{ gap: theme.space[2] }}>
              {sectionTitle(theme, "Valoración")}
              <RatingInput value={rating} onChange={onRate} disabled={submitting} />
              {fieldError?.field === "rating" ? (
                <Text
                  testID="crear-rating-error"
                  accessibilityRole="alert"
                  style={[theme.type.caption, { color: theme.colors.error }]}
                >
                  {fieldError.message}
                </Text>
              ) : null}
              {rating > 0 ? (
                <TextButton
                  label="Quitar valoración"
                  testID="crear-clear-rating"
                  onPress={onClearRating}
                />
              ) : null}
            </View>

            {alreadyOpined && !isEdit ? (
              <View style={{ gap: theme.space[2] }}>
                <Text
                  testID="crear-already-opined"
                  style={[theme.type.body, { color: theme.colors.text }]}
                >
                  Ya opinaste sobre esta obra.
                </Text>
                <PrimaryButton
                  label="Editar mi opinión"
                  testID="crear-edit-existing"
                  onPress={onEditExisting}
                />
              </View>
            ) : (
              <View style={{ gap: theme.space[3] }}>
                {submitError === null ? null : (
                  <ErrorState
                    message={
                      submitErrorMessage ??
                      (submitError === "publish"
                        ? "No pudimos publicar tu opinión."
                        : "No pudimos guardar los cambios.")
                    }
                    retryLabel="Reintentar"
                    onRetry={submit}
                  />
                )}
                <PrimaryButton
                  label={submitLabel}
                  testID="crear-submit"
                  disabled={!canSubmit || submitting || serviceAvailable === false}
                  onPress={submit}
                />
              </View>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
  },
});
