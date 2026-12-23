import { Modal } from "@/components/Modal";
import type { CreateOrgDialogProps } from "@/types/org.types";
import { CreateOrgForm } from "./CreateOrgForm";

export function CreateOrgDialog({ client, onCreated, onClose }: CreateOrgDialogProps) {
  return (
    <Modal title="Create organisation" description="You become its owner and can invite people straight away." onClose={onClose}>
      <CreateOrgForm client={client} onCreated={onCreated} onCancel={onClose} />
    </Modal>
  );
}
