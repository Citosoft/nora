import { useState } from "react";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import type { NativeApprovalProps } from "@/components/app/types/nativeActivity.types";
import { NativeApprovalActions } from "./NativeApprovalActions";

function safeExternalHttpUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

export function NativeApproval({ request, disabled, presentation = "panel", onRespond }: NativeApprovalProps) {
  const [openError, setOpenError] = useState<string | null>(null);
  const details = request.details;
  const externalUrl = safeExternalHttpUrl(details?.url);
  const dialog = presentation === "dialog";
  const hasDetails = Boolean(details?.reason || details?.command || details?.target || externalUrl || details?.workingDirectory || details?.paths?.length || details?.input);
  return <div className={cn(dialog ? "flex min-h-0 flex-1 flex-col gap-3 overflow-hidden" : "space-y-3")} aria-busy={request.status === "responding"}>
    <div className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400"><ShieldCheck className="size-3.5" aria-hidden="true" />
      {externalUrl ? "Browser sign-in required" : details?.kind === "network" ? "Network access" : details?.kind === "files" ? "File access" : "Permission required"}</div>
    {hasDetails && <div className={cn("space-y-2 overflow-y-auto overscroll-contain pr-1", dialog ? "min-h-0 flex-1" : "max-h-[35vh]")}>
      {details?.reason && <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">{details.reason}</p>}
      {details?.command && <pre className="overflow-auto rounded-md border bg-muted/40 p-2.5 text-xs whitespace-pre-wrap break-words">{details.command}</pre>}
      {externalUrl ? <div className="space-y-2">
        <p className="break-all rounded-md border bg-muted/40 px-3 py-2 font-mono text-xs">{externalUrl}</p>
        <div className="flex items-center gap-2">
          <Button type="button" size="sm" variant="outline" className="h-8 gap-1.5 text-xs"
            onClick={() => {
              setOpenError(null);
              void noraSystemClient.openExternalUrl(externalUrl).catch(() => setOpenError("The link could not be opened in your browser."));
            }}>
            <ExternalLink className="size-3.5" aria-hidden="true" />
            <span>Open link</span>
          </Button>
          {openError && <p role="alert" className="text-xs text-destructive">{openError}</p>}
        </div>
      </div> : details?.target && <div><p className="mb-1.5 text-xs font-medium text-muted-foreground">{details.kind === "network" ? "Destination" : "Requested access"}</p>
        <p className="break-all rounded-md border bg-muted/40 px-3 py-2 font-mono text-xs">{details.target}</p></div>}
      {details?.workingDirectory && <p className="break-all text-xs text-muted-foreground"><span className="font-medium">Working directory: </span>{details.workingDirectory}</p>}
      {!!details?.paths?.length && <ul aria-label="Affected files" className="space-y-1 rounded-md border bg-muted/40 p-2.5 font-mono text-xs">
        {details.paths.map((path) => <li key={path} className="break-all">{path}</li>)}</ul>}
      {details?.input && <pre className="overflow-auto rounded-md border bg-muted/40 p-2.5 text-xs whitespace-pre-wrap break-words">{details.input}</pre>}
    </div>}
    <div className="shrink-0">
      <NativeApprovalActions request={request} disabled={disabled} onRespond={onRespond} />
    </div>
  </div>;
}
