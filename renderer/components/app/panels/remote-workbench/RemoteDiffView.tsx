import { LoaderCircle } from "lucide-react";
import { WithoutDiffAnnotations } from "@/components/app/context/diffAnnotationContext";
import { useSessionCenterPorts } from "@/components/app/hooks/useSessionCenterPorts";
import { DiffViewer } from "@/components/app/panels/DiffViewer";
import type { RemoteDiffViewProps } from "@/components/app/types/remoteWorkbench.types";

export function RemoteDiffView({ document: { file, diff, error } }: RemoteDiffViewProps) {
  const { resolvedTheme } = useSessionCenterPorts();
  if (diff === null) return <div role={error ? "alert" : "status"} className="flex h-full items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
    {error ?? <><LoaderCircle className="size-4 animate-spin" aria-hidden="true" />Loading changes…</>}
  </div>;
  return <WithoutDiffAnnotations>
    {error && <p role="alert" className="shrink-0 border-b px-4 py-2 text-xs text-muted-foreground">{error}</p>}
    <DiffViewer change={{ ...file, diff }} resolvedTheme={resolvedTheme} />
  </WithoutDiffAnnotations>;
}
