import { useState } from "react";
import { Modal, View } from "react-native";
import { ROUTINE_INSTRUCTION_MAX, ROUTINE_NAME_MAX } from "@shared/bots/routines/contracts";
import { errorMessage } from "@shared/remote-access/client/remoteRequestError";
import type { RoutineEditorProps, RoutineForm } from "@/types/routineEditor.types";
import { spacing } from "@/theme/tokens";
import { newRoutineForm, routineInputFromForm } from "@/state/routineForm";
import { useProjects } from "@/hooks/useProjects";
import { Banner } from "@/components/common/Banner";
import { Button } from "@/components/common/Button";
import { Inset } from "@/components/common/Inset";
import { KeyboardAvoidingArea } from "@/components/common/KeyboardAvoidingArea";
import { NavButton } from "@/components/common/NavButton";
import { Screen } from "@/components/common/Screen";
import { SectionHeader } from "@/components/common/SectionHeader";
import { TextField } from "@/components/common/TextField";
import { RoutineDelivery } from "./RoutineDelivery";
import { RoutineScheduleFields } from "./RoutineScheduleFields";

/** Creates a scheduled routine for a bot. Anything it does not offer, such as event triggers, can be asked for in the chat. */
export function RoutineEditor({ bot, session, onSaved, onAsk, onClose }: RoutineEditorProps) {
  const { state } = useProjects(session);
  const projects = state.status === "ready" ? state.value : state.status === "error" ? state.stale ?? [] : [];
  const ownWorkspace = bot.scope.kind === "workspace" ? bot.scope.workspaceId : null;
  const [form, setForm] = useState<RoutineForm>(() => newRoutineForm(ownWorkspace ?? "", new Date()));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const shown = { ...form, workspaceId: form.workspaceId || (projects.find(({ kind }) => kind === "personal") ?? projects[0])?.id || "" };
  const change = (patch: Partial<RoutineForm>): void => setForm((current) => ({ ...current, ...patch }));
  const close = (): void => { if (!saving) onClose(); };
  const save = async (): Promise<void> => {
    if (!shown.workspaceId) { setError(state.status === "error" ? state.message : "Loading this computer's workspaces. Try again in a moment."); return; }
    const result = routineInputFromForm(shown, bot.id, new Date());
    if (!result.ok) { setError(result.error); return; }
    setSaving(true);
    setError(null);
    try {
      await session.client.computerRoutines({ kind: "create", routine: result.input });
      onSaved();
    } catch (failure) { setError(errorMessage(failure)); setSaving(false); }
  };
  return <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close}>
    <KeyboardAvoidingArea><Screen title="New routine" leading={<NavButton label="Cancel" onPress={close} disabled={saving} />}
      trailing={<NavButton label="Create" prominent onPress={() => void save()} busy={saving} disabled={saving || !form.name.trim() || !form.instruction.trim()} />}>
      <View pointerEvents={saving ? "none" : "auto"} accessibilityState={{ busy: saving }} style={{ gap: spacing.lg }}>
        {error ? <Inset><Banner tone="danger" title="Couldn’t create the routine" message={error} /></Inset> : null}
        <Inset>
          <TextField label="Name" value={form.name} maxLength={ROUTINE_NAME_MAX} placeholder="Morning brief" onChangeText={(name) => change({ name })} />
          <TextField label={`What ${bot.name} should do`} value={form.instruction} multiline maxLength={ROUTINE_INSTRUCTION_MAX}
            placeholder="Summarise my new emails and list the ones that need a reply." onChangeText={(instruction) => change({ instruction })} />
        </Inset>
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="When" />
          <Inset><RoutineScheduleFields form={form} onChange={change} /></Inset>
        </View>
        <RoutineDelivery form={shown} workspaces={ownWorkspace ? [] : projects} onChange={change} />
        <Inset><Button label={`Ask ${bot.name} to set it up instead`} variant="ghost" onPress={onAsk} /></Inset>
      </View>
    </Screen></KeyboardAvoidingArea>
  </Modal>;
}
