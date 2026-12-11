import type { AppState, AppStateDelta } from "@shared/appTypes";

export function compactStateForRenderer(snapshot: AppState): AppState {
  return {
    ...snapshot,
    agents: snapshot.agents.map((agent) => ({
      ...agent,
      rawTerminalOutput: ""
    })),
    terminals: snapshot.terminals.map((terminal) => ({
      ...terminal,
      rawTerminalOutput: ""
    })),
    workspaces: snapshot.workspaces.map((workspace) => ({
      ...workspace,
      agents: workspace.agents.map((agent) => ({
        ...agent,
        rawTerminalOutput: ""
      })),
      terminals: workspace.terminals.map((terminal) => ({
        ...terminal,
        rawTerminalOutput: ""
      }))
    }))
  };
}

export function hasStableAppStateTopology(previous: AppState, next: AppState): boolean {
  return (
    previous.screen === next.screen &&
    previous.project === next.project &&
    previous.currentSessionId === next.currentSessionId &&
    previous.projectBranches === next.projectBranches &&
    previous.sessions === next.sessions &&
    previous.worktrees === next.worktrees &&
    previous.recentProjects === next.recentProjects &&
    previous.changesRoot === next.changesRoot &&
    previous.changes === next.changes &&
    previous.commitHistory === next.commitHistory &&
    previous.activeRemoteMounts === next.activeRemoteMounts &&
    previous.projectScripts === next.projectScripts &&
    previous.defaultWorktreePrepareCommand === next.defaultWorktreePrepareCommand &&
    previous.agentCatalog === next.agentCatalog &&
    previous.agentSkillCatalogs === next.agentSkillCatalogs &&
    previous.workspaces.length === next.workspaces.length &&
    previous.workspaces.every((workspace, index) => {
      const nextWorkspace = next.workspaces[index];
      if (!nextWorkspace || workspace.project.id !== nextWorkspace.project.id) {
        return false;
      }
      if (workspace === nextWorkspace) {
        return true;
      }
      return (
        workspace.sessions === nextWorkspace.sessions &&
        workspace.worktrees === nextWorkspace.worktrees &&
        workspace.agents.length === nextWorkspace.agents.length &&
        workspace.agents.every((agent, agentIndex) => agent.id === nextWorkspace.agents[agentIndex]?.id) &&
        workspace.terminals.length === nextWorkspace.terminals.length &&
        workspace.terminals.every((terminal, terminalIndex) => terminal.id === nextWorkspace.terminals[terminalIndex]?.id)
      );
    }) &&
    previous.agents.length === next.agents.length &&
    previous.agents.every((agent, index) => agent.id === next.agents[index]?.id) &&
    previous.terminals.length === next.terminals.length &&
    previous.terminals.every((terminal, index) => terminal.id === next.terminals[index]?.id)
  );
}

export function buildStateDelta(previous: AppState | null, next: AppState): AppStateDelta | null {
  if (!previous) {
    return null;
  }

  if (!hasStableAppStateTopology(previous, next)) {
    return null;
  }

  const changedAgentsById = new Map<string, AppState["agents"][number]>();
  const changedTerminalsById = new Map<string, AppState["terminals"][number]>();

  for (let index = 0; index < next.agents.length; index += 1) {
    const agent = next.agents[index];
    if (previous.agents[index] !== agent) {
      changedAgentsById.set(agent.id, { ...agent, rawTerminalOutput: "" });
    }
  }
  for (let index = 0; index < next.terminals.length; index += 1) {
    const terminal = next.terminals[index];
    if (previous.terminals[index] !== terminal) {
      changedTerminalsById.set(terminal.id, { ...terminal, rawTerminalOutput: "" });
    }
  }
  for (let wsIndex = 0; wsIndex < next.workspaces.length; wsIndex += 1) {
    const prevWorkspace = previous.workspaces[wsIndex];
    const nextWorkspace = next.workspaces[wsIndex];
    if (prevWorkspace === nextWorkspace) {
      continue;
    }
    if (prevWorkspace.agents !== nextWorkspace.agents) {
      for (let index = 0; index < nextWorkspace.agents.length; index += 1) {
        const agent = nextWorkspace.agents[index];
        if (prevWorkspace.agents[index] !== agent && !changedAgentsById.has(agent.id)) {
          changedAgentsById.set(agent.id, { ...agent, rawTerminalOutput: "" });
        }
      }
    }
    if (prevWorkspace.terminals !== nextWorkspace.terminals) {
      for (let index = 0; index < nextWorkspace.terminals.length; index += 1) {
        const terminal = nextWorkspace.terminals[index];
        if (prevWorkspace.terminals[index] !== terminal && !changedTerminalsById.has(terminal.id)) {
          changedTerminalsById.set(terminal.id, { ...terminal, rawTerminalOutput: "" });
        }
      }
    }
  }

  const changedAgents = [...changedAgentsById.values()];
  const changedTerminals = [...changedTerminalsById.values()];

  if (
    !changedAgents.length &&
    !changedTerminals.length &&
    previous.errorMessage === next.errorMessage &&
    previous.focusedAgentId === next.focusedAgentId &&
    previous.focusedTerminalId === next.focusedTerminalId
  ) {
    return null;
  }

  return {
    changedAgents,
    changedTerminals,
    focusedAgentId: next.focusedAgentId,
    focusedTerminalId: next.focusedTerminalId,
    errorMessage: next.errorMessage
  };
}
