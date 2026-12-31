import { useRef, useState } from "react";
import { Modal, View } from "react-native";
import { BOT_NAME_MAX, BOT_ROLE_MAX, BOT_INSTRUCTIONS_MAX } from "@shared/bots/contracts";
import { saveRemoteBotSchema } from "@shared/remote-access/management";
import type { BotEditorProps } from "@/types/botSettings.types";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";
import { KeyboardAvoidingArea } from "@/components/common/KeyboardAvoidingArea";
import { Screen } from "@/components/common/Screen";
import { Inset } from "@/components/common/Inset";
import { TextField } from "@/components/common/TextField";
import { ListSection } from "@/components/common/ListSection";
import { ListRow } from "@/components/common/ListRow";
import { NavButton } from "@/components/common/NavButton";
import { Banner } from "@/components/common/Banner";
import { BotAvatarOptions, BotAvatarStage } from "./BotAvatarControls";
import { spacing } from "@/theme/tokens";
import { useTheme } from "@/hooks/useTheme";

export function BotEditor({ initial, projects, onSave, onClose }: BotEditorProps) {
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const { colors } = useTheme();
  const close = (): void => { if (!pending.current) onClose(); };
  const save = async (): Promise<void> => {
    if (pending.current) return;
    const parsed = saveRemoteBotSchema.safeParse(draft);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Check the bot details."); return; }
    pending.current = true;
    setSaving(true);
    setError(null);
    try { await onSave(parsed.data); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { pending.current = false; setSaving(false); }
  };
  const creating = initial.revision === null;
  /** A new bot needs only a name; the rest is a tap away. */
  const [detailed, setDetailed] = useState(!creating);
  const fields = <>
    <TextField label="Role" value={draft.role} maxLength={BOT_ROLE_MAX} onChangeText={(role) => setDraft({ ...draft, role })} />
    <TextField label="Instructions" value={draft.instructions} multiline maxLength={BOT_INSTRUCTIONS_MAX}
      onChangeText={(instructions) => setDraft({ ...draft, instructions })} />
  </>;
  const availability = creating ? <ListSection header="Availability" footer="New bots use this computer’s default model. Workspace bots are private to you.">
          <ListRow title="Every workspace" accessory={draft.scope.kind === "global" ? "checkmark" : "none"}
            onPress={() => setDraft({ ...draft, scope: { kind: "global" } })} />
          {projects.map((project) => <ListRow key={project.id} title={project.name}
            accessory={draft.scope.kind === "workspace" && draft.scope.workspaceId === project.id ? "checkmark" : "none"}
            onPress={() => setDraft({ ...draft, scope: { kind: "workspace", workspaceId: project.id, storage: "private" } })} />)}
        </ListSection> : <ListSection footer="The bot’s model, permissions, connections, and availability are preserved.">
          <ListRow title="Availability" value={draft.scope.kind === "global" ? "Every workspace" : projects.find((project) => draft.scope.kind === "workspace" && project.id === draft.scope.workspaceId)?.name ?? "Workspace"} />
        </ListSection>;
  return <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
    <KeyboardAvoidingArea><Screen title={creating ? "New bot" : "Edit bot"}
      leading={<NavButton label="Cancel" onPress={close} disabled={saving} />}
      trailing={<NavButton label={creating ? "Create" : "Save"} prominent onPress={() => void save()} busy={saving} disabled={saving || !draft.name.trim()} />}>
      <View pointerEvents={saving ? "none" : "auto"} accessibilityState={{ busy: saving }} style={{ gap: spacing.lg, backgroundColor: colors.background }}>
        {error ? <Inset><Banner tone="danger" title="Couldn’t save bot" message={error} /></Inset> : null}
        <BotAvatarStage avatar={draft.avatar} name={draft.name.trim() || "New bot"} onChange={(avatar) => setDraft({ ...draft, avatar })} />
        <Inset>
          <TextField label="Name" value={draft.name} maxLength={BOT_NAME_MAX} onChangeText={(name) => setDraft({ ...draft, name })} />
          {creating ? null : fields}
        </Inset>
        <BotAvatarOptions avatar={draft.avatar} onChange={(avatar) => setDraft({ ...draft, avatar })} />
        {creating && detailed ? <Inset>{fields}</Inset> : null}
        {detailed ? availability : <ListSection><ListRow title="Add a role and instructions" subtitle="Optional. You can also just tell the bot in its chat." icon="create-outline" onPress={() => setDetailed(true)} /></ListSection>}
      </View>
    </Screen></KeyboardAvoidingArea>
  </Modal>;
}
