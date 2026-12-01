import { useCloneGitHubRepo } from "@/components/app/hooks/useCloneGitHubRepo";
import { ProjectDialogFrame } from "@/components/app/shared/ProjectDialogFrame";
import type { CloneGitHubRepoDialogProps } from "@/components/app/types/projectDialog.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  Check,
  Copy,
  ExternalLink,
  FolderOpen,
  GitBranch,
  Globe,
  KeyRound,
  LoaderCircle,
  Lock,
  RefreshCw,
  Search
} from "lucide-react";
import { useState } from "react";

export function CloneGitHubRepoDialog(props: CloneGitHubRepoDialogProps) {
  const {
    repositoryInput,
    setRepositoryInput,
    parsedRepository,
    parentDirectory,
    setParentDirectory,
    directoryName,
    setDirectoryName,
    branch,
    setBranch,
    targetPathPreview,
    filteredRepositories,
    selectedRepositoryFullName,
    authSource,
    accountLabel,
    isLoadingRepositories,
    repositoriesError,
    isGitHubOAuthConfigured,
    isConnectingGitHub,
    oauthDevicePrompt,
    isCloning,
    cloneProgress,
    cloneError,
    canClone,
    selectRepository,
    refreshRepositories,
    connectGitHub,
    copyOAuthDeviceCode,
    openOAuthVerificationUrl,
    browseParentDirectory,
    handleClone,
    handleCancelClone
  } = useCloneGitHubRepo(props);
  const [copiedCode, setCopiedCode] = useState(false);

  return (
    <ProjectDialogFrame
      open={props.open}
      onOpenChange={props.onOpenChange}
      title="Clone from GitHub"
      description="Paste a GitHub repository URL or pick one of your repositories to clone locally."
      busy={isCloning}
      wide
    >
      <form
        className="flex min-h-0 flex-1 flex-col"
        onSubmit={(event) => {
          event.preventDefault();
          void handleClone();
        }}
      >
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="clone-github-repo-input" className="text-xs font-medium text-foreground">
                Repository URL or owner/repo
              </label>
              {parsedRepository ? (
                <span className="text-[11px] text-muted-foreground">
                  {parsedRepository.host}/{parsedRepository.displayName}
                </span>
              ) : null}
            </div>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="clone-github-repo-input"
                type="text"
                value={repositoryInput}
                onChange={(event) => setRepositoryInput(event.target.value)}
                placeholder="https://github.com/owner/repo, git@github.com:owner/repo.git, or owner/repo"
                disabled={isCloning}
                autoFocus
                className="pl-8 text-xs"
              />
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col rounded-md border border-border bg-muted/20">
            <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2">
              <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                <span>Your GitHub repositories</span>
                {authSource !== "none" ? (
                  <Badge variant="outline" className="h-5 px-1.5 text-[10px] font-normal">
                    {accountLabel ? `@${accountLabel}` : authSource === "gh-cli" ? "GitHub CLI" : "Connected"}
                  </Badge>
                ) : null}
              </div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-[11px]"
                disabled={isLoadingRepositories || isConnectingGitHub || isCloning}
                onClick={() => void refreshRepositories()}
              >
                <RefreshCw className={cn("size-3", isLoadingRepositories && "animate-spin")} aria-hidden="true" />
                Refresh
              </Button>
            </div>

            <div className="min-h-[160px] flex-1 overflow-y-auto">
              {isConnectingGitHub ? (
                <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-3 px-4 py-5 text-center">
                  <div className="flex items-center gap-2 text-xs font-medium text-foreground">
                    <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                    Waiting for GitHub authorization…
                  </div>
                  {oauthDevicePrompt ? (
                    <div className="flex flex-col items-center gap-2 rounded-md border border-border bg-card px-4 py-3">
                      <span className="text-[11px] text-muted-foreground">
                        Enter this one-time code on GitHub:
                      </span>
                      <span className="font-mono text-base font-semibold tracking-[0.12em] text-foreground">
                        {oauthDevicePrompt.userCode}
                      </span>
                      <div className="flex items-center gap-2 pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-[11px]"
                          onClick={() => {
                            void copyOAuthDeviceCode(oauthDevicePrompt.userCode).then(() => {
                              setCopiedCode(true);
                              window.setTimeout(() => setCopiedCode(false), 1600);
                            });
                          }}
                        >
                          <Copy className="size-3" aria-hidden="true" />
                          {copiedCode ? "Copied" : "Copy code"}
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="h-7 px-2.5 text-[11px]"
                          onClick={() => openOAuthVerificationUrl(oauthDevicePrompt.verificationUri)}
                        >
                          <ExternalLink className="size-3" aria-hidden="true" />
                          Open GitHub
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">
                      Complete sign-in in your browser to load your repositories.
                    </span>
                  )}
                </div>
              ) : isLoadingRepositories ? (
                <div className="flex h-full min-h-[160px] items-center justify-center gap-2 text-xs text-muted-foreground">
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                  Loading repositories…
                </div>
              ) : repositoriesError ? (
                <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-3 px-4 py-5 text-center">
                  <div className="text-xs text-destructive">{repositoriesError}</div>
                  {isGitHubOAuthConfigured ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isCloning}
                      onClick={() => void connectGitHub()}
                    >
                      <KeyRound className="size-3.5" aria-hidden="true" />
                      Reconnect GitHub
                    </Button>
                  ) : null}
                </div>
              ) : authSource === "none" ? (
                <div className="flex h-full min-h-[160px] flex-col items-center justify-center gap-3 px-4 py-6 text-center">
                  <div className="max-w-md text-xs leading-5 text-muted-foreground">
                    {isGitHubOAuthConfigured
                      ? "Connect your GitHub account to browse and clone private or personal repositories, or paste any GitHub URL above."
                      : (
                        <>
                          Connect GitHub in <span className="font-medium text-foreground">Settings → Integrations</span> or run{" "}
                          <code className="rounded bg-muted px-1 py-0.5 text-[11px] text-foreground">gh auth login</code> to
                          browse your repositories, or paste any GitHub URL above.
                        </>
                      )}
                  </div>
                  {isGitHubOAuthConfigured ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isCloning}
                      onClick={() => void connectGitHub()}
                    >
                      <KeyRound className="size-3.5" aria-hidden="true" />
                      Connect GitHub
                    </Button>
                  ) : null}
                </div>
              ) : filteredRepositories.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-muted-foreground">
                  {repositoryInput.trim()
                    ? "No matching repositories in your account. You can still clone any public or accessible URL directly."
                    : "No repositories found for this GitHub account."}
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {filteredRepositories.map((repo) => {
                    const isSelected = selectedRepositoryFullName === repo.fullName;
                    return (
                      <button
                        key={repo.id}
                        type="button"
                        disabled={isCloning}
                        onClick={() => selectRepository(repo)}
                        className={cn(
                          "flex w-full items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none",
                          isSelected && "bg-accent/50"
                        )}
                      >
                        <span className="mt-0.5 shrink-0 text-muted-foreground">
                          {repo.isPrivate ? (
                            <Lock className="size-3.5" aria-label="Private repository" />
                          ) : (
                            <Globe className="size-3.5" aria-label="Public repository" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center gap-2">
                            <span className="truncate text-xs font-medium text-foreground">{repo.fullName}</span>
                            {repo.language ? (
                              <span className="shrink-0 text-[10px] text-muted-foreground">{repo.language}</span>
                            ) : null}
                          </span>
                          {repo.description ? (
                            <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                              {repo.description}
                            </span>
                          ) : null}
                        </span>
                        {isSelected ? (
                          <Check className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_180px_150px]">
            <div className="space-y-1.5">
              <label htmlFor="clone-parent-dir-input" className="text-xs font-medium text-foreground">
                Clone into folder
              </label>
              <div className="flex items-center gap-1.5">
                <Input
                  id="clone-parent-dir-input"
                  type="text"
                  value={parentDirectory}
                  onChange={(event) => setParentDirectory(event.target.value)}
                  placeholder="/Users/you/dev"
                  disabled={isCloning}
                  className="text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isCloning}
                  onClick={() => void browseParentDirectory()}
                >
                  <FolderOpen className="size-3.5" aria-hidden="true" />
                  Browse
                </Button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="clone-folder-name-input" className="text-xs font-medium text-foreground">
                Folder name
              </label>
              <Input
                id="clone-folder-name-input"
                type="text"
                value={directoryName}
                onChange={(event) => setDirectoryName(event.target.value)}
                placeholder={parsedRepository?.repoName ?? "repo-name"}
                disabled={isCloning}
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="clone-branch-input" className="text-xs font-medium text-foreground">
                Branch (optional)
              </label>
              <Input
                id="clone-branch-input"
                type="text"
                value={branch}
                onChange={(event) => setBranch(event.target.value)}
                placeholder="Default branch"
                disabled={isCloning}
                className="text-xs"
              />
            </div>
          </div>

          {targetPathPreview ? (
            <div className="truncate text-[11px] text-muted-foreground">
              Destination: <code className="text-foreground">{targetPathPreview}</code>
            </div>
          ) : null}

          {isCloning && cloneProgress ? (
            <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
              <LoaderCircle className="size-3.5 shrink-0 animate-spin text-foreground" aria-hidden="true" />
              <span className="truncate">{cloneProgress.detail}</span>
            </div>
          ) : null}

          {cloneError ? (
            <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-xs text-destructive">
              {cloneError}
            </p>
          ) : null}
        </div>

        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border bg-muted/30 px-5 py-3">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={isCloning}
            onClick={props.onBack}
          >
            Back to projects
          </Button>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void handleCancelClone()}
            >
              {isCloning ? "Cancel clone" : "Cancel"}
            </Button>
            <Button type="submit" size="sm" disabled={!canClone}>
              {isCloning ? (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <GitBranch className="size-3.5" aria-hidden="true" />
              )}
              {isCloning ? "Cloning…" : "Clone & open"}
            </Button>
          </div>
        </div>
      </form>
    </ProjectDialogFrame>
  );
}
