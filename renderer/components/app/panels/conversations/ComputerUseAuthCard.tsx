import { useState } from "react";
import { LoaderCircle, Monitor } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComputerUseAuthAnswer } from "@shared/types/computer-use/computerUse.types";
import type { ComputerUseAuthCardProps } from "@/components/app/types/computerUsePrompts.types";

/**
 * Per-window Computer Use authorization card shown above the composer when an agent requests access to a desktop window.
 */
export function ComputerUseAuthCard({ prompt, onAnswer }: ComputerUseAuthCardProps) {
  const [sending, setSending] = useState<ComputerUseAuthAnswer["kind"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = sending !== null;

  const submit = async (answer: ComputerUseAuthAnswer): Promise<void> => {
    setSending(answer.kind);
    setError(null);
    try {
      await onAnswer(answer);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not answer Computer Use request.");
      setSending(null);
    }
  };

  const windowLabel = prompt.windowTitle ? `${prompt.appName} — ${prompt.windowTitle}` : prompt.appName;

  return (
    <section
      className="flex flex-col gap-3 rounded-lg border bg-card/60 p-3 text-sm shadow-sm sm:flex-row sm:items-start"
      aria-label={`Authorize Computer Use for ${prompt.appName}`}
      aria-busy={busy}
    >
      <div className="flex size-8 shrink-0 items-center justify-center rounded-md border bg-muted/50 text-muted-foreground">
        <Monitor className="size-4" aria-hidden="true" />
      </div>
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="font-medium">Allow Computer Use on {prompt.appName}?</p>
        <p className="truncate text-muted-foreground" title={windowLabel}>
          Window: {windowLabel}
        </p>
        <p className="text-xs text-muted-foreground">
          Requested action: {prompt.action}
        </p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => void submit({ kind: "decline", promptId: prompt.id })}
        >
          Decline
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={busy}
          onClick={() => void submit({ kind: "allow-session", promptId: prompt.id })}
        >
          {sending === "allow-session" && <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />}
          Allow for session
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={busy}
          onClick={() => void submit({ kind: "allow-thread", promptId: prompt.id })}
        >
          {sending === "allow-thread" && <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />}
          Allow for thread
        </Button>
      </div>
    </section>
  );
}
