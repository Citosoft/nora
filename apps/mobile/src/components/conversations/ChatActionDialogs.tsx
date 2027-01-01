import type { ChatActionDialogsProps } from "@/types/chatActions.types";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { TextField } from "@/components/common/TextField";

const titleMaxLength = 200;

export function ChatActionDialogs({ renaming, title, onTitle, onRename, onCancelRename, busy, error, failed, onDismissFailure }: ChatActionDialogsProps) {
  return (
    <>
      <ConfirmDialog visible={renaming !== null} title="Rename chat" message="The new name shows on your computer too." confirmLabel="Save" busy={busy} error={error}
        onConfirm={onRename} onCancel={onCancelRename}>
        <TextField label="Name" hideLabel value={title} onChangeText={onTitle} maxLength={titleMaxLength} autoFocus returnKeyType="done" onSubmitEditing={onRename} />
      </ConfirmDialog>
      <ConfirmDialog visible={failed && renaming === null} title="Couldn't update this chat" message={error ?? "Try again."} confirmLabel="OK"
        onConfirm={onDismissFailure} onCancel={onDismissFailure} />
    </>
  );
}
