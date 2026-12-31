import { FolderPlus, GitBranch, LoaderCircle } from "lucide-react";
import { RemoteFolderBrowser } from "@/components/app/dialogs/RemoteFolderBrowser";
import { useAddRemoteWorkspace } from "@/components/app/hooks/useAddRemoteWorkspace";
import { ProjectDialogFrame } from "@/components/app/shared/ProjectDialogFrame";
import type { AddRemoteWorkspaceDialogProps } from "@/components/app/types/remoteRuntimes.types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Adds a workspace on another computer. Mount it only while it is open, so each time starts afresh. */
export function AddRemoteWorkspaceDialog({ computer, onClose }: AddRemoteWorkspaceDialogProps) {
  const { source, chooseSource, repository, setRepository, browser, progress, error, cancelling, addFolder, cloneInto, cancelClone } = useAddRemoteWorkspace(computer.runtimeId, onClose);
  const busy = progress !== null;
  const cloning = source === "clone";
  const folder = browser.listing?.currentPath;
  const ready = !busy && !browser.loading && folder !== undefined && (!cloning || repository.trim() !== "");
  return <ProjectDialogFrame open onOpenChange={(open) => { if (!open) onClose(); }} busy={busy} wide title={`Add workspace on ${computer.name}`}
    description={cloning ? `The repository is cloned on ${computer.name}, using the Git sign-in set up there.` : `Choose a folder on ${computer.name} for agents to work in.`}>
    <form className="flex min-h-0 flex-1 flex-col" onSubmit={(event) => {
      event.preventDefault();
      if (ready) void (cloning ? cloneInto(folder) : addFolder(folder));
    }}>
      <fieldset disabled={busy} className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden px-5 pb-5">
        <Tabs value={source} onValueChange={(next) => chooseSource(next === "clone" ? "clone" : "folder")}>
          <TabsList aria-label="Where the workspace comes from">
            <TabsTrigger value="folder" disabled={busy}>Choose folder</TabsTrigger>
            <TabsTrigger value="clone" disabled={busy}>Clone repository</TabsTrigger>
          </TabsList>
        </Tabs>
        {cloning && <label className="space-y-1.5 text-xs font-medium"><span>Repository</span>
          <Input value={repository} onChange={(event) => setRepository(event.target.value)} placeholder="https://github.com/owner/repo or owner/repo" autoFocus spellCheck={false} className="h-9 text-xs font-normal" />
          <span className="block pt-1.5">Clone into</span></label>}
        <RemoteFolderBrowser browser={browser} label={computer.name} onSelect={cloning ? undefined : (path) => void addFolder(path)} />
        {error && <p role="alert" className="shrink-0 rounded-md bg-destructive/10 px-3 py-2.5 text-xs leading-5 text-destructive">{error}</p>}
      </fieldset>
      <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-muted/30 px-5 py-3">
        <p role="status" className="min-w-0 truncate text-xs text-muted-foreground">{cancelling ? "Cancelling…" : progress ?? folder}</p>
        <div className="flex shrink-0 items-center gap-2">
          <Button type="button" variant="ghost" size="sm" disabled={busy && (!cloning || cancelling)} onClick={busy ? cancelClone : onClose}>{busy && cloning ? "Cancel clone" : "Cancel"}</Button>
          <Button type="submit" size="sm" disabled={!ready}>
            {busy ? <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" /> : cloning ? <GitBranch className="size-3.5" aria-hidden="true" /> : <FolderPlus className="size-3.5" aria-hidden="true" />}
            {cloning ? "Clone here" : "Add this folder"}
          </Button>
        </div>
      </div>
    </form>
  </ProjectDialogFrame>;
}
