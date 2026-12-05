import type { NativeRequestProps } from "@/components/app/types/nativePanels.types";
import { NativeQuestions } from "./NativeQuestions";
import { NativeApproval } from "./NativeApproval";
import { Title } from "@radix-ui/react-dialog";
import { cn } from "@/lib/utils";

export function NativeRequest({ request, busy, presentation = "panel", onRespond }: NativeRequestProps) {
  const unavailable = request.status !== "pending" || Date.parse(request.expiresAt) <= Date.now();
  const disabled = busy || unavailable;
  const dialog = presentation === "dialog";
  const title = <h2 className={cn("shrink-0 break-words font-medium", dialog ? "max-h-24 overflow-y-auto text-sm" : "max-h-28 overflow-y-auto text-base")}>{request.title}</h2>;
  return <section className={cn("p-4", dialog ? "flex min-h-0 flex-1 flex-col gap-3 overflow-hidden" : "space-y-3 rounded-lg border bg-card shadow-sm")} aria-label="Agent request">
    {dialog ? <Title asChild>{title}</Title> : title}
    {request.kind === "approval" ? <NativeApproval key={request.id} request={request} disabled={disabled} presentation={presentation} onRespond={onRespond} />
      : <div className={cn(dialog && "min-h-0 flex-1 overflow-y-auto overscroll-contain")}><NativeQuestions key={request.id} request={request} disabled={disabled} onRespond={onRespond} /></div>}
    {unavailable && <p role="status" className="shrink-0 text-xs text-muted-foreground">{request.status === "responding" ? "Delivering response…" : "Request is no longer answerable."}</p>}
  </section>;
}
