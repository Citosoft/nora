import { reviewCommentSurfaceClass, reviewComposerSurfaceClass } from "@/components/app/logic/reviewStyles";
import { formatDiffPreview, getInlineCommentKey, parseDiffLines } from "@/components/app/logic/forgePanelDiff";
import { formatForgeReviewLineLabel } from "@/components/app/logic/forgeReviewHandoff";
import { resolveMonacoLanguageId } from "@/components/app/logic/fileEditorMonaco";
import { diffRowClass } from "@/components/app/logic/diffLineStyles";
import { ForgeDiffCodeLine } from "@/components/app/panels/ForgeDiffCodeLine";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import type { ForgeChangedFileProps, ForgeInlineComposerTarget } from "@/components/app/types/forgeChangedFile.types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { ChevronDown, ChevronRight, MessageSquare, Plus, Send, X } from "lucide-react";
import { useMemo, useState } from "react";

export function ForgeChangedFile({
  change,
  commentsByLine,
  expanded,
  supportsInlineComments,
  commentLoading,
  resolvedTheme,
  onToggle,
  onCommentSubmit
}: ForgeChangedFileProps) {
  const [inlineCommentDraft, setInlineCommentDraft] = useState("");
  const [inlineComposerTarget, setInlineComposerTarget] = useState<ForgeInlineComposerTarget | null>(null);
  const languageId = expanded ? resolveMonacoLanguageId(change.path) : "plaintext";
  const lines = useMemo(
    () => expanded ? parseDiffLines(formatDiffPreview(change.diff)) : [],
    [change.diff, expanded]
  );

  const closeComposer = (): void => {
    setInlineComposerTarget(null);
    setInlineCommentDraft("");
  };

  return (
    <div id={`forge-change-${change.id}`} className="overflow-hidden rounded-lg border border-border/60 bg-background">
      <button
        type="button"
        className={cn(
          "flex w-full items-center gap-2 px-3 py-2.5 text-left text-xs text-muted-foreground transition hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          expanded && "bg-muted/20"
        )}
        onClick={onToggle}
        aria-expanded={expanded}
      >
        {expanded ? <ChevronDown className="size-3.5 shrink-0" aria-hidden="true" /> : <ChevronRight className="size-3.5 shrink-0" aria-hidden="true" />}
        <span className="min-w-0 flex-1 break-all font-mono text-foreground">{change.path}</span>
        <span className="shrink-0 tabular-nums text-emerald-600 dark:text-emerald-400">+{change.additions}</span>
        <span className="shrink-0 tabular-nums text-rose-600 dark:text-rose-400">-{change.deletions}</span>
      </button>
      {change.previousPath ? (
        <div className="border-t border-border/50 bg-muted/15 px-8 py-1.5 text-[11px] text-muted-foreground">
          Renamed from <span className="font-mono">{change.previousPath}</span>
        </div>
      ) : null}
      {expanded ? (
        <div className="terminal-text overflow-x-auto whitespace-pre border-t border-border/60 bg-background p-2 text-xs leading-5">
          {lines.map((line) => {
            const inlineKey = getInlineCommentKey(change.path, line.oldLine, line.newLine);
            const inlineComments = commentsByLine.get(inlineKey) ?? [];
            const canCommentInline = supportsInlineComments && (line.oldLine !== null || line.newLine !== null);
            return (
              <div key={`${change.id}-${line.key}`} className="space-y-1">
                <div className="group flex items-start gap-2">
                  <div className="w-16 shrink-0 select-none text-right text-[11px] tabular-nums text-muted-foreground/75">
                    {line.oldLine ?? " "} · {line.newLine ?? " "}
                  </div>
                  <div className={cn("min-w-0 flex-1 whitespace-pre-wrap break-words rounded-sm px-1.5", diffRowClass(line.tone))}>
                    <ForgeDiffCodeLine text={line.text} tone={line.tone} languageId={languageId} resolvedTheme={resolvedTheme} />
                  </div>
                  {canCommentInline ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-6 shrink-0 rounded-md text-muted-foreground opacity-0 transition hover:bg-muted hover:text-foreground group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100"
                      onClick={() => {
                        setInlineComposerTarget({
                          key: inlineKey,
                          path: change.path,
                          oldLine: line.oldLine,
                          newLine: line.newLine
                        });
                        setInlineCommentDraft("");
                      }}
                      aria-label={`Add inline comment to ${change.path}`}
                    >
                      <Plus className="size-3.5" />
                    </Button>
                  ) : null}
                </div>
                {inlineComments.length ? (
                  <div className="ml-[4.5rem] my-2 space-y-2.5 border-l border-border/60 pl-3">
                    {inlineComments.map((comment) => (
                      <div key={comment.id} className={cn("whitespace-normal p-3 font-sans text-xs", reviewCommentSurfaceClass)}>
                        <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground">
                          <MessageSquare className="size-3.5 text-muted-foreground" aria-hidden="true" />
                          <span className="font-medium text-foreground">{comment.author || "Unknown"}</span>
                          <span>{new Date(comment.createdAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</span>
                        </div>
                        {comment.body.trim() ? (
                          <MarkdownRenderer allowHtml className="space-y-2 text-xs leading-5 text-foreground/90">{comment.body}</MarkdownRenderer>
                        ) : (
                          <div className="text-xs text-muted-foreground">No comment body provided.</div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : null}
                {inlineComposerTarget?.key === inlineKey ? (
                  <div className={cn("ml-[4.5rem] mt-2", reviewComposerSurfaceClass)}>
                    <div className="flex items-center justify-between gap-3 border-b border-border/60 bg-muted/30 px-3 py-2">
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-muted-foreground">Inline review</div>
                        <div className="mt-0.5 truncate font-sans text-xs text-muted-foreground">
                          <span className="font-mono text-foreground/85">{inlineComposerTarget.path}</span>
                          <span className="px-1.5">·</span>
                          <span>{formatForgeReviewLineLabel(inlineComposerTarget.oldLine, inlineComposerTarget.newLine)}</span>
                        </div>
                      </div>
                      <Button variant="ghost" size="icon" className="size-7 shrink-0 rounded-md" onClick={closeComposer} disabled={commentLoading} aria-label="Cancel inline comment">
                        <X className="size-3.5" />
                      </Button>
                    </div>
                    <div className="space-y-2 p-3">
                      <Textarea value={inlineCommentDraft} onChange={(event) => setInlineCommentDraft(event.target.value)} aria-label="Pull request review comment" placeholder="Leave a review comment on this line" className="min-h-24 resize-y text-sm leading-5" disabled={commentLoading} />
                      <div className="flex items-center justify-between gap-3">
                        <div className="font-sans text-[10px] text-muted-foreground">Posts as a review comment on the pull request diff.</div>
                        <div className="flex shrink-0 items-center gap-2">
                          <Button variant="ghost" size="sm" className="h-8 rounded-md" onClick={closeComposer} disabled={commentLoading}>Cancel</Button>
                          <Button
                            variant="default"
                            size="sm"
                            className="h-8 rounded-md"
                            disabled={!inlineCommentDraft.trim() || commentLoading}
                            onClick={() => {
                              const body = inlineCommentDraft.trim();
                              if (!body) {
                                return;
                              }
                              void onCommentSubmit({
                                body,
                                inlineTarget: {
                                  path: inlineComposerTarget.path,
                                  oldLine: inlineComposerTarget.oldLine,
                                  newLine: inlineComposerTarget.newLine
                                }
                              }).then(closeComposer);
                            }}
                          >
                            <Send className="size-3.5" />
                            {commentLoading ? "Posting" : "Comment"}
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
