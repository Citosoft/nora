import { isRuntimeProviderKind } from "@shared/providers/providerKinds";
import type { ComputerAgent, ReadComputerAgents } from "@/types/computerAgents.types";

const isBusy = ({ update }: Pick<ComputerAgent, "update">): boolean => update.status === "waiting" || update.status === "updating";

export const readComputerAgents: ReadComputerAgents = ({ providers, app }) => {
  const agents = providers.flatMap(({ id, label, version, latest, update, installed }) => isRuntimeProviderKind(id) ? [{ kind: id, label, version, latest, update, installed }] : []);
  const working = agents.some(isBusy);
  return {
    installed: agents.filter(({ installed }) => installed),
    installable: agents.filter(({ installed, update }) => !installed && ["not-installed", "waiting", "updating", "failed"].includes(update.status)),
    app, working: working || app?.status === "downloading",
    canUpdateApp: app?.status === "available" && !working
  };
};

/** What is happening with an agent's program, or null when there is nothing to say. */
export function agentUpdateLabel({ update, latest }: ComputerAgent, installed: boolean): string | null {
  switch (update.status) {
    case "available": return latest ? `Version ${latest} is available` : "An update is available";
    case "waiting": return "Waiting…";
    case "updating": return installed ? "Updating…" : "Installing…";
    case "failed": return update.message;
    case "current":
    case "unknown":
    case "with-nora":
    case "manual":
    case "not-installed": return null;
  }
}
