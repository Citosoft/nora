import { LoaderCircle } from "lucide-react";
import type { ForgeDetailLoadingShellProps } from "@/components/app/types/forge-items/detail.types";
import { Button } from "@/components/ui/button";
import { ForgeDetailHeader } from "./ForgeDetailHeader";

/** Unified v2 loading and error surface shown while an issue or pull/merge request detail is fetched. */
export function ForgeDetailLoadingShell({
  expectedKind,
  repoFullName,
  provider,
  loading,
  errorMessage,
  onBack,
  onRefresh
}: ForgeDetailLoadingShellProps) {
  const isIssue = expectedKind === "issue";
  const backLabel = isIssue ? "Issues" : provider === "gitlab" ? "Merge requests" : "Pull requests";
  const itemNoun = isIssue ? "issue" : provider === "gitlab" ? "merge request" : "pull request";

  return (
    <section aria-label={backLabel} className="flex h-full min-h-0 flex-col bg-background">
      <ForgeDetailHeader
        backLabel={backLabel}
        repoLabel={repoFullName || backLabel}
        provider={provider}
        loading={loading}
        onBack={onBack}
        onRefresh={onRefresh}
        onOpenUrl={() => {}}
      />
      <div className="flex min-h-0 flex-1 items-center justify-center p-8">
        {loading ? (
          <div role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
            <span>Loading {itemNoun}…</span>
          </div>
        ) : (
          <div className="max-w-md space-y-3 text-center">
            <p role="alert" className="text-sm text-destructive">
              {errorMessage || `Unable to load this ${itemNoun}.`}
            </p>
            <div className="flex justify-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={onRefresh}>Try again</Button>
              <Button type="button" variant="ghost" size="sm" onClick={onBack}>Back to {backLabel.toLowerCase()}</Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
