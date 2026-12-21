import type { AgentToolConfig, TerminalShellOption } from "@shared/appTypes";

type ResolveTerminalShellDeps = {
  availableShells: TerminalShellOption[];
  shellId?: string;
  getShell: () => string;
};

export function resolveTerminalShellFromList({
  availableShells,
  shellId,
  getShell
}: ResolveTerminalShellDeps): TerminalShellOption {
  return (
    availableShells.find((shell) => shell.id === shellId) ||
    availableShells[0] || {
      id: "system",
      label: "System Shell",
      executable: getShell()
    }
  );
}

export function getToolEnvFromConfigs(
  toolConfigs: Record<string, AgentToolConfig>,
  toolId: string
): Record<string, string> {
  return toolConfigs[toolId]?.values || {};
}

