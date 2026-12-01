import { useEffect, useRef, useState } from "react";
import { CircleDot, FileText, LoaderCircle, MessageSquare, Tags } from "lucide-react";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { Field } from "@/components/app/shared/Field";
import type { CreateIssueDialogProps } from "@/components/app/types/forge-items/createIssueDialog.types";
import { ForgeProviderIcon } from "@/components/app/views/ForgeProviderIcon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogBody, DialogContent, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

function parseCommaSeparatedLabels(raw: string): string[] {
  return Array.from(new Set(raw.split(",").map((entry) => entry.trim()).filter(Boolean)));
}

export function CreateIssueDialog({
  open,
  provider,
  repoFullName,
  onOpenChange,
  onCreate
}: CreateIssueDialogProps) {
  const wasOpenRef = useRef(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [labelsInput, setLabelsInput] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setTitle("");
      setBody("");
      setLabelsInput("");
      setErrorMessage(null);
    }
    wasOpenRef.current = open;
  }, [open]);

  const providerLabel = provider === "gitlab" ? "GitLab" : "GitHub";
  const canSubmit = title.trim().length > 0 && !isSubmitting;

  const submit = async (): Promise<void> => {
    if (!canSubmit) return;
    setErrorMessage(null);
    setIsSubmitting(true);
    try {
      const labels = parseCommaSeparatedLabels(labelsInput);
      await onCreate({
        title: title.trim(),
        body: body.trim(),
        ...(labels.length ? { labels } : {})
      });
      onOpenChange(false);
    } catch (error: unknown) {
      setErrorMessage(readIpcErrorMessage(error, `Unable to create ${providerLabel} issue.`));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        onClose={() => onOpenChange(false)}
        headerTitle={
          <span className="inline-flex items-center gap-2">
            <ForgeProviderIcon provider={provider} className="size-4 shrink-0" />
            <CircleDot className="size-4 shrink-0 text-emerald-600/85 dark:text-emerald-400/85" aria-hidden="true" />
            <span>New issue</span>
            {repoFullName && (
              <span className="truncate font-mono text-xs font-normal text-muted-foreground">
                · {repoFullName}
              </span>
            )}
          </span>
        }
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <DialogBody className="space-y-5">
            {errorMessage && (
              <div role="alert" className="rounded-lg border border-destructive/35 bg-destructive/10 px-3 py-2 text-sm text-foreground">
                {errorMessage}
              </div>
            )}

            <Field label="Title">
              <div className="relative">
                <FileText className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <Input
                  autoFocus
                  value={title}
                  onChange={(event) => {
                    setTitle(event.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="Short summary of the bug or feature"
                  className="pl-9"
                  disabled={isSubmitting}
                />
              </div>
            </Field>

            <Field label="Description">
              <div className="rounded-lg border border-border/70 bg-background">
                <div className="flex items-center gap-2 border-b border-border/60 px-3 py-2 text-xs font-medium text-muted-foreground">
                  <MessageSquare className="size-3.5" aria-hidden="true" />
                  <span>Markdown supported</span>
                </div>
                <Textarea
                  value={body}
                  onChange={(event) => {
                    setBody(event.target.value);
                    setErrorMessage(null);
                  }}
                  placeholder="Steps to reproduce, expected behavior, or implementation context…"
                  className="min-h-40 resize-y border-0 bg-transparent focus-visible:ring-0 focus-visible:ring-offset-0"
                  disabled={isSubmitting}
                />
              </div>
            </Field>

            <Field label="Labels">
              <div className="space-y-1.5">
                <div className="relative">
                  <Tags className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                  <Input
                    value={labelsInput}
                    onChange={(event) => {
                      setLabelsInput(event.target.value);
                      setErrorMessage(null);
                    }}
                    placeholder="bug, enhancement"
                    className="pl-9"
                    disabled={isSubmitting}
                  />
                </div>
                <p className="text-xs text-muted-foreground">
                  Optional, comma-separated (e.g. bug, ui, priority)
                </p>
              </div>
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button type="submit" disabled={!canSubmit} className="gap-1.5">
              {isSubmitting ? <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" /> : <CircleDot className="size-4" aria-hidden="true" />}
              <span>{isSubmitting ? "Creating…" : `Create ${providerLabel} issue`}</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
