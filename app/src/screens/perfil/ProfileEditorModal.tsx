/**
 * Modal de edición de perfil (`PATCH /users/me`, BR2.3, BR4.7, BR6.2).
 *
 * Valida en local con `validateProfilePatch` (`displayName` 1..40, `bio`
 * 1..300 o null, `avatarUrl` http/https <= 512 o null) y pinta cualquier `422`
 * del servicio bajo el campo responsable.
 */
import {
  MultilineField,
  PrimaryButton,
  TextButton,
  TextField,
  useTheme,
} from "@melodify/design-system";
import { useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, View } from "react-native";

import type { ApiResult, AppProfile } from "../../data/types";
import {
  MAX_BIO_CHARS,
  validateProfilePatch,
  type ProfilePatch,
} from "../../data/validators";

export interface ProfileEditorModalProps {
  visible: boolean;
  profile: {
    displayName: string;
    bio: string | null;
    avatarUrl: string | null;
  };
  onSave: (patch: ProfilePatch) => Promise<ApiResult<AppProfile>>;
  onClose: () => void;
}

export function ProfileEditorModal({
  visible,
  profile,
  onSave,
  onClose,
}: ProfileEditorModalProps) {
  if (!visible) {
    return null;
  }

  return (
    <ProfileEditorForm
      key={`${profile.displayName}|${profile.bio ?? ""}|${profile.avatarUrl ?? ""}`}
      profile={profile}
      onSave={onSave}
      onClose={onClose}
    />
  );
}

function ProfileEditorForm({
  profile,
  onSave,
  onClose,
}: Omit<ProfileEditorModalProps, "visible">) {
  const theme = useTheme();
  const [displayName, setDisplayName] = useState(profile.displayName);
  const [bio, setBio] = useState(profile.bio ?? "");
  const [avatarUrl, setAvatarUrl] = useState(profile.avatarUrl ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    displayName?: string;
    bio?: string;
    avatarUrl?: string;
    form?: string;
  }>({});

  function buildPatch(): ProfilePatch {
    const patch: ProfilePatch = {};
    if (displayName !== profile.displayName) {
      patch.displayName = displayName;
    }
    const nextBio = bio.trim() === "" ? null : bio;
    if (nextBio !== (profile.bio ?? null)) {
      patch.bio = nextBio;
    }
    const nextAvatar = avatarUrl.trim() === "" ? null : avatarUrl.trim();
    if (nextAvatar !== (profile.avatarUrl ?? null)) {
      patch.avatarUrl = nextAvatar;
    }
    return patch;
  }

  function applyError(field: string | undefined, message: string): void {
    if (field === "displayName") {
      setFieldErrors({ displayName: message });
    } else if (field === "bio") {
      setFieldErrors({ bio: message });
    } else if (field === "avatarUrl") {
      setFieldErrors({ avatarUrl: message });
    } else {
      setFieldErrors({ form: message });
    }
  }

  async function handleSave(): Promise<void> {
    if (submitting) {
      return;
    }

    const patch = buildPatch();
    const issue = validateProfilePatch(patch);
    if (issue !== null) {
      applyError(issue.field, issue.message);
      return;
    }

    setFieldErrors({});
    setSubmitting(true);

    try {
      const result = await onSave(patch);
      if (result.ok) {
        onClose();
        return;
      }

      applyError(result.field, result.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View
        testID="profile-editor-modal"
        style={[styles.backdrop, { backgroundColor: theme.colors.overlay }]}
      >
        <View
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
          <View style={styles.header}>
            <Text
              accessibilityRole="header"
              style={[theme.type.title2, { color: theme.colors.text }]}
            >
              Editar perfil
            </Text>
            <TextButton
              testID="profile-editor-cancel"
              label="Cancelar"
              onPress={onClose}
            />
          </View>

          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ gap: theme.space[3] }}
          >
            <TextField
              testID="profile-editor-display-name"
              label="Nombre visible"
              value={displayName}
              onChange={(next) => {
                setDisplayName(next);
                setFieldErrors({});
              }}
              error={fieldErrors.displayName}
            />

            <MultilineField
              testID="profile-editor-bio"
              label="Biografía"
              value={bio}
              onChangeText={(next) => {
                setBio(next);
                setFieldErrors({});
              }}
              placeholder="Cuéntanos qué escuchas…"
              maxLength={MAX_BIO_CHARS}
              counterFrom={MAX_BIO_CHARS - 50}
              error={fieldErrors.bio}
            />

            <TextField
              testID="profile-editor-avatar-url"
              label="URL del avatar"
              value={avatarUrl}
              onChange={(next) => {
                setAvatarUrl(next);
                setFieldErrors({});
              }}
              placeholder="https://..."
              autoCapitalize="none"
              error={fieldErrors.avatarUrl}
            />

            {fieldErrors.form !== undefined ? (
              <Text
                testID="profile-editor-error"
                accessibilityRole="alert"
                style={[theme.type.caption, { color: theme.colors.error }]}
              >
                {fieldErrors.form}
              </Text>
            ) : null}

            <PrimaryButton
              testID="profile-editor-save"
              label={submitting ? "Guardando…" : "Guardar"}
              disabled={submitting}
              onPress={() => {
                void handleSave();
              }}
            />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    padding: 16,
  },
  card: {
    maxHeight: "85%",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
