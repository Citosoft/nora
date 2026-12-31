import { useSoftwareUpdatesStore } from "@/components/app/hooks/useSoftwareUpdates";
import { AgentToolIcon } from "@/components/app/shared/Tooling";
import type { ProviderSoftwareRowProps, UpdateRowProps } from "@/components/app/types/softwareUpdates.types";
import { Button } from "@/components/ui/button";
import type { ProviderSoftware } from "@shared/types/software-updates/software.types";
import { UpdateRow } from "./UpdateRow";

function describeState({ installed, update }: ProviderSoftware): Pick<UpdateRowProps, "text" | "tone"> & { button: string | null } {
  switch (update.status) {
    case "current": return { text: null, button: null };
    case "available": return { text: null, button: "Update" };
    case "unknown": return { text: "Nora could not look up its newest version. Check again, or let its own updater look.", button: "Run its updater" };
    case "with-nora": return { text: "Installed by Nora and updated along with it.", button: null };
    case "not-installed": return { text: null, button: "Install" };
    case "manual": return { text: update.reason, button: null };
    case "waiting": return { text: "Waiting its turn", tone: "busy", button: null };
    case "updating": return { text: installed ? "Updating…" : "Installing…", tone: "busy", button: null };
    case "failed": return { text: update.message, tone: "error", button: "Try again" };
  }
}

export function ProviderSoftwareRow({ updates: { computer, name: computerName, away }, provider }: ProviderSoftwareRowProps) {
  const store = useSoftwareUpdatesStore();
  const { id, label, installed, version, latest, update } = provider;
  const { text, tone, button } = describeState(provider);
  const outdated = latest !== null && latest !== version && update.status !== "current" && update.status !== "with-nora";
  return <UpdateRow icon={<AgentToolIcon toolId={id} label="" connection={null} className="size-5" />} name={label} version={installed ? version ?? "Unknown version" : "Not installed"} next={outdated ? latest : null} text={text} tone={tone}
    action={button && !away && <Button variant={update.status === "unknown" ? "ghost" : "outline"} size="sm" aria-label={`${button}: ${label} on ${computerName}`} onClick={() => { if (installed) store.updateProviders(computer, [id]); else store.installProvider(computer, id); }}>{button}</Button>} />;
}
