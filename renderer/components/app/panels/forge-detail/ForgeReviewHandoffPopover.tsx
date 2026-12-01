import { MessageSquare } from "lucide-react";
import { formatForgeReviewLineLabel } from "@/components/app/logic/forgeReviewHandoff";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { ForgeReviewHandoffPopoverProps } from "@/components/app/types/forge-items/detail.types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** Popover for selecting PR/MR review comments and handing them off to a coding agent. */
export function ForgeReviewHandoffPopover({
  selections,
  selectedIds,
  onSelectedIdsChange,
  targetMode,
  onTargetModeChange,
  availableTools,
  disabled,
  onSpawnReviewAgent
}: ForgeReviewHandoffPopoverProps) {
  if (!selections.length) return null;

  const selected = selections.filter((comment) => selectedIds.includes(comment.commentId));

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 text-xs">
          <MessageSquare className="size-3.5" aria-hidden="true" />
          <span>Review</span>
          <Badge variant="outline" className="px-1.5 py-0 text-[11px] tabular-nums">
            {selected.length}/{selections.length}
          </Badge>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(40rem,calc(100vw-2rem))] space-y-4 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-foreground">Review comments</p>
            <p className="text-xs text-muted-foreground">
              {selected.length} of {selections.length} selected for agent handoff
            </p>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => onSelectedIdsChange(selections.map((comment) => comment.commentId))}
              disabled={selected.length === selections.length}
            >
              Select all
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => onSelectedIdsChange([])}
              disabled={!selected.length}
            >
              Clear
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-y border-border/60 py-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">Target</span>
            <Tabs
              value={targetMode}
              onValueChange={(value) => {
                if (value === "new-worktree" || value === "current-branch") onTargetModeChange(value);
              }}
            >
              <TabsList>
                <TabsTrigger value="new-worktree" className="py-1 text-xs">New worktree</TabsTrigger>
                <TabsTrigger value="current-branch" className="py-1 text-xs">Checked-out branch</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Send to</span>
            {availableTools.map((tool) => (
              <Button
                key={tool.id}
                type="button"
                variant="outline"
                size="icon"
                className="size-8"
                tooltip={`Spawn a new ${tool.label} agent for selected review comments`}
                aria-label={`Spawn a new ${tool.label} agent for selected review comments`}
                onClick={() => {
                  void onSpawnReviewAgent(tool.id, selected, targetMode);
                }}
                disabled={!selected.length || disabled}
              >
                <AgentToolIcon
                  toolId={tool.id}
                  label={tool.label}
                  className="size-5 rounded-sm bg-transparent"
                  imageClassName="size-4 rounded-sm"
                />
              </Button>
            ))}
            {!availableTools.length && (
              <span className="text-xs text-muted-foreground">No available agent CLIs</span>
            )}
          </div>
        </div>

        <div className="max-h-[min(28rem,calc(100vh-16rem))] space-y-2 overflow-y-auto pr-1">
          {selections.map((comment) => {
            const checkboxId = `review-comment-${comment.commentId}`;
            const isSelected = selectedIds.includes(comment.commentId);
            return (
              <label
                key={comment.commentId}
                htmlFor={checkboxId}
                className="flex cursor-pointer gap-3 rounded-lg border border-border/60 bg-muted/20 p-3 transition hover:bg-muted/40"
              >
                <input
                  id={checkboxId}
                  type="checkbox"
                  className="mt-1 size-4 shrink-0 accent-primary"
                  checked={isSelected}
                  onChange={(event) => {
                    onSelectedIdsChange(
                      event.target.checked
                        ? Array.from(new Set([...selectedIds, comment.commentId]))
                        : selectedIds.filter((commentId) => commentId !== comment.commentId)
                    );
                  }}
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span className="font-mono text-foreground">{comment.path}</span>
                    <span>{formatForgeReviewLineLabel(comment.oldLine, comment.newLine)}</span>
                    <span>· {comment.author || "Unknown"}</span>
                  </div>
                  <div className="terminal-text overflow-x-auto rounded-md border border-border/50 bg-background px-2 py-1 text-[11px] leading-5">
                    {comment.lineText || "(line context unavailable)"}
                  </div>
                  <p className="whitespace-pre-wrap text-xs leading-5 text-foreground/85">{comment.body}</p>
                </div>
              </label>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
