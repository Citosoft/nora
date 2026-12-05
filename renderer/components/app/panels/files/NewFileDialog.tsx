import { useId, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { FilePlus, LoaderCircle } from "lucide-react";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { resolveNewWorkspaceFilePath, suggestNewFileFolder } from "@/components/app/logic/newWorkspaceFile";
import type { NewFileDialogProps } from "@/components/app/types/newWorkspaceFile.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Asks which folder a new file goes in and what it is called, then creates and opens it. */
export function NewFileDialog({ files, activePath, onClose }: NewFileDialogProps) {
  const folderListId = useId();
  const [folder, setFolder] = useState(() => suggestNewFileFolder(activePath));
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const create = async (): Promise<void> => {
    if (busy) return;
    const target = resolveNewWorkspaceFilePath({ folder, name, existingFilePaths: files.paths, existingDirectoryPaths: files.directoryPaths });
    if (!target.ok) {
      setError(target.message);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await files.onCreateFile(target.path);
      files.onOpenFile(target.path);
      onClose();
    } catch (cause) {
      setError(readIpcErrorMessage(cause, "The file could not be created. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return <Dialog.Root open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[30000] bg-background/70 backdrop-blur-sm" />
      <Dialog.Content className="fixed left-1/2 top-1/2 z-[30001] w-[min(480px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-lg border bg-card shadow-panel outline-none">
        <form onSubmit={(event) => { event.preventDefault(); void create(); }} aria-busy={busy}>
          <div className="space-y-4 p-6">
            <Dialog.Title className="flex items-center gap-2 text-lg font-semibold"><FilePlus className="size-5 text-muted-foreground" aria-hidden="true" />New file</Dialog.Title>
            <Dialog.Description className="text-sm text-muted-foreground">Choose where the file goes and what it’s called. It opens once it’s created.</Dialog.Description>
            <label className="block space-y-2 text-sm">
              <span className="font-medium">Folder</span>
              <Input value={folder} onChange={(event) => { setFolder(event.target.value); setError(null); }} list={folderListId}
                placeholder="Project root" disabled={busy} autoComplete="off" spellCheck={false} />
              <datalist id={folderListId}>{files.directoryPaths.map((path) => <option key={path} value={path} />)}</datalist>
            </label>
            <p className="-mt-2 text-xs text-muted-foreground">Leave empty for the project root. Folders that don’t exist yet are created.</p>
            <label className="block space-y-2 text-sm">
              <span className="font-medium">File name</span>
              <Input autoFocus value={name} onChange={(event) => { setName(event.target.value); setError(null); }}
                placeholder="new-file.ts" maxLength={255} disabled={busy} required autoComplete="off" spellCheck={false} />
            </label>
            {error && <p role="alert" className="break-words text-sm text-destructive">{error}</p>}
          </div>
          <div className="flex justify-end gap-2 border-t px-6 py-4">
            <Dialog.Close asChild><Button type="button" variant="ghost" disabled={busy}>Cancel</Button></Dialog.Close>
            <Button type="submit" disabled={!name.trim() || busy}>{busy && <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />}{busy ? "Creating…" : "Create file"}</Button>
          </div>
        </form>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
