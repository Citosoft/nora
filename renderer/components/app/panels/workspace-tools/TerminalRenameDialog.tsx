import { useEffect, useState } from "react";
import type { TerminalRenameDialogProps } from "@/components/app/types/workspaceToolSurfaces.types";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

export function TerminalRenameDialog({ terminal, onClose, onRename }: TerminalRenameDialogProps) {
  const [name, setName] = useState(terminal?.name ?? "");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setName(terminal?.name ?? "");
    setError(null);
  }, [terminal?.id, terminal?.name]);

  if (!terminal) {
    return null;
  }

  const save = async (): Promise<void> => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Enter a terminal name.");
      return;
    }
    try {
      await onRename(terminal.id, trimmed);
      onClose();
    } catch {
      setError("Terminal could not be renamed.");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent headerTitle="Rename terminal" onClose={onClose}>
        <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
          <DialogBody>
            <Input autoFocus aria-label="Terminal name" value={name} onChange={(event) => setName(event.target.value)} />
            {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit">Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
