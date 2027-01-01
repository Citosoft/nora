import { useState } from "react";
import { noraSystemClient } from "@/components/app/clients/noraSystemClient";
import { useRemoteRuntimes } from "@/components/app/hooks/useRemoteRuntimes";
import { useSoftwareUpdatesStore } from "@/components/app/hooks/useSoftwareUpdates";
import { readIpcErrorMessage } from "@/components/app/logic/ipcErrorMessage";
import { NoraGlyph } from "@/components/app/shared/NoraGlyph";
import type { NoraSoftwareRowProps, UpdateRowProps } from "@/components/app/types/softwareUpdates.types";
import { Button } from "@/components/ui/button";
import { ServerAddressForm } from "./ServerAddressForm";
import { UpdateRow } from "./UpdateRow";

/** Nora itself. A desktop downloads its own update and installs it on restart; a server is updated over SSH from here. */
export function NoraSoftwareRow({ updates: { computer, name, nora } }: NoraSoftwareRowProps) {
  const store = useSoftwareUpdatesStore();
  const { serverStep } = useRemoteRuntimes();
  const [asking, setAsking] = useState(false);
  const [restartError, setRestartError] = useState<string | null>(null);
  const here = computer === null;
  const restart = (): void => {
    setRestartError(null);
    noraSystemClient.installDownloadedUpdate().catch((cause: unknown) => setRestartError(readIpcErrorMessage(cause, "Nora could not restart to update.")));
  };
  const describe = (): Pick<UpdateRowProps, "text" | "tone" | "action"> => {
    switch (nora.status) {
      case "current": return { text: null };
      case "unknown": return { text: nora.version === null ? null : "Nora could not check for a newer version." };
      case "available": return { text: here ? "Downloads now and installs when you restart Nora." : "Downloads there and installs when Nora next restarts.",
        action: <Button variant="outline" size="sm" aria-label={`Download Nora on ${name}`} onClick={() => store.updateApp(computer)}>Download</Button> };
      case "downloading": return { text: "Downloading…", tone: "busy" };
      case "ready": return here ? { text: "Downloaded.", action: <Button variant="outline" size="sm" onClick={restart}>Restart to update</Button> }
        : { text: "Downloaded. It installs when Nora restarts on that computer." };
      case "manual": {
        const { releaseUrl } = nora;
        return { text: here ? "Update it with your system's package manager." : "Update it on that computer.",
          action: here && releaseUrl ? <Button variant="ghost" size="sm" onClick={() => { void noraSystemClient.openExternalUrl(releaseUrl); }}>View release</Button> : undefined };
      }
      case "waiting": return { text: "Waiting its turn", tone: "busy", action: computer && <Button variant="ghost" size="sm" onClick={() => store.cancelServer(computer)}>Cancel</Button> };
      case "updating": return { text: `${serverStep ?? "Connecting to the server"}…`, tone: "busy", action: computer && <Button variant="ghost" size="sm" onClick={() => store.cancelServer(computer)}>Cancel</Button> };
      case "failed": case "server-available": {
        const { target } = nora;
        const failed = nora.status === "failed";
        return { text: failed ? nora.message : target ? "Agents working there finish first." : "Needs its SSH address, because it was set up from another computer.", tone: failed ? "error" : "normal",
          action: !asking && computer && <Button variant="outline" size="sm" aria-label={`Update Nora on ${name}`}
            onClick={() => { if (target && !failed) store.updateServer(computer, target); else setAsking(true); }}>{failed ? "Try again…" : target ? "Update" : "Update…"}</Button> };
      }
    }
  };
  const target = nora.status === "failed" || nora.status === "server-available" ? nora.target : null;
  const outdated = nora.latest !== null && nora.latest !== nora.version && nora.status !== "current";
  return <UpdateRow icon={<NoraGlyph className="size-4 shrink-0" />} name="Nora" version={nora.version ?? "Unknown version"} next={outdated ? nora.latest : null} {...describe()} {...(restartError ? { text: restartError, tone: "error" as const } : {})}>
    {asking && computer && (nora.status === "failed" || nora.status === "server-available")
      && <ServerAddressForm name={name} target={target} onClose={() => setAsking(false)} onSubmit={(next) => { setAsking(false); store.updateServer(computer, next); }} />}
  </UpdateRow>;
}
