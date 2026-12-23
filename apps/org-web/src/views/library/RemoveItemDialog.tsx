import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToaster } from "@/context/toasts";
import { useOrgAction } from "@/hooks/useOrgAction";
import type { RemoveItemDialogProps } from "@/types/library.types";

export function RemoveItemDialog({ client, orgId, item, onRemoved, onClose }: RemoveItemDialogProps) {
  const { notify } = useToaster();
  const { busy, error, perform } = useOrgAction();
  const remove = async (): Promise<void> => {
    if (!await perform(async (signal) => { await client.run({ kind: "remove-library-item", orgId, itemId: item.id }, signal); })) return;
    notify(`${item.name} removed`);
    onRemoved();
  };
  return <ConfirmDialog title={`Remove ${item.name}?`} description="Every version is deleted from the library and this can’t be undone. Members who already installed it keep their local copy."
    confirmLabel="Remove from library" busy={busy} error={error} onConfirm={() => void remove()} onClose={onClose} />;
}
