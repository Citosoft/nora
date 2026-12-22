import { useEffect, useState } from "react";
import type { ChatActionsProps, ChatActionTarget } from "@/types/chatActions.types";
import type { ActionSheetOption } from "@/types/listUi.types";
import { useConversationUpdate } from "@/hooks/useConversationUpdate";
import { ActionSheet } from "@/components/common/ActionSheet";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { TextField } from "@/components/common/TextField";

const titleMaxLength = 200;

/** Rename and archive for one chat, from its title or a long press in the chat list. */
export function ChatActions({ session, target, onClose }: ChatActionsProps) {
  const { update, busy, error, clearError } = useConversationUpdate(session);
  const [renaming, setRenaming] = useState<ChatActionTarget | null>(null);
  const [failed, setFailed] = useState(false);
  const [title, setTitle] = useState("");
  useEffect(() => { if (renaming) setTitle(renaming.conversation.title); }, [renaming]);

  const run = async (conversationId: string, kind: "archive" | "unarchive"): Promise<void> => { setFailed(!await update(conversationId, { kind })); };
  const rename = async (): Promise<void> => {
    const next = title.trim();
    if (!renaming || !next) return;
    if (next === renaming.conversation.title || await update(renaming.conversation.id, { kind: "rename", title: next })) setRenaming(null);
  };
  const optionsFor = ({ conversation, busy: working }: ChatActionTarget): ActionSheetOption[] => [
    { afterDismiss: true, label: "Rename", icon: "pencil-outline", onPress: () => { clearError(); setRenaming({ conversation, busy: working }); } },
    ...(conversation.archivedAt ? [{ label: "Unarchive", icon: "arrow-undo-outline" as const, afterDismiss: true, onPress: () => void run(conversation.id, "unarchive") }]
      : working ? [] : [{ label: "Archive", icon: "archive-outline" as const, afterDismiss: true, onPress: () => void run(conversation.id, "archive") }])
  ];
  return (
    <>
      <ActionSheet visible={target !== null} title={target?.conversation.title} onClose={onClose} options={target ? optionsFor(target) : []}
        message={target?.busy && !target.conversation.archivedAt ? "You can archive this chat once its task has finished." : undefined} />
      <ConfirmDialog visible={renaming !== null} title="Rename chat" message="The new name shows on your computer too." confirmLabel="Save" busy={busy} error={error}
        onConfirm={() => void rename()} onCancel={() => setRenaming(null)}>
        <TextField label="Name" hideLabel value={title} onChangeText={setTitle} maxLength={titleMaxLength} autoFocus returnKeyType="done" onSubmitEditing={() => void rename()} />
      </ConfirmDialog>
      <ConfirmDialog visible={failed && renaming === null} title="Couldn't update this chat" message={error ?? "Try again."} confirmLabel="OK"
        onConfirm={() => setFailed(false)} onCancel={() => setFailed(false)} />
    </>
  );
}
