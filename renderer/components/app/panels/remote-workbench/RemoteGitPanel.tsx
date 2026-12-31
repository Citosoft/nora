import { useState } from "react";
import { ArrowDown, ArrowUp, Undo2 } from "lucide-react";
import { commitSubtitle, discardChangePrompt, formatCommitTimestamp } from "@/components/app/logic/changeEntryPresentation";
import { ChangedFileRow } from "@/components/app/panels/changes-panel/ChangedFileRow";
import { CommitComposer } from "@/components/app/panels/changes-panel/CommitComposer";
import { CommitHistoryRow } from "@/components/app/panels/changes-panel/CommitHistoryRow";
import { SidebarIconAction } from "@/components/app/panels/changes-panel/SidebarIconAction";
import { SidebarSectionHeader } from "@/components/app/panels/changes-panel/SidebarSectionHeader";
import { BranchCheckoutMenu } from "@/components/app/shared/BranchCheckoutMenu";
import type { ChangedFile, RemoteGitPanelProps } from "@/components/app/types/remoteWorkbench.types";
import { Button } from "@/components/ui/button";

const plural = (count: number, noun: string): string => `${count} ${noun}${count === 1 ? "" : "s"}`;

/** Changes, commits and branches of a checkout on another computer. Diffs open in the center. */
export function RemoteGitPanel({ remote, git, files }: RemoteGitPanelProps) {
  const { workspaceId, workbench, bench, online } = remote;
  const [message, setMessage] = useState("");
  /** Files left out of the next commit, so ones changed later are included. */
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [discarding, setDiscarding] = useState<string | null>(null);
  const [showCommits, setShowCommits] = useState(true);
  const [showFiles, setShowFiles] = useState(true);
  const { commit, gitAction, gitError } = bench;
  const busy = gitAction !== null || !online;
  const included = files.filter((file) => !excluded.has(file.path));
  const canCommit = !busy && included.length > 0 && message.trim() !== "";
  const shown = commit ? commit.files : files;
  const active = bench.documents.find((document) => document.id === bench.activeDocumentId);
  const additions = shown?.reduce((total, file) => total + file.additions, 0) ?? 0;
  const deletions = shown?.reduce((total, file) => total + file.deletions, 0) ?? 0;

  const submit = async (): Promise<void> => {
    if (canCommit && await workbench.commitChanges(workspaceId, message.trim(), included.map((file) => file.path))) { setMessage(""); setExcluded(new Set()); }
  };
  const toggle = (path: string): void => setExcluded((current) => {
    const next = new Set(current);
    if (!next.delete(path)) next.add(path);
    return next;
  });
  const discard = async (file: ChangedFile): Promise<void> => {
    if (busy || !window.confirm(discardChangePrompt(file))) return;
    setDiscarding(file.path);
    await workbench.discard(workspaceId, file.path);
    setDiscarding(null);
  };

  return <>
    <div className="shrink-0">
      <div className="flex min-w-0 items-center gap-2 px-4 py-2 text-xs">
        <BranchCheckoutMenu activeBranch={git.branch} checkoutableBranches={git.branches.filter((branch) => branch !== git.branch)} isCheckingOut={gitAction === "switch-branch"}
          blockedReason={!online ? "This computer is not connected." : commit ? "Return to the working tree first." : files.length ? "Commit or discard changes before switching branches." : null}
          onCheckout={(branch) => { void workbench.switchBranch(workspaceId, branch); }} triggerClassName="border-transparent bg-muted/60 hover:bg-muted" />
        <span className="min-w-0 flex-1 truncate text-right text-muted-foreground">{commit ? `${plural(shown?.length ?? 0, "file")} in ${commit.entry.shortHash}` : files.length ? plural(files.length, "changed file") : "Working tree clean"}</span>
        {additions || deletions ? <span className="flex shrink-0 items-center gap-1.5 text-[10px] tabular-nums" title={`${additions} additions, ${deletions} deletions`}>
          <span className="text-emerald-500">+{additions}</span><span className="text-destructive">−{deletions}</span></span> : null}
      </div>
      <div className="space-y-2 border-t border-border/50 px-4 pt-3">
        {commit ? <>
          <div className="rounded-xl border border-border/70 bg-background/60 p-3">
            <p className="break-words text-[11.5px] font-medium leading-snug">{commit.entry.subject}</p>
            <p className="mt-0.5 break-words text-[10px] text-muted-foreground">{commitSubtitle(commit.entry)}</p>
          </div>
          <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs text-muted-foreground" onClick={() => { void workbench.inspectCommit(workspaceId, null); }}>
            <Undo2 className="size-3.5" aria-hidden="true" />Back to working tree</Button>
        </> : <CommitComposer message={message} committing={gitAction === "commit"} canCommit={canCommit} selectionLabel={`${included.length} of ${plural(files.length, "file")}`} ai={null}
          onMessageChange={setMessage} onCommit={() => { void submit(); }}
          actions={<>
            <SidebarIconAction label={git.behind ? `Pull ${plural(git.behind, "remote commit")}` : "No remote changes to pull"} icon={<ArrowDown className="size-3.5" aria-hidden="true" />}
              count={git.behind} busy={gitAction === "pull"} disabled={busy || !git.upstream} onClick={() => { void workbench.pull(workspaceId); }} />
            <SidebarIconAction label={git.ahead ? `Push ${plural(git.ahead, "local commit")}` : git.upstream ? "No local commits to push" : "Push this branch"} icon={<ArrowUp className="size-3.5" aria-hidden="true" />}
              count={git.ahead} busy={gitAction === "push"} disabled={busy || (git.ahead === 0 && git.upstream !== null)} onClick={() => { void workbench.push(workspaceId); }} />
          </>} />}
        {gitError && <p role="alert" className="whitespace-pre-wrap break-words text-xs text-destructive">{gitError}</p>}
      </div>
      <SidebarSectionHeader title="Recent commits" count={git.commits.length} collapse={{ collapsed: !showCommits, onToggle: () => setShowCommits((open) => !open) }} />
      {showCommits && <div className="max-h-48 overflow-auto px-2 pb-1 pt-1">
        {git.commits.map((entry) => <CommitHistoryRow key={entry.hash} entry={entry} timestamp={formatCommitTimestamp(entry.authoredAt)} selected={commit?.entry.hash === entry.hash}
          onInspect={() => { if (online) void workbench.inspectCommit(workspaceId, entry); }} />)}
        {!git.commits.length && <p className="px-2 py-2 text-xs text-muted-foreground">No commit history available.</p>}
      </div>}
    </div>
    {shown?.length ? <div className="min-h-0 flex-1 overflow-auto border-t border-border/50 pb-3">
      <SidebarSectionHeader title={commit ? "Files in commit" : "Changes"} count={shown.length} collapse={{ collapsed: !showFiles, onToggle: () => setShowFiles((open) => !open) }}
        actions={!commit && <Button variant="ghost" size="sm" className="h-6 px-1.5 text-[10px] font-normal text-muted-foreground"
          onClick={() => setExcluded(excluded.size ? new Set() : new Set(files.map((file) => file.path)))}>{excluded.size ? "Select all" : "Select none"}</Button>} />
      {showFiles && <div className="px-2 pt-1">
        {shown.map((file) => <ChangedFileRow key={file.path} change={{ ...file, diff: "" }} selected={active?.kind === "diff" && active.path === file.path} annotationCount={0}
          workingTree={commit ? null : { included: !excluded.has(file.path), discarding: discarding === file.path, onToggleIncluded: () => toggle(file.path),
            onDiscard: () => { void discard(file); }, onEdit: () => workbench.openFile(workspaceId, file.path) }}
          onSelect={() => workbench.openDiff(workspaceId, file)} />)}
      </div>}
    </div> : <p className="border-t border-border/50 px-4 py-8 text-center text-xs text-muted-foreground">{commit && !shown ? "Reading this commit…" : commit ? "No files changed in this commit." : "No changes in this checkout."}</p>}
  </>;
}
