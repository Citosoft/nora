import { Mail, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConnectorAuthAnswer } from "@/components/app/hooks/useConnectorAuthAnswer";
import type { MailDraftCardProps } from "@/components/app/types/connectorAuthPrompts.types";

export function MailDraftCard({ promptId, draft, onAnswer }: MailDraftCardProps) {
  const { sending, error, send } = useConnectorAuthAnswer(onAnswer);
  const busy = sending !== null;
  return <section aria-label="Email draft" aria-busy={busy}
    className="min-w-0 overflow-hidden rounded-xl border bg-card text-sm text-card-foreground shadow-sm">
    <header className="flex items-center gap-2 border-b bg-muted/30 px-4 py-2.5 font-medium">
      <Mail className="size-4 text-muted-foreground" aria-hidden="true" />
      Email draft
    </header>
    <div tabIndex={0} role="region" aria-label="Message preview"
      className="max-h-[min(36vh,22rem)] overflow-y-auto overscroll-contain px-4 py-3 [overflow-wrap:anywhere] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 border-b pb-3 text-xs">
        <dt className="text-muted-foreground">From</dt><dd dir="ltr" className="select-text">{draft.from}</dd>
        <dt className="text-muted-foreground">To</dt><dd dir="ltr" className="select-text">{draft.to}</dd>
      </dl>
      <h3 dir="auto" className="mt-3 select-text whitespace-pre-wrap text-base font-semibold">{draft.subject}</h3>
      <p dir="auto" className="mt-2 select-text whitespace-pre-wrap leading-relaxed">{draft.body}</p>
    </div>
    {error && <p role="alert" className="px-4 pb-2 text-xs text-destructive">{error}</p>}
    <footer className="flex flex-wrap items-center justify-end gap-2 border-t px-3 py-2">
      <Button type="button" variant="ghost" size="sm" disabled={busy}
        onClick={() => void send({ kind: "decline", promptId })}>Cancel</Button>
      <Button type="button" size="sm" disabled={busy} onClick={() => void send({ kind: "send-email", promptId })}>
        <Send className="size-3.5" aria-hidden="true" /> Send email
      </Button>
    </footer>
  </section>;
}
