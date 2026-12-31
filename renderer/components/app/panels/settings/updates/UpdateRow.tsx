import { Loader2 } from "lucide-react";
import type { UpdateRowProps } from "@/components/app/types/softwareUpdates.types";

/** Nora or a provider on one computer: the version there, where it can go, and how to get it there. */
export function UpdateRow({ icon, name, version, next, text, tone = "normal", action, children }: UpdateRowProps) {
  return <li className="px-5 py-1.5">
    <div className="flex min-h-8 items-center gap-3">
      <span className="flex size-5 shrink-0 items-center justify-center">{icon}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm">{name}</p>
        {text && <p role={tone === "error" ? "alert" : "status"} className={`flex items-center gap-1.5 text-xs ${tone === "error" ? "text-destructive" : "text-muted-foreground"}`}>
          {tone === "busy" && <Loader2 className="size-3 shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />}{text}</p>}
      </div>
      <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{version}
        {next && <> <span aria-hidden="true">→</span><span className="sr-only">can be updated to</span> <span className="font-medium text-foreground">{next}</span></>}</span>
      {action && <div className="flex shrink-0 items-center gap-1">{action}</div>}
    </div>
    {children && <div className="mt-2 pl-8">{children}</div>}
  </li>;
}
