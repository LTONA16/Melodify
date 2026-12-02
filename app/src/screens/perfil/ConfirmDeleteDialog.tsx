/**
 * Diálogo de confirmación de borrado de cuenta (`DELETE /users/me`, NFR10.1 /
 * LFPDPPP): informa del plazo máximo de 30 días, pide confirmación explícita y
 * permite cancelar sin borrar si falla el servicio.
 */
import {
  PrimaryButton,
  TextButton,
  useTheme,
} from "@melodify/design-system";
import { useState } from "react";
import { Modal, StyleSheet, Text, View } from "react-native";

import type { ApiResult } from "../../data/types";

export interface ConfirmDeleteDialogProps {
  visible: boolean;
  onConfirm: () => Promise<ApiResult<void>>;
  onCancel: () => void;
}

export function ConfirmDeleteDialog({
  visible,
  onConfirm,
  onCancel,
}: ConfirmDeleteDialogProps) {
  const theme = useTheme();
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (!visible) {
    return null;
  }

  async function handleConfirm(): Promise<void> {
    if (submitting) {
      return;
    }

    setErrorMessage(null);
    setSubmitting(true);

    try {
      const result = await onConfirm();
      if (!result.ok) {
        setErrorMessage(result.message);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View
        testID="confirm-delete-dialog"
        style={[styles.backdrop, { backgroundColor: theme.colors.overlay }]}
      >
        <View
          accessibilityViewIsModal
          style={[
            styles.card,
            {
              backgroundColor: theme.colors.surfaceRaised,
              borderRadius: theme.radius.xl,
              padding: theme.space[4],
              gap: theme.space[3],
            },
          ]}
        >
          <Text
            accessibilityRole="header"
            style={[theme.type.title2, { color: theme.colors.text }]}
          >
            Eliminar cuenta
          </Text>

          <Text
            testID="confirm-delete-notice"
            style={[theme.type.bodySmall, { color: theme.colors.textSecondary }]}
          >
            Tu cuenta y tus datos personales se eliminarán y anonimizarán de forma
            definitiva en un plazo máximo de 30 días. Esta acción no se puede
            deshacer.
          </Text>

          {errorMessage !== null ? (
            <Text
              testID="confirm-delete-error"
              accessibilityRole="alert"
              style={[theme.type.caption, { color: theme.colors.error }]}
            >
              {errorMessage}
            </Text>
          ) : null}

          <View style={{ gap: theme.space[2] }}>
            <PrimaryButton
              testID="confirm-delete-confirm"
              label={submitting ? "Eliminando…" : "Confirmar eliminación"}
              disabled={submitting}
              onPress={() => {
                void handleConfirm();
              }}
            />

            <TextButton
              testID="confirm-delete-cancel"
              label="Cancelar"
              onPress={onCancel}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    padding: 20,
  },
  card: {
    maxWidth: 440,
    width: "100%",
    alignSelf: "center",
  },
});
