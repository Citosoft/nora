import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Eye, EyeOff, Globe, Lock, SendHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { computerUseClient } from "@/components/app/clients/computerUseClient";
import type { BrowserPausePrompt } from "@shared/ipc/types/computerUseGateway.types";

export interface BrowserPausePromptStackProps {
  conversationId: string;
}

/**
 * In-thread input card shown above the composer when `browser_pause_for_user` runs with `mode: "input"`.
 * Values are injected directly into the live browser field by the main process and never returned to the model.
 */
export function BrowserPausePromptStack({ conversationId }: BrowserPausePromptStackProps) {
  const [prompts, setPrompts] = useState<readonly BrowserPausePrompt[]>([]);
  const [value, setValue] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return computerUseClient.onBrowserPauseChanged((next) => {
      setPrompts(next);
    });
  }, []);

  const prompt = useMemo(
    () => prompts.find((item) => item.mode === "input" && item.conversationIds.includes(conversationId)) ?? null,
    [conversationId, prompts]
  );

  useEffect(() => {
    setValue("");
    setRevealed(false);
    setError(null);
    setSubmitting(false);
  }, [prompt?.id]);

  if (!prompt) return null;

  const isSecret = prompt.secret === true;

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const reply = await computerUseClient.resumeBrowserPause(prompt.id, value);
      if (!reply.ok) {
        setError(reply.message);
        setSubmitting(false);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not enter input into the browser.");
      setSubmitting(false);
    }
  };

  const handleCancel = async (): Promise<void> => {
    setSubmitting(true);
    setError(null);
    try {
      await computerUseClient.cancelBrowserPause(prompt.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not cancel browser prompt.");
      setSubmitting(false);
    }
  };

  return (
    <section
      aria-label="Browser input requested by agent"
      aria-busy={submitting}
      className="rounded-lg border border-sky-500/40 bg-card/70 p-3 text-sm shadow-sm"
    >
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-2.5">
        <div className="flex items-start gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-md border border-sky-500/30 bg-sky-500/10 text-sky-400">
            {isSecret ? <Lock className="size-4" aria-hidden="true" /> : <Globe className="size-4" aria-hidden="true" />}
          </div>
          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="font-medium">{prompt.inputLabel ?? "Enter value for browser"}</p>
            <p className="text-muted-foreground">{prompt.reason}</p>
            <p className="text-xs text-muted-foreground">
              Entered directly into the browser field — never shown to the model or saved in chat.
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex flex-1 items-center">
            <Input
              type={isSecret && !revealed ? "password" : "text"}
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder={prompt.placeholder ?? (isSecret ? "Enter value securely…" : "Type value…")}
              disabled={submitting}
              autoFocus
              aria-label={prompt.inputLabel ?? "Browser input"}
              className={isSecret ? "pr-9" : ""}
            />
            {isSecret && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="absolute right-1 size-7 text-muted-foreground"
                onClick={() => setRevealed((prev) => !prev)}
                aria-label={revealed ? "Hide value" : "Show value"}
              >
                {revealed ? <EyeOff className="size-3.5" aria-hidden="true" /> : <Eye className="size-3.5" aria-hidden="true" />}
              </Button>
            )}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={submitting}
              onClick={() => void handleCancel()}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={submitting}
              className="gap-1.5"
            >
              <SendHorizontal className="size-3.5" aria-hidden="true" />
              Enter &amp; resume
            </Button>
          </div>
        </div>

        {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
      </form>
    </section>
  );
}
