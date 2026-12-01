import { useState } from "react";
import { formatForgeDetailTimestamp, getAuthorInitials } from "@/components/app/logic/forge-items/detail";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { MarkdownRenderer } from "@/components/app/shared/MarkdownRenderer";
import type { ForgeDiscussionProps } from "@/components/app/types/forge-items/detail.types";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

/** Unified v2 discussion timeline and comment composer for Issues and Pull/Merge Requests. */
export function ForgeDiscussion({
  itemId,
  comments,
  commentLoading,
  ariaLabel = "Discussion",
  onCommentSubmit
}: ForgeDiscussionProps) {
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (): Promise<void> => {
    const body = draft.trim();
    if (!body || posting || commentLoading) return;
    setPosting(true);
    setError(null);
    try {
      await onCommentSubmit({ body });
      setDraft((current) => (current === draft ? "" : current));
    } catch (cause) {
      setError(readIpcErrorMessage(cause, "Unable to post this comment."));
    } finally {
      setPosting(false);
    }
  };

  return (
    <section aria-label={ariaLabel} className="space-y-5">
      <h2 className="text-sm font-medium text-foreground">
        Discussion
        <span className="ml-1.5 tabular-nums font-normal text-muted-foreground">{comments.length}</span>
      </h2>

      {comments.length > 0 ? (
        <div className="divide-y divide-border/50">
          {comments.map((comment) => (
            <article key={comment.id} className="space-y-3 py-5 first:pt-0">
              <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
                <div className="flex min-w-0 items-center gap-2.5">
                  {comment.authorAvatarUrl ? (
                    <img
                      src={comment.authorAvatarUrl}
                      alt={comment.author ? `${comment.author} avatar` : "Comment author avatar"}
                      className="size-6 shrink-0 rounded-full border border-border/60 object-cover"
                    />
                  ) : (
                    <span
                      aria-hidden="true"
                      className="grid size-6 shrink-0 place-items-center rounded-full border border-border/60 bg-muted/60 text-[10px] font-medium text-foreground/80"
                    >
                      {getAuthorInitials(comment.author)}
                    </span>
                  )}
                  <span className="truncate font-medium text-foreground">{comment.author || "Unknown author"}</span>
                </div>
                <time dateTime={comment.createdAt} className="shrink-0">
                  {formatForgeDetailTimestamp(comment.createdAt)}
                </time>
              </div>
              {comment.body.trim() ? (
                <MarkdownRenderer allowHtml className="break-words pl-8 text-sm leading-6 text-foreground/90">
                  {comment.body}
                </MarkdownRenderer>
              ) : (
                <p className="pl-8 text-sm text-muted-foreground">No comment body provided.</p>
              )}
            </article>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">No comments yet.</p>
      )}

      <form
        className="space-y-3 rounded-lg border border-border/60 bg-muted/20 p-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label htmlFor={`forge-comment-${itemId}`} className="text-xs font-medium text-foreground">
          Add to the discussion
        </label>
        <Textarea
          id={`forge-comment-${itemId}`}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="Write a comment…"
          disabled={commentLoading || posting}
          className="min-h-24 resize-y bg-background text-sm"
        />
        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
        <div className="flex justify-end">
          <Button type="submit" size="sm" variant="outline" disabled={!draft.trim() || commentLoading || posting}>
            {posting || commentLoading ? "Posting…" : "Post comment"}
          </Button>
        </div>
      </form>
    </section>
  );
}
