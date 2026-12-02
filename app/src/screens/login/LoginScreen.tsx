/**
 * Login / Acceso (F2, WF-U5-02, BR1.3, BR1.5, BR2.3, BR6.1).
 *
 * Soporta los estados de `AuthGate`:
 * - `checking`: «Comprobando tu sesión…»
 * - `expired`: aviso «Tu sesión ha caducado. Vuelve a entrar.» conservando el handle
 * - `signedOut`: formulario limpio
 *
 * Errores:
 * - `401` bajo Contraseña (`Usuario o contraseña incorrectos`)
 * - `422` bajo el campo que nombra el servicio (`handle`, `password` o acción)
 * - `503` bajo el botón con «Reintentar» sin limpiar ningún campo
 */
import type {
  AppSession,
  SessionStatus,
  SignInResult,
} from "@melodify/app-session";
import {
  Banner,
  PrimaryButton,
  TextField,
  useTheme,
} from "@melodify/design-system";
import { useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

export type LoginError = "credentials" | "save" | null;

const CREDENTIALS_ERROR = "Usuario o contraseña incorrectos";
const SAVE_ERROR = "No pudimos guardar tu sesión. Inténtalo de nuevo.";
const EXPIRED_MESSAGE = "Tu sesión ha caducado. Vuelve a entrar.";
const CHECKING_MESSAGE = "Comprobando tu sesión…";

export interface LoginScreenProps {
  session: Pick<AppSession, "signIn">;
  onSignedIn: () => void;
  sessionStatus?: SessionStatus;
  initialHandle?: string;
}

export function LoginScreen({
  session,
  onSignedIn,
  sessionStatus = "signedOut",
  initialHandle = "",
}: LoginScreenProps) {
  const theme = useTheme();
  const [handle, setHandle] = useState(initialHandle);
  const [prevInitialHandle, setPrevInitialHandle] = useState(initialHandle);
  if (initialHandle !== prevInitialHandle) {
    setPrevInitialHandle(initialHandle);
    if (initialHandle !== "" && handle === "") {
      setHandle(initialHandle);
    }
  }
  const [password, setPassword] = useState("");
  const [error, setError] = useState<LoginError>(null);
  const [handleError, setHandleError] = useState<string | undefined>(undefined);
  const [passwordError, setPasswordError] = useState<string | undefined>(
    undefined,
  );
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);

  const isChecking = sessionStatus === "checking";
  const isExpired = sessionStatus === "expired";
  const canSubmit =
    !isChecking && handle.length > 0 && password.length > 0 && !submitting;

  function applyResultError(result: Exclude<SignInResult, { code: 200 }>): void {
    if (result.code === 401) {
      setError("credentials");
      setPasswordError(CREDENTIALS_ERROR);
      return;
    }

    if (result.code === 422) {
      if (result.field === "handle") {
        setHandleError(result.message);
        return;
      }
      if (result.field === "password") {
        setPasswordError(result.message);
        return;
      }
      setError("save");
      setFormError(result.message);
      return;
    }

    setError("save");
    setFormError(SAVE_ERROR);
  }

  async function submit(): Promise<void> {
    if (!canSubmit) {
      return;
    }

    Keyboard.dismiss();
    setError(null);
    setHandleError(undefined);
    setPasswordError(undefined);
    setFormError(undefined);
    setSubmitting(true);

    try {
      const result = await session.signIn({ handle, password });

      if (result.code === 200) {
        onSignedIn();
        return;
      }

      applyResultError(result);
    } finally {
      setSubmitting(false);
    }
  }

  const displayedPasswordError =
    passwordError ?? (error === "credentials" ? CREDENTIALS_ERROR : undefined);
  const displayedFormError =
    formError ?? (error === "save" ? SAVE_ERROR : undefined);

  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        testID="login-screen"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { padding: theme.space[5], gap: theme.space[5] },
        ]}
      >
        <View style={{ gap: theme.space[1] }}>
          <Text
            accessibilityRole="header"
            style={[theme.type.display, { color: theme.colors.text }]}
          >
            Melodify
          </Text>
          <Text
            style={[theme.type.body, { color: theme.colors.textSecondary }]}
          >
            Opiniones sobre música
          </Text>
        </View>

        {isChecking ? (
          <View testID="login-checking-banner" accessibilityRole="progressbar">
            <Text
              style={[theme.type.bodySmall, { color: theme.colors.textSecondary }]}
            >
              {CHECKING_MESSAGE}
            </Text>
          </View>
        ) : null}

        {isExpired ? (
          <View testID="login-expired-banner">
            <Banner message={EXPIRED_MESSAGE} />
          </View>
        ) : null}

        <View style={{ gap: theme.space[3] }}>
          <TextField
            testID="login-handle"
            label="Usuario"
            value={handle}
            onChange={(next) => {
              setHandle(next);
              setHandleError(undefined);
            }}
            placeholder="demo"
            autoCapitalize="none"
            autoFocus={!isExpired}
            error={handleError}
          />

          <TextField
            testID="login-password"
            label="Contraseña"
            value={password}
            onChange={(next) => {
              setPassword(next);
              setPasswordError(undefined);
              if (error === "credentials") {
                setError(null);
              }
            }}
            secureTextEntry
            error={displayedPasswordError}
          />
        </View>

        <View style={{ gap: theme.space[2] }}>
          <PrimaryButton
            testID="login-submit"
            label={error === "save" ? "Reintentar" : "Entrar"}
            onPress={() => {
              void submit();
            }}
            disabled={!canSubmit}
          />

          {displayedFormError !== undefined ? (
            <Text
              testID="login-save-error"
              accessibilityRole="alert"
              style={[theme.type.caption, { color: theme.colors.error }]}
            >
              {displayedFormError}
            </Text>
          ) : null}
        </View>

        <Text
          testID="login-demo-hint"
          style={[theme.type.caption, { color: theme.colors.textMuted }]}
        >
          Demo: usuario y contraseña: demo
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: {
    flex: 1,
  },
  content: {
    justifyContent: "center",
    flexGrow: 1,
  },
});
