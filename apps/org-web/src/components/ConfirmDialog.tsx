import type { ConfirmDialogProps } from "@/types/ui.types";
import { Modal } from "./Modal";

export function ConfirmDialog({ title, description, confirmLabel, busy, error, confirmDisabled = false, onConfirm, onClose, children }: ConfirmDialogProps) {
  return (
    <Modal title={title} description={description} onClose={() => { if (!busy) onClose(); }}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); onConfirm(); }}>
        {children}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="button" disabled={busy} onClick={onClose}>Cancel</button>
          <button type="submit" className="button danger" disabled={busy || confirmDisabled}>{confirmLabel}</button>
        </div>
      </form>
    </Modal>
  );
}
