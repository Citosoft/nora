import type {
  AgentSession,
  AppState,
  ProjectSummary,
  RestartTerminalOptions,
  TerminalSession,
  WorktreeRecord
} from "@shared/appTypes";
import { detectCodingAgentFromCommand } from "@shared/terminalAgentDetection";
import { removeGitWorktreeIfRegistered } from "../helpers/gitWorktreeRemoval";
import fs from "node:fs/promises";
import type {
  SessionLifecycleHelperDeps,
  SessionLifecycleHelpers,
  WorktreeCollectionAfterDetach
} from "../types/orchestratorSessionLifecycle.types";

export function createSessionLifecycleHelpers(deps: SessionLifecycleHelperDeps): SessionLifecycleHelpers {
  /**
   * Runs the workspace's archive scripts, then removes the git checkout. Script failures never block
   * removal; their message is returned so the caller can show it instead of clearing the error banner.
   */
  async function removeWorktreeCheckout(project: ProjectSummary, worktree: WorktreeRecord): Promise<string | null> {
    const report = await deps.runWorktreeLifecycleScripts(project, worktree, "worktree-archive");
    await removeGitWorktreeIfRegistered(() =>
      deps.execGit(deps.getProjectTarget(project), ["worktree", "remove", "--force", worktree.path])
    );
    return report.kind === "failed" ? report.message : null;
  }

  async function focusAgent(agentId: string): Promise<AppState> {
    const snapshot = deps.getSnapshot();
    const agent = snapshot.agents.find((item) => item.id === agentId);
    const nextSessions = agent
      ? snapshot.sessions.map((session) =>
          session.id === agent.sessionId
            ? {
                ...session,
                focusedWorktreeId: agent.worktreeId,
                updatedAt: deps.nowIso(),
                lastUsedAt: deps.nowIso()
              }
            : session
        )
      : snapshot.sessions;
    deps.setState({
      sessions: nextSessions,
      focusedAgentId: agentId,
      focusedTerminalId: null,
      currentSessionId: agent?.sessionId || snapshot.currentSessionId,
      errorMessage: null
    });
    return deps.refreshProjectState();
  }

  async function focusTerminal(terminalId: string): Promise<AppState> {
    const snapshot = deps.getSnapshot();
    const terminal = snapshot.terminals.find((item) => item.id === terminalId);
    const nextSessions = terminal
      ? snapshot.sessions.map((session) =>
          session.id === terminal.sessionId
            ? {
                ...session,
                focusedWorktreeId: terminal.worktreeId,
                updatedAt: deps.nowIso(),
                lastUsedAt: deps.nowIso()
              }
            : session
        )
      : snapshot.sessions;
    deps.setState({
      sessions: nextSessions,
      focusedAgentId: null,
      focusedTerminalId: terminalId,
      currentSessionId: terminal?.sessionId || snapshot.currentSessionId,
      errorMessage: null
    });
    return deps.refreshProjectState();
  }

  async function focusWorktree(worktreeId: string): Promise<AppState> {
    const state = deps.getSnapshot();
    const worktree = state.worktrees.find((item) => item.id === worktreeId);
    if (!worktree) {
      throw new Error("Workspace could not be found.");
    }

    deps.updateState((currentState) => ({
      ...currentState,
      sessions: currentState.sessions.map((session) =>
        session.id === worktree.sessionId
          ? {
              ...session,
              focusedWorktreeId: worktree.id,
              updatedAt: deps.nowIso(),
              lastUsedAt: deps.nowIso()
            }
          : session
      ),
      currentSessionId: worktree.sessionId,
      focusedAgentId: null,
      focusedTerminalId: null,
      errorMessage: null
    }));

    return deps.refreshProjectState();
  }

  async function restartAgent(agentId: string): Promise<AppState> {
    const state = deps.getSnapshot();
    const agent = state.agents.find((item) => item.id === agentId);
    if (!agent) {
      throw new Error("Agent session could not be found.");
    }

    const runningSession = deps.getRuntimeSession(agentId);
    if (runningSession) {
      runningSession.kill();
      deps.deleteRuntimeSession(agentId);
    }

    if (state.project?.location?.kind !== "ssh") {
      try {
        await fs.access(agent.workspace);
      } catch {
        throw new Error("Agent workspace no longer exists on disk.");
      }
    }

    const tool = state.agentCatalog.find((item) => item.id === agent.toolId);
    if (state.project?.location?.kind !== "ssh" && (!tool?.detected || !tool.enabled)) {
      throw new Error(`${agent.toolLabel} is not currently installed or detected.`);
    }

    const launchCommand = deps.normalizeAgentLaunchCommand(agent.toolId, deps.buildResumeCommand(agent) || agent.command);
    const isResuming = launchCommand !== agent.command;

    await deps.resetAgentTranscript(agent);
    deps.appendAgentOutput(agentId, `\n[${isResuming ? "resuming" : "restarting"} agent]\n`);
    deps.updateAgent(agentId, {
      status: "starting",
      pid: null,
      isBusy: false,
      busyUntil: null,
      lastEventAt: deps.nowIso()
    });

    try {
      await deps.spawnAgentPty(agentId, launchCommand, {
        path: agent.workspace,
        location: state.project?.location
      }, deps.getToolEnv(agent.toolId));
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Unknown error";
      const transcript = `[launch failed] ${detail}`;
      deps.setTerminalBuffer(agentId, transcript);
      deps.updateAgent(agentId, {
        status: "error",
        pid: null,
        lastTerminalLine: "Agent launch failed",
        rawTerminalOutput: transcript,
        isBusy: false,
        busyUntil: null,
        lastEventAt: deps.nowIso()
      });
      deps.setState({
        errorMessage: `Agent launch failed: ${detail}`
      });
      return deps.refreshProjectState();
    }

    return deps.refreshProjectState();
  }

  function findTerminalAndLocation(state: AppState, terminalId: string): {
    terminal: TerminalSession | null;
    location: ProjectSummary["location"] | undefined;
  } {
    const activeTerminal = state.terminals.find((item) => item.id === terminalId);
    if (activeTerminal) {
      return { terminal: activeTerminal, location: state.project?.location };
    }
    for (const workspace of state.workspaces) {
      const match = workspace.terminals.find((item) => item.id === terminalId);
      if (match) {
        return { terminal: match, location: workspace.project.location };
      }
    }
    return { terminal: null, location: undefined };
  }

  async function restartTerminal(terminalId: string, options?: RestartTerminalOptions): Promise<AppState> {
    const state = deps.getSnapshot();
    const { terminal, location } = findTerminalAndLocation(state, terminalId);
    if (!terminal) {
      throw new Error("Terminal session could not be found.");
    }

    const commandToRerun =
      !terminal.command.trim() && options?.rerunActiveCommand
        ? (terminal.activeCommand?.trim() || "")
        : "";
    const spawnPath = commandToRerun
      ? (terminal.currentWorkingDirectory || terminal.workspace)
      : terminal.workspace;

    const runningSession = deps.getRuntimeSession(terminalId);
    if (runningSession) {
      runningSession.kill();
      deps.deleteRuntimeSession(terminalId);
    }
    deps.deleteLiveTerminalSnapshot(terminalId);

    if (location?.kind !== "ssh") {
      try {
        await fs.access(spawnPath);
      } catch {
        throw new Error("Terminal workspace no longer exists on disk.");
      }
    }

    await deps.resetTerminalTranscript(terminal);
    deps.appendTerminalOutput(terminalId, "\r\n[restarting terminal]\r\n");
    deps.updateTerminal(terminalId, {
      status: "starting",
      pid: null,
      isBusy: false,
      detectedLocalUrl: null,
      detectedLocalPort: null,
      activeCommand: terminal.command.trim() || commandToRerun || null,
      detectedAgent: detectCodingAgentFromCommand(terminal.command.trim() || commandToRerun),
      lastEventAt: deps.nowIso()
    });

    await deps.spawnTerminalPty(terminalId, terminal.command, {
      path: spawnPath,
      location
    }, deps.resolveTerminalShell(terminal.shellId));

    if (commandToRerun) {
      const nextSession = deps.getRuntimeSession(terminalId);
      if (nextSession) {
        nextSession.write(`${commandToRerun}\r`);
        deps.updateTerminal(terminalId, {
          activeCommand: commandToRerun,
          lastEventAt: deps.nowIso()
        });
      }
    }
    return deps.getSnapshot();
  }

  async function stopTerminal(terminalId: string): Promise<AppState> {
    const state = deps.getSnapshot();
    const { terminal } = findTerminalAndLocation(state, terminalId);
    if (!terminal) {
      throw new Error("Terminal session could not be found.");
    }

    const runningSession = deps.getRuntimeSession(terminalId);
    if (!terminal.command.trim()) {
      if (runningSession) {
        runningSession.write("\u0003");
      }
      deps.updateTerminal(terminalId, {
        isBusy: false,
        activeCommand: null,
        detectedAgent: null,
        detectedLocalUrl: null,
        detectedLocalPort: null,
        lastEventAt: deps.nowIso()
      });
      return deps.getSnapshot();
    }

    if (runningSession) {
      runningSession.kill();
      deps.deleteRuntimeSession(terminalId);
    }
    deps.appendTerminalOutput(terminalId, "\r\n[stopped]\r\n");
    deps.updateTerminal(terminalId, {
      status: "stopped",
      pid: null,
      isBusy: false,
      activeCommand: null,
      detectedAgent: null,
      detectedLocalUrl: null,
      detectedLocalPort: null,
      lastEventAt: deps.nowIso()
    });
    return deps.getSnapshot();
  }

  async function destroyAgent(agentId: string): Promise<AppState> {
    const state = deps.getSnapshot();
    const agent = state.agents.find((item) => item.id === agentId);
    if (!agent) {
      throw new Error("Agent session could not be found.");
    }
    if (!state.project) {
      throw new Error("Choose a project before destroying an agent.");
    }

    const runningSession = deps.getRuntimeSession(agentId);
    if (runningSession) {
      runningSession.kill();
      deps.deleteRuntimeSession(agentId);
    }

    try {
      await deps.detachAgentFromWorktree(agent);
    } catch {
      // keep destroying the agent even if metadata cleanup fails
    }

    deps.deleteTerminalBuffer(agentId);
    deps.deleteTerminalActivity(agentId);
    deps.deleteContextWriteChain(agentId);
    deps.cleanupSessionState?.(agentId);

    const remainingAgents = state.agents.filter((item) => item.id !== agentId);
    const { worktrees: nextWorktrees, scriptFailureMessage } = await refreshWorktreeCollectionAfterDetach(
      state.project,
      state.worktrees,
      remainingAgents,
      agent
    );
    const nextFocusedAgentId =
      state.focusedAgentId === agentId
        ? (remainingAgents[0]?.id || null)
        : state.focusedAgentId;
    const nextSessions = state.sessions.map((session) => {
      if (session.id !== agent.sessionId) {
        return session;
      }

      const hasFocusedWorktree = nextWorktrees.some((worktree) => worktree.id === session.focusedWorktreeId);
      const replacementWorktree =
        nextWorktrees.find((worktree) => worktree.sessionId === session.id) || null;

      return {
        ...session,
        focusedWorktreeId: hasFocusedWorktree ? session.focusedWorktreeId : replacementWorktree?.id || null,
        updatedAt: deps.nowIso(),
        lastUsedAt: deps.nowIso()
      };
    });

    deps.updateState((currentState) => ({
      ...currentState,
      sessions: nextSessions,
      agents: currentState.agents.filter((item) => item.id !== agentId),
      worktrees: nextWorktrees,
      focusedAgentId: nextFocusedAgentId,
      errorMessage: scriptFailureMessage
    }));

    return deps.refreshProjectState();
  }

  async function destroyTerminal(terminalId: string): Promise<AppState> {
    const state = deps.getSnapshot();
    const terminal = state.terminals.find((item) => item.id === terminalId);
    if (!terminal) {
      throw new Error("Terminal session could not be found.");
    }
    if (!state.project) {
      throw new Error("Choose a project before destroying a terminal.");
    }

    const runningSession = deps.getRuntimeSession(terminalId);
    if (runningSession) {
      runningSession.kill();
      deps.deleteRuntimeSession(terminalId);
    }

    deps.deleteTerminalBuffer(terminalId);
    deps.deleteTerminalActivity(terminalId);
    deps.deleteLiveTerminalSnapshot(terminalId);
    deps.cleanupSessionState?.(terminalId);

    const remainingTerminals = state.terminals.filter((item) => item.id !== terminalId);
    const { worktrees: nextWorktrees, scriptFailureMessage } = await refreshWorktreeCollectionAfterTerminalDetach(
      state.project,
      state.worktrees,
      state.agents,
      remainingTerminals,
      terminal
    );
    const worktreeRemoved = nextWorktrees.length !== state.worktrees.length;
    const nextFocusedTerminalId =
      state.focusedTerminalId === terminalId
        ? (remainingTerminals.find((item) => item.sessionId === terminal.sessionId)?.id || null)
        : state.focusedTerminalId;

    deps.updateState((currentState) => {
      const nextTerminals = currentState.terminals.filter((item) => item.id !== terminalId);
      const workspaces = currentState.workspaces.map((workspace) =>
        workspace.project.id === state.project?.id
          ? {
              ...workspace,
              worktrees: nextWorktrees,
              terminals: workspace.terminals.filter((item) => item.id !== terminalId)
            }
          : workspace
      );
      return {
        ...currentState,
        terminals: nextTerminals,
        worktrees: nextWorktrees,
        workspaces,
        focusedTerminalId: nextFocusedTerminalId,
        errorMessage: scriptFailureMessage
      };
    });

    if (worktreeRemoved) {
      return deps.refreshProjectState();
    }
    return deps.getSnapshot();
  }

  async function refreshWorktreeCollectionAfterDetach(
    project: ProjectSummary,
    worktrees: WorktreeRecord[],
    remainingAgents: AgentSession[],
    removedAgent: AgentSession
  ): Promise<WorktreeCollectionAfterDetach> {
    const updated = await deps.detachAgentFromWorktree(removedAgent);
    if (!updated) {
      return { worktrees, scriptFailureMessage: null };
    }

    const stillAttached =
      remainingAgents.some((agent) => agent.worktreeId === updated.id) ||
      deps.getSnapshot().terminals.some((terminal) => terminal.worktreeId === updated.id);
    if (stillAttached) {
      return { worktrees: deps.upsertWorktree(worktrees, updated), scriptFailureMessage: null };
    }

    return removeDetachedWorktree(project, worktrees, updated);
  }

  async function removeDetachedWorktree(
    project: ProjectSummary,
    worktrees: WorktreeRecord[],
    updated: WorktreeRecord
  ): Promise<WorktreeCollectionAfterDetach> {
    let scriptFailureMessage: string | null;
    try {
      scriptFailureMessage = await removeWorktreeCheckout(project, updated);
    } catch {
      return { worktrees: deps.upsertWorktree(worktrees, updated), scriptFailureMessage: null };
    }

    await fs.rm(deps.getWorktreeDir(updated.projectId, updated.sessionId, updated.id), {
      recursive: true,
      force: true
    });

    return { worktrees: worktrees.filter((item) => item.id !== updated.id), scriptFailureMessage };
  }

  async function refreshWorktreeCollectionAfterTerminalDetach(
    project: ProjectSummary,
    worktrees: WorktreeRecord[],
    remainingAgents: AgentSession[],
    remainingTerminals: TerminalSession[],
    removedTerminal: TerminalSession
  ): Promise<WorktreeCollectionAfterDetach> {
    const updated = await deps.detachTerminalFromWorktree(removedTerminal);
    if (!updated) {
      return { worktrees, scriptFailureMessage: null };
    }

    const stillAttached =
      remainingAgents.some((agent) => agent.worktreeId === updated.id) ||
      remainingTerminals.some((terminal) => terminal.worktreeId === updated.id);
    if (stillAttached) {
      return { worktrees: deps.upsertWorktree(worktrees, updated), scriptFailureMessage: null };
    }

    if (updated.path === project.rootPath || updated.createdFromRef === "ROOT") {
      return { worktrees: worktrees.filter((item) => item.id !== updated.id), scriptFailureMessage: null };
    }

    return removeDetachedWorktree(project, worktrees, updated);
  }

  async function removeWorktree(worktreeId: string): Promise<AppState> {
    const state = deps.getSnapshot();
    const worktree = state.worktrees.find((item) => item.id === worktreeId);
    if (!worktree) {
      throw new Error("Worktree could not be found.");
    }
    if (!state.project || worktree.projectId !== state.project.id) {
      throw new Error("Choose the project before removing a worktree.");
    }
    const project = state.project;
    if (worktree.path === project.rootPath || worktree.createdFromRef === "ROOT") {
      throw new Error("The repository root worktree cannot be removed.");
    }

    const attachedAgents = state.agents.filter((agent) => agent.worktreeId === worktreeId);
    const attachedTerminals = state.terminals.filter((terminal) => terminal.worktreeId === worktreeId);
    if (attachedAgents.length || attachedTerminals.length) {
      throw new Error("Remove all agents and terminals from this worktree before deleting it.");
    }

    let scriptFailureMessage: string | null;
    try {
      scriptFailureMessage = await removeWorktreeCheckout(project, worktree);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to remove git worktree.";
      throw new Error(message);
    }

    await fs.rm(deps.getWorktreeDir(worktree.projectId, worktree.sessionId, worktree.id), {
      recursive: true,
      force: true
    });

    const nextWorktrees = state.worktrees.filter((item) => item.id !== worktreeId);
    const nextSessions = state.sessions.map((session) => {
      if (session.id !== worktree.sessionId) {
        return session;
      }

      const hasFocusedWorktree = nextWorktrees.some((item) => item.id === session.focusedWorktreeId);
      const replacementWorktree = nextWorktrees.find((item) => item.sessionId === session.id) || null;

      return {
        ...session,
        focusedWorktreeId: hasFocusedWorktree ? session.focusedWorktreeId : replacementWorktree?.id || null,
        updatedAt: deps.nowIso(),
        lastUsedAt: deps.nowIso()
      };
    });
    deps.updateState((currentState) => ({
      ...currentState,
      sessions: nextSessions,
      worktrees: nextWorktrees,
      errorMessage: scriptFailureMessage
    }));

    return deps.refreshProjectState();
  }

  return {
    focusAgent,
    focusTerminal,
    focusWorktree,
    restartAgent,
    restartTerminal,
    stopTerminal,
    destroyAgent,
    destroyTerminal,
    removeWorktree,
    refreshWorktreeCollectionAfterDetach,
    refreshWorktreeCollectionAfterTerminalDetach
  };
}
