import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ModalProps } from "@/types/ui.types";

export function Modal({ title, description, onClose, children }: ModalProps) {
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="overlay" />
        <Dialog.Content className="modal" {...(description ? {} : { "aria-describedby": undefined })}>
          <header>
            <Dialog.Title>{title}</Dialog.Title>
            {description && <Dialog.Description>{description}</Dialog.Description>}
          </header>
          {children}
          <Dialog.Close className="icon-button modal-close" aria-label="Close"><X size={16} aria-hidden="true" /></Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
