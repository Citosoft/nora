import type {
  AgentCatalogEntry,
  AgentSession,
  AgentSkillCatalog,
  LocalTerminalState,
  TerminalSession
} from "@shared/appTypes";
import {
  areDetectedTerminalAgentsEqual,
  detectCodingAgentFromCommand,
  detectCodingAgentFromProcessName,
  detectCodingAgentFromTerminalTitle,
  isInteractiveShellProcessName
} from "@shared/terminalAgentDetection";
import type {
  TerminalStateHelperDeps,
  TerminalStateHelpers
} from "../types/orchestratorTerminalState.types";
import {
  capTerminalOutput,
  shouldPublishThrottledTerminalStateUpdate,
  shouldRescanTerminalLastLine,
  shouldRescanTerminalMetadata
} from "./terminalPerformance";
import {
  extractOsc7WorkingDirectory,
  getTrailingIncompleteOsc7Sequence
} from "./terminalWorkingDirectory";

export function createTerminalStateHelpers(deps: TerminalStateHelperDeps): TerminalStateHelpers {
  const AGENT_STATE_UPDATE_INTERVAL_MS = 1000;
  const TERMINAL_STATE_UPDATE_INTERVAL_MS = 1000;
  const LOCAL_TERMINAL_STATE_UPDATE_INTERVAL_MS = 1000;
  const TERMINAL_BUSY_IDLE_MS = 1200;
  const TERMINAL_ACTIVITY_BURST_WINDOW_MS = 350;
  const TERMINAL_ACTIVITY_MIN_CHUNK_CHARS = 64;
  const AGENT_BUSY_SIGNAL_WINDOW_CHARS = 160;
  const agentLastStateUpdateAt = new Map<string, number>();
  const terminalLastStateUpdateAt = new Map<string, number>();
  const localTerminalLastStateUpdateAt = new Map<string, number>();
  const terminalIncompleteOsc7Sequences = new Map<string, string>();
  const terminalPortScanBuffers = new Map<string, string>();
  const terminalBusyIdleTimers = new Map<string, ReturnType<typeof setTimeout>>();
  const pendingAgentTitleLookups = new Set<string>();
  const TERMINAL_PORT_SCAN_BUFFER_CHARS = 4000;

  function clearTerminalBusyTimer(terminalId: string): void {
    const timer = terminalBusyIdleTimers.get(terminalId);
    if (timer !== undefined) {
      clearTimeout(timer);
      terminalBusyIdleTimers.delete(terminalId);
    }
  }

  function scheduleTerminalBusyIdleReset(terminalId: string): void {
    clearTerminalBusyTimer(terminalId);
    const timer = setTimeout(() => {
      terminalBusyIdleTimers.delete(terminalId);
      const current = deps.getSnapshot().terminals.find((item) => item.id === terminalId);
      if (!current) {
        return;
      }
      const fgProcess = deps.getTerminalForegroundProcess?.(terminalId) ?? null;
      const returnedToShell =
        !current.command.trim() &&
        Boolean(
          current.detectedAgent ||
          current.activeCommand ||
          current.detectedLocalUrl ||
          current.detectedLocalPort
        ) &&
        isInteractiveShellProcessName(fgProcess);
      if (returnedToShell) {
        terminalPortScanBuffers.delete(terminalId);
      }
      if (current.isBusy || returnedToShell) {
        updateTerminal(terminalId, {
          ...(current.isBusy ? { isBusy: false } : {}),
          ...(returnedToShell
            ? {
                detectedAgent: null,
                activeCommand: null,
                detectedLocalUrl: null,
                detectedLocalPort: null
              }
            : {})
        });
      }
    }, TERMINAL_BUSY_IDLE_MS);
    timer.unref?.();
    terminalBusyIdleTimers.set(terminalId, timer);
  }

  function updateAgent(agentId: string, partial: Partial<AgentSession>): void {
    deps.updateState((state) => ({
      ...state,
      agents: state.agents.map((agent) =>
        agent.id === agentId
          ? {
              ...agent,
              ...partial
            }
          : agent
      )
    }));
  }

  function updateTerminal(terminalId: string, partial: Partial<TerminalSession>): void {
    if (partial.status === "stopped" || partial.status === "error" || partial.detectedLocalUrl === null) {
      terminalPortScanBuffers.delete(terminalId);
    }
    if (partial.isBusy === false || partial.status === "stopped" || partial.status === "error") {
      clearTerminalBusyTimer(terminalId);
    }
    deps.updateState((state) => {
      let nextTerminalSnapshot: TerminalSession | null = null;
      const patchTerminals = (entries: TerminalSession[]): TerminalSession[] => {
        const index = entries.findIndex((terminal) => terminal.id === terminalId);
        if (index < 0) return entries;
        const terminal = { ...entries[index], ...partial };
        if ((terminal.status === "stopped" || terminal.status === "error") &&
          !("detectedLocalUrl" in partial) && !("detectedLocalPort" in partial)) {
          terminal.detectedLocalUrl = null;
          terminal.detectedLocalPort = null;
        }
        if ((terminal.status === "stopped" || terminal.status === "error") && !("activeCommand" in partial)) {
          terminal.activeCommand = null;
        }
        if ((terminal.status === "stopped" || terminal.status === "error") && !("detectedAgent" in partial)) {
          terminal.detectedAgent = null;
        }
        nextTerminalSnapshot = terminal;
        const next = entries.slice();
        next[index] = terminal;
        return next;
      };
      const terminals = patchTerminals(state.terminals);
      let workspaces = state.workspaces;
      state.workspaces.forEach((workspace, index) => {
        const updated = patchTerminals(workspace.terminals);
        if (updated === workspace.terminals) return;
        if (workspaces === state.workspaces) workspaces = state.workspaces.slice();
        workspaces[index] = { ...workspace, terminals: updated };
      });
      if (!nextTerminalSnapshot) return state;
      deps.setLiveTerminalSnapshot(terminalId, nextTerminalSnapshot);
      return { ...state, terminals, workspaces };
    });
  }

  function updateLocalTerminal(partial: Partial<LocalTerminalState>): void {
    const localTerminalState = deps.getLocalTerminalState();
    if (!localTerminalState) {
      return;
    }
    const nextTerminal: LocalTerminalState = {
      ...localTerminalState,
      ...partial
    };
    if (
      (nextTerminal.status === "stopped" || nextTerminal.status === "error") &&
      !("detectedLocalUrl" in partial) &&
      !("detectedLocalPort" in partial)
    ) {
      nextTerminal.detectedLocalUrl = null;
      nextTerminal.detectedLocalPort = null;
    }
    deps.setLocalTerminalState(nextTerminal);
    deps.notifyLocalTerminalChanged(nextTerminal);
  }

  function appendAgentSystemMessage(agentId: string, message: string): void {
    const chunk = `\n${message}\n`;
    const existing = deps.getTerminalBuffer(agentId);
    deps.setTerminalBuffer(agentId, capTerminalOutput(`${existing}${chunk}`));
    const agent = deps.getSnapshot().agents.find((item) => item.id === agentId);
    if (agent?.contextFilePath && agent.terminalStreamPath) {
      deps.appendAgentTerminalChunk(agent, chunk);
    }
    deps.emitTerminalData(agentId, chunk);
  }

  function appendAgentOutput(agentId: string, chunk: string): void {
    const existing = deps.getTerminalBuffer(agentId);
    const nextOutput = capTerminalOutput(`${existing}${chunk}`);
    deps.setTerminalBuffer(agentId, nextOutput);
    const currentAgent = deps.getSnapshot().agents.find((agent) => agent.id === agentId);
    if (currentAgent?.contextFilePath && currentAgent.terminalStreamPath) {
      deps.appendAgentTerminalChunk(currentAgent, chunk);
    }
    const shouldRescanLine = shouldRescanTerminalLastLine(chunk);
    const lastTerminalLine = shouldRescanLine
      ? deps.getLastMeaningfulAgentOutputLine(chunk) ||
        deps.getLastMeaningfulAgentOutputLine(nextOutput.slice(-4000)) ||
        currentAgent?.lastTerminalLine ||
        ""
      : (currentAgent?.lastTerminalLine || "");
    const busySignalWindow = `${existing.slice(-AGENT_BUSY_SIGNAL_WINDOW_CHARS)}${chunk}`;
    const hasBusyActivity = deps.hasBusyTerminalActivity(busySignalWindow);
    const now = Date.now();
    const recentActivity = hasBusyActivity
      ? [...(deps.getTerminalActivity(agentId) || []), now].filter((timestamp) => now - timestamp < 900)
      : (deps.getTerminalActivity(agentId) || []).filter((timestamp) => now - timestamp < 900);
    deps.setTerminalActivity(agentId, recentActivity);
    const isBusy = hasBusyActivity || recentActivity.length >= 3;
    const resumeDetails = currentAgent ? deps.extractResumeDetails(currentAgent, chunk) : null;
    const busyUntil = isBusy
      ? deps.futureIso(hasBusyActivity ? 2200 : 900)
      : currentAgent?.busyUntil || null;
    const hasCriticalChange =
      !!resumeDetails ||
      (currentAgent?.isBusy ?? false) !== isBusy ||
      (currentAgent?.lastTerminalLine ?? "") !== lastTerminalLine;
    const lastUpdatedAt = agentLastStateUpdateAt.get(agentId) || 0;
    if (shouldPublishThrottledTerminalStateUpdate({
      now,
      lastUpdatedAt,
      intervalMs: AGENT_STATE_UPDATE_INTERVAL_MS,
      hasCriticalChange
    })) {
      updateAgent(agentId, {
        lastEventAt: deps.nowIso(),
        lastTerminalLine,
        ...(resumeDetails || {}),
        isBusy,
        busyUntil
      });
      agentLastStateUpdateAt.set(agentId, now);
    }
    if (resumeDetails) {
      const updatedAgent = deps.getSnapshot().agents.find((agent) => agent.id === agentId);
      if (updatedAgent) {
        scheduleAgentTitleLookup(updatedAgent);
        const resumeTarget = deps.buildResumeCommand(updatedAgent) || updatedAgent.resumeSessionId;
        appendAgentSystemMessage(agentId, `[resume tracked${resumeTarget ? `: ${resumeTarget}` : ""}]`);
      }
    }
    if (currentAgent?.resumeSessionId && !currentAgent.threadTitle) {
      scheduleAgentTitleLookup(currentAgent);
    }
    deps.emitTerminalData(agentId, chunk);
  }

  function scheduleAgentTitleLookup(agent: AgentSession): void {
    if (agent.threadTitle || (agent.toolId !== "codex" && agent.toolId !== "claude") || !agent.resumeSessionId) {
      return;
    }

    const lookupKey = `${agent.id}\0${agent.resumeSessionId}`;
    if (pendingAgentTitleLookups.has(lookupKey)) {
      return;
    }

    pendingAgentTitleLookups.add(lookupKey);
    void deps.resolveAgentSessionTitle(agent)
      .then((threadTitle) => {
        if (!threadTitle) {
          return;
        }
        deps.updateState((state) => ({
          ...state,
          agents: state.agents.map((current) =>
            current.id === agent.id && current.resumeSessionId === agent.resumeSessionId
              ? {
                  ...current,
                  threadTitle
                }
              : current
          ),
          workspaces: state.workspaces.map((workspace) => ({
            ...workspace,
            agents: workspace.agents.map((current) =>
              current.id === agent.id && current.resumeSessionId === agent.resumeSessionId
                ? {
                    ...current,
                    threadTitle
                  }
                : current
            )
          }))
        }));
      })
      .finally(() => {
        pendingAgentTitleLookups.delete(lookupKey);
      });
  }

  function appendTerminalOutput(terminalId: string, chunk: string): void {
    const existing = deps.getTerminalBuffer(terminalId);
    const nextOutput = capTerminalOutput(`${existing}${chunk}`);
    deps.setTerminalBuffer(terminalId, nextOutput);
    deps.emitTerminalData(terminalId, chunk);
    const currentTerminal = deps.getSnapshot().terminals.find((item) => item.id === terminalId) || null;
    const osc7Input = `${terminalIncompleteOsc7Sequences.get(terminalId) ?? ""}${chunk}`;
    const osc7Workspace = extractOsc7WorkingDirectory(osc7Input);
    const incompleteOsc7Sequence = getTrailingIncompleteOsc7Sequence(osc7Input);
    if (incompleteOsc7Sequence) {
      terminalIncompleteOsc7Sequences.set(terminalId, incompleteOsc7Sequence);
    } else {
      terminalIncompleteOsc7Sequences.delete(terminalId);
    }
    const hasDetectedPort = !!(currentTerminal?.detectedLocalUrl || currentTerminal?.detectedLocalPort);
    const isInteractiveShell = !currentTerminal?.command.trim();
    const hasInteractiveActiveCommand = Boolean(isInteractiveShell && currentTerminal?.activeCommand);
    const wasBusy = currentTerminal?.isBusy === true;
    const isRunning = currentTerminal?.status === "running";
    const chunkReturnedToPrompt =
      (hasDetectedPort || hasInteractiveActiveCommand || Boolean(currentTerminal?.detectedAgent) || wasBusy) &&
      deps.didReturnToShellPrompt(chunk);
    const foregroundProcess = isRunning ? (deps.getTerminalForegroundProcess?.(terminalId) ?? null) : null;
    const foregroundIsShell = isInteractiveShell && isInteractiveShellProcessName(foregroundProcess);
    const returnedToInteractiveShell = chunkReturnedToPrompt || foregroundIsShell;
    if (returnedToInteractiveShell) {
      terminalPortScanBuffers.delete(terminalId);
    } else if (isRunning) {
      const nextScanBuffer = `${terminalPortScanBuffers.get(terminalId) ?? ""}${chunk}`;
      terminalPortScanBuffers.set(
        terminalId,
        nextScanBuffer.length > TERMINAL_PORT_SCAN_BUFFER_CHARS
          ? nextScanBuffer.slice(nextScanBuffer.length - TERMINAL_PORT_SCAN_BUFFER_CHARS)
          : nextScanBuffer
      );
    }
    const shouldRescanMetadata = !returnedToInteractiveShell && shouldRescanTerminalMetadata(chunk);
    const detectedLocal = shouldRescanMetadata
      ? deps.detectLocalUrlFromOutput(
          terminalPortScanBuffers.get(terminalId) ?? chunk,
          currentTerminal?.host && currentTerminal.host !== "local" ? currentTerminal.host : "localhost"
        )
      : { url: null, port: null };
    const shouldRescanLine = shouldRescanTerminalLastLine(chunk);
    const lastTerminalLine = shouldRescanLine
      ? deps.getLastMeaningfulTerminalLine(chunk) ||
        deps.getLastMeaningfulTerminalLine(nextOutput.slice(-4000)) ||
        currentTerminal?.lastTerminalLine ||
        ""
      : (currentTerminal?.lastTerminalLine || "");
    const agentFromForeground = detectCodingAgentFromProcessName(foregroundProcess);
    const agentFromTitle = detectCodingAgentFromTerminalTitle(chunk);
    const agentFromLaunchCommand = !isInteractiveShell ? detectCodingAgentFromCommand(currentTerminal?.command) : null;
    const shouldClearDetectedPort = hasDetectedPort && returnedToInteractiveShell;
    const shouldClearActiveCommand = hasInteractiveActiveCommand && returnedToInteractiveShell;
    let nextDetectedAgent: TerminalSession["detectedAgent"] = null;
    if (isRunning) {
      if (agentFromForeground) {
        nextDetectedAgent = agentFromForeground;
      } else if (foregroundIsShell || (chunkReturnedToPrompt && isInteractiveShell)) {
        nextDetectedAgent = null;
      } else if (agentFromTitle) {
        nextDetectedAgent = agentFromTitle;
      } else {
        nextDetectedAgent = currentTerminal?.detectedAgent ?? agentFromLaunchCommand ?? null;
      }
    }
    const now = Date.now();
    let nextIsBusy = false;
    if (isRunning && !chunkReturnedToPrompt) {
      if (wasBusy) {
        nextIsBusy = true;
      } else {
        const recentTimestamps = [
          ...(deps.getTerminalActivity(terminalId) || []).filter(
            (timestamp) => now - timestamp < TERMINAL_ACTIVITY_BURST_WINDOW_MS
          ),
          now
        ];
        deps.setTerminalActivity(terminalId, recentTimestamps);
        // Avoid flashing the activity spinner on single-keystroke shell echo while typing at a prompt.
        const looksLikeActiveOutput =
          chunk.includes("\n") ||
          chunk.length >= TERMINAL_ACTIVITY_MIN_CHUNK_CHARS ||
          recentTimestamps.length >= 3;
        nextIsBusy = looksLikeActiveOutput;
      }
    }
    const nextDetectedLocalUrl = shouldClearDetectedPort ? null : (detectedLocal.url || currentTerminal?.detectedLocalUrl || null);
    const nextDetectedLocalPort = shouldClearDetectedPort ? null : (detectedLocal.port || currentTerminal?.detectedLocalPort || null);
    const nextActiveCommand = shouldClearActiveCommand ? null : (currentTerminal?.activeCommand ?? null);
    const hasPendingInteractiveProcess =
      isRunning &&
      isInteractiveShell &&
      !returnedToInteractiveShell &&
      Boolean(nextDetectedLocalUrl || nextDetectedLocalPort || nextDetectedAgent || nextActiveCommand);
    const nextCurrentWorkingDirectory =
      osc7Workspace || currentTerminal?.currentWorkingDirectory || currentTerminal?.workspace || null;
    const detectedAgentChanged = !areDetectedTerminalAgentsEqual(currentTerminal?.detectedAgent, nextDetectedAgent);
    const hasCriticalChange =
      wasBusy !== nextIsBusy ||
      detectedAgentChanged ||
      (currentTerminal?.detectedLocalUrl ?? null) !== nextDetectedLocalUrl ||
      (currentTerminal?.detectedLocalPort ?? null) !== nextDetectedLocalPort ||
      (currentTerminal?.activeCommand ?? null) !== nextActiveCommand ||
      (currentTerminal?.currentWorkingDirectory ?? currentTerminal?.workspace ?? null) !== nextCurrentWorkingDirectory;
    const lastUpdatedAt = terminalLastStateUpdateAt.get(terminalId) || 0;
    if (shouldPublishThrottledTerminalStateUpdate({
      now,
      lastUpdatedAt,
      intervalMs: TERMINAL_STATE_UPDATE_INTERVAL_MS,
      hasCriticalChange
    })) {
      updateTerminal(terminalId, {
        lastEventAt: deps.nowIso(),
        isBusy: nextIsBusy,
        lastTerminalLine,
        detectedLocalUrl: nextDetectedLocalUrl,
        detectedLocalPort: nextDetectedLocalPort,
        ...(detectedAgentChanged ? { detectedAgent: nextDetectedAgent } : {}),
        ...(shouldClearActiveCommand ? { activeCommand: null } : {}),
        ...(nextCurrentWorkingDirectory &&
        nextCurrentWorkingDirectory !== (currentTerminal?.currentWorkingDirectory || currentTerminal?.workspace)
          ? { currentWorkingDirectory: nextCurrentWorkingDirectory }
          : {})
      });
      terminalLastStateUpdateAt.set(terminalId, now);
    }
    if (nextIsBusy || hasPendingInteractiveProcess) {
      scheduleTerminalBusyIdleReset(terminalId);
    } else {
      clearTerminalBusyTimer(terminalId);
    }
  }

  function appendLocalTerminalOutput(chunk: string): void {
    const localTerminal = deps.getLocalTerminalState();
    if (!localTerminal) {
      return;
    }
    const existing = deps.getTerminalBuffer(localTerminal.id);
    const nextOutput = capTerminalOutput(`${existing}${chunk}`);
    deps.setTerminalBuffer(localTerminal.id, nextOutput);
    deps.emitTerminalData(localTerminal.id, chunk);
    const shouldRescanMetadata = shouldRescanTerminalMetadata(chunk);
    const detectedLocal = shouldRescanMetadata
      ? deps.detectLocalUrlFromOutput(nextOutput.slice(-12000), "localhost")
      : { url: null, port: null };
    const shouldRescanLine = shouldRescanTerminalLastLine(chunk);
    const lastTerminalLine = shouldRescanLine
      ? deps.getLastMeaningfulTerminalLine(chunk) ||
        deps.getLastMeaningfulTerminalLine(nextOutput.slice(-4000)) ||
        localTerminal.lastTerminalLine ||
        ""
      : localTerminal.lastTerminalLine;
    const shouldClearDetectedPort =
      !!(localTerminal.detectedLocalUrl || localTerminal.detectedLocalPort) &&
      deps.didReturnToShellPrompt(chunk);
    const nextDetectedLocalUrl = shouldClearDetectedPort ? null : (detectedLocal.url || localTerminal.detectedLocalUrl || null);
    const nextDetectedLocalPort = shouldClearDetectedPort ? null : (detectedLocal.port || localTerminal.detectedLocalPort || null);
    const now = Date.now();
    const lastUpdatedAt = localTerminalLastStateUpdateAt.get(localTerminal.id) || 0;
    const hasCriticalChange =
      (localTerminal.detectedLocalUrl ?? null) !== nextDetectedLocalUrl ||
      (localTerminal.detectedLocalPort ?? null) !== nextDetectedLocalPort;
    if (shouldPublishThrottledTerminalStateUpdate({
      now,
      lastUpdatedAt,
      intervalMs: LOCAL_TERMINAL_STATE_UPDATE_INTERVAL_MS,
      hasCriticalChange
    })) {
      updateLocalTerminal({
        lastEventAt: deps.nowIso(),
        lastTerminalLine,
        detectedLocalUrl: nextDetectedLocalUrl,
        detectedLocalPort: nextDetectedLocalPort
      });
      localTerminalLastStateUpdateAt.set(localTerminal.id, now);
    }
  }

  async function resetAgentTranscript(agent: AgentSession): Promise<void> {
    deps.setTerminalBuffer(agent.id, "");
    await deps.resetAgentTranscriptFile(agent);
  }

  function resetTerminalTranscript(terminal: TerminalSession): void {
    clearTerminalBusyTimer(terminal.id);
    terminalIncompleteOsc7Sequences.delete(terminal.id);
    terminalPortScanBuffers.delete(terminal.id);
    deps.setTerminalBuffer(terminal.id, "");
    deps.deleteTerminalActivity(terminal.id);
    terminalLastStateUpdateAt.delete(terminal.id);
    updateTerminal(terminal.id, {
      rawTerminalOutput: "",
      isBusy: false,
      lastTerminalLine: "",
      lastEventAt: deps.nowIso()
    });
  }

  function resetLocalTerminalTranscript(): void {
    const localTerminal = deps.getLocalTerminalState();
    if (!localTerminal) {
      return;
    }
    deps.setTerminalBuffer(localTerminal.id, "");
    deps.deleteTerminalActivity(localTerminal.id);
    localTerminalLastStateUpdateAt.delete(localTerminal.id);
    updateLocalTerminal({
      rawTerminalOutput: "",
      lastTerminalLine: "",
      lastEventAt: deps.nowIso()
    });
  }

  function updateCatalogTool(toolId: string, partial: Partial<AgentCatalogEntry>): void {
    deps.updateState((state) => ({
      ...state,
      agentCatalog: state.agentCatalog.map((item) =>
        item.id === toolId
          ? {
              ...item,
              ...partial
            }
          : item
      )
    }));
  }

  function updateAgentSkillCatalog(nextCatalog: AgentSkillCatalog): void {
    deps.updateState((state) => ({
      ...state,
      agentSkillCatalogs: [
        nextCatalog,
        ...state.agentSkillCatalogs.filter((catalog) => catalog.toolId !== nextCatalog.toolId)
      ].sort((left, right) => left.toolId.localeCompare(right.toolId))
    }));
  }

  return {
    appendAgentOutput,
    appendTerminalOutput,
    appendLocalTerminalOutput,
    appendAgentSystemMessage,
    resetAgentTranscript,
    resetTerminalTranscript,
    resetLocalTerminalTranscript,
    updateAgent,
    updateTerminal,
    updateLocalTerminal,
    updateCatalogTool,
    updateAgentSkillCatalog
  };
}
